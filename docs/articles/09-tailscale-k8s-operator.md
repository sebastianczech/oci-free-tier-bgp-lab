# Tailscale on Kubernetes with the operator: a kind cluster joins the hybrid lab

*Part 9 of 11 in the OCI Always Free BGP lab series. Previous: [Remote access with a Tailscale subnet router](08-tailscale-subnet-router.md). Next: [Tailscale in Kubernetes without the operator](10-tailscale-k8s-without-operator.md).*

**Level:** 🟡 Intermediate

[Part 8](08-tailscale-subnet-router.md) put the cpe in a tailnet, so your laptop could reach the hub like an on-prem user. This article adds a Kubernetes cluster to the same tailnet, connected with the Tailscale Kubernetes operator. It runs on your machine with [kind](https://kind.sigs.k8s.io/) (Kubernetes in Docker): one control-plane node and one worker, both Docker containers. The Tailscale Kubernetes operator connects it to the tailnet in three directions: a Service in the cluster becomes reachable from the cpe, pods reach the private NLB in OCI through the cpe's subnet routes, and the cluster's pod network becomes a subnet of its own.

It costs nothing: the cluster runs locally, the OCI side is the lab you already have, and Tailscale's free Personal plan covers the four extra devices.

## What gets built

The cluster has its own Terraform root module in `k8s/`, with its own state, so you can create and destroy it without touching OCI:

- `kind_cluster.lab`: the cluster `bgp-lab`, with a `control-plane` and a `worker` node. The pod network is 10.244.0.0/16 and the Service network 10.96.0.0/16, so neither overlaps the lab's 10.0.0.0/16, 172.16.0.0/16 or 192.168.100.0/24.
- `helm_release.tailscale_operator`: the Tailscale operator, from Tailscale's Helm chart, in the `tailscale` namespace. It joins the tailnet as `bgp-lab-k8s-operator`. It is only installed when the OAuth client variables are set.

The Kubernetes objects for the exercises are plain manifests in `k8s/manifests/operator/`, applied with `kubectl` as you go.

A note on the provider: `unicell/kind` stopped at version 0.0.2-u2 in 2020, ships kind 0.8 and has no build for Apple Silicon, so `terraform init` fails on an M-series Mac. The module uses `tehcyx/kind`, the maintained upstream that unicell forked. The `kind_cluster` resource is the same, except that `kind_config` is a block instead of a YAML string.

## How the operator works

![Tailscale on Kubernetes: the client pod reaches the NLB through the egress proxy, WireGuard to the cpe, SNAT to 172.16.0.10 and the IPSec tunnels; the cpe reaches the web pods through the bgp-lab-web proxy](../../diagrams/tailscale-k8s-operator.png)

The operator doesn't route anything itself. It watches the cluster for objects that ask for Tailscale, and for each one it creates a *proxy*: a pod that runs `tailscaled` and joins the tailnet as its own device, tagged `tag:k8s`. In this article:

| Kubernetes object | Proxy | Direction |
|---|---|---|
| Service `web` with `loadBalancerClass: tailscale` | `bgp-lab-web` | tailnet → cluster |
| Services `hub-nlb` and `router-1` (ExternalName, `tailscale.com/tailnet-ip`) | the `egress` ProxyGroup | cluster → tailnet |
| Connector `pods` | `bgp-lab-k8s-routes` | tailnet → pod and Service networks |

Each proxy is a NAT box. The ingress proxy forwards its tailnet address to the Service's ClusterIP. The egress proxy gives the ExternalName Service a ClusterIP and forwards it to the target's tailnet address. The Connector is the same kind of subnet router as the cpe, inside the cluster.

## Prerequisites

- Docker (Docker Desktop, OrbStack or colima), `kubectl`, Terraform ≥ 1.5 and the `kind` CLI. Terraform doesn't need the CLI, because the provider has kind built in, but you use it to look at the cluster and to clean up without Terraform:

  ```bash
  brew install kind kubectl          # macOS; on Linux, see the kind Quick Start
  kind version
  docker info > /dev/null && echo "Docker is running"
  ```
- The Tailscale account from part 8, and the OCI lab with part 8 applied: `tailscale_auth_key` set in the root module's `terraform.tfvars`, and the cpe's routes approved. Check on the cpe with `tailscale status`. If it says `tailscale: command not found`, the key is unset or the cpe was rebuilt since: set the key and run `terraform apply` in the repo root. Without the cpe, exercise 1 still works from your laptop, but exercises 2 and 3 don't.
- Tags in the tailnet policy file (*Access controls*). The operator owns `tag:k8s` and gives it to its proxies:

  ```json
  "tagOwners": {
    "tag:k8s-operator": [],
    "tag:k8s": ["tag:k8s-operator"]
  }
  ```

  Merge it into your existing `tagOwners` if you have one. The default policy lets every device reach every other device and every approved route. If you've replaced it, `tag:k8s` needs access to 10.0.0.0/16 and the cpe needs access to `tag:k8s`.
- An OAuth client: *Settings → Trust credentials*, with write access to *General/Services*, *Devices/Core* and *Keys/Auth Keys*, each with `tag:k8s-operator`. The operator uses it to create auth keys for its proxies.

## Set up

```bash
cd k8s
cp terraform.tfvars.example terraform.tfvars   # tailscale_oauth_client_id and _secret
terraform init
terraform apply                                # ~2 min: the cluster, then the operator
kubectl config use-context kind-bgp-lab
kubectl get nodes -o wide                      # bgp-lab-control-plane and bgp-lab-worker, Ready
kubectl -n tailscale get pods                  # the operator, Running
```

`bgp-lab-k8s-operator` shows up on the admin console's *Machines* page, tagged `tag:k8s-operator`. kind keeps the control-plane taint when a cluster has workers, so the lab's pods all run on `bgp-lab-worker`.

Terraform created the cluster, but it's an ordinary kind cluster, so the kind CLI sees it too. Each node is a Docker container:

```bash
kind get clusters                              # bgp-lab
kind get nodes --name bgp-lab                  # bgp-lab-control-plane, bgp-lab-worker
docker ps --filter label=io.x-k8s.kind.cluster=bgp-lab   # the same two, as containers
docker exec bgp-lab-worker ip route            # the control-plane's pod /24 via its 172.18.0.x address
kind export kubeconfig --name bgp-lab          # restores the kind-bgp-lab context if you lose it
```

## Exercises

### Exercise 1: A Service in the tailnet

Deploy the web app, two `traefik/whoami` pods that answer with the client address they see, and its Service:

```bash
kubectl apply -f manifests/operator/web.yaml
kubectl get svc web                  # EXTERNAL-IP: a 100.x.y.z address and bgp-lab-web.<tailnet>.ts.net
kubectl -n tailscale get pods        # a new ts-web-... proxy pod
```

From the cpe, which is in the same tailnet:

```bash
tailscale status | grep bgp-lab-web
curl -s http://$(tailscale ip -4 bgp-lab-web)
```

From your laptop, MagicDNS resolves the short name: `curl -s http://bgp-lab-web`.

The response's `RemoteAddr` is the proxy pod's address, not the cpe's 100.x.y.z. The proxy rewrites both ends: the destination to the ClusterIP, and the source to its own pod address. [Part 10](10-tailscale-k8s-without-operator.md) shows the rules that do it. Like the public LB in [part 7](07-load-balancers-hybrid.md), the app never sees the real client. Run the `curl` a few times: `Hostname` alternates between the two pods, because the ClusterIP balances behind the proxy.

The Service gets no public address. Without Tailscale, the cpe couldn't reach a cluster on your laptop at all: there's no inbound path to Docker on a home network.

**Azure link:** an internal Load Balancer Service on AKS gets a private VNet IP, which on-prem reaches over the VPN gateway.
**AWS link:** an internal Network Load Balancer, created by the AWS Load Balancer Controller, does the same in an EKS VPC.

### Exercise 2: Pods reach the hub

Now the other way: a pod in kind calls the NLB at 10.0.1.100. That address isn't a tailnet device. It's behind the cpe's subnet route, so the egress proxy has to accept subnet routes, which proxies don't do by default. `manifests/operator/egress.yaml` has a ProxyClass with `acceptRoutes: true`, an egress ProxyGroup that uses it, one ExternalName Service per target IP (the operator only supports single IPs) and a `client` pod with curl.

```bash
kubectl apply -f manifests/operator/egress.yaml
kubectl wait svc hub-nlb router-1 --for=condition=TailscaleEgressSvcReady=true --timeout=5m
kubectl exec client -- curl -s http://hub-nlb       # the NLB, through the tailnet and the VPN
kubectl exec client -- curl -s http://router-1      # router-1 directly
```

If they time out, check whether the egress proxy has a route to the hub:

```bash
kubectl -n tailscale exec egress-0 -c tailscale -- ip route show table 52 | grep 10.0.0.0
```

No output means no device in the tailnet offers 10.0.0.0/16: the cpe's routes aren't approved. That's the normal state after the cpe is rebuilt, because it rejoins as a new device. Approve them on *Machines* as in part 8, and the route appears within seconds.

While the `curl`s run, capture on router-1 and on the cpe:

```bash
sudo tcpdump -ni ens3 tcp port 80                   # router-1
sudo tcpdump -ni any tcp port 80                    # cpe
```

Follow the source address of the second `curl`, one hop at a time:

1. The client pod sends from its 10.244.x.y address to the `router-1` ClusterIP.
2. The egress proxy translates both: the destination becomes 10.0.1.11, the source its own tailnet address. It sends the packet over WireGuard to the cpe, because the cpe's approved route 10.0.0.0/16 covers 10.0.1.11.
3. The cpe receives it on `tailscale0` from 100.x.y.z. The SNAT rule from part 8 turns it into 172.16.0.10 on `vti1` or `vti2`.
4. router-1 sees 172.16.0.10. For `hub-nlb`, router-1 sees 10.0.1.100 instead, because the NLB translates once more.

That's four addresses for one client, and the pod's own address never leaves the cluster.

Now take `acceptRoutes` away: `kubectl patch proxyclass accept-routes --type merge -p '{"spec":{"tailscale":{"acceptRoutes":false}}}'`, wait for the `egress-0` pod in `tailscale` to restart, and run `kubectl exec client -- curl -s -m 5 http://router-1` again. It times out, and the cpe's capture stays empty: the proxy has no route to 10.0.1.11 and the packet never enters the tailnet. Set it back to `true`.

Clean up: `kubectl delete -f manifests/operator/egress.yaml`. Do it before exercise 3: the egress proxy accepts every subnet route, and a tailnet route to the cluster's own pod network would compete with the pod network for the replies to the client pod.

### Exercise 3: The cluster as a subnet router

Pod and Service addresses only exist inside the cluster. On a Mac they aren't even reachable from the host, because the kind nodes sit in Docker's VM. A Connector makes the cluster a subnet router for both ranges:

```bash
kubectl apply -f manifests/operator/connector.yaml
kubectl get connector pods                          # SUBNETROUTES 10.244.0.0/16,10.96.0.0/16
kubectl get pods -o wide -l app=web                 # note a pod IP
kubectl get svc web                                 # note the CLUSTER-IP
```

On *Machines*, select `bgp-lab-k8s-routes` and approve its two routes, as you did for the cpe in part 8. Your Mac picks them up by itself: `curl http://<pod IP>` from the laptop now works. The cpe, a Linux device, has to opt in:

```bash
sudo tailscale set --accept-routes
curl -s http://<pod IP>
curl -s http://<CLUSTER-IP>
```

`RemoteAddr` is now the Connector pod's address. Tailscale's subnet routers SNAT by default, the same behaviour part 8 turned off on the cpe.

Questions:

1. router-1 can't reach the pod IP. Why not, and what would it take? (Hint: part 8's exercise 4, with 10.244.0.0/16 instead of 100.64.0.0/10.)
2. What happens if `pod_subnet` is set to 10.0.0.0/16?

