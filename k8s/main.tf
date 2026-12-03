################################################################################
# Tailscale on Kubernetes (docs/articles/12-tailscale-k8s-operator.md, 13-tailscale-k8s-without-operator.md)
# and Calico (14-calico-bgp-kind.md).
# A local kind cluster (one control-plane node, one worker) in Docker on your machine, with
# kindnet or Calico as the CNI, plus the Tailscale Kubernetes operator. Separate root module with its own state: it creates no
# OCI resources. The exercises that reach the hub need the main lab with article 8 applied.
################################################################################

locals {
  operator_enabled  = nonsensitive(var.tailscale_oauth_client_secret != null)
  operator_hostname = "${var.cluster_name}-k8s-operator"
  calico            = var.cni == "calico"
}

resource "kind_cluster" "lab" {
  name       = var.cluster_name
  node_image = var.node_image
  # Without a CNI the nodes stay NotReady until Calico runs, so kind can't wait for them.
  wait_for_ready = !local.calico

  kind_config {
    kind        = "Cluster"
    api_version = "kind.x-k8s.io/v1alpha4"

    networking {
      pod_subnet     = var.pod_subnet
      service_subnet = var.service_subnet
      # kindnet is kind's own CNI. With Calico, kind installs none and Helm installs Calico below.
      disable_default_cni = local.calico
    }

    node {
      role = "control-plane"
    }

    node {
      role = "worker"
    }
  }
}

################################################################################
# Calico (article 14): the CRDs, then the Tigera operator, which installs Calico from the
# Installation values below. No encapsulation: both nodes share kind's Docker network, so
# pod routes are plain BGP routes between them.
################################################################################

# Not a helm_release: Helm stores every release in a Secret, which can't exceed 1 MiB, and the
# rendered CRDs are about 3.5 MB. Tigera's README renders the chart and applies it server-side
# instead (client-side apply would hit the annotation size limit). Needs helm and kubectl.
resource "terraform_data" "calico_crds" {
  count = local.calico ? 1 : 0

  triggers_replace = [kind_cluster.lab.id, var.calico_version]

  provisioner "local-exec" {
    interpreter = ["/bin/sh", "-c"]
    environment = {
      KUBECONFIG_DATA = kind_cluster.lab.kubeconfig
    }
    command = <<-EOT
      set -eu
      kc=$(mktemp); trap 'rm -f "$kc"' EXIT
      printf '%s' "$KUBECONFIG_DATA" > "$kc"
      helm template calico-crds crd.projectcalico.org.v1 --repo https://docs.tigera.io/calico/charts \
        --version ${var.calico_version} | kubectl --kubeconfig "$kc" apply --server-side -f -
    EOT
  }
}

resource "helm_release" "calico" {
  count      = local.calico ? 1 : 0
  depends_on = [terraform_data.calico_crds]

  name             = "calico"
  repository       = "https://docs.tigera.io/calico/charts"
  chart            = "tigera-operator"
  version          = var.calico_version
  namespace        = "tigera-operator"
  create_namespace = true
  wait             = true

  values = [yamlencode({
    installation = {
      calicoNetwork = {
        bgp = "Enabled"
        ipPools = [{
          cidr          = var.pod_subnet # not Calico's default 192.168.0.0/16: it overlaps the on-prem LAN
          blockSize     = 26
          encapsulation = "None"
          natOutgoing   = "Enabled"
          nodeSelector  = "all()"
        }]
      }
    }
    apiServer = { enabled = true } # kubectl access to projectcalico.org/v3 (BGPPeer, GlobalNetworkPolicy)
    goldmane  = { enabled = false }
    whisker   = { enabled = false }
  })]
}

resource "helm_release" "tailscale_operator" {
  count      = local.operator_enabled ? 1 : 0
  depends_on = [helm_release.calico] # its pod needs a CNI


  name             = "tailscale-operator"
  repository       = "https://pkgs.tailscale.com/helmcharts"
  chart            = "tailscale-operator"
  version          = "1.104.7"
  namespace        = "tailscale"
  create_namespace = true
  wait             = true
  timeout          = 600 # with Calico, the nodes may still be coming up

  set = [
    { name = "oauth.clientId", value = var.tailscale_oauth_client_id, type = "string" },
    { name = "operatorConfig.hostname", value = local.operator_hostname },
  ]

  set_sensitive = [
    { name = "oauth.clientSecret", value = var.tailscale_oauth_client_secret, type = "string" },
  ]
}
