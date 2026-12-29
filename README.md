# 🔭 Observability Lab Notes

Hands-on monitoring labs that run **entirely on your laptop**:      
no cloud account, no SaaS. 

You take the same Node.js + MongoDB app used in my Docker, Terraform and Ansible lab notes and make it observable, one signal at a time:    
**metrics** with Prometheus, **alerts** with Alertmanager, **dashboards** with Grafana,     
**logs** with Loki, **traces** with OpenTelemetry and Tempo,     
then **SLOs**, Kubernetes, and automation with Ansible and Terraform.

The app has a built-in **chaos switch** (`PUT /chaos`) that adds errors and latency on demand,     
and a load generator keeps traffic flowing, so every lab has something real to see break and recover.

Notes from my own learning path. Not perfect, but hopefully useful. Issues and PRs welcome!

## The labs

| # | Lab | What you learn |
|---|-----|----------------|
| 1 | [`01-metrics-basics`](01-metrics-basics/) | The pull model, targets, `up`, metric types, the expression browser, `promtool`, reloading the config |
| 2 | [`02-exporters`](02-exporters/) | node-exporter and cAdvisor, what an exporter is, label cardinality, dropping series with relabeling |
| 3 | [`03-instrument-app`](03-instrument-app/) | `prom-client`: a counter, a histogram, gauges, route labels that stay bounded, the RED method |
| 4 | [`04-promql`](04-promql/) | Selectors, `rate` / `irate` / `increase`, aggregation, ratios, `histogram_quantile`, `offset`, subqueries, `predict_linear`, `absent` |
| 5 | [`05-recording-alerting-rules`](05-recording-alerting-rules/) | Recording rules and their names, alert rules with `for`, labels and annotations, unit tests with `promtool test rules` |
| 6 | [`06-alertmanager`](06-alertmanager/) | Routing, grouping, `group_wait` / `group_interval` / `repeat_interval`, inhibition, silences, `amtool` |
| 7 | [`07-grafana-as-code`](07-grafana-as-code/) | Provisioned data sources and dashboards, variables, annotations, why the UI refuses to save |
| 8 | [`08-logs-loki`](08-logs-loki/) | Grafana Alloy, labels vs. structured metadata, LogQL filters, parsers and metric queries, `logcli`, from a graph to its logs |
| 9 | [`09-traces-otel`](09-traces-otel/) | OpenTelemetry SDK and Collector, Tempo, TraceQL, trace IDs in logs, span metrics and a service graph |
| 10 | [`10-slos`](10-slos/) | SLI, SLO, error budget, burn rate, multi-window multi-burn-rate alerts, tested with `promtool` |
| 11 | [`11-kube-prometheus-stack`](11-kube-prometheus-stack/) | The Helm chart and the Prometheus Operator: `ServiceMonitor`, `PrometheusRule`, dashboards from ConfigMaps |
| 12 | [`12-automate-it`](12-automate-it/) | An Ansible role for node-exporter, targets from `file_sd_configs`, Grafana folders and dashboards with Terraform, drift |

Suggested order: follow the numbers.     
Labs 1 to 10 build one stack step by step;     
each lab's folder holds the whole stack as it is at that point, so you can also start at any lab (each README has a **Bootstrap** section).

Test yourself afterwards with the [interactive quiz](quiz/): run `make quiz`, or open
`quiz/index.html` in a browser.

## The lab stack

Labs 1 to 10 and 12 run with Docker Compose, all under one project name (`obs-lab`).     
Running `docker compose up -d --remove-orphans` from the next lab's folder turns the running stack into that lab's:     
new services start, changed ones are recreated, the data volumes stay.

