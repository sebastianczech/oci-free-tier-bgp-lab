output "kube_context" {
  description = "kubectl context of the cluster (kind merges it into ~/.kube/config)."
  value       = kind_cluster.lab.context_name
}

output "operator_hostname" {
  description = "The operator's device name in the tailnet."
  value       = local.operator_enabled ? local.operator_hostname : "operator not installed: set tailscale_oauth_client_id/secret"
}

output "check" {
  description = "First commands to run."
  value       = <<-EOT
    kubectl --context ${kind_cluster.lab.context_name} get nodes -o wide
    %{if local.operator_enabled}kubectl --context ${kind_cluster.lab.context_name} -n tailscale get pods
    %{endif}%{if local.calico}kubectl --context ${kind_cluster.lab.context_name} get tigerastatus%{endif}
  EOT
}
