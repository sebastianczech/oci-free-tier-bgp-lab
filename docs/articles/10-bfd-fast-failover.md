# Fast failure detection with BFD

*Part 10 of 14 in the OCI Always Free BGP lab series. Previous: [FRR logs in one place](09-frr-logs-grafana-cloud.md). Next: [BGP troubleshooting](11-bgp-troubleshooting.md).*

**Level:** 🟠 Upper intermediate

In [part 5](05-ecmp-two-tunnels.md) a dead tunnel kept eating traffic for up to 3 minutes. BGP only notices that a peer is gone when the peer stops sending keepalives for a whole *hold time*. With `frr defaults traditional` that is 180 seconds. Shorter BGP timers help, but BGP was not built to send a message every few hundred milliseconds. BFD was: it is a separate, very small protocol whose only job is to say "the path to this neighbor still works". When it stops working, BFD tells BGP, and BGP closes the session at once. This article turns BFD on for the session between the cpe and router-1, measures the difference, and shows where the cloud doesn't play along.

## What BFD is

**BFD (Bidirectional Forwarding Detection)** works like this:

- Two routers send each other small UDP packets at a fixed interval, for example every 300 ms.
- When one side misses a number of packets in a row (the *detect multiplier*, for example 3), it declares the session down. With 300 ms × 3 that takes about 0.9 seconds.
- BFD carries no routes. It only tracks whether the path works, and other protocols (BGP, OSPF, static routes) subscribe to its state.

There are two kinds of sessions:

