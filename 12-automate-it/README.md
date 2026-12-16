# Session 12: Automate it with Ansible and Terraform

**Work from this directory:** `cd 12-automate-it`

**Goal:** stop setting up monitoring by hand.  
You use the other two repos' tools on this stack: an **Ansible role** installs node-exporter as a systemd service on the four servers of `ansible-lab-notes` and writes the file Prometheus reads its targets from, and **Terraform**'s Grafana provider creates a folder and one dashboard per server role.  
At the end, a new server in the inventory is one playbook run away from being monitored, and `terraform plan` tells you when someone changed a dashboard by hand.

**Starting state:** the Session 10 stack running, or nothing running.  
The `ansible-lab-notes` repository cloned **next to** this one (the playbook uses its SSH key).  
**Ending state:** after Cleanup, nothing running.

What is new here:

| File | What it does |
|---|---|
| `compose.yaml` | Lab 10's stack; Prometheus also joins the `ansible-lab` network |
| `prometheus/prometheus.yml` | New job `lab-servers` with `file_sd_configs`: targets from files |
| `ansible/roles/node_exporter/` | Download once, unpack, systemd unit, start, check |
| `ansible/site.yml` | The role on every server, then the targets file for Prometheus |
| `terraform/` | A folder and three dashboards (one per role) from one JSON template |

---

## Golden rule

**If it was clicked, it will drift.**  
Every target and every dashboard comes from a file that is in Git and from a tool that can run it again.  
Running it again is also how you repair things.

## Prerequisites

    ls ../../ansible-lab-notes/lab-env/setup.sh   # the sibling repo
    ansible --version                             # ansible-core 2.16 or newer
    terraform version                             # 1.10 or newer
    docker compose version

The four lab servers need about 300 MB of memory on top of this stack.

---

## Starting checks

    docker ps --format '{{.Names}}' | grep -E '^(lb1|app1|app2|db1)$'    # nothing, or the four servers
    curl -s localhost:8000/healthz                                         # {"status":"ok"} if the stack runs

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    ../../ansible-lab-notes/lab-env/setup.sh
    docker compose up -d --remove-orphans
    (cd ansible && ansible-playbook site.yml)
    (cd terraform && terraform init && terraform apply -auto-approve)

---

## Step 1: One network for both labs

Prometheus must reach the servers by name.  
They live on the Docker network `ansible-lab`, which the Ansible lab's compose file creates.  
Read the `networks:` part of `compose.yaml`: Prometheus joins it as an **external** network, one this project uses but does not own.

**Do**

    ../../ansible-lab-notes/lab-env/setup.sh
    docker compose up -d --remove-orphans
    docker network inspect ansible-lab --format '{{range .Containers}}{{.Name}} {{end}}'
    docker compose exec prometheus wget -qO- -T 2 http://app1:9100/metrics
    docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml

**Expect**

- `setup.sh` ends with `Waiting for SSH on all four servers 2201 2202 2203 2204 ready.`
- The network holds `lb1`, `app1`, `app2`, `db1` **and** `obs-lab-prometheus-1`.
- `wget: can't connect to remote host (172.x.x.x): Connection refused`: `app1` resolves to an address and answers, but nothing listens on 9100 yet.
- `promtool` prints `WARNING: file "/etc/prometheus/targets/*.yml" for file_sd in scrape job "lab-servers" does not exist`, then `SUCCESS`.

**Why**

Compose puts each project on its own network.  
A container can join several: Prometheus stays on `obs-lab_default` for the app, Loki, Tempo..., and gets a second interface on `ansible-lab`.  
On real servers this step is the firewall rule that lets the Prometheus host reach port 9100.

---

## Step 2: The role

Read `ansible/roles/node_exporter/` in this order: `defaults/main.yml`, `tasks/main.yml`, `templates/node_exporter.service.j2`, `handlers/main.yml`.  
Then `ansible/site.yml` and `ansible/templates/lab-servers.yml.j2`.

**Do**

    cd ansible
    ansible all -m ping
    ansible-playbook site.yml
    ansible-playbook site.yml
    ansible app1 -b -m command -a 'systemctl status node_exporter --no-pager'
    cd ..

**Expect**

- `ping`: `SUCCESS` and `"ping": "pong"` from all four servers.
- First run: `Download the release archive (controller)` runs **once** (`changed: [lb1 -> localhost] => (item=arm64)`, or `amd64` on an Intel Mac), every other task is `changed` on all four servers, the handler `Restart node_exporter` runs, and the last task writes the targets file: `changed: [localhost]`.
- Second run: `changed=0` for every host.  
  The download is `ok`: the file is in `ansible/.cache/` with the right checksum.
- `Active: active (running)`, and the command line with `--collector.systemd`.

**Why**

