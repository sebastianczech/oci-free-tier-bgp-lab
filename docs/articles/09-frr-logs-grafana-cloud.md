# FRR logs in one place: Grafana Alloy and Grafana Cloud

*Part 9 of 14 in the OCI Always Free BGP lab series. Previous: [Remote access with a Tailscale subnet router](08-tailscale-subnet-router.md). Next: [Fast failure detection with BFD](10-bfd-fast-failover.md).*

**Level:** 🟡 Intermediate

Until now every exercise has read FRR's state with `vtysh` and its logs with `journalctl`, one VM at a time. A BGP problem usually involves two routers, though: the cpe sees its session to router-1 drop, router-1 sees the same from the other side, and Libreswan on the cpe says why. This article puts the logs of both VMs in one place, with a web UI to search them: [Grafana Alloy](https://grafana.com/docs/alloy/latest/) on each VM reads the systemd journal and sends it to Grafana Cloud Logs (Loki). The free Grafana Cloud plan is enough, and the lab adds no OCI resources.

If you already work with Grafana and Loki, skip to [How it works](#how-it-works).

## The building blocks

### Logs and the journal

A log is a list of short text messages that a program writes while it runs: one line per event, with a time. When bgpd opens a session, loses a peer or rejects a message, it writes a line about it. `vtysh` shows the *current* state (`show bgp summary`). The log shows *what happened before*, and in which order, which is what you need when a session dropped an hour ago.

On Ubuntu, programs that run as systemd services send their logs to **journald**, the systemd journal. It stores every line with fields such as the time, the host, the service (*unit*) and the priority (`info`, `warning`, `error`, `debug`). `journalctl` reads it:

```bash
sudo journalctl -u frr --since "10 min ago"    # FRR's lines from the last 10 minutes
```

Each line has this shape: `<time> <host> <program>[<process ID>]: <message>`, for example `bgpd[812]: ...`. The problem: the journal lives on each VM. To follow one failure across the cpe and router-1, you open two SSH sessions and match the times by hand.

### Central logging

Central logging solves this. A small program on every machine, the **agent**, reads the local logs and sends a copy to one **log store**. You then search all machines from one place, with a filter such as "only bgpd, only warnings, both VMs, the last hour". Azure (Log Analytics), AWS (CloudWatch Logs) and OCI (Logging) all have such a service; the [table at the end](#azure-and-aws) maps them.

This lab uses three products from Grafana Labs for the three roles:

| Role | Product | What it does here |
|---|---|---|
| Agent | **Grafana Alloy** | runs on each VM, reads the journal, sends FRR's and Libreswan's lines |
| Log store | **Loki** | stores the lines and answers queries |
| Web UI | **Grafana** | the web page where you write queries and look at the results |

**Grafana Cloud** is Grafana Labs' hosted service: Grafana and Loki run there, so you install neither. You get your own *stack* (your Grafana web address plus your Loki), and its free plan is enough for this lab.

### Loki, labels and LogQL

Loki doesn't index the text of each line. It indexes only a few **labels**: short key-value pairs attached to every line, such as `host="cpe"` or `daemon="bgpd"`. All lines with the same labels form one **stream**. A query first picks the streams by their labels, which is fast, and then searches the text inside them.

The query language is **LogQL**. A query starts with a label selector in braces, and filters follow:

```logql
{host="cpe", daemon="bgpd"} |= "Down"
```

This reads: the lines of bgpd on the cpe that contain the text `Down`. `|=` means "contains", `!=` "doesn't contain", `|~` "matches a regular expression". LogQL can also count lines over time and draw a graph (exercise 4).

Keep the number of label values small. A label such as `host` with two values is fine. A label with a new value on every line, such as a session ID, would create one stream per line and make Loki slow.

### Alloy

Alloy is configured in its own language, in `/etc/alloy/config.alloy`. The config is a set of **components**, each one a block with a type and a name. One component's output is another one's input, so the blocks form a pipeline:

```text
journal → loki.source.journal → (loki.relabel rules) → loki.write → Grafana Cloud
```

- `loki.source.journal` reads new journal entries. Each entry arrives with all its journal fields as hidden labels, named `__journal_<field>`.
- `loki.relabel` holds the rules: which entries to keep, and which hidden fields become real labels.
- `loki.write` sends the entries to Loki's push address, with your user ID and token.
- `local.file` reads the token from a file, so it isn't written in the config.

The lab's config is in `templates/alloy.alloy.tftpl`. [How it works](#how-it-works) explains each step.

### Access to Grafana Cloud

Alloy needs three things to send logs to your stack:

- **The push URL**: the address of your Loki, ending in `/loki/api/v1/push`.
- **The user ID**: a number that identifies your Loki. It is not your login name.
- **A token**: a long secret string, which works as the password. You create it in an **access policy**, which says what the token may do. Here it needs only `logs:write`: it can send logs, but not read them or change anything. If the token leaks, someone can send logs to your stack, but not read your data.

## How it works

![FRR logs in one place: Grafana Alloy on the cpe and on router-1 sends the journal over HTTPS, through each VM's internet gateway, to Grafana Cloud Logs; the BGP sessions keep running over the IPSec tunnels](../../diagrams/frr-logs.png)

1. **FRR logs to the journal.** Both FRR configs have `log syslog informational`. The daemons (`bgpd`, `zebra`, `staticd`, `watchfrr`) run inside `frr.service`, so journald files their messages under that unit. On the cpe, Libreswan's `pluto` logs the same way, under `ipsec.service`.
2. **Alloy reads the journal.** `loki.source.journal` reads new entries, and a `loki.relabel` rule keeps only `frr.service` (and `ipsec.service` on the cpe). Everything else in the journal stays on the VM.
3. **Alloy sends the entries to Loki.** `loki.write` pushes them over HTTPS to your Grafana Cloud stack. It authenticates with your Loki user ID and an access policy token.
4. **You search them in Grafana.** *Explore* with the Loki data source shows the entries of both VMs in one timeline, filtered by labels.

Each entry gets these labels:

| Label | Values | From |
|---|---|---|
| `job` | `bgp-lab` | fixed |
| `host` | `cpe`, `router-1` | fixed per VM |
| `unit` | `frr.service`, `ipsec.service` | the journal's `_SYSTEMD_UNIT` |
| `daemon` | `bgpd`, `zebra`, `watchfrr`, `pluto`, … | the journal's `SYSLOG_IDENTIFIER` |
| `level` | `info`, `warning`, `debug`, … | the journal's `PRIORITY` |

The relabel rules in `templates/alloy.alloy.tftpl` do this. The first rule drops every entry whose unit isn't in the list. The other rules copy hidden journal fields into the labels above:

```alloy
rule {
  source_labels = ["__journal__systemd_unit"]
  regex         = "(frr|ipsec)\\.service"
  action        = "keep"
}
rule {
  source_labels = ["__journal_syslog_identifier"]
  target_label  = "daemon"
}
```

## Why HTTPS through the internet gateway

The logs don't use the tunnels. Both VMs have a public IP, and their subnets route 0.0.0.0/0 to an internet gateway, so Alloy reaches Grafana Cloud directly. That matters most when something breaks: when the VPN or BGP goes down, the cpe loses its routes to the hub, and anything sent through the tunnels would get lost. The messages that explain the failure still arrive, because they take another path.

A syslog relay on one of the VMs would not have this property: the cpe reaches router-1 only through the tunnels.

## Prerequisites

- A Grafana Cloud account with a stack. The free plan includes 50 GB of logs per month with 14 days of retention ([Grafana pricing](https://grafana.com/pricing/)). This lab sends a few MB a day, unless you leave FRR's debug logs on.
- The lab deployed, as in [part 1](01-free-oci-hybrid-lab.md).

## Set up

1. Find the Loki endpoint. In the Grafana Cloud portal, select your stack, then *Details* on the Loki card. Note the URL (it ends in `/loki/api/v1/push`; add that path if the page shows only the host) and the numeric user ID.
2. Create a token. In the portal, open *Security → Access Policies* and create a policy with the `logs:write` scope for your stack. In the policy, select *Add token* and copy the token. Grafana shows it only once.
3. Put both in `terraform.tfvars`:

   ```hcl
   grafana_cloud_logs = {
     url  = "https://logs-prod-<n>.grafana.net/loki/api/v1/push"
     user = "<numeric user ID>"
   }
   grafana_cloud_token = "glc_..."
   ```

4. Run `terraform apply`. The plan should only add `terraform_data.alloy["cpe"]` and `terraform_data.alloy["router-1"]`. For each VM, Terraform connects over SSH and:
   - adds Grafana's apt repository and installs the `alloy` package
   - adds the `alloy` user to the `adm` and `systemd-journal` groups, without which it reads nothing from the journal
   - copies the token to `/etc/alloy/grafana-cloud.token` and the config to `/etc/alloy/config.alloy` (from `templates/alloy.alloy.tftpl`), and restarts Alloy

Check on a VM that Alloy runs and sends without errors:

```bash
systemctl status alloy --no-pager
sudo journalctl -u alloy --since "5 min ago" --no-pager    # no "error sending batch" lines
```

Then, in Grafana, open *Explore*, select the Loki data source (`grafanacloud-<stack>-logs`), switch to *Code* and run:

```logql
{job="bgp-lab"}
```

You should see the FRR start-up messages from both VMs, and pluto's messages from the cpe. Alloy reads the journal of the last 7 hours on its first start, so the messages from the deploy are there too.

## Exercises

Run FRR commands with `sudo vtysh` (or `sudo vtysh -c "<command>"`). Each exercise ends with a cleanup step, so you can do them in any order. The sample log lines below were captured from a live run on Ubuntu 24.04 (FRR 8.4.4, Libreswan 4.14, Grafana Alloy).

### Exercise 1: Log the session changes

Take down the session between the cpe and router-1, and look for it in Grafana:

```bash
sudo vtysh -c "clear bgp 10.0.1.11"     # on the cpe
```

```logql
{job="bgp-lab", daemon="bgpd"}
```

There is little or nothing about the session. Both configs start with `frr defaults traditional`, and that profile turns `bgp log-neighbor-changes` off. Only the `datacenter` profile turns it on ([Basic Commands](https://docs.frrouting.org/en/latest/basic.html)). Turn it on, on both VMs:

```bash
sudo vtysh -c "conf t" -c "router bgp 65010" -c "bgp log-neighbor-changes"    # on the cpe
sudo vtysh -c "conf t" -c "router bgp 65020" -c "bgp log-neighbor-changes"    # on router-1
```

Run the `clear` again and filter for the message bgpd writes:

```logql
{job="bgp-lab"} |= "ADJCHANGE"
```

Each VM logs `%ADJCHANGE: neighbor ... in vrf default Down`, followed by the reason, and then `... Up` when the session is back. The two hosts appear in one list, so you can see which side closed the session first:

```text
Dec 08 20:44:58 cpe bgpd[6204]: [PXVXG-TFNNT] %ADJCHANGE: neighbor 10.0.1.11(router-1) in vrf default Down User reset
Dec 08 20:44:58 router-1 bgpd[2457]: [PXVXG-TFNNT] %ADJCHANGE: neighbor 172.16.0.10(cpe) in vrf default Down BGP Notification received
Dec 08 20:45:00 cpe bgpd[6204]: [N9HHH-F8H1M] %ADJCHANGE: neighbor 10.0.1.11(router-1) in vrf default Up
Dec 08 20:45:00 router-1 bgpd[2457]: [N9HHH-F8H1M] %ADJCHANGE: neighbor 172.16.0.10(cpe) in vrf default Up
```

Keep `log-neighbor-changes` on for the other exercises. Clean up: `no bgp log-neighbor-changes` under each `router bgp`. A restart of FRR also drops it, because the change is not saved to `frr.conf`.

### Exercise 2: One failure, three daemons, two VMs

Take tunnel 1 down on the cpe and follow what happens:

```bash
sudo ipsec auto --down oci-tunnel-1
```

```logql
{job="bgp-lab"} |~ "ADJCHANGE|oci-tunnel-1"
```

Questions to answer from the logs alone:

- How long after pluto's messages does bgpd log the DRG neighbor 169.254.21.1 as `Down`? Why the delay? ([Part 5](05-ecmp-two-tunnels.md) explains the 90-second negotiated hold timer.)
- Does the session between the cpe and router-1 go down? Why not?

Then take tunnel 2 down as well: `sudo ipsec auto --down oci-tunnel-2`. Now the cpe has no route to the hub. Within about 3 minutes, both VMs log their session to each other as `Down`. The messages still arrive in Grafana, because Alloy doesn't use the tunnels.

Clean up: `sudo ipsec auto --up oci-tunnel-1` and `sudo ipsec auto --up oci-tunnel-2`, then wait for `ADJCHANGE ... Up` from both VMs.

### Exercise 3: Debug logs, briefly

`debug bgp` commands make bgpd log much more, at the `debug` level. `log syslog informational` drops those messages, so lower the level first. On router-1:

```bash
sudo vtysh -c "conf t" -c "log syslog debugging"
sudo vtysh -c "debug bgp updates" -c "debug bgp neighbor-events"
sudo vtysh -c "clear bgp 172.16.0.10 soft"
```

```logql
{host="router-1", level="debug"}
```

You see the UPDATE messages router-1 receives from the cpe and sends back, including prefixes filtered out by its route-map:

```text
Dec 08 20:45:04 router-1 bgpd[2457]: [T5AAP-5GA85] 172.16.0.10(cpe) rcvd UPDATE w/ attr: nexthop 172.16.0.10, origin i, metric 0, path 65010
Dec 08 20:45:04 router-1 bgpd[2457]: [VERY4-P6JC8] 172.16.0.10(Unknown) [Update:SEND] 172.16.0.0/24 is filtered by route-map 'TO-CPE'
Dec 08 20:45:04 router-1 bgpd[2457]: [HVRWP-5R9NQ] u12:s12 send UPDATE 10.255.0.1/32 IPv4 unicast
```

Warning: `debug bgp keepalives` and debugs on the cpe's DRG sessions add a line every few seconds for each session, which counts against your log volume. Turn debugging off when you are done.

Clean up: `sudo vtysh -c "no debug bgp updates" -c "no debug bgp neighbor-events"` and `sudo vtysh -c "conf t" -c "log syslog informational"`.

For a quick look without Grafana, `sudo vtysh` then `terminal monitor` prints the log messages of all daemons straight into the vtysh session ([VTY shell](https://docs.frrouting.org/en/latest/vtysh.html)).

### Exercise 4: Count the flaps

Loki can turn log lines into numbers. Write a query that shows, per VM, how many times a BGP session went down in the last hour. Show it as a graph in Explore, repeat exercise 2, and watch the graph change.

Hints:

- Metric queries wrap a log query in a range function ([Metric queries](https://grafana.com/docs/loki/latest/query/metric_queries/)).
- Group by the `host` label.

### Solution

Try it yourself first. One working answer:

```logql
sum by (host) (count_over_time({job="bgp-lab", daemon="bgpd"} |= "ADJCHANGE" |= "Down" [1h]))
```

The same query can drive a Grafana alert, for example when a VM logs more than 3 `Down` messages in 15 minutes.

## Turn the logs off

Removing `grafana_cloud_logs` from `terraform.tfvars` and running `apply` only removes `terraform_data.alloy` from the state. Nothing runs on the VMs, so Alloy keeps sending. Rebuilding the VMs (or `terraform destroy`) removes it. To stop it on a running VM:

```bash
sudo systemctl disable --now alloy
sudo rm -f /etc/alloy/grafana-cloud.token
```

Then delete the token (or the whole access policy) in the Grafana Cloud portal, so the copies in `terraform.tfvars` and in the Terraform state stop working.

## Azure and AWS

| This lab | Azure | AWS | OCI native |
|---|---|---|---|
| Grafana Alloy on the VM | Azure Monitor Agent | CloudWatch agent | Unified Monitoring Agent |
| Journal of `frr` and `ipsec` | Syslog data source in a data collection rule | Log files or journal in the agent config | Custom log in an agent configuration |
| Grafana Cloud Logs (Loki) | Log Analytics workspace | CloudWatch Logs | OCI Logging |
| LogQL in Explore | KQL | CloudWatch Logs Insights | Logging Search |

The lab uses Grafana Cloud instead of OCI Logging on purpose: the Unified Monitoring Agent runs fluentd, which is heavy for a 1 GB E2.1.Micro VM, and Grafana's UI is better for searching logs. OCI Logging is Always Free up to 10 GB a month, and the lab already uses it for the flow logs in [part 7](07-load-balancers-hybrid.md).

## Links

* [Install Grafana Alloy on Linux | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/set-up/install/linux/): the apt repository and package `logging.tf` installs
* [Configure Grafana Alloy on Linux | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/configure/linux/): `/etc/alloy/config.alloy` and `/etc/default/alloy`
* [loki.source.journal | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.source.journal/): reading the journal, the `__journal_*` labels, the `adm` and `systemd-journal` groups
* [loki.relabel | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.relabel/): the `keep` rule and the label rules
* [loki.write | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/reference/components/loki/loki.write/): the endpoint and `basic_auth`
* [local.file | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/reference/components/local/local.file/): reading the token from a file as a secret
* [Estimate Grafana Alloy resource usage | Grafana Alloy documentation](https://grafana.com/docs/alloy/latest/introduction/estimate-resource-usage/): memory and CPU per MiB/s of logs
* [Create access policies and tokens | Grafana Cloud documentation](https://grafana.com/docs/grafana-cloud/platform/security-and-account-management/security-and-access/authentication-and-permissions/access-policies/create-access-policies/): the `logs:write` scope and the token
* [Your Grafana Cloud Stack | Grafana Cloud documentation](https://grafana.com/docs/grafana-cloud/security-and-account-management/cloud-stacks/): where *Details* shows the Loki URL and user ID
* [Query Loki | Grafana Loki documentation](https://grafana.com/docs/loki/latest/query/): LogQL stream selectors and line filters
* [Metric queries | Grafana Loki documentation](https://grafana.com/docs/loki/latest/query/metric_queries/): `count_over_time` and aggregations
* [Logs in Explore | Grafana documentation](https://grafana.com/docs/grafana/latest/explore/logs-integration/): searching and live-tailing logs in Explore
* [Basic Commands — FRR latest documentation](https://docs.frrouting.org/en/latest/basic.html): `log syslog`, and what the `datacenter` profile changes, including `bgp log-neighbor-changes`
* [VTY shell — FRR latest documentation](https://docs.frrouting.org/en/latest/vtysh.html): `terminal monitor`
* [Azure Monitor Agent Overview](https://learn.microsoft.com/en-us/azure/azure-monitor/agents/azure-monitor-agent-overview): the Azure agent and data collection rules
* [Collect Syslog Events with Azure Monitor Agent](https://learn.microsoft.com/en-us/azure/azure-monitor/agents/data-collection-syslog): the Azure equivalent of this setup
* [Collect metrics, logs, and traces using the CloudWatch agent](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/Install-CloudWatch-Agent.html): the AWS agent
* [Analyzing log data with CloudWatch Logs Insights](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/AnalyzingLogData.html): the AWS equivalent of Explore
* [Agent Management Overview](https://docs.oracle.com/en-us/iaas/Content/Logging/Concepts/agent_management.htm): OCI's Unified Monitoring Agent and custom logs
