terraform {
  required_version = ">= 1.5.0"

  required_providers {
    # tehcyx/kind, not unicell/kind: unicell's fork stopped at 0.0.2-u2 (2020, kind 0.8) and has
    # no darwin_arm64 build. tehcyx is the maintained upstream with the same kind_cluster resource.
    kind = {
      source  = "tehcyx/kind"
      version = "~> 0.13"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 3.3"
    }
  }
}

provider "kind" {}

provider "helm" {
  kubernetes = {
    host                   = kind_cluster.lab.endpoint
    client_certificate     = kind_cluster.lab.client_certificate
    client_key             = kind_cluster.lab.client_key
    cluster_ca_certificate = kind_cluster.lab.cluster_ca_certificate
  }
}
