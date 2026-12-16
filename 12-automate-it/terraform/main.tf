# Everything Terraform makes in Grafana goes into one folder that Terraform
# owns. Nothing else should be saved there.
resource "grafana_folder" "lab_servers" {
  uid   = "lab-servers"
  title = "Lab servers (Terraform)"
}

# The same template, once per role: for_each over var.roles.
resource "grafana_dashboard" "role" {
  for_each = var.roles

  folder = grafana_folder.lab_servers.uid
  config_json = templatefile("${path.module}/dashboards/lab-servers.json.tftpl", {
    role  = each.key
    title = each.value
  })
}
