# Your current public IPv4, allowed to SSH to the VMs (unless allowed_ssh_cidr is set).
data "http" "my_ip" {
  count = var.allowed_ssh_cidr == null ? 1 : 0
  url   = "https://api.ipify.org"

  lifecycle {
    postcondition {
      condition     = self.status_code == 200 && can(cidrnetmask("${trimspace(self.response_body)}/32"))
      error_message = "Could not detect your public IPv4 address from api.ipify.org."
    }
  }
}

data "oci_identity_availability_domains" "this" {
  compartment_id = var.compartment_id
}

locals {
  my_ip_cidr = var.allowed_ssh_cidr != null ? var.allowed_ssh_cidr : "${trimspace(data.http.my_ip[0].response_body)}/32"
  ads        = data.oci_identity_availability_domains.this.availability_domains[*].name

  # Fixed private IPs, so the BGP and route configs can be written up front.
  ip = {
    cpe      = cidrhost(local.onprem_subnet, 10) # 172.16.0.10
    router_1 = cidrhost(local.nva_subnet, 11)    # 10.0.1.11
    nlb      = cidrhost(local.nva_subnet, 100)   # 10.0.1.100
  }

  lb_subnet     = cidrsubnet(var.hub_cidr, 8, 0)    # 10.0.0.0/24
  nva_subnet    = cidrsubnet(var.hub_cidr, 8, 1)    # 10.0.1.0/24
  onprem_subnet = cidrsubnet(var.onprem_cidr, 8, 0) # 172.16.0.0/24
  onprem_lan    = "192.168.100.0/24"                # loopback "LAN" on the CPE, advertised by BGP

  # BGP inside-tunnel addresses (link-local /30 per tunnel). OCI rejects 169.254.10-19.x, 169.254.100-109.x and 169.254.192-201.x.
  tunnels = [
    { oracle = "169.254.21.1", cpe = "169.254.21.2", mark = 5 },
    { oracle = "169.254.22.1", cpe = "169.254.22.2", mark = 6 },
  ]

  ssh_public_key = file(pathexpand(var.ssh_public_key_path))

  cidr_ranges = [
    var.hub_cidr,
    var.onprem_cidr,
    local.onprem_lan,
    local.tailnet_cidr,
  ]
}

check "cidr_no_overlap" {
  assert {
    condition = alltrue(flatten([
      for i, a in local.cidr_ranges : [
        for j, b in local.cidr_ranges :
        cidrhost("${split("/", a)[0]}/${min(tonumber(split("/", a)[1]), tonumber(split("/", b)[1]))}", 0) !=
        cidrhost("${split("/", b)[0]}/${min(tonumber(split("/", a)[1]), tonumber(split("/", b)[1]))}", 0)
        if j > i
      ]
    ]))
    error_message = "hub_cidr and onprem_cidr must not overlap each other, the CPE LAN (192.168.100.0/24), or the Tailscale CGNAT range (100.64.0.0/10)."
  }
}
