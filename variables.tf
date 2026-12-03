variable "region" {
  description = "OCI region. Null uses the region of the ~/.oci/config profile. Always Free compute only works in the tenancy's home region."
  type        = string
  default     = null
}

variable "config_file_profile" {
  description = "Profile in ~/.oci/config used for authentication."
  type        = string
  default     = "DEFAULT"
}

variable "compartment_id" {
  description = "Compartment OCID for all resources (the tenancy OCID means the root compartment)."
  type        = string
}

variable "name_prefix" {
  description = "Prefix for display names."
  type        = string
  default     = "bgp-lab"
}

variable "ssh_public_key_path" {
  description = "Public key installed on every VM for user ubuntu."
  type        = string
  default     = "~/.ssh/id_rsa.pub"
}

variable "ssh_private_key_path" {
  description = "Private key Terraform uses to push the IPSec/BGP config to the CPE VM."
  type        = string
  default     = "~/.ssh/id_rsa"
}

variable "allowed_ssh_cidr" {
  description = "Optional IPv4 CIDR allowed to SSH to the VMs (e.g. \"203.0.113.10/32\"). Null detects your current public IPv4 via api.ipify.org."
  type        = string
  default     = null

  validation {
    condition     = var.allowed_ssh_cidr == null || can(cidrnetmask(var.allowed_ssh_cidr))
    error_message = "allowed_ssh_cidr must be a valid IPv4 CIDR block (e.g. 203.0.113.10/32)."
  }
}

variable "micro_ad_index" {
  description = "Availability domain index (0-based) for both VMs. In multi-AD regions E2.1.Micro VMs work in one AD only (see README)."
  type        = number
  default     = 0

  validation {
    condition     = var.micro_ad_index >= 0 && floor(var.micro_ad_index) == var.micro_ad_index
    error_message = "micro_ad_index must be a non-negative integer."
  }
}

variable "hub_cidr" {
  description = "Hub VCN (the 'cloud' side)."
  type        = string
  default     = "10.0.0.0/16"

  validation {
    condition     = can(cidrnetmask(var.hub_cidr)) && tonumber(split("/", var.hub_cidr)[1]) <= 17
    error_message = "hub_cidr must be an IPv4 CIDR with prefix /17 or shorter (e.g. 10.0.0.0/16), so /25+ subnets can hold .100."
  }
}

variable "onprem_cidr" {
  description = "On-prem VCN (simulated data centre with the CPE VM)."
  type        = string
  default     = "172.16.0.0/16"

  validation {
    condition     = can(cidrnetmask(var.onprem_cidr)) && tonumber(split("/", var.onprem_cidr)[1]) <= 20
    error_message = "onprem_cidr must be an IPv4 CIDR with prefix /20 or shorter (e.g. 172.16.0.0/16)."
  }
}

variable "onprem_asn" {
  description = "BGP ASN of the CPE VM."
  type        = number
  default     = 65010

  validation {
    condition     = var.onprem_asn > 0 && var.onprem_asn != 31898 && floor(var.onprem_asn) == var.onprem_asn
    error_message = "onprem_asn must be a positive integer and cannot be Oracle's DRG ASN (31898)."
  }
}

variable "routers_asn" {
  description = "BGP ASN of the hub router VM."
  type        = number
  default     = 65020

  validation {
    condition     = var.routers_asn > 0 && var.routers_asn != 31898 && floor(var.routers_asn) == var.routers_asn
    error_message = "routers_asn must be a positive integer and cannot be Oracle's DRG ASN (31898)."
  }
}

variable "enable_flow_logs" {
  description = "VCN flow logs on the router subnet (Always Free includes 10 GB/month of logging)."
  type        = bool
  default     = true
}

variable "tailscale_auth_key" {
  description = "Tailscale auth key (tskey-auth-...). When set, the CPE joins your tailnet as a subnet router (docs/articles/08-tailscale-subnet-router.md). Null leaves Tailscale out."
  type        = string
  default     = null
  sensitive   = true
}

variable "grafana_cloud_logs" {
  description = "Grafana Cloud Logs (Loki) push endpoint and user, from your stack's Loki \"Details\" page. When set, Grafana Alloy ships the FRR and Libreswan journal from both VMs there (docs/articles/09-frr-logs-grafana-cloud.md). Null leaves Alloy out."
  type = object({
    url  = string # https://logs-prod-<n>.grafana.net/loki/api/v1/push
    user = string # numeric Loki user (tenant) ID
  })
  default = null

  validation {
    condition = var.grafana_cloud_logs == null || (
      can(regex("^https://[^/]+/loki/api/v1/push$", var.grafana_cloud_logs.url)) &&
      can(regex("^[0-9]+$", var.grafana_cloud_logs.user))
    )
    error_message = "grafana_cloud_logs.url must be an https://…/loki/api/v1/push URL and grafana_cloud_logs.user the numeric Loki user ID."
  }
}

variable "grafana_cloud_token" {
  description = "Grafana Cloud access policy token with the logs:write scope (glc_...). Required when grafana_cloud_logs is set."
  type        = string
  default     = null
  sensitive   = true
}
