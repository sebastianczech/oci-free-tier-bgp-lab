# Calico on kind: BGP from the pods to Oracle, over Tailscale

*Part 14 of 14 in the OCI Always Free BGP lab series. Previous: [Tailscale in Kubernetes without the operator](13-tailscale-k8s-without-operator.md). Back to the start: [A free hybrid-networking lab on Oracle Cloud](01-free-oci-hybrid-lab.md).*

**Level:** 🔴 Advanced

In parts [12](12-tailscale-k8s-operator.md) and [13](13-tailscale-k8s-without-operator.md), the kind cluster used kindnet, kind's built-in CNI. kindnet gives each node a /24 of the pod network and adds a static route to the other node's /24. That's enough for two nodes, but nothing in it is dynamic. This article replaces it with [Calico](https://docs.tigera.io/calico/latest/about/), which routes pods with BGP. The nodes become BGP speakers, like the cpe and router-1 in parts 3 and 4. They peer with each other, and with an FRR container that plays a top-of-rack router. That router then joins the tailnet and peers with the cpe, so the pod routes travel by BGP all the way to Oracle's DRG: router-1 reaches a pod by its own address, with no NAT on the way. Last, a Calico policy decides who may reach the web pods.

## What gets built

![Calico on kind: the nodes run an iBGP mesh in AS 64512 and peer over eBGP with an FRR top-of-rack router in AS 65100, which peers with the cpe over the tailnet; the cpe peers with the DRG, and router-1 reaches a web pod via the DRG, the cpe, the router and the worker without NAT](../../diagrams/calico-bgp.png)

The same `k8s/` module, with one variable: `cni = "calico"`. Terraform then creates the cluster without kindnet (`disable_default_cni`), and installs Calico 3.33 from Tigera's Helm charts in two steps. The CRDs go in with `helm template … | kubectl apply --server-side`, run from Terraform, so you need `helm` and `kubectl` on your machine. They can't be a Helm release: Helm stores every release in a Kubernetes Secret, which is limited to 1 MiB, and the rendered CRDs are about 3.5 MB. Then the Tigera operator chart, which installs Calico from the `installation` values in `main.tf`:

- **IP pool 10.244.0.0/16**, the same pod range as before. Calico's own kind guide uses 192.168.0.0/16, which would overlap the lab's on-prem LAN 192.168.100.0/24.
- **No encapsulation.** Both nodes sit on kind's Docker network, so pod traffic between them is plain routed IP, and the routes come from BGP.
- **The Calico API server**, so `kubectl` can manage Calico's own resources (`BGPPeer`, `GlobalNetworkPolicy`).

The manifests for this article are in `k8s/manifests/calico/`, and the router's config in `k8s/frr/`.

## Prerequisites

- Everything from part 12's Prerequisites: Docker, `kubectl`, `kind`, the Tailscale tags and the operator's OAuth client in `k8s/terraform.tfvars`. Also `helm`.
- For exercises 3, 5 and 6: the OCI lab with part 8 applied, so the cpe is in the tailnet with its routes approved.
- For exercise 5: a reusable, ephemeral Tailscale auth key for the router, like part 13's (you can reuse the cpe's).

Exercises 1, 2 and 4 only need the cluster.

Check that no device in the tailnet still advertises the cluster's ranges, 10.244.0.0/16 or 10.96.0.0/16. A leftover `bgp-lab-subnet-router` from part 13 or `bgp-lab-k8s-routes` from part 12 does, even offline, until it's removed:

```bash
tailscale status --json | jq -r '.Peer[] | select(.PrimaryRoutes != null) | "\(.HostName) \(.Online) \(.PrimaryRoutes)"'
```

If one shows up, remove it on *Machines* first. Part 12's egress proxy accepts subnet routes, so it would send its own cluster traffic, including its calls to the API server at 10.96.0.1, to that dead device. The proxy then fails its health checks and restarts, and never becomes ready.

## Set up

