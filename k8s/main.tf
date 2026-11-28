################################################################################
# Tailscale on Kubernetes (docs/articles/09-tailscale-k8s-operator.md, 10-tailscale-k8s-without-operator.md).
# A local kind cluster (one control-plane node, one worker) in Docker on your machine, plus
# the Tailscale Kubernetes operator. Separate root module with its own state: it creates no
# OCI resources. The exercises that reach the hub need the main lab with article 8 applied.
################################################################################

locals {
  operator_enabled  = nonsensitive(var.tailscale_oauth_client_secret != null)
  operator_hostname = "${var.cluster_name}-k8s-operator"
}

resource "kind_cluster" "lab" {
  name           = var.cluster_name
  node_image     = var.node_image
  wait_for_ready = true

  kind_config {
    kind        = "Cluster"
    api_version = "kind.x-k8s.io/v1alpha4"

    networking {
      pod_subnet     = var.pod_subnet
      service_subnet = var.service_subnet
    }

    node {
      role = "control-plane"
    }

    node {
      role = "worker"
    }
  }
}

resource "helm_release" "tailscale_operator" {
  count = local.operator_enabled ? 1 : 0

  name             = "tailscale-operator"
  repository       = "https://pkgs.tailscale.com/helmcharts"
  chart            = "tailscale-operator"
  version          = "1.104.7"
  namespace        = "tailscale"
  create_namespace = true
  wait             = true

  set = [
    { name = "oauth.clientId", value = var.tailscale_oauth_client_id, type = "string" },
    { name = "operatorConfig.hostname", value = local.operator_hostname },
  ]

  set_sensitive = [
    { name = "oauth.clientSecret", value = var.tailscale_oauth_client_secret, type = "string" },
  ]
}
