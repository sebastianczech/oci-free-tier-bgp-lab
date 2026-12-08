# Tailscale in Kubernetes without the operator: sidecar, userspace, proxy, subnet router

*Part 13 of 14 in the OCI Always Free BGP lab series. Previous: [Tailscale on Kubernetes with the operator](12-tailscale-k8s-operator.md). Next: [Calico on kind](14-calico-bgp-kind.md).*

**Level:** 🔴 Advanced

In [part 12](12-tailscale-k8s-operator.md) the Tailscale operator did the work: you wrote a Service or a Connector, and it created the proxy pods, their auth keys and their state. [Tailscale on Kubernetes](https://tailscale.com/docs/kubernetes) also describes four ways to do it without the operator, with plain pods running the `tailscale/tailscale` image. This article builds all four on the same kind cluster and compares them with the operator's versions. Each one answers the question "who is the tailnet device?" differently, and that decides what the app sees as the client address.

## What gets built

![Four pods in the manual namespace, each reached from the cpe over WireGuard: a sidecar with tailscale0, a userspace sidecar, a proxy that DNATs to the web pods, and a subnet router that routes to any pod](../../diagrams/tailscale-k8s-manual.png)

Nothing new in Terraform. The manifests are in `k8s/manifests/manual/`, adapted from Tailscale's examples in their repository (`docs/k8s`):

| File | What it is |
|---|---|
| `00-base.yaml` | Namespace `manual`, a ServiceAccount, and a Role that lets the pods keep their state in Secrets |
| `sidecar.yaml` | Pod `sidecar`: `whoami` and a Tailscale container in kernel mode |
| `userspace.yaml` | Pod `userspace`: the same, in userspace mode, without privileges |
| `proxy.yaml` | Pod `proxy` forwarding to the `web` Service (two `whoami` pods) |
| `subnet-router.yaml` | Pod `subnet-router` advertising the pod and Service networks |

All four Tailscale containers run the same program, `containerboot`, which the operator's proxies run too. Environment variables decide what it does: `TS_USERSPACE`, `TS_DEST_IP`, `TS_ROUTES` and `TS_EXTRA_ARGS`. `TS_KUBE_SECRET` names the Secret where it stores its state, so a restarted pod comes back as the same device.

## Prerequisites

- The kind cluster from part 12 (`cd k8s && terraform apply`). The operator isn't needed: without the OAuth variables, Terraform only creates the cluster.
- The cpe in the tailnet with its routes approved, as in part 8.
- An auth key. Without the operator, nothing creates keys for you. Use a **reusable** and **ephemeral** key, like the cpe's in part 8 (you can reuse that one). Reusable, because four pods log in with it. Ephemeral, so the devices leave the tailnet by themselves after the pods are gone.

Create the namespace and store the key in a Secret, without leaving it in your shell history:

```bash
cd k8s
kubectl apply -f manifests/manual/00-base.yaml
read -rs TS_AUTHKEY                          # paste tskey-auth-..., then Enter
kubectl -n manual create secret generic tailscale-auth --from-literal=TS_AUTHKEY="$TS_AUTHKEY"
unset TS_AUTHKEY
```

The containerboot socket is at `/tmp/tailscaled.sock`, not where the `tailscale` CLI looks by default, so the commands below pass `--socket`. An alias helps:

```bash
ts() { kubectl -n manual exec "$1" -c tailscale -- tailscale --socket=/tmp/tailscaled.sock "${@:2}"; }
```

## Exercises

### Exercise 1: The sidecar

The pod itself joins the tailnet. Its two containers share one network namespace, so `tailscale0` and its 100.x address belong to `whoami` too.

```bash
kubectl apply -f manifests/manual/sidecar.yaml
ts sidecar status                            # bgp-lab-sidecar and the rest of your tailnet
kubectl -n manual exec sidecar -c tailscale -- ip addr show tailscale0
```

From the cpe:

```bash
curl -s http://$(tailscale ip -4 bgp-lab-sidecar)
```

`RemoteAddr` is the cpe's own 100.x.y.z address. In part 12, the operator's proxy replaced it with its own address. Here nothing translates the packet: it arrives on the pod's own `tailscale0`.

The other direction works the same way. The sidecar runs with `--accept-routes`, so the pod uses the cpe's subnet routes, with no egress proxy:

```bash
kubectl -n manual exec sidecar -c tailscale -- wget -qO- -T 5 http://10.0.1.100
```

The price is in the pod spec: the Tailscale container is `privileged`, so it can create `tailscale0` and change the pod's routes and firewall. Also, one pod is one device, with its own state Secret. A Deployment with three replicas can't share one, which is the problem the operator solves with its StatefulSets.

### Exercise 2: The userspace sidecar

```bash
kubectl apply -f manifests/manual/userspace.yaml
kubectl -n manual exec userspace -c tailscale -- ip addr     # no tailscale0
```

The Tailscale container runs as user 1000 with no privileges. Without the kernel's help, tailscaled runs WireGuard and a TCP/IP stack itself. From the cpe:

```bash
curl -s http://$(tailscale ip -4 bgp-lab-userspace)
```

It works, but `RemoteAddr` is a loopback address: tailscaled accepts the connection in its own stack and opens a new one to `whoami` on localhost. Outbound is the bigger change. The pod has no route to the tailnet, so `whoami` can only get there through the HTTP proxy that `TS_OUTBOUND_HTTP_PROXY_LISTEN` starts:

```bash
kubectl -n manual exec userspace -c tailscale -- wget -qO- -T 5 http://10.0.1.100        # times out
kubectl -n manual exec userspace -c tailscale -- \
  env http_proxy=http://127.0.0.1:1055 wget -qO- -T 5 http://10.0.1.100                  # works
```

The app has to know about the proxy. That's fine for an HTTP client that reads `http_proxy`. It's not an option for a database driver or anything else that ignores proxy settings.

### Exercise 3: The proxy pod

```bash
kubectl apply -f manifests/manual/proxy.yaml
kubectl -n manual get svc web                # CLUSTER-IP 10.96.0.80
```

`proxy` is a device of its own, `bgp-lab-proxy`, and `TS_DEST_IP=10.96.0.80` makes it send everything that reaches its tailnet IP to the `web` Service. The Service has a fixed ClusterIP, because the proxy needs the address before it starts. It's in the first 256 addresses of the Service range. Kubernetes keeps those for addresses chosen by hand, like CoreDNS's 10.96.0.10, and only assigns them automatically once the rest of the range is full. So no other Service takes it first. From the cpe, run this a few times:

```bash
curl -s http://$(tailscale ip -4 bgp-lab-proxy)
```

`Hostname` alternates between the two `web` pods, and `RemoteAddr` is the proxy pod's own address (`kubectl -n manual get pod proxy -o wide`). On the proxy:

```bash
kubectl -n manual logs proxy -c tailscale | grep -m1 "nftables mode"     # the firewall mode containerboot picked
kubectl -n manual debug proxy -i --image=nicolaka/netshoot:v0.17 --profile=netadmin -- \
  nft list ruleset | grep -B3 -A3 10.96.0.80
```

On a kind node, containerboot picks nftables and writes the rules itself, with no `nft` binary in the image. The image's `iptables` is the legacy build and shows an empty `nat` table, and `iptables-nft` refuses the table as incompatible. `kubectl debug` adds a temporary container from a debugging image to the pod, in the pod's network namespace, so its `nft` sees the proxy's rules. The container stays in the pod's spec until the pod is deleted.

Look for two rules:

```
chain PREROUTING { ... ip daddr 100.85.225.41 dnat to 10.96.0.80 }
chain ts-postrouting { meta mark & 0x00ff0000 == 0x00040000 counter packets 1 bytes 60 masquerade }
```

The DNAT sends whatever reaches the proxy's tailnet address (100.85.225.41 here) to the Service. The masquerade replaces the source: `ts-forward` marks every packet that came in on `tailscale0`, and `ts-postrouting` rewrites the marked ones to the pod's own address on the way out. That's Tailscale's subnet router SNAT (`--snat-subnet-routes`, on by default), the same one part 8 turned off on the cpe. Its counter stays low because NAT only sees the first packet of each connection. The operator's ingress proxy in part 12's exercise 1 does the same thing. The `sysctler` init container is here because a proxy forwards packets, and forwarding is off in a new pod's network namespace. The kubelet doesn't allow pods to set `net.ipv4.ip_forward` by default, so a privileged init container sets it.

### Exercise 4: The subnet router pod

First delete the two sidecars. They accept subnet routes, and a tailnet route to the cluster's own pod network would pull their in-cluster traffic into `tailscale0`, the same risk as part 12's egress proxy:

```bash
kubectl delete -f manifests/manual/sidecar.yaml -f manifests/manual/userspace.yaml
```

Don't run `tailscale logout` in them first. It deletes the device, but containerboot sees the logout and registers again with `TS_AUTHKEY`, the container restarts, and the reusable key brings the pod back as a new device. Deleting the pod is enough: the devices are ephemeral and leave the tailnet by themselves 30 to 60 minutes later.

Then start the subnet router:

```bash
kubectl apply -f manifests/manual/subnet-router.yaml
ts subnet-router debug prefs | grep -A3 AdvertiseRoutes
```

Approve `bgp-lab-subnet-router`'s two routes on *Machines*. If part 12's Connector still runs, both devices now offer the same routes. Tailscale makes one of them the primary router and keeps the other as a standby, and `tailscale status --json` on the laptop shows which one has them under `PrimaryRoutes`. Delete the Connector (`kubectl delete -f manifests/operator/connector.yaml --ignore-not-found`) and the standby takes over.

From the cpe, with routes accepted (`sudo tailscale set --accept-routes`):

```bash
curl -s http://<a web pod IP>                # kubectl -n manual get pods -o wide
curl -s http://10.96.0.80                  # the Service, by ClusterIP
```

`RemoteAddr` is the subnet router pod's address, because Tailscale SNATs subnet traffic by default. Compare it with exercise 3: the proxy gives the tailnet one address for one Service, while the subnet router gives it the whole cluster network, and every client has to accept routes.

Clean up: `sudo tailscale set --accept-routes=false` on the cpe.

## Operator or by hand

| | By hand (this article) | Operator (part 12) |
|---|---|---|
| Auth keys | One key you create, in a Secret | Created per proxy from the OAuth client |
| State and RBAC | A Secret per pod, a Role you write | Created by the operator |
| Many replicas | One pod per device | StatefulSets, ProxyGroups |
| Expose a Service | Proxy pod with `TS_DEST_IP` | `loadBalancerClass: tailscale` |
| Reach the tailnet | Sidecar with `--accept-routes` | Egress Service + ProxyGroup |
| Client address the app sees | The real one, with a kernel sidecar | Never the real one |
| Devices after teardown | Gone after 30–60 min (ephemeral key) | Proxies removed; the operator stays |

The sidecar is the only option that keeps the client's tailnet address all the way to the app, which matters if the app uses Tailscale identities. For everything else, the operator does the same work with less YAML.

## Tear down

1. Delete the namespace. That also deletes the auth key Secret and the four state Secrets. Don't log the pods out first: see exercise 4.

   ```bash
   kubectl delete namespace manual
   ```

2. Wait 30 to 60 minutes, then check on *Machines*: `bgp-lab-sidecar`, `bgp-lab-userspace`, `bgp-lab-proxy` and `bgp-lab-subnet-router` are gone, because the key is ephemeral. Unlike the operator in part 12, nothing stays behind for good. To remove them sooner, choose *Remove* in each one's `…` menu. Do that at least for `bgp-lab-subnet-router` if you go on to part 14 within the hour: until it's gone, the tailnet still routes 10.244.0.0/16 and 10.96.0.0/16 to it, offline or not, and part 12's egress proxy would follow those routes.

3. To remove the cluster too, follow part 12's Tear down. Without the operator installed, only its step 2 applies (`terraform destroy`).

## Azure and AWS equivalents

| This lab | Azure | AWS |
|---|---|---|
| Sidecar: the pod as a network endpoint | Azure CNI: the pod has its own VNet IP | Amazon VPC CNI: the pod has its own VPC IP |
| Proxy pod for one Service | Internal Load Balancer Service | Internal NLB for the Service |
| Subnet router pod | Not needed: pod IPs are routable in the VNet | Not needed: pod IPs are routable in the VPC |

## Links

* [Tailscale on Kubernetes](https://tailscale.com/docs/kubernetes): the four approaches this article builds
* [tailscale/docs/k8s at main · tailscale/tailscale · GitHub](https://github.com/tailscale/tailscale/tree/main/docs/k8s): the example manifests and RBAC the lab's are based on
* [Connect Kubernetes pods to your tailnet using a sidecar](https://tailscale.com/docs/solutions/connect-kubernetes-pods-to-tailnet-using-sidecar): the sidecar pattern for production
* [Userspace networking mode (for containers)](https://tailscale.com/kb/1112/userspace-networking): no tailscale0, and the SOCKS5 and HTTP proxies for outbound traffic
* [Docker](https://tailscale.com/kb/1282/docker): the `TS_*` environment variables of the `tailscale/tailscale` image
* [Subnet routers](https://tailscale.com/kb/1019/subnets): advertising routes, approval and SNAT
* [Ephemeral nodes](https://tailscale.com/kb/1111/ephemeral-nodes): why the pods leave the tailnet by themselves
* [Sidecar Containers | Kubernetes](https://kubernetes.io/docs/concepts/workloads/pods/sidecar-containers/): containers that share a pod's network namespace
* [Using sysctls in a Kubernetes Cluster | Kubernetes](https://kubernetes.io/docs/tasks/administer-cluster/sysctl-cluster/): why `net.ipv4.ip_forward` needs the privileged init container
* [Configure Azure CNI Networking in Azure Kubernetes Service (AKS)](https://learn.microsoft.com/en-us/azure/aks/configure-azure-cni): pods with VNet IPs
* [Assign IPs to Pods with the Amazon VPC CNI](https://docs.aws.amazon.com/eks/latest/userguide/managing-vpc-cni.html): pods with VPC IPs