Changing the CNI replaces the cluster, so tear part 12 down first ([its Tear down](12-tailscale-k8s-operator.md#tear-down), including removing the operator's device on *Machines*). Then, in `k8s/terraform.tfvars`:

```hcl
cni = "calico"
```

```bash
cd k8s
terraform apply                                # replaces kind_cluster.lab, installs Calico, then the operator
kubectl get tigerastatus                       # calico, apiserver and ippools: AVAILABLE True
kubectl get nodes                              # Ready once calico-node runs on both
```

Watch the nodes while it runs: they're `NotReady` until Calico is up. A node without a CNI can't run pods.

## Exercises

### Exercise 1: Calico replaces kindnet

Calico hands out pod addresses in blocks, /26 by default, and each node claims the blocks it needs:

```bash
kubectl get blockaffinities.crd.projectcalico.org          # one 10.244.x.y/26 per node so far
docker exec bgp-lab-worker ip route
```

On the worker:

```
blackhole 10.244.a.b/26 proto bird
10.244.a.c dev cali1234abcd scope link
10.244.d.e/26 via 172.18.0.3 dev eth0 proto bird
```

`proto bird` means BIRD, Calico's BGP daemon, installed the route. The worker learned the control-plane's block over BGP. The blackhole route covers its own block, so an address in it that no pod uses is dropped instead of leaving the node. Every pod gets a /32 on its own `cali…` interface. With kindnet, the same table had one static /24 per node.

**Azure link:** AKS with Azure CNI Overlay also gives each node its own pod range, programmed by Azure, not by BGP.
**AWS link:** the Amazon VPC CNI gives pods VPC addresses, so the VPC route table needs no pod routes.

### Exercise 2: BGP between the nodes

By default, Calico builds a full mesh of iBGP sessions: every node peers with every other node, in AS 64512. Look at it from inside `calico-node`:

```bash
for p in $(kubectl -n calico-system get pods -l k8s-app=calico-node -o name); do
  kubectl -n calico-system exec $p -c calico-node -- birdcl -s /var/run/calico/bird.ctl show protocols
done
```

Each node lists one `Mesh_172_18_0_x` session, `Established`, to the other node's address. It's the same kind of session as the cpe's in [part 3](03-bgp-sessions-and-policy.md), between two VMs that happen to be containers. Two differences: it's iBGP, both ends in the same AS, and there's no route-map. Calico controls what it advertises: its blocks.

A full mesh needs n×(n−1)/2 sessions: one here, 4,950 at 100 nodes. Large clusters turn the mesh off (`nodeToNodeMeshEnabled: false`) and use route reflectors, or peer every node with its top-of-rack switch, which is exercise 4.

### Exercise 3: Part 12 on Calico

Run part 12's exercises 1 and 2 again:

```bash
kubectl apply -f manifests/operator/web.yaml -f manifests/operator/egress.yaml
kubectl wait svc hub-nlb router-1 --for=condition=TailscaleEgressSvcReady=true --timeout=5m
kubectl exec client -- curl -s -m 5 http://hub-nlb        # the NLB, through the tailnet and the cpe
```

Nothing in the manifests changes, and the results are the same. The Tailscale proxies do their own NAT, so the CNI underneath only has to deliver packets between pods. What changed is the pod addresses: `kubectl get pods -o wide` shows addresses from the nodes' /26 blocks.

### Exercise 4: A top-of-rack router

In a data centre, Calico nodes usually peer with the switch above them, so the rest of the network can reach pods directly. Here an FRR container on kind's Docker network plays that switch, in AS 65100. Its config (`k8s/frr/frr.conf`) accepts eBGP from any address in 172.18.0.0/16 (`bgp listen range`), so it doesn't need to know the node addresses. It only accepts the pod and Service ranges (`FROM-CALICO`), and only sends back hub routes (`TO-CALICO`), which it has none of until exercise 5: explicit policy in both directions, the RFC 8212 pattern from part 3. Its session to the cpe, also in the config, stays down until then.

Check the kind network's range (`docker network inspect kind`). The configs assume 172.18.0.0/16. Run this from `k8s/` (so `$PWD/frr/...` resolves) to start the router and tell Calico about it:

```bash
docker run -d --name bgp-lab-tor --network kind --ip 172.18.0.100 --privileged \
  --sysctl net.ipv4.ip_forward=1 \
  -v "$PWD/frr/daemons:/etc/frr/daemons:ro" -v "$PWD/frr/frr.conf:/etc/frr/frr.conf:ro" \
  quay.io/frrouting/frr:10.7.1
kubectl apply -f manifests/calico/bgp.yaml
```

`bgp.yaml` adds a `BGPPeer` for 172.18.0.100, and sets `serviceClusterIPs`, so Calico also advertises the Service range. On the router:

```bash
docker exec bgp-lab-tor vtysh -c "show bgp summary"       # two dynamic neighbors, *172.18.0.2 and *172.18.0.3
docker exec bgp-lab-tor vtysh -c "show ip route bgp"
```

The router has a /26 per block, via the node that owns it, and 10.96.0.0/16 via both nodes: equal-cost multi-path, like the two tunnels in [part 5](05-ecmp-two-tunnels.md). Every node can handle a ClusterIP, because kube-proxy runs on all of them.

Now reach a web pod from the router, first by pod IP, then by the Service's ClusterIP:

```bash
docker exec bgp-lab-tor wget -qO- -T 5 http://<web pod IP>      # kubectl get pods -o wide
docker exec bgp-lab-tor wget -qO- -T 5 http://<web CLUSTER-IP>  # kubectl get svc web
```

By pod IP, `RemoteAddr` is 172.18.0.100: the packet is routed all the way, with no NAT anywhere. Compare part 12's exercise 3, where the Connector made the pod network reachable from the tailnet, but SNATed every connection. By ClusterIP, `RemoteAddr` is a node address: kube-proxy translates the Service address, and masquerades connections that come from outside the pod network.

### Exercise 5: Calico's routes in Oracle

So far the pod routes stop at the router. Now they go to OCI: the router peers with the cpe over the tailnet, the cpe passes them to the DRG, and router-1 reaches a pod directly. Each hop is BGP over a tunnel, as in part 3: here Tailscale carries the session between the router and the cpe, the way IPSec carries the cpe's sessions to the DRG.

```
pod ← worker ← tor (AS 65100) ← tailnet ← cpe (AS 65010) ← IPSec ← DRG ← router-1
     Calico eBGP          eBGP multihop            eBGP
```

**0. Make room for the new route.** The router will advertise 10.244.0.0/16 to the tailnet. Part 12's egress proxy accepts subnet routes, and a tailnet route to its own pod network would pull its replies into the tailnet, as part 12 warns. A Connector from part 12 would advertise the same range. So remove both, and start a plain `client` pod for the tests below:

```bash
kubectl delete -f manifests/operator/egress.yaml -f manifests/operator/connector.yaml --ignore-not-found
kubectl run client --image=curlimages/curl:8.23.0 --command -- sleep infinity
```

**1. The router joins the tailnet.** A Tailscale container shares the router's network namespace, the sidecar from part 13 in plain Docker:

```bash
read -rs TS_AUTHKEY && export TS_AUTHKEY      # paste tskey-auth-..., then Enter; docker -e only passes exported variables
echo ${#TS_AUTHKEY}                            # the key's length: a real key is well over 50 characters
docker run -d --name bgp-lab-tor-ts --network container:bgp-lab-tor \
  --cap-add NET_ADMIN --cap-add NET_RAW --device /dev/net/tun \
  -e TS_AUTHKEY -e TS_HOSTNAME=bgp-lab-tor -e TS_USERSPACE=false \
  -e TS_DEBUG_FIREWALL_MODE=auto \
  -e TS_ROUTES=172.18.0.100/32,10.244.0.0/16 \
  -e TS_EXTRA_ARGS="--accept-routes --snat-subnet-routes=false" \
  tailscale/tailscale:v1.104.7
unset TS_AUTHKEY
```

If `docker logs bgp-lab-tor-ts` says `To authenticate, visit:`, the key didn't arrive or isn't valid, and the container exits after a minute. Remove it, export a valid key and run it again. Once `bgp-lab-tor` is on *Machines*, approve its two routes. Each end of the BGP session uses its fixed address, 172.16.0.10 and 172.18.0.100, so both have to be in an approved route: Tailscale only carries traffic to and from addresses it knows. `--snat-subnet-routes=false` keeps the client's address, as on the cpe in part 8.

**2. The cpe peers with the router**, by hand as in part 8's exercise 4:

```bash
sudo tailscale set --accept-routes
sudo vtysh -c "conf t" \
  -c "ip route 172.18.0.100/32 tailscale0" \
  -c "ip prefix-list K8S-PODS seq 10 permit 10.244.0.0/16 le 32" \
  -c "ip prefix-list ONPREM seq 30 permit 10.244.0.0/16 le 32" \
  -c "route-map FROM-K8S permit 10" -c "match ip address prefix-list K8S-PODS" -c "exit" \
  -c "route-map TO-K8S permit 10" -c "match ip address prefix-list HUB" -c "exit" \
  -c "router bgp 65010" \
  -c "neighbor 172.18.0.100 remote-as 65100" \
  -c "neighbor 172.18.0.100 ebgp-multihop 5" \
  -c "neighbor 172.18.0.100 update-source 172.16.0.10" \
  -c "address-family ipv4 unicast" \
  -c "neighbor 172.18.0.100 route-map FROM-K8S in" \
  -c "neighbor 172.18.0.100 route-map TO-K8S out"
```

Both FRRs get a static route to the other end via `tailscale0`: Tailscale keeps its routes in its own table (52), which FRR doesn't read, so without it neither side could resolve the other as a BGP next hop. Adding the pod range to `ONPREM` lets the existing `ONPREM-ONLY` route-map pass it on to the DRG.

**3. The hub routes the pod range to the DRG.** VCN route tables don't learn from the DRG. In `network.tf`, add a rule at the end of `oci_core_route_table.nva` and run `terraform apply` in the repo root:

```hcl
  route_rules {
    destination       = "10.244.0.0/16"
    network_entity_id = oci_core_drg.hub.id
  }
```

**Check every hop:**

```bash
docker exec bgp-lab-tor vtysh -c "show bgp summary"                       # 172.16.0.10 Established
sudo vtysh -c "show bgp ipv4 unicast 10.244.0.0/16 longer-prefixes"       # cpe: /26 blocks, AS path 65100 64512
docker exec bgp-lab-worker ip route | grep 10.0                           # 10.0.0.0/24, 10.0.1.0/24 via 172.18.0.100 proto bird
```

In the console, *DRG → DRG route tables → Autogenerated Drg Route Table for VCN attachments → Get all route rules* lists the /26 blocks, learned from both tunnels with the AS path 65010 65100 64512. On router-1:

```bash
curl -s http://<web pod IP>                  # kubectl get pods -o wide
```

`RemoteAddr` is 10.0.1.11: router-1's own address, unchanged across a VCN, a DRG, an IPSec tunnel, the tailnet and a Docker network. The worker sends the reply back the same way, because Calico installed the hub routes the router sent it (Calico programs every route it learns from a peer whose destination isn't in one of its IP pools), and conntrack only applies `natOutgoing` masquerading to new outbound connections from pods, not to replies to an inbound connection.

Now try the other direction: `kubectl exec client -- curl -s -m 5 http://10.0.1.11` times out. Why? (Hint: `natOutgoing` in `main.tf`, and which addresses the router advertises to the tailnet.) Answer: Calico masquerades traffic from a pod to any address outside its IP pools, so the packet leaves the worker from 172.18.0.2 or .3. Tailscale only carries sources inside an approved route, and the router advertises 172.18.0.100/32 only. A Calico IP pool for 10.0.0.0/16 with `disabled: true` would exempt the hub from the NAT, and the hub's security list would then need 10.244.0.0/16.

Clean up comes in the Tear down below, so the routes stay for exercise 6.

### Exercise 6: Only the tailnet may reach web

`manifests/calico/policy.yaml` is a Calico `GlobalNetworkPolicy`: it applies to every pod labelled `app: web`, in any namespace, and allows TCP 80 only from pods in the `tailscale` namespace, where the operator runs its proxies. Once a policy selects a pod for ingress, Calico denies everything the policy doesn't allow.

```bash
kubectl apply -f manifests/calico/policy.yaml
kubectl exec client -- curl -s -m 5 http://web                  # times out: client is in default
docker exec bgp-lab-tor wget -qO- -T 5 http://<web pod IP>      # times out: the router isn't a pod
```

From router-1, `curl -s -m 5 http://<web pod IP>` now times out too: a source in OCI is no more welcome than one on the Docker network.

From the cpe, `curl -s http://$(tailscale ip -4 bgp-lab-web)` still works: the ingress proxy sends the connection from its own pod address, in the `tailscale` namespace. So the tailnet is now the only way in, and the tailnet's own access rules decide who's on it.

Kubernetes' own `NetworkPolicy` could express this rule too, per namespace. A `GlobalNetworkPolicy` is cluster-wide, and Calico adds what the Kubernetes API lacks: explicit `Deny` and `Log` actions, ordering between policies, and policies for the nodes themselves (host endpoints).

Clean up: `kubectl delete -f manifests/calico/policy.yaml`.

## Tear down

1. Undo exercise 5 on the OCI side. On the cpe, stop accepting routes. On your machine, check `git diff network.tf` first — if you kept changes from earlier parts (like `drg_ingress` from part 6), remove only the blocks added in exercise 5 instead of running `git checkout -- network.tf`. Then revert the hub and reset the cpe's FRR, which drops the hand-made session and prefix-list entry, as in part 8 (if `tailscale_auth_key` is set, Terraform also re-runs `cpe_tailscale[0]` because it depends on `cpe_config`):

   ```bash
   sudo tailscale set --accept-routes=false                       # on the cpe
   git diff network.tf                                            # in the repo root
   git checkout -- network.tf                                     # if only exercise 5 touched it
   terraform apply -replace='terraform_data.cpe_config'
   ```

2. Remove the router, its Tailscale sidecar, the standalone `client` pod and Calico's BGP settings. The sidecar's device is ephemeral and leaves the tailnet within the hour:

   ```bash
   kubectl delete pod client --ignore-not-found
   kubectl delete -f manifests/calico/ --ignore-not-found
   docker rm -f bgp-lab-tor-ts bgp-lab-tor
   ```

3. Follow part 12's [Tear down](12-tailscale-k8s-operator.md#tear-down): delete the Tailscale objects, `terraform destroy`, and remove the operator's device on *Machines*.

4. To go back to kindnet for parts 12 and 13, remove `cni = "calico"` from `terraform.tfvars` before the next `apply`.

## Azure and AWS equivalents

| This lab (kind + Calico) | Azure | AWS |
|---|---|---|
| Calico routes pods with BGP | Azure CNI (Overlay or VNet): Azure programs pod routes | Amazon VPC CNI: pods get VPC addresses |
| eBGP to a top-of-rack router | No customer BGP into the VNet fabric; Route Server for NVAs | No customer BGP into the VPC; VPC Route Server for appliances |
| Pod routes to the DRG over BGP | AKS with Azure CNI: pod IPs are VNet IPs, which the VPN gateway already advertises | EKS with the VPC CNI: pod IPs are VPC IPs, which the VPN already routes |
| `GlobalNetworkPolicy` | Network policies with Calico or Cilium on AKS | Network policies with the VPC CNI on EKS |

## Links

* [Installing on Kind | Calico Documentation](https://docs.tigera.io/calico/latest/getting-started/kubernetes/kind): Tigera's guide this article adapts (with a different pod range)
* [Installing with Helm | Calico Documentation](https://docs.tigera.io/calico/latest/getting-started/kubernetes/helm): the CRDs chart and the `tigera-operator` chart used in `k8s/main.tf`
* [Configure BGP peering | Calico Documentation](https://docs.tigera.io/calico/latest/networking/configuring/bgp): the default full mesh, AS 64512, global peers
* [BGP peer | Calico Documentation](https://docs.tigera.io/calico/latest/reference/resources/bgppeer): the `BGPPeer` resource from exercise 4
* [Advertise Kubernetes service IP addresses | Calico Documentation](https://docs.tigera.io/calico/latest/networking/configuring/advertise-service-ips): `serviceClusterIPs`
* [Global network policy | Calico Documentation](https://docs.tigera.io/calico/latest/reference/resources/globalnetworkpolicy): the resource from exercise 6
* [BGP — FRR latest documentation](https://docs.frrouting.org/en/latest/bgp.html): `bgp listen range`, peer groups and `maximum-paths` on the top-of-rack router
* [kind – Configuration](https://kind.sigs.k8s.io/docs/user/configuration/): `disableDefaultCNI` and `podSubnet`
* [Secure Pod Traffic with Network Policies in Azure Kubernetes Service (AKS)](https://learn.microsoft.com/en-us/azure/aks/use-network-policies): network policy engines on AKS
* [Limit Pod traffic with Kubernetes network policies](https://docs.aws.amazon.com/eks/latest/userguide/cni-network-policy.html): network policies with the VPC CNI on EKS
