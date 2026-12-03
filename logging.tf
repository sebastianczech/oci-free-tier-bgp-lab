################################################################################
# Optional: FRR and Libreswan logs from both VMs in one place, Grafana Cloud Logs (Loki),
# shipped by Grafana Alloy (docs/articles/12-frr-logs-grafana-cloud.md). Off unless
# grafana_cloud_logs is set. No OCI resources: Alloy runs on the existing VMs and pushes over
# HTTPS through each VM's internet gateway, not through the tunnels, so logs still arrive
# while the VPN or BGP is down.
################################################################################

locals {
  alloy_enabled = var.grafana_cloud_logs != null

  # systemd units whose journal goes to Grafana Cloud, per VM
  alloy_hosts = local.alloy_enabled ? {
    cpe = {
      ip    = oci_core_instance.cpe.public_ip
      units = ["frr", "ipsec"]
    }
    router-1 = {
      ip    = oci_core_instance.router.public_ip
      units = ["frr"]
    }
  } : {}

  alloy_setup = [
    "chmod 600 /tmp/grafana-cloud.token",
    "trap 'rm -f /tmp/grafana-cloud.token /tmp/config.alloy' EXIT",
    # cloud-init exits 2 on recoverable warnings; fail fast on hard errors (exit 1).
    "cloud-init status --wait > /dev/null || { rc=$?; [ \"$rc\" -eq 2 ] || { cloud-init status --long; exit \"$rc\"; }; }",
    # Grafana's apt repository, as in "Install Grafana Alloy on Linux". An ASCII-armored .asc key
    # works with signed-by directly, so the Minimal image needs no gpg.
    "sudo install -d -m 755 /etc/apt/keyrings",
    "[ -s /etc/apt/keyrings/grafana.asc ] || sudo curl -fsSL -o /etc/apt/keyrings/grafana.asc https://apt.grafana.com/gpg-full.key",
    "sudo chmod 644 /etc/apt/keyrings/grafana.asc",
    "echo 'deb [signed-by=/etc/apt/keyrings/grafana.asc] https://apt.grafana.com stable main' | sudo tee /etc/apt/sources.list.d/grafana.list > /dev/null",
    "command -v alloy > /dev/null || { sudo apt-get -o DPkg::Lock::Timeout=300 update -q && sudo DEBIAN_FRONTEND=noninteractive apt-get -o DPkg::Lock::Timeout=300 install -y -q alloy; }",
    # Without these groups loki.source.journal starts without error but reads nothing.
    "sudo usermod -aG adm,systemd-journal alloy",
    "sudo install -m 640 -o root -g \"$(id -gn alloy)\" /tmp/grafana-cloud.token /etc/alloy/grafana-cloud.token",
    "sudo install -m 640 -o root -g \"$(id -gn alloy)\" /tmp/config.alloy /etc/alloy/config.alloy",
    "sudo systemctl enable alloy && sudo systemctl restart alloy",
    "sleep 5; systemctl is-active --quiet alloy || { sudo journalctl -u alloy -n 30 --no-pager; exit 1; }",
  ]
}

resource "terraform_data" "alloy" {
  for_each = local.alloy_hosts
  # After the CPE config and Tailscale, so their apt runs and service restarts don't overlap.
  depends_on = [terraform_data.cpe_config, terraform_data.cpe_tailscale]

  triggers_replace = [
    each.key == "cpe" ? oci_core_instance.cpe.id : oci_core_instance.router.id,
    sha256(local.alloy_config[each.key]),
    sha256(jsonencode(local.alloy_setup)),
    var.grafana_cloud_token != null ? sha256(var.grafana_cloud_token) : "",
  ]

  lifecycle {
    precondition {
      condition     = var.grafana_cloud_token != null
      error_message = "grafana_cloud_logs is set, so grafana_cloud_token (an access policy token with the logs:write scope) must be set too."
    }
  }

  connection {
    type        = "ssh"
    host        = each.value.ip
    user        = "ubuntu"
    private_key = file(pathexpand(var.ssh_private_key_path))
  }

  provisioner "file" {
    content     = var.grafana_cloud_token
    destination = "/tmp/grafana-cloud.token"
  }

  provisioner "file" {
    content     = local.alloy_config[each.key]
    destination = "/tmp/config.alloy"
  }

  provisioner "remote-exec" {
    inline = local.alloy_setup
  }
}

locals {
  alloy_config = { for host, h in local.alloy_hosts : host => templatefile("${path.module}/templates/alloy.alloy.tftpl", {
    host  = host
    units = h.units
    url   = var.grafana_cloud_logs.url
    user  = var.grafana_cloud_logs.user
  }) }
}