The archive is downloaded and checked against the project's `sha256sums.txt` on your machine, then copied to each server: the servers never need internet access, and the four of them do not download the same file four times.  
The binary is unpacked into a folder named after the version, and `/usr/local/bin/node_exporter` is a link to it.  
An upgrade is one variable: change `node_exporter_version`, run the playbook, the link moves, the handler restarts the service.  
`flush_handlers` before the last check makes sure the check tests the **new** process.

---

## Step 3: Prometheus finds them by itself

**Do**

    cat prometheus/targets/lab-servers.yml
    ../lab-env/q 'up{job="lab-servers"}'
    ../lab-env/q 'node_systemd_unit_state{job="lab-servers", state="active"} == 1'
    ../lab-env/q 'node_memory_MemTotal_bytes'

**Expect**

- Three entries, one per inventory group, each with a `role` label: `lb1:9100` (`role: lb`), `app1:9100` and `app2:9100` (`role: app`), `db1:9100` (`role: db`).
- Four `up` series with value 1, each with its `role`.  
  They appear within about 30 seconds of the playbook run, without a reload.
- `ssh.service` and `node_exporter.service` active on each server (and `nginx.service` if the servers still run the Ansible labs' sites).
- **The same** `MemTotal` for the four servers and for the stack's own `node-exporter`.

**Why**

`file_sd_configs` is service discovery from files: Prometheus watches them and applies every change.  
Anything that can write a file can feed it, and Ansible already knows the list of servers (the inventory) and their roles (its groups).  
The targets file is generated, never edited by hand.

The servers are containers: they share the kernel of Docker Desktop's VM, so CPU and memory are the VM's on every one of them.  
What differs per server is what belongs to it: its processes, its systemd units, its files.  
On real servers, every metric is that server's own.

---

## Step 4: Break one, repair it with the playbook

**Do**

    cd ansible
    ansible app2 -b -m ansible.builtin.systemd_service -a 'name=node_exporter state=stopped'
    cd ..

Wait about a minute and a half, then:

    ../lab-env/q 'ALERTS{alertname="TargetDown"}'
    docker compose logs webhook --since 5m --no-log-prefix | tail -3

Now repair it:

    cd ansible
    ansible-playbook site.yml
    cd ..
    ../lab-env/q 'up{instance="app2:9100"}'

**Expect**

- `TargetDown` firing for `instance="app2:9100", job="lab-servers", role="app"` about **65 seconds** after the stop: Lab 5's rule catches the new job with no change, because it is `up == 0` for **any** job.
- The webhook receiver gets it on `/pager` about 10 seconds later: `lab-servers target app2:9100 is down`.
- The playbook reports `changed` for `Enable and start node_exporter` on `app2` **only**, and `up` is back to 1 at the next scrape.

**Why**

A playbook describes the desired state, so running it again is the repair.  
In production this run is scheduled (a CI job, AWX, a cron), and a stopped exporter is fixed before anyone reads the alert.  
The alert still matters: when a server is down for real, no playbook brings it back.

---

## Step 5: Dashboards with Terraform

Read `terraform/main.tf` and `terraform/dashboards/lab-servers.json.tftpl`.  
One template, three dashboards: `for_each` over `var.roles`, and `templatefile()` puts the role into the queries (`role="${role}"`).

**Do**

    cd terraform
    terraform init
    terraform plan
    terraform apply -auto-approve
    terraform plan -detailed-exitcode; echo "exit code $?"
    cd ..

Open <http://localhost:3000/dashboards/f/lab-servers> (admin / admin), then **App servers**.

**Expect**

- `init`: `Installed grafana/grafana v5.2.0`.
- `plan` and `apply`: `4 to add` (the folder and three dashboards), then `Apply complete! Resources: 4 added`, and the outputs: `folder_url` and one URL per role (`http://localhost:3000/d/lab-servers-app`...).
- The second plan: `No changes. Your infrastructure matches the configuration.` and **exit code 0**.
- The folder **Lab servers (Terraform)** with **Load balancers**, **App servers**, **Database servers**.  
  App servers shows app1 and app2 UP, the node-exporter version `1.13.1`, CPU, memory, and the systemd units, with a gap for app2 during Step 4.

**Why**

Lab 7 provisioned dashboards from files that Grafana reads at start.  
Terraform works through Grafana's API instead: it can manage folders, dashboards, alert rules, contact points, users and data sources, on a local Grafana or on Grafana Cloud, and `plan` shows what will change before it does.  
`-detailed-exitcode` returns 0 for "no changes" and 2 for "changes": a CI job can run it every night to find drift.

---

## Step 6: Drift, and a Grafana that forgets

**Do**

In Grafana, open **App servers**, click **Edit**, then **Settings**, change the title to `App servers (edited by hand)`, and **Save dashboard**.  
Or, without the UI:

    curl -s -u admin:admin localhost:3000/api/dashboards/uid/lab-servers-app \
      | jq '{dashboard: (.dashboard | .title = "App servers (edited by hand)"), folderUid: .meta.folderUid, overwrite: true}' \
      | curl -s -u admin:admin -H 'Content-Type: application/json' -X POST localhost:3000/api/dashboards/db -d @-

Then:

    cd terraform
    terraform plan
    terraform apply -auto-approve
    cd ..
    docker compose up -d --force-recreate grafana
    cd terraform
    terraform plan
    terraform apply -auto-approve
    cd ..

**Expect**

- First `plan`: `grafana_dashboard.role["app"] will be updated in-place`, with `~ title = "App servers (edited by hand)" -> "App servers"` inside the JSON diff.  
  `Plan: 0 to add, 1 to change, 0 to destroy.`
- `apply` puts the title back.
- After Grafana is recreated: `grafana_folder.lab_servers has been deleted` (and the dashboards with it), then `Plan: 4 to add`.  
  `apply` creates them again.

**Why**

Grafana let you save because these dashboards are not provisioned from files: the API accepts any change, and only Terraform's next plan notices.  
That is the trade-off with Lab 7's file provisioning, which refuses the save outright but only works on a Grafana whose disk you control.

This stack's Grafana keeps nothing on disk (Lab 7, Step 6), so a recreate loses what Terraform made.  
Provisioned dashboards come back by themselves, while Terraform's come back with the next `apply`.  
Either way, the definition lives in Git, not in Grafana.

---

## End of Session 12: checkpoint

- [ ] `ansible-playbook site.yml` reports `changed=0` for every host
- [ ] `up{job="lab-servers"}` has four series with value 1, each with a `role`
- [ ] `terraform plan -detailed-exitcode` returns 0
- [ ] The folder **Lab servers (Terraform)** holds three dashboards

This is the last session.  
The quiz (`../quiz/`) covers all twelve.

## Cleanup

In this order: Prometheus is attached to the Ansible lab's network, and Docker does not remove a network that is still in use.

    (cd terraform && terraform destroy -auto-approve)
    docker compose down                        # keeps the volumes
    rm prometheus/targets/lab-servers.yml
    ../../ansible-lab-notes/lab-env/reset.sh   # fresh servers, without node-exporter
    # or, to stop them:  (cd ../../ansible-lab-notes/lab-env && docker compose down)

To remove everything this repository stored:

    docker compose down --volumes
    docker image rm obs-lab/items-app:1.0

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `network ansible-lab declared as external, but could not be found` | The Ansible lab servers are not running: `../../ansible-lab-notes/lab-env/setup.sh` first |
| `UNREACHABLE` ... `Permission denied (publickey)` | The key path in `ansible/ansible.cfg` assumes the two repos are side by side. Fix `private_key_file` |
| `Destination ... .cache does not exist` | An old copy of the role: the cache folder is created by the task before the download |
| `KeyError` in `Map the CPU architecture` | A server that is neither `x86_64` nor `aarch64`: add it to the map |
| `up{job="lab-servers"}` has no data | Is `prometheus/targets/lab-servers.yml` there? Wait 30 s (`refresh_interval`). Is Prometheus on the `ansible-lab` network (Step 1)? |
| Targets are `down` with `no such host` | The servers are stopped: `../../ansible-lab-notes/lab-env/setup.sh` |
| The Ansible lab's `down` says `Network ansible-lab Resource is still in use` | Prometheus still uses it. `docker compose down` here, then run the Ansible lab's `down` again |
| `terraform plan` shows changes right after an `apply` | Someone, or something, changed Grafana in between. Read the diff before applying |
| Terraform fails with `401 Unauthorized` | Grafana's admin password is not `admin`. Set `TF_VAR_grafana_auth=admin:<password>` |

## Done when you can, without looking

- [ ] write a role that installs an exporter as a systemd service, downloaded once and checked
- [ ] explain what `flush_handlers` is for before a health check
- [ ] feed Prometheus targets from a generated file with `file_sd_configs`
- [ ] say why the four containers report the same memory
- [ ] create Grafana folders and dashboards with Terraform from one template
- [ ] find a hand-made change with `terraform plan -detailed-exitcode`
- [ ] compare Grafana file provisioning with Terraform: what each prevents, and what each needs

## Stretch ideas

- Set `node_exporter_version` to an older release, run the playbook, and watch the **node-exporter version** panel change; then go back.
- Add a fifth server to the Ansible lab's compose file and to the inventory.  
  One playbook run later it is a target, with no change to Prometheus.
- Let Ansible install a **textfile collector** script that exports the date of the last playbook run as a metric, and alert when it is older than a day.
- Manage Lab 5's `TargetDown` as a Grafana alert rule with `grafana_rule_group`, and a contact point that points at the webhook receiver.