| Kind | When | UDP port | Standard |
|---|---|---|---|
| Single hop | the neighbor is directly connected | 3784 | [RFC 5881](https://datatracker.ietf.org/doc/html/rfc5881) |
| Multihop | the neighbor is several routers away | 4784 | [RFC 5883](https://datatracker.ietf.org/doc/html/rfc5883) |

The cpe and router-1 are several hops apart (the tunnel, the DRG, the VCN), so their session is multihop, like their BGP session.

In FRR, BFD runs in its own daemon, **bfdd**. It is off by default: `/etc/frr/daemons` has `bfdd=no`.

## Where BFD works in this lab

![BFD: a multihop BFD session runs next to the BGP session between the cpe and router-1 and takes BGP down in under a second; the DRG sessions have no BFD and rely on the hold timer](../../diagrams/bfd.png)

- **cpe ↔ router-1.** Both sides run FRR, so both can run BFD. bgpd creates the BFD session itself. Because the neighbor has `ebgp-multihop 5`, bgpd asks bfdd for a multihop session from the `update-source` address, and bfdd accepts packets that crossed up to 5 hops.
- **cpe ↔ DRG.** BFD needs both sides. Oracle's [Site-to-Site VPN documentation](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/overviewIPsec.htm) offers BGP or static routing for each tunnel, and no BFD. Tunnel failover keeps relying on the BGP hold timer, as in part 5. Exercise 3 shows what happens when you try anyway.

## Set up

Turn on bfdd on both VMs. On the cpe and on router-1:

```bash
sudo sed -i 's/^bfdd=no/bfdd=yes/' /etc/frr/daemons
sudo systemctl restart frr
sudo vtysh -c "show bfd peers"        # empty: no BFD sessions yet
```

The restart re-reads `frr.conf`, so any hand-made changes from earlier exercises are gone. Wait until `show bgp summary` shows all sessions Established again.

If you set up Grafana Cloud logging ([FRR logs in Grafana Cloud](09-frr-logs-grafana-cloud.md), optional), turn on `bgp log-neighbor-changes` on both VMs again (exercise 1 there): the restart dropped it. The exercises below are easier to follow in Grafana with `{job="bgp-lab"} |= "ADJCHANGE"`. Without Grafana, run `watch -n 1 'sudo vtysh -c "show bgp summary"'` in a second SSH session.

## Exercises

Run FRR commands with `sudo vtysh` (or `sudo vtysh -c "<command>"`). Do exercise 1 before exercise 2: it gives you the number to compare with. The sample outputs below were captured from a live run on FRR 8.4.4.

### Exercise 1: A silent failure without BFD

A *silent* failure is one that sends no signal: no interface goes down, no TCP reset arrives, packets just disappear. A firewall rule that drops everything is the easiest way to make one. On router-1, drop all packets from the cpe:

```bash
sudo iptables -I INPUT 1 -s 172.16.0.10 -j DROP
date
```

Note the time. Then watch the session from both sides. router-1 stops receiving keepalives and waits for the hold time to run out. `show bgp neighbors 172.16.0.10` shows `Hold time is 180` and a `Last read` counter that keeps growing. After 2 to 3 minutes router-1 declares the session down, and the cpe follows soon after.

Answer from the logs: how many seconds passed between `date` and the first `ADJCHANGE ... Down`?

Clean up: `sudo iptables -D INPUT -s 172.16.0.10 -j DROP` on router-1, and wait for the session to be Established again.

**Azure link:** on a VPN Gateway, BGP failover also waits for the BGP timers. Azure documents BFD only for ExpressRoute ([Azure ExpressRoute: Configure BFD](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-bfd)).
**AWS link:** on Site-to-Site VPN, failover also depends on the BGP and tunnel timers ([Tunnel options for your AWS Site-to-Site VPN connection](https://docs.aws.amazon.com/vpn/latest/s2svpn/VPNTunnels.html)).

### Exercise 2: The same failure with BFD

Turn on BFD for the session, on both sides. A *profile* keeps the timers in one place. The values below are FRR's defaults, written out so you can change them later:

```
# cpe
conf t
bfd
 profile fast
  transmit-interval 300
  receive-interval 300
  detect-multiplier 3
 exit
exit
router bgp 65010
 neighbor 10.0.1.11 bfd profile fast
end
```

On router-1, the same `bfd` block, then:

```
conf t
router bgp 65020
 neighbor 172.16.0.10 bfd profile fast
end
```

Check the BFD session:

```
show bfd peers brief
show bfd peer 10.0.1.11 multihop local-address 172.16.0.10
```

```text
Session count: 1
SessionId  LocalAddress                             PeerAddress                             Status
=========  ============                             ===========                             ======
3416952695 172.16.0.10                              10.0.1.11                               up
```

On the cpe, the peer 10.0.1.11 has the local address 172.16.0.10, status `up`, and is marked as multihop (note that `show bfd peer` requires `multihop local-address ...` for multihop sessions; `show bfd peers` lists every session in detail without extra arguments).

Now repeat the failure from exercise 1 on router-1:

```bash
sudo iptables -I INPUT 1 -s 172.16.0.10 -j DROP
date
```

This time the session goes down within a second. `show bgp neighbors 172.16.0.10` on router-1 shows `Notification sent (Cease/BFD Down)` on its `Last reset` line, and the logs show both sides dropping within the same second:

```text
Dec 08 20:49:52 router-1 bgpd[4065]: [PXVXG-TFNNT] %ADJCHANGE: neighbor 172.16.0.10(cpe) in vrf default Down BGP Notification send
Dec 08 20:49:52 cpe bgpd[6938]: [PXVXG-TFNNT] %ADJCHANGE: neighbor 10.0.1.11(router-1) in vrf default Down BGP Notification received
```

Compare the time with exercise 1.

The cpe still receives router-1's traffic because only router-1's input is blocked: router-1's bfdd detects the timeout, notifies bgpd, and router-1 sends a BGP Cease/BFD Down NOTIFICATION to the cpe so both sides close the session together.

Clean up: `sudo iptables -D INPUT -s 172.16.0.10 -j DROP` on router-1. Keep BFD on for exercises 3 and 4.

### Exercise 3: BFD toward the DRG

Try BFD on the DRG sessions too. On the cpe:

```
conf t
router bgp 65010
 neighbor OCI bfd
end
show bfd peers brief
```

```text
Session count: 3
SessionId  LocalAddress                             PeerAddress                             Status
=========  ============                             ===========                             ======
79456767   169.254.22.2                             169.254.22.1                            down
3416952695 172.16.0.10                              10.0.1.11                               up
1069449551 169.254.21.2                             169.254.21.1                            down
```

Two new BFD sessions appear, to 169.254.21.1 and 169.254.22.1. They are single hop (the DRG is directly connected through each VTI), and they stay `down`: the DRG doesn't answer BFD. The BGP sessions stay Established. bgpd only takes BGP down when BFD goes from `up` to `down`; a BFD session that never came up changes nothing. This is the safe default. FRR also has `neighbor ... bfd strict`, which keeps BGP down until BFD is up. With the DRG it would keep the tunnel sessions down for good.

Clean up: `no neighbor OCI bfd` under `router bgp 65010`.

### Exercise 4: How fast is too fast?

Lower the timers in the `fast` profile on both VMs, for example to `transmit-interval 100` and `receive-interval 100` (a detection time of 300 ms). Then think about these questions:

- The BFD packets between the cpe and router-1 travel inside an IPSec tunnel over the internet. What happens to BFD when the internet path loses a few packets in a row, or when IKE renews the tunnel keys?
- What does a false alarm cost? Think of what BGP does with all the routes from that neighbor when the session goes down, and again when it comes back.
- `show bfd peers counters` counts each session's down events. How would you notice in Grafana that a session flaps?

There is no single right answer. On the internet, a detection time of about 1 second (300 ms × 3, the default) is a common compromise. Very short timers suit links you control end to end, such as a direct fibre between two routers.

Clean up: set the profile back to 300 ms on both VMs.

## Turn BFD off

On both VMs, remove the neighbor's BFD line and the profile, then stop bfdd:

```bash
sudo sed -i 's/^bfdd=yes/bfdd=no/' /etc/frr/daemons
sudo systemctl restart frr
```

The restart re-reads `frr.conf`, which has no BFD config, so this also removes the `bfd` lines you added by hand.

## Azure and AWS equivalents

| This lab | Azure | AWS |
|---|---|---|
| BFD on an eBGP multihop session between two FRR routers | BFD between your own NVAs | BFD between your own appliances |
| No BFD on the DRG's VPN sessions: hold timer | VPN Gateway: BGP timers; BFD is documented for ExpressRoute | Site-to-Site VPN: BGP and tunnel timers |

## Links

* [BFD — FRR latest documentation](https://docs.frrouting.org/en/latest/bfd.html): bfdd, profiles, `transmit-interval`, `detect-multiplier`, `minimum-ttl`, `neighbor ... bfd`, `show bfd peers`
* [Bidirectional Forwarding Detection (BFD) for IPv4 and IPv6 (Single Hop)](https://datatracker.ietf.org/doc/html/rfc5881): RFC 5881, single-hop BFD on UDP 3784
* [Bidirectional Forwarding Detection (BFD) for Multihop Paths](https://datatracker.ietf.org/doc/html/rfc5883): RFC 5883, multihop BFD on UDP 4784
* [Site-to-Site VPN Overview](https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/overviewIPsec.htm): BGP or static routing per tunnel
* [Azure ExpressRoute: Configure BFD](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-bfd): BFD on ExpressRoute private and Microsoft peering, 300 ms intervals
* [Tunnel options for your AWS Site-to-Site VPN connection](https://docs.aws.amazon.com/vpn/latest/s2svpn/VPNTunnels.html): two tunnels per connection, inside CIDRs, IKE settings