```text
                         your browser / curl / ../lab-env/q
  :8000      :9090        :9093          :3000     :3100     :3200
  ┌───┐  ┌──────────┐  ┌────────────┐  ┌───────┐  ┌────┐  ┌─────┐
  │app│◄─┤Prometheus├─►│Alertmanager├─►│webhook│  │Loki│  │Tempo│
  └┬┬─┘  └────┬─────┘  └────────────┘  └───────┘  └─▲──┘  └──▲──┘
   ││  scrapes│ node-exporter, cAdvisor,            │        │
   ││         │ the app, the stack itself    Alloy (logs) OTel Collector
   ││         ▼                                              ▲
   ││     Grafana: data sources and dashboards from files    │
   │└──── spans (OTLP) ──────────────────────────────────────┘
   ▼
  MongoDB          k6 load generator: steady traffic to the app
```

Lab 11 uses Docker Desktop's Kubernetes instead.     
Lab 12 adds the four servers of [Ansible Lab Notes](../ansible-lab-notes/).

The shared pieces live in [`lab-env/`](lab-env/):

| File | What it is |
|---|---|
| `compose.yaml` | The app, MongoDB and the k6 load generator. Every lab includes it |
| `loadgen/load.js`, `burst.js` | Steady traffic (5 requests/s), and a burst for Lab 2 |
| `q` | Runs a PromQL query from the terminal: `../lab-env/q 'up'` |
| `webhook/receiver.js` | Stands in for Slack or PagerDuty: prints the notifications it receives |

## Ports

| Port | Service | From lab |
|---|---|---|
| 8000 | The items app (`/items`, `/metrics`, `/chaos`, `/api-docs`) | 1 |
| 9090 | Prometheus | 1 |
| 9093 | Alertmanager | 6 |
| 9095 | Webhook receiver | 6 |
| 3000 | Grafana (admin / admin) | 7 |
| 3100 | Loki | 8 |
| 12345 | Alloy's UI | 8 |
| 3200 | Tempo | 9 |
| 9091, 3001, 8001 | Port-forwards to Prometheus, Grafana and the app on Kubernetes | 11 |

The app listens on **8000**, not 8080, so this stack can run next to the Ansible lab's load balancer.

## Prerequisites

