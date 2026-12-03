variable "cluster_name" {
  description = "kind cluster name. The kubectl context is kind-<name>."
  type        = string
  default     = "bgp-lab"
}

variable "node_image" {
  description = "kindest/node image for both nodes (e.g. kindest/node:v1.33.1). Null uses the provider's default."
  type        = string
  default     = null
}

variable "cni" {
  description = "kindnet (kind's default CNI, articles 12 and 13) or calico (article 14). Changing it recreates the cluster."
  type        = string
  default     = "kindnet"

  validation {
    condition     = contains(["kindnet", "calico"], var.cni)
    error_message = "cni must be kindnet or calico."
  }
}

variable "calico_version" {
  description = "Calico Helm chart version (tigera-operator and its CRDs chart)."
  type        = string
  default     = "v3.33.1"
}

variable "pod_subnet" {
  description = "Pod CIDR. Must not overlap the OCI lab's ranges (10.0.0.0/16, 172.16.0.0/16, 192.168.100.0/24) or the tailnet (100.64.0.0/10)."
  type        = string
  default     = "10.244.0.0/16"

  validation {
    condition = (
      can(cidrnetmask(var.pod_subnet)) &&
      tonumber(split("/", var.pod_subnet)[1]) <= 24 &&
      !contains(["10.0.0.0/16", "172.16.0.0/16", "192.168.100.0/24", "100.64.0.0/10"], var.pod_subnet)
    )
    error_message = "pod_subnet must be an IPv4 CIDR with prefix /24 or shorter and must not match the OCI lab or tailnet ranges."
  }
}

variable "service_subnet" {
  description = "Service (ClusterIP) CIDR. Same rule as pod_subnet."
  type        = string
  default     = "10.96.0.0/16"

  validation {
    condition = (
      can(cidrnetmask(var.service_subnet)) &&
      tonumber(split("/", var.service_subnet)[1]) <= 24 &&
      !contains(["10.0.0.0/16", "172.16.0.0/16", "192.168.100.0/24", "100.64.0.0/10"], var.service_subnet)
    )
    error_message = "service_subnet must be an IPv4 CIDR with prefix /24 or shorter and must not match the OCI lab or tailnet ranges."
  }
}

variable "tailscale_oauth_client_id" {
  description = "Tailscale OAuth client ID for the Kubernetes operator (docs/articles/12-tailscale-k8s-operator.md). Null leaves the operator out."
  type        = string
  default     = null
}

variable "tailscale_oauth_client_secret" {
  description = "Tailscale OAuth client secret (tskey-client-...)."
  type        = string
  default     = null
  sensitive   = true
}
