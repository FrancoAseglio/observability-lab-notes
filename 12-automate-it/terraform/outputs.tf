# Built from the uids, which never change. (The resources' own "url"
# attributes contain the title's slug, and the provider keeps the old one
# after a title change: the next plan would show an output change.)
output "folder_url" {
  description = "The folder in Grafana."
  value       = "${var.grafana_url}/dashboards/f/${grafana_folder.lab_servers.uid}"
}

output "dashboard_urls" {
  description = "One dashboard per role."
  value       = { for role, d in grafana_dashboard.role : role => "${var.grafana_url}/d/${d.uid}" }
}
