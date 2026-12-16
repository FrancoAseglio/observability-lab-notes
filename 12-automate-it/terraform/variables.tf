variable "grafana_url" {
  description = "Grafana's address."
  type        = string
  default     = "http://localhost:3000"
}

variable "grafana_auth" {
  description = "\"user:password\" or a service account token."
  type        = string
  default     = "admin:admin" # lab only
  sensitive   = true
}

# One dashboard per role. The keys match the "role" label that Ansible puts
# on each target (ansible/templates/lab-servers.yml.j2).
variable "roles" {
  description = "Server roles to make a dashboard for, and their titles."
  type        = map(string)
  default = {
    lb  = "Load balancers"
    app = "App servers"
    db  = "Database servers"
  }
}