Answers: (1) The hub has no route to 10.244.0.0/16. The cpe would have to advertise it to the DRG over BGP, and the `nva` route table and the security list would need it too. (2) The Connector's route would overlap the cpe's 10.0.0.0/16 route, and a device that accepts both can only send each address one way. Overlapping ranges are why `variables.tf` keeps both CIDRs away from the lab's.

Clean up: `sudo tailscale set --accept-routes=false` on the cpe, then `kubectl delete -f manifests/operator/connector.yaml`.

## Tear down

1. Delete the Tailscale objects first, so the operator can remove their devices (`bgp-lab-web`, `egress-0`, `bgp-lab-k8s-routes`) from the tailnet. Destroying the cluster first leaves them on *Machines*.

   ```bash
   kubectl delete -f manifests/operator/ --ignore-not-found
   ```

2. Destroy the cluster, and check that it's gone:

   ```bash
   terraform destroy
   kind get clusters                # bgp-lab is no longer listed
   ```

   If you've lost the Terraform state, `kind delete cluster --name bgp-lab` removes the cluster without it.

3. Delete the operator's device by hand. It always stays behind: nothing logs it out, and as a tagged device its key never expires. On *Machines*, open the `…` menu of `bgp-lab-k8s-operator` (now offline) and choose *Remove*. If you skip this, the next `apply` can't reuse the name, and the new operator joins as `bgp-lab-k8s-operator-1`.

