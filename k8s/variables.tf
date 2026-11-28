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

variable "pod_subnet" {
  description = "Pod CIDR. Must not overlap the OCI lab's ranges (10.0.0.0/16, 172.16.0.0/16, 192.168.100.0/24) or the tailnet (100.64.0.0/10)."
  type        = string
  default     = "10.244.0.0/16"
}

variable "service_subnet" {
  description = "Service (ClusterIP) CIDR. Same rule as pod_subnet."
  type        = string
  default     = "10.96.0.0/16"
}

variable "tailscale_oauth_client_id" {
  description = "Tailscale OAuth client ID for the Kubernetes operator (docs/articles/09-tailscale-on-kubernetes.md). Null leaves the operator out."
  type        = string
  default     = null
}

variable "tailscale_oauth_client_secret" {
  description = "Tailscale OAuth client secret (tskey-client-...)."
  type        = string
  default     = null
  sensitive   = true
}
