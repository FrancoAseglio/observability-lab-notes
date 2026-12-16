window.Quiz.questionData.push({
  "id": "automate-it",
  "title": "Automate it with Ansible and Terraform",
  "short": "Automation",
  "description": "Lab 12: an Ansible role for node-exporter, targets from file_sd_configs, Grafana folders and dashboards with Terraform, drift.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Service discovery",
      "assessmentArea": "fundamentals",
      "source": "12-automate-it/prometheus/prometheus.yml",
      "prompt": "How does Prometheus learn about the Ansible lab servers in Lab 12?",
      "options": [
        "Ansible calls Prometheus's API to add each target",
        "Ansible writes `prometheus/targets/lab-servers.yml`; the `lab-servers` job reads it with `file_sd_configs` and applies changes without a reload",
        "Prometheus scans the `ansible-lab` network",
        "The targets are listed by hand in `static_configs`"
      ],
      "correct": 1,
      "explanation": "Any tool that can write a file can feed `file_sd_configs`. The inventory already knows the servers and their groups, which become the `role` label."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Idempotence",
      "assessmentArea": "repo-recall",
      "source": "12-automate-it/README.md",
      "prompt": "A second run of `ansible-playbook site.yml` in Lab 12 reports `changed=0` for every host.",
      "correct": true,
      "explanation": "The archive is already in `ansible/.cache/` with the right checksum, `unarchive` has `creates:`, and the link, unit and service are already as described. Nothing restarts."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Ansible role",
      "assessmentArea": "artifact-application",
      "source": "12-automate-it/ansible/roles/node_exporter/tasks/main.yml",
      "prompt": "The role runs `meta: flush_handlers` just before the task that checks `http://127.0.0.1:9100/metrics`. Why?",
      "options": [
        "Handlers do not run otherwise",
        "So a pending restart (new version or unit) happens first, and the check tests the new process, not the old one",
        "To clear the download cache",
        "`uri` needs it to work"
      ],
      "correct": 1,
      "explanation": "Handlers normally run at the end of the play. Without the flush, the check would pass against the old process, and a broken new version would only show up afterwards."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Containers",
      "assessmentArea": "repo-recall",
      "source": "12-automate-it/README.md",
      "prompt": "In Lab 12 the four servers report the same `node_memory_MemTotal_bytes` because node-exporter is misconfigured.",
      "correct": false,
      "explanation": "The servers are containers sharing the Docker VM's kernel, so CPU and memory are the VM's. What differs per server is its own: processes, systemd units, files."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "Drift",
      "assessmentArea": "fundamentals",
      "source": "12-automate-it/README.md",
      "prompt": "Write the Terraform command that compares Grafana with the configuration and **exits with 2** when there are changes (0 when there are none), for a nightly drift check.",
      "placeholder": "terraform ...",
      "acceptedAnswers": [
        "terraform plan -detailed-exitcode",
        "terraform plan --detailed-exitcode"
      ],
      "canonicalAnswer": "terraform plan -detailed-exitcode",
      "explanation": "In Lab 12, a title edited in the UI shows as `~ title = \"App servers (edited by hand)\" -> \"App servers\"`, and `apply` puts it back."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "Terraform",
      "assessmentArea": "artifact-application",
      "source": "12-automate-it/terraform/main.tf",
      "prompt": "Write Terraform for the grafana provider: a folder `lab_servers` (uid `lab-servers`, title `Lab servers (Terraform)`) and a dashboard resource `role` created **once per key** of `var.roles`, in that folder, from the template `dashboards/lab-servers.json.tftpl` with `role` and `title` filled in.",
      "placeholder": "resource \"grafana_folder\" \"lab_servers\" {\n  ...\n}",
      "checks": [
        {
          "label": "Declares the folder resource",
          "pattern": "resource\\s+\"grafana_folder\"\\s+\"lab_servers\""
        },
        {
          "label": "Folder uid lab-servers",
          "pattern": "uid\\s*=\\s*\"lab-servers\""
        },
        {
          "label": "Declares the dashboard resource",
          "pattern": "resource\\s+\"grafana_dashboard\"\\s+\"role\""
        },
        {
          "label": "One per role with for_each",
          "pattern": "for_each\\s*=\\s*var\\.roles"
        },
        {
          "label": "Puts it in the folder",
          "pattern": "folder\\s*=\\s*grafana_folder\\.lab_servers\\.(uid|id)"
        },
        {
          "label": "Renders the template",
          "pattern": "config_json\\s*=\\s*templatefile\\([^)]*lab-servers\\.json\\.tftpl"
        },
        {
          "label": "Passes each.key and each.value",
          "pattern": "each\\.key[\\s\\S]*each\\.value|each\\.value[\\s\\S]*each\\.key"
        }
      ],
      "canonicalAnswer": "resource \"grafana_folder\" \"lab_servers\" {\n  uid   = \"lab-servers\"\n  title = \"Lab servers (Terraform)\"\n}\n\nresource \"grafana_dashboard\" \"role\" {\n  for_each = var.roles\n\n  folder = grafana_folder.lab_servers.uid\n  config_json = templatefile(\"${path.module}/dashboards/lab-servers.json.tftpl\", {\n    role  = each.key\n    title = each.value\n  })\n}",
      "explanation": "One template, three dashboards. In the template, Grafana's own variables must not use `${...}`, which `templatefile` would try to fill; `$__rate_interval` is safe."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "State",
      "assessmentArea": "repo-recall",
      "source": "12-automate-it/README.md",
      "prompt": "After `docker compose up -d --force-recreate grafana` in Lab 12, what does `terraform plan` show?",
      "options": [
        "No changes: Terraform's state still has the resources",
        "`grafana_folder.lab_servers has been deleted`, then `Plan: 4 to add`: the stack's Grafana keeps nothing on disk",
        "An error: the state is corrupt",
        "`4 to destroy`"
      ],
      "correct": 1,
      "explanation": "The refresh finds the objects gone and plans to create them again. Provisioned dashboards come back by themselves; Terraform's come back with the next `apply`."
    }
  ]
});