- [Docker Desktop](https://docs.docker.com/desktop/) (or Docker Engine) with
  Compose **2.20 or later** (the labs use `include:`). Give it at least
  **6 GB of memory**: the full stack of Labs 9 to 12 uses 2 to 3 GB
- `curl` and [`jq`](https://jqlang.org/) (`brew install jq`)
- Lab 11: Kubernetes enabled in Docker Desktop, `kubectl`,
  [Helm](https://helm.sh/docs/intro/install/) 3 or later, and
  [kind](https://kind.sigs.k8s.io/) to load the app's image (`brew install kind helm`)
- Lab 12: [Ansible](https://docs.ansible.com/ansible/latest/installation_guide/)
  (ansible-core 2.16 or later), [Terraform](https://developer.hashicorp.com/terraform/install)
  1.10 or later, and [Ansible Lab Notes](../ansible-lab-notes/) cloned next to this repository

Quick check:

```bash
docker compose version     # v2.20 or later
jq --version
kubectl version --client   # lab 11
helm version               # lab 11
```

Every image is pinned to a version (Prometheus v3.17, Alertmanager v0.35,
Grafana 13.3, Loki 3.7, Alloy v1.22, Tempo 3.1, OpenTelemetry Collector
0.167, kube-prometheus-stack 96.0).     
Config formats change between major versions, and the labs show real output.

## Before you start

- **Run each lab from its own directory.** Its `compose.yaml` and config
  files describe the stack at that point.
- **Promtail is not used.** It is end-of-life; Lab 8 collects logs with
  **Grafana Alloy**, its replacement.
- **Grafana keeps nothing on disk** in these labs. Data sources and
  dashboards come from files (Lab 7) or from Terraform (Lab 12). A change you
  make by clicking is gone at the next restart, on purpose.
- **Passwords are lab passwords.** Grafana is `admin` / `admin`; nothing here
  is meant to be exposed beyond your machine.
- **Clean up between sessions** if memory is short: `docker compose down`
  keeps the data, `docker compose down --volumes` removes it.

## Repository structure

```text
.
├── 01-metrics-basics/
├── 02-exporters/
├── 03-instrument-app/
├── 04-promql/
├── 05-recording-alerting-rules/
├── 06-alertmanager/
├── 07-grafana-as-code/
├── 08-logs-loki/
├── 09-traces-otel/
├── 10-slos/
├── 11-kube-prometheus-stack/   # Helm values and Kubernetes manifests
├── 12-automate-it/             # the stack, plus ansible/ and terraform/
├── app/                        # the Node.js + MongoDB app, instrumented
├── lab-env/                    # shared compose file, load generator, q, webhook receiver
├── quiz/                       # interactive quiz on all twelve labs
├── Makefile                    # shortcuts: `make` lists them
├── LICENSE
└── README.md
```

The app in `app/` started as the one in the Docker lab notes.    
The observability code is in `app/observability/`:     
`metrics.js`, `logger.js`, `tracing.js` and `chaos.js`, each switched on by an environment variable    
(`METRICS_ENABLED`, `LOG_FORMAT`, `OTEL_ENABLED`), so the early labs start from an app that exposes nothing.

## Remove everything

Each lab's **Cleanup** keeps the data volumes and every image, because the next lab uses them again.     
When you finish the series, or need the disk space back (about 8 GB of images),     
this removes everything the labs created. Any lab pulls or builds what it needs again.

```bash
# Lab 12 first, if it is still running (from 12-automate-it/)
(cd 12-automate-it/terraform && terraform destroy -auto-approve)
rm -f 12-automate-it/prometheus/targets/lab-servers.yml

# the Compose stack of every lab, with its volumes (works from any folder)
docker compose -p obs-lab down --volumes --remove-orphans

# Lab 11, if it is still installed on Docker Desktop's Kubernetes
kubectl config use-context docker-desktop
kubectl delete -k 11-kube-prometheus-stack/k8s/
helm uninstall kps -n monitoring
kubectl delete namespace monitoring
kubectl get crd -o name | grep monitoring.coreos.com | xargs kubectl delete

# images the labs built and pulled
docker image rm obs-lab/items-app:1.0 \
  prom/prometheus:v3.17.0 prom/alertmanager:v0.35.1 prom/node-exporter:v1.13.1 \
  ghcr.io/google/cadvisor:v0.61.1 grafana/grafana:13.3.3 grafana/loki:3.7.11 \
  grafana/logcli:3.7.11 grafana/alloy:v1.22.1 grafana/tempo:3.1.2 grafana/k6:2.4.0 \
  otel/opentelemetry-collector-contrib:0.167.0 mongo:8.0 node:22-alpine
helm repo remove prometheus-community
# Lab 11's images, pulled by Kubernetes: Docker lists them as name@digest,
# so `docker image rm name:tag` misses them; remove them by ID
docker image ls --format '{{.ID}} {{.Repository}}' \
  | grep -E 'quay.io/prometheus|kiwigrid/k8s-sidecar|kube-webhook-certgen|kube-state-metrics' \
  | awk '{print $1}' | sort -u | xargs docker image rm -f

# build cache
docker builder prune -af
```

Lab 12 also uses the servers of [Ansible Lab Notes](../ansible-lab-notes/):     
its README's **Remove everything** removes them.

Notes:

- An error such as `No such image`, `not found` or `requires at least 1
  argument` only means that thing is already gone.
- `mongo:8.0` and `node:22-alpine` are also used by my other lab repos:
  leave them if you go on with one.
- `docker builder prune` clears the build cache of the whole machine, not
  only these labs'.

Check:     
`docker ps -a --filter name=obs-lab`, `docker volume ls --filter name=obs-lab`, `helm list -A` and `helm repo list` show nothing,      
and `docker image ls` shows none of the images above.

## License

[MIT](LICENSE)
