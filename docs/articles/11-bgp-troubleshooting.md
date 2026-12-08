# BGP troubleshooting: from Idle to Established

*Part 11 of 14 in the OCI Always Free BGP lab series. Previous: [Fast failure detection with BFD](10-bfd-fast-failover.md). Next: [Tailscale on Kubernetes with the operator](12-tailscale-k8s-operator.md).*

**Level:** 🟡 Intermediate

The earlier parts broke BGP in many ways, one topic at a time: the iptables rule in [part 2](02-site-to-site-vpn-libreswan.md), missing policy and `maximum-prefix` in [part 3](03-bgp-sessions-and-policy.md), routes that go nowhere in [parts 4](04-bgp-path-selection.md) and [6](06-drg-routing-no-route-server.md). This article collects them into one method. A session that doesn't work almost always stops in a specific state, and that state tells you which layer to check. Then the exercises break the session between the cpe and router-1 on purpose, one layer at a time, for you to find the cause.

## The BGP state machine

A BGP session goes through these states before it carries routes ([RFC 4271, section 8](https://datatracker.ietf.org/doc/html/rfc4271#section-8)):

| State | What happens | What it needs |
|---|---|---|
| **Idle** | BGP doesn't try to connect yet, or has given up for now | the neighbor is configured, enabled, and FRR knows a route to its address |
| **Connect** | BGP is opening a TCP connection to port 179 | TCP packets get through both ways |
| **Active** | the connection attempt failed; BGP waits for the peer to connect, then retries | the same |
| **OpenSent** | TCP is up; BGP sent its OPEN message and waits for the peer's | the peer accepts this side's AS number, router ID and hold time |
| **OpenConfirm** | both OPENs were accepted; BGP waits for the first KEEPALIVE | the same |
| **Established** | the session is up and exchanges routes | policy that lets routes in and out |

The name *Active* confuses many people: it doesn't mean "working". A session that flips between Connect and Active can't build a TCP connection.

`show bgp summary` shows the state in the `State/PfxRcd` column. When the session is Established, the column shows the number of prefixes received instead of the word.

## Where a session gets stuck

![The BGP state machine: Idle, Connect/Active, OpenSent/OpenConfirm and Established, each with the layer to check and the typical cause in this lab](../../diagrams/bgp-troubleshooting.png)

| Stuck in | Layer | Typical cause in this lab | Where you saw it |
|---|---|---|---|
| Idle | routing to the peer | FRR has no route to the neighbor (`Waiting for NHT`), `maximum-prefix` was exceeded (`Idle (PfxCt)`), `neighbor ... shutdown` | part 3; exercise 1 below |
| Connect / Active | transport | TCP 179 dropped by iptables or a security list, the tunnel is down | part 2; exercise 2 below |
| OpenSent / OpenConfirm | BGP parameters | a wrong `remote-as`, which the peer answers with a NOTIFICATION | exercise 3 below |
| Established, but no routes | policy | no route-map (`(Policy)`), a route-map or prefix-list that matches nothing | part 3; exercise 4 below |
| Established, routes in BGP, traffic fails | routing outside BGP | the DRG or a VCN route table has no route | parts 4, 6; exercise 5 below |

## The method: five questions

Ask these in order, on both routers. Stop at the first question whose answer is "no".

1. **Is the session Established?**

   ```
   show bgp summary
   ```

2. **If not, why did it go down last time?** The `Last reset` line names the reason, for example `Waiting for NHT`, `Notification sent (Cease/BFD Down)`, or a NOTIFICATION with its error code. On a session that never came up, the logs and `debug bgp neighbor-events` show the attempts.

   ```
   show bgp neighbors 10.0.1.11
   ```

3. **Are routes received and sent?** Compare the `PfxRcd` and `PfxSnt` columns with what you expect. `(Policy)` means a missing route-map.

   ```
   show bgp ipv4 unicast neighbors 10.0.1.11 routes              # accepted from the neighbor
   show bgp ipv4 unicast neighbors 10.0.1.11 advertised-routes   # sent to the neighbor
   ```

4. **Is the route installed in the kernel?** BGP can accept a route and still not use it, for example when its next hop is unreachable.

   ```
   show ip route bgp
   ip route get 10.255.0.1
   ```

5. **Does the rest of the path know the route?** Outside the VMs, OCI routes with its own tables: the DRG route tables and the VCN route tables. They don't learn from router-1's BGP ([part 6](06-drg-routing-no-route-server.md)). Check them in the console, and use `traceroute` and the flow logs to see where packets stop.

Two tools help at every step:

- **The logs.** With `bgp log-neighbor-changes` on, bgpd logs every session change with its reason. [FRR logs in Grafana Cloud](09-frr-logs-grafana-cloud.md) (optional) puts the logs of both VMs in one place.
- **The wire.** `sudo tcpdump -ni any tcp port 179` shows whether TCP packets leave and arrive ([part 3](03-bgp-sessions-and-policy.md), exercise 4).

## Exercises

Each exercise breaks the session between the cpe and router-1 in one layer. Do the break as written, then find the cause with the five questions *before* you read the solution. Run FRR commands with `sudo vtysh`. The sample outputs below were captured from a live run on FRR 8.4.4.

Turn on `bgp log-neighbor-changes` on both VMs first — it makes every exercise easier (and if you set up Grafana Cloud in [FRR logs in Grafana Cloud](09-frr-logs-grafana-cloud.md), those messages appear there too):

```bash
sudo vtysh -c "conf t" -c "router bgp 65010" -c "bgp log-neighbor-changes"    # on the cpe
sudo vtysh -c "conf t" -c "router bgp 65020" -c "bgp log-neighbor-changes"    # on router-1
```

### Exercise 1: Idle

On router-1:

```
conf t
no ip nht resolve-via-default
end
clear bgp 172.16.0.10
```

Find out why the session doesn't come back.

**Solution.** `show bgp neighbors 172.16.0.10` has `Last reset ..., Waiting for NHT` on router-1, and `show ip nht` lists `172.16.0.10` as `unresolved`:

```text
172.16.0.10
 unresolved
 Client list: bgp(fd 28)
```

Before it opens a TCP connection or installs routes, bgpd asks zebra whether a route to the neighbor exists (next-hop tracking, NHT). router-1 reaches 172.16.0.10 only through its default route, and by default NHT doesn't count the default route. Even if the cpe initiates an inbound TCP connection so the session briefly comes up, router-1 accepts `0` routes (`PfxRcd = 0`) because the next hop is unresolved.

Clean up: `ip nht resolve-via-default` under `conf t` on router-1. The session comes back by itself.

### Exercise 2: Connect and Active

On router-1, drop BGP's TCP packets from the cpe, and reset the session:

```bash
sudo iptables -I INPUT 1 -s 172.16.0.10 -p tcp --dport 179 -j DROP
sudo iptables -I INPUT 1 -s 172.16.0.10 -p tcp --sport 179 -j DROP
sudo vtysh -c "clear bgp 172.16.0.10"
```

Find out where the session stops and which packets are missing.

**Solution.** Both sides cycle between `Connect` and `Active`. On router-1, `ss -tn state syn-sent` shows a connection to `172.16.0.10:179` that never completes:

```text
Recv-Q Send-Q Local Address:Port  Peer Address:Port
0      1          10.0.1.11:40055  172.16.0.10:179
```

`sudo tcpdump -ni any tcp port 179` on the cpe shows SYNs from router-1 and the cpe's SYN-ACKs, but the handshake never finishes, because router-1 drops the answers. In a real network, the same symptom comes from a firewall, a security list or NSG, an ACL, or a tunnel that is down. In this lab, part 2's iptables rule on 169.254.0.0/16 caused it for the DRG sessions.

Clean up, on router-1:

```bash
sudo iptables -D INPUT -s 172.16.0.10 -p tcp --dport 179 -j DROP
sudo iptables -D INPUT -s 172.16.0.10 -p tcp --sport 179 -j DROP
```

The session comes back after FRR's connect-retry timer, within about 2 minutes. `clear bgp 172.16.0.10` makes it faster.

### Exercise 3: OpenSent

On router-1, set a wrong AS number for the cpe:

```
conf t
router bgp 65020
 neighbor 172.16.0.10 remote-as 65011
end
```

Find out why the session doesn't come up, using the logs from both VMs.

**Solution.** TCP works now, so the session gets to `OpenSent`. The cpe's OPEN message says AS 65010, and router-1 expects 65011. router-1 answers with a NOTIFICATION, *OPEN Message Error / Bad Peer AS*, and closes the connection. Both sides then retry, so the state flips between `Active`, `Connect`, `OpenSent` and `Idle`. `show bgp neighbors 172.16.0.10` shows `Notification sent (OPEN Message Error/Bad Peer AS/Hard Reset)` on its `Last reset` line, and the logs record both sides:

```text
Dec 08 20:48:46 router-1 bgpd[2457]: [HZN6M-XRM1G] %NOTIFICATION: sent to neighbor 172.16.0.10 2/2 (OPEN Message Error/Bad Peer AS)
Dec 08 20:48:46 cpe bgpd[6204]: [HZN6M-XRM1G] %NOTIFICATION: received from neighbor 10.0.1.11 2/2 (OPEN Message Error/Bad Peer AS)
```

The same class of error covers a hold time the peer refuses, or a router ID that clashes.

Clean up: `neighbor 172.16.0.10 remote-as 65010` under `router bgp 65020`. Then check with `show running-config` that the neighbor's other lines (`ebgp-multihop`, `update-source`, the route-maps) are still there.

### Exercise 4: Established, but no routes

On router-1, add a deny line in front of the prefix-list that lets the loopback out:

```
conf t
ip prefix-list LOOPBACK seq 1 deny 10.255.0.1/32
end
clear bgp 172.16.0.10 soft out
```

The session stays up. Find out why the cpe has lost the route to 10.255.0.1/32.

**Solution.** On the cpe, `show bgp summary` shows 0 in `State/PfxRcd` for 10.0.1.11, and `show ip route 10.255.0.1` finds nothing. The session is fine, so the problem is policy, on the sending side. On router-1:

```
show bgp ipv4 unicast neighbors 172.16.0.10 advertised-routes   # empty
show route-map TO-CPE                                            # the route-map the neighbor uses out
show ip prefix-list LOOPBACK                                     # seq 1 deny comes before seq 5 permit
```

```text
BGP: ip prefix-list LOOPBACK: 2 entries
   seq 1 deny 10.255.0.1/32
   seq 5 permit 10.255.0.1/32
```

A prefix-list is checked from the lowest sequence number up, and the first match wins. Line 1 denies the loopback, so the route-map `TO-CPE` doesn't match it, and a route-map ends with an implicit deny. Compare with `(Policy)` from part 3, exercise 2: there the route-map was missing, here it exists but lets nothing through.

Clean up: `no ip prefix-list LOOPBACK seq 1 deny 10.255.0.1/32`, then `clear bgp 172.16.0.10 soft out`.

### Exercise 5: The route is there, the traffic isn't

No break this time. On the cpe, BGP says router-1's loopback is reachable, but the ping fails:

```bash
sudo vtysh -c "show ip route 10.255.0.1"    # via 10.0.1.11
ping -c 3 10.255.0.1                        # no replies
```

Use question 5 of the method to find where the packets stop. Hints: `traceroute -n 10.255.0.1`, the DRG route tables in the console, and the flow logs on the `nva` subnet.

**Solution.** BGP did its job: the route is on the cpe. The packet leaves through a tunnel and reaches the DRG. The DRG has no route to 10.255.0.0/24, because only the cpe's sessions with the DRG change OCI's routing, and router-1's loopback isn't announced there. [Part 4](04-bgp-path-selection.md), exercise 4, explains why, and [part 6](06-drg-routing-no-route-server.md) makes the loopback reachable.

## Azure and AWS equivalents

| This lab | Azure | AWS |
|---|---|---|
| `show bgp summary` on the cpe | the on-prem device's own BGP view; the VPN gateway's *BGP peers* page in the portal | the customer gateway's own BGP view; the tunnel's status and BGP route count in the console |
| `Last reset` and NOTIFICATIONs | the on-prem device's logs | the on-prem device's logs |
| Routes in BGP, but not in the cloud's route tables | effective routes on the NIC | the route tables and route propagation |

The method is the same in every cloud: first the session state, then the routes BGP exchanged, then the routes the cloud's network actually uses. Only the commands differ.

## Links

* [A Border Gateway Protocol 4 (BGP-4)](https://datatracker.ietf.org/doc/html/rfc4271#section-8): RFC 4271, the BGP finite state machine and its states
* [BGP — FRR latest documentation](https://docs.frrouting.org/en/latest/bgp.html): `bgp ebgp-requires-policy` and the `(Policy)` marker, `show bgp summary`, `show bgp neighbors`
* [BFD — FRR latest documentation](https://docs.frrouting.org/en/latest/bfd.html): `Cease/BFD Down` and faster detection ([part 10](10-bfd-fast-failover.md))