## Azure and AWS equivalents

| This lab (kind + Tailscale) | Azure | AWS |
|---|---|---|
| kind cluster on your machine | AKS | EKS |
| Service with `loadBalancerClass: tailscale` | Internal Load Balancer Service, reached over the VPN gateway | Internal NLB from the AWS Load Balancer Controller |
| Egress proxy to 10.0.1.100 | Pods use the VNet's routes to on-prem | Pods use the VPC's routes to on-prem |
| Connector advertising the pod network | Azure CNI: pods get VNet IPs, no subnet router needed | Amazon VPC CNI: pods get VPC IPs |

In the clouds, the cluster is part of the network, so on-prem reaches it through the same VPN as everything else. Here the cluster is outside every network the lab has, and Tailscale is what connects it.

## Links

* [kind](https://kind.sigs.k8s.io/): the kind project, Kubernetes nodes as Docker containers
* [kind – Quick Start](https://kind.sigs.k8s.io/docs/user/quick-start/): installing kind and creating clusters
* [kind – Configuration](https://kind.sigs.k8s.io/docs/user/configuration/): nodes, roles, `podSubnet` and `serviceSubnet`
* [GitHub - tehcyx/terraform-provider-kind: Terraform Provider for kind (Kubernetes IN Docker)](https://github.com/tehcyx/terraform-provider-kind): the `kind_cluster` resource used in `k8s/main.tf`
* [Terraform Registry](https://registry.terraform.io/providers/tehcyx/kind/latest/docs/resources/cluster): `kind_cluster` reference for `tehcyx/kind`, the provider this module uses
* [Terraform Registry](https://registry.terraform.io/providers/unicell/kind/latest/docs/resources/cluster): `kind_cluster` reference for `unicell/kind`, the 2020 fork with no Apple Silicon build
* [Tailscale on Kubernetes](https://tailscale.com/docs/kubernetes): the ways to run Tailscale in a cluster
* [Install the Tailscale Kubernetes Operator](https://tailscale.com/docs/kubernetes-operator/install-operator): tags, OAuth client scopes and the Helm chart
* [OAuth clients](https://tailscale.com/kb/1215/oauth-clients): what the operator uses to create auth keys
* [Expose cluster workloads to your tailnet with Ingress](https://tailscale.com/docs/kubernetes-operator/ingress): `loadBalancerClass: tailscale` and the `tailscale.com/expose` annotation
* [Access tailnet resources from your cluster with Egress](https://tailscale.com/docs/kubernetes-operator/egress): ExternalName Services and egress ProxyGroups
* [Access an IP address behind a subnet router](https://tailscale.com/docs/kubernetes-operator/egress/access-ip-behind-subnet-router): the `acceptRoutes` ProxyClass from exercise 2
* [Deploy exit nodes and subnet routers on Kubernetes](https://tailscale.com/docs/kubernetes-operator/connector/deploy-subnet-router): the Connector from exercise 3
* [Create an Internal Load Balancer in Azure Kubernetes Service (AKS)](https://learn.microsoft.com/en-us/azure/aks/internal-lb): a private Service IP in the VNet
* [Configure Azure CNI Networking in Azure Kubernetes Service (AKS)](https://learn.microsoft.com/en-us/azure/aks/configure-azure-cni): pods with VNet IPs
* [Route TCP and UDP traffic with Network Load Balancers](https://docs.aws.amazon.com/eks/latest/userguide/network-load-balancing.html): internal NLBs for EKS Services
* [Assign IPs to Pods with the Amazon VPC CNI](https://docs.aws.amazon.com/eks/latest/userguide/managing-vpc-cni.html): pods with VPC IPs
