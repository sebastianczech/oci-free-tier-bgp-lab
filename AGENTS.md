# CLAUDE.md

This file guides Claude Code when it works in this repository.

## Purpose

This is a personal learning lab: a Terraform root module that builds a BGP and hybrid-networking lab on Oracle Cloud, using only **Always Free** resources. The README's Azure and AWS mapping tables give the equivalents in those clouds.

`k8s/` is a second, separate root module (own state) for articles 9, 10 and 11 (manifests in `k8s/manifests/operator/`, `manual/` and `calico/`, FRR config in `k8s/frr/`): a local kind cluster with a control-plane and a worker node, kindnet or Calico as the CNI (`cni` variable; Calico's pool stays 10.244.0.0/16, because its default 192.168.0.0/16 overlaps the on-prem LAN), plus the Tailscale operator via Helm. It creates no OCI resources. It uses `tehcyx/kind`, because `unicell/kind` has no darwin_arm64 build. The same rule applies: no `plan/apply/destroy` there either. Read-only `kubectl` against the lab's kind cluster (context `kind-bgp-lab`) is allowed: `get`, `describe`, `logs`, and `exec` for inspection commands only. Nothing that changes the cluster (`apply`, `delete`, `patch`, `edit`, `scale`, `rollout`, restarting pods) and nothing that changes `~/.kube/config`.

## Rules

- **Never run `terraform plan/apply/destroy` or any `oci` CLI command.** They act on the user's tenancy, so only the user runs them. Offline checks are fine: `terraform init -backend=false`, `validate` and `fmt`. To test templates, render them with `templatefile()` in a scratch folder.
- **Stay within the Always Free limits** (see the README table). Before adding a resource, check that it is Always Free or no-charge, with a link to the source. Don't add a second LB, NLB or VCN, or a NAT gateway. The lab uses only the 2 E2.1.Micro VMs (cpe, router-1) on purpose: Ampere A1 often fails with "Out of host capacity", so don't reintroduce A1 VMs without the user asking. Don't let boot volumes exceed 200 GB in total.
- The VMs have fixed private IPs (`local.ip` in `main.tf`), so the BGP and route configs can be written before the VMs exist. If you change an IP, change it everywhere.
- The CPE's IPSec/BGP config can't go into cloud-init (the tunnel IPs only exist after the CPE VM exists). `terraform_data.cpe_config` in `vpn.tf` pushes it over SSH.
- Oracle's Ubuntu images ship iptables REJECT rules. Every cloud-init removes the INPUT/FORWARD ones, and the security lists do the filtering. The OUTPUT → `InstanceServices` chain also rejects TCP/UDP to 169.254.0.0/16 (it guards the metadata service), which blocks BGP to the 169.254.x.x tunnel peers; `local.cpe_setup` in `vpn.tf` allows output on `vti+` only. The Minimal image has no `ping`, so install `iputils-ping` where it's needed.
- Links use this format: `* [Exact page title](url): what it is useful for`, verified before adding.
- Exercises live in the article series in `docs/articles/` (one article per layer; BGP exercises split between `03-bgp-sessions-and-policy.md` and `04-bgp-path-selection.md`), not in the README. The README links to the articles.
- Diagrams use Excalidraw, not Mermaid or ASCII, with the official OCI icons. `tools/diagrams/icons.mjs` extracts the icons from Oracle's draw.io toolkit into `tools/diagrams/.cache/` (downloaded on first build, never committed). Logos the toolkit lacks come from the vendor's own site, listed in `EXTERNAL` in `icons.mjs` (the Tailscale mark from `tailscale.com/favicon.svg`, shown as a "tailnet" badge in the Tailscale diagrams). `tools/diagrams/build.py` holds the layouts and writes `diagrams/<name>.excalidraw.svg` plus a `<name>.png` that the README and articles embed (`cd tools/diagrams && npm install && npm run build`). Keep diagram text short: labels and a few words, with explanations in the article text. Every article has at least one diagram. Flow colours: green inbound, purple outbound, amber east-west, pink on-prem, dashed grey BGP. Check the PNG visually after each change. Regenerating overwrites hand edits.
- Commit messages must be single-line and follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) (`https://www.conventionalcommits.org/en/v1.0.0/`), with no body and no co-author trailers.
