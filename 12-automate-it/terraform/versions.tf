terraform {
  required_version = ">= 1.10"

  required_providers {
    grafana = {
      source  = "grafana/grafana"
      version = "~> 5.2"
    }
  }
}

# The local Grafana of this stack. Basic auth with the admin account is fine
# for a lab; for a real Grafana, create a service account token and pass it
# as `auth` through the GRAFANA_AUTH environment variable instead.
provider "grafana" {
  url  = var.grafana_url
  auth = var.grafana_auth
}
