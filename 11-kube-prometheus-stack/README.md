# Session 11: kube-prometheus-stack on Kubernetes

**Work from this directory:** `cd 11-kube-prometheus-stack`

**Goal:** run the same monitoring on Kubernetes, the way most teams do it: the **kube-prometheus-stack** Helm chart.  
It installs Prometheus, Alertmanager, Grafana, node-exporter and kube-state-metrics, plus the **Prometheus Operator**, which manages them through Kubernetes objects.  
You deploy the items app, then tell Prometheus to scrape it with a **ServiceMonitor** instead of a `scrape_configs` job, load Lab 5's rules with a **PrometheusRule** instead of a rule file, and load a dashboard from a **ConfigMap** instead of a provisioning folder.  
Nobody edits `prometheus.yml`.

**Starting state:** Docker Desktop with Kubernetes on (context `docker-desktop`).  
The Compose stack of Sessions 1–10 stopped (it is not needed, and it uses memory).  
**Ending state:** release `kps` in namespace `monitoring`, the items app in namespace `items`, its targets, rules, alert and dashboard working.  
Cleanup removes it all.

What is new here:

| Compose labs | kube-prometheus-stack |
|---|---|
| `scrape_configs:` job in `prometheus.yml` | `ServiceMonitor` object |
| `rules/*.yml` file + `/-/reload` | `PrometheusRule` object |
| `provisioning/dashboards/` folder | ConfigMap labelled `grafana_dashboard: "1"` |
| `static_configs` targets | Kubernetes service discovery: one target per **pod** |
| you edit the config | the **operator** writes it and reloads Prometheus |

---

## Golden rule

**Describe what to monitor next to the app, and let the operator wire it.**
The ServiceMonitor, the rules and the dashboard live in the app's folder and namespace.  
They ship with the app, and they disappear with it.

## Prerequisites

    kubectl config current-context    # docker-desktop
    kubectl get nodes                 # one node, Ready
    helm version                      # v3.x or v4.x
    kind version                      # see Step 2 if you do not have kind
    docker compose -p obs-lab ls      # nothing running, or run "docker compose down" in ../10-slos

Docker Desktop needs about **4 GB** of memory free for this lab.

---

## Starting checks

    kubectl get ns monitoring items   # NotFound for both
    helm list -A                      # no "kps" release

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
    helm repo update prometheus-community
    helm upgrade --install kps prometheus-community/kube-prometheus-stack \
      --version 96.0.0 -n monitoring --create-namespace -f values.yaml --wait
    docker build -t obs-lab/items-app:1.0 ../app
    kind load docker-image obs-lab/items-app:1.0 --name desktop
    kubectl apply -k k8s/

---

## Step 1: Install the stack

Read `values.yaml` first.  
It holds only what differs from the chart's defaults: short names, a 15-second scrape interval, the Grafana sidecar settings, and four components switched off because Docker Desktop's Kubernetes cannot expose them.

**Do**

    helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
    helm repo update prometheus-community
    helm upgrade --install kps prometheus-community/kube-prometheus-stack \
      --version 96.0.0 -n monitoring --create-namespace -f values.yaml --wait
    kubectl -n monitoring get pods
    kubectl get crd | grep monitoring.coreos.com

Then, in a **second terminal** (port-forwards run in the foreground):

    kubectl -n monitoring port-forward svc/kps-prometheus 9091:9090

and back in the first one:

    PROM_URL=http://localhost:9091 ../lab-env/q 'count by (job) (up == 1)'
    PROM_URL=http://localhost:9091 ../lab-env/q 'ALERTS{alertstate="firing"}'

**Expect**

- `--wait` returns after a minute or two (the first time, the images are pulled).
- Six pods `Running`: `alertmanager-kps-alertmanager-0`, `kps-grafana-...` (3/3: Grafana and two sidecars), `kps-kube-state-metrics-...`, `kps-operator-...`, `kps-prometheus-node-exporter-...`, `prometheus-kps-prometheus-0`.
- 10 CRDs: `prometheuses`, `alertmanagers`, `servicemonitors`, `podmonitors`, `prometheusrules`, `probes`, `scrapeconfigs`, ...
- Targets up for `apiserver`, `kubelet`, `coredns`, `node-exporter`, `kube-state-metrics`, `kps-prometheus`, `kps-alertmanager`, `kps-operator`, `kps-grafana`: the cluster already monitors itself.
- One firing alert: `Watchdog`.  
  It always fires, on purpose.  
  If it ever stops reaching the receivers, the alerting pipeline is broken.

**Why**

The chart is a whole monitoring platform in one release: about 30 PrometheusRule objects (`kubectl get prometheusrules -A`) and 25 dashboards come with it.  
Prometheus itself is not a Deployment you wrote: it is a `Prometheus` object (`kubectl -n monitoring get prometheus`), and the operator turns that object into a StatefulSet, a config and a rule file.  
You change Prometheus by changing objects, and the operator does the rest.

---

## Step 2: Deploy the items app

The app is the same image as in the Compose labs.  
Docker Desktop's Kubernetes runs in its own node container, so it cannot see the images Docker built: you **load** the image into the node.

**Do**

    docker build -t obs-lab/items-app:1.0 ../app
    kind load docker-image obs-lab/items-app:1.0 --name desktop
    kubectl apply -k k8s/
    kubectl -n items get pods
    kubectl -n items get svc items-app --show-labels

No `kind` command?  
Import the image through the node container instead:

    docker save obs-lab/items-app:1.0 | docker exec -i desktop-control-plane ctr -n k8s.io images import -

**Expect**

- `kind load` prints `Image: "obs-lab/items-app:1.0" ... not yet present on node "desktop-control-plane", loading...`.
- In namespace `items`: two `items-app` pods, `mongodb`, `loadgen`, all `Running`.
- The Service carries the label `app.kubernetes.io/name=items-app`, and its port is **named** `http`.

**Why**

`k8s/kustomization.yaml` lists everything the app brings: the namespace, Mongo, the app, the load generator, and two monitoring objects you read in the next steps.  
It also turns `load.js` and the dashboard JSON into ConfigMaps.  
Two replicas on purpose: each pod becomes its own target.

---

## Step 3: The ServiceMonitor

Read `k8s/servicemonitor.yaml`.  
It says: "find Services labelled `app.kubernetes.io/name=items-app` in namespace `items`, and scrape their endpoints on the port named `http`, at `/metrics`, every 15 seconds".

**Do**

    kubectl -n items get servicemonitor
    PROM_URL=http://localhost:9091 ../lab-env/q 'up{job="app"}'
    PROM_URL=http://localhost:9091 ../lab-env/q 'sum by (pod) (rate(http_requests_total{job="app"}[2m]))'
    kubectl -n monitoring get secret prometheus-kps-prometheus -o jsonpath='{.data.prometheus\.yaml\.gz}' \
      | base64 -d | gunzip | grep -A3 'job_name: serviceMonitor/items'

**Expect**

- Two `up{job="app"}` series, value 1, labelled with `namespace="items"`, `pod="items-app-..."`, `service="items-app"`, `endpoint="http"` and an `instance` that is the **pod IP** (`10.244.0.x:3000`).
- Requests split across both pods.
- A generated scrape job called `serviceMonitor/items/items-app/0`, with `kubernetes_sd_configs` with `role: endpoints`, in namespace `items`.

**Why**

The operator read the ServiceMonitor, wrote a scrape job with Kubernetes service discovery into the Prometheus config secret, and reloaded Prometheus.  
Discovery goes from the Service to its endpoints, so every **ready pod** is a target, with its pod name as a label.  
Scale the Deployment, or roll it, and the targets follow with no edit.

The relabeling at the bottom of the ServiceMonitor sets `job="app"`: without it the job would be `items-app` (the Service name), and Lab 5's queries, rules and dashboard would find nothing.

---

## Step 4: The label that decides everything

A ServiceMonitor is only read if the `Prometheus` object **selects** it.

**Do**

    kubectl -n monitoring get prometheus kps-prometheus \
      -o jsonpath='{.spec.serviceMonitorSelector}{"\n"}{.spec.ruleSelector}{"\n"}'
    kubectl -n items label servicemonitor items-app release-
    PROM_URL=http://localhost:9091 ../lab-env/q 'up{job="app"}'

Run the last command again every 15 seconds or so.  
Once the targets are gone, put the label back:

    kubectl apply -k k8s/
    PROM_URL=http://localhost:9091 ../lab-env/q 'up{job="app"}'

**Expect**

- Both selectors are `{"matchLabels":{"release":"kps"}}`.
- `kubectl label ... release-` removes the label (`servicemonitor.monitoring.coreos.com/items-app unlabeled`).
- Within about a minute `up{job="app"}` returns `(no data)`.  
  No error, no warning anywhere: the ServiceMonitor still exists, and nothing reads it.
- After `kubectl apply -k`, the two targets come back within a minute or two.

**Why**

This is the most common "my ServiceMonitor does nothing" problem.  
The chart installs Prometheus with "select only objects labelled `release: <release name>`", so that two Prometheus releases in one cluster do not pick up each other's monitors.  
Every ServiceMonitor and PrometheusRule in this lab carries `release: kps`.  
The other way out is `prometheus.prometheusSpec.serviceMonitorSelectorNilUsesHelmValues: false` in `values.yaml`: this Prometheus then selects **every** ServiceMonitor.

---

## Step 5: Rules and an alert, as an object

Read `k8s/prometheusrule.yaml`: Lab 5's three RED recording rules, and an alert on the error ratio.

**Do**

    PROM_URL=http://localhost:9091 ../lab-env/q 'job_route:http_requests:rate5m'

Then make **one request** turn on chaos.  
In a third terminal:

    kubectl -n items port-forward svc/items-app 8001:80

and back in the first one:

    curl -s -X PUT localhost:8001/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.5}'
    for p in $(kubectl -n items get pods -l app.kubernetes.io/name=items-app -o name); do
      echo "$p $(kubectl -n items exec $p -- wget -qO- localhost:3000/chaos)"
    done
    PROM_URL=http://localhost:9091 ../lab-env/q 'sum by (pod) (rate(http_requests_total{job="app", status=~"5.."}[2m]))'

Wait two or three minutes, then:

    PROM_URL=http://localhost:9091 ../lab-env/q 'ALERTS{alertname="ItemsHighErrorRate"}'
    kubectl -n monitoring exec alertmanager-kps-alertmanager-0 -c alertmanager -- \
      amtool alert query --alertmanager.url=http://localhost:9093

**Expect**

- The recording rule returns rates for `route="/items"` and `route="/"`.
- Only **one** pod says `{"errorRate":0.5,...}`; the other says `{"errorRate":0,...}`.  
  Only that pod has 5xx in Prometheus.
- `ItemsHighErrorRate` goes `pending`, then `firing` after 2 minutes, for `route="/items"`.
- Alertmanager lists `Watchdog` and `ItemsHighErrorRate` with the summary `/items: 20% of requests fail` (about 20 %: half the requests reach the bad pod, and it fails half of them).

Now reset the app.  
The chaos setting lives in the memory of one pod, so new pods start clean:

    kubectl -n items rollout restart deployment/items-app
    kubectl -n items rollout status deployment/items-app

**Why**

The PrometheusRule became a rule file under `/etc/prometheus/rules/prometheus-kps-prometheus-rulefiles-0/` in the Prometheus pod, and Prometheus was reloaded for you.  
The per-pod chaos is a real lesson in disguise: with replicas, "the app" is several processes.  
A `sum by (pod)` query finds the bad one; the `job`-level ratio only says "something is wrong".

The chart's Alertmanager config sends everything to a receiver called `null`: it fires, and nobody is told.  
Real receivers go in `values.yaml` under `alertmanager.config` (Lab 6's routes and receivers fit there unchanged), or in `AlertmanagerConfig` objects.

---

## Step 6: Dashboards from ConfigMaps

In a fourth terminal:

    kubectl -n monitoring port-forward svc/kps-grafana 3001:80

**Do**

    kubectl get configmap -A -l grafana_dashboard=1 | wc -l
    kubectl -n items get configmap items-red-dashboard -o jsonpath='{.metadata.annotations.grafana_folder}{"\n"}'
    curl -s -u admin:admin 'localhost:3001/api/search?query=Items' | jq -r '.[] | "\(.title) | \(.folderTitle)"'

Open <http://localhost:3001> (admin / admin): **Dashboards > Observability Lab > Items app: RED**, then **Kubernetes / Compute Resources / Namespace (Pods)** with namespace `items`.

**Expect**

- 26 ConfigMaps (plus a header line): the chart's 25 dashboards and yours.
- `Observability Lab`: the value of the `grafana_folder` annotation.
- `Items app: RED | Observability Lab`.
- The RED dashboard works unchanged; its CPU and memory panels show one line per pod.  
  The Kubernetes dashboard shows the two `items-app` pods, Mongo and `loadgen`.

**Why**

Grafana's pod has a sidecar container that watches for ConfigMaps labelled `grafana_dashboard: "1"` in every namespace (`searchNamespace: ALL` in `values.yaml`) and writes them to a folder Grafana reads: the same file provisioning as Lab 7, but filled from the cluster.  
The folder comes from the `grafana_folder` annotation, which only works with `provider.foldersFromFilesStructure: true`.  
Without it, every dashboard lands in **General**.

---

## End of Session 11: checkpoint

- [ ] `helm list -n monitoring` shows `kps`, `deployed`
- [ ] `up{job="app"}` has one series per `items-app` pod
- [ ] `job_route:http_requests:rate5m` has data
- [ ] **Items app: RED** is in the **Observability Lab** folder in Grafana

Session 12 (`../12-automate-it/`) goes back to the Compose stack.  
It does not need the cluster: clean up to free memory.

## Cleanup

Stop the port-forwards (Ctrl-C in each terminal), then:

    kubectl delete -k k8s/
    helm uninstall kps -n monitoring
    kubectl delete namespace monitoring

Helm does not delete CRDs.  
To remove them too:

    kubectl get crd -o name | grep monitoring.coreos.com | xargs kubectl delete

The images Kubernetes pulled stay in Docker.  
If you stop here, remove them by ID (Docker lists them as `name@digest`, so removing by `name:tag` misses them), and the chart repo:

    docker image ls --format '{{.ID}} {{.Repository}}' \
      | grep -E 'quay.io/prometheus|kiwigrid/k8s-sidecar|kube-webhook-certgen|kube-state-metrics' \
      | awk '{print $1}' | sort -u | xargs docker image rm -f
    helm repo remove prometheus-community

---

## Troubleshooting

| Symptom | Check |
|---|---|
| App pods `ErrImageNeverPull` or `ErrImagePull` | The image is not in the node: run `kind load docker-image ...` (Step 2). `kind get clusters` must list `desktop` |
| `kind load`: `no nodes found for cluster "desktop"` | Docker Desktop runs Kubernetes in kubeadm mode: there, the node sees Docker's images, and you can skip the load |
| `up{job="app"}` has no data | Does the ServiceMonitor have `release: kps`? Does the Service's port have the **name** `http`? Do the Service's labels match `spec.selector`? |
| Targets show `job="items-app"` | The `relabelings` at the bottom of the ServiceMonitor are missing |
| The rule exists in the cluster but not in Prometheus | The PrometheusRule lacks `release: kps`. `kubectl -n monitoring logs deploy/kps-operator \| tail` shows rejected rules |
| The dashboard lands in General | `provider.foldersFromFilesStructure: true` is missing from `values.yaml`; `helm upgrade` again |
| `port-forward` stops with `lost connection to pod` | The pod was replaced (a `helm upgrade` or a rollout). Start the port-forward again |
| `etcd`, `scheduler` targets down on another cluster | They listen on 127.0.0.1 on the control plane; this lab disables them in `values.yaml` |
| Pods `Pending` | Not enough memory for Docker Desktop: `kubectl describe pod` shows `Insufficient memory` |

## Done when you can, without looking

- [ ] install kube-prometheus-stack with a values file, and say what each component does
- [ ] write a ServiceMonitor for a Service, with the right labels and port name
- [ ] explain the `release` label selector, and the two ways to deal with it
- [ ] turn a rule file into a PrometheusRule
- [ ] ship a dashboard as a ConfigMap, into a chosen folder
- [ ] explain why a Kubernetes target is a pod, and what that changes for queries

## Stretch ideas

- Scale to 4 replicas (`kubectl -n items scale deploy/items-app --replicas 4`) and watch the targets follow.
- Replace the ServiceMonitor with a **PodMonitor** that selects the pods directly.  
  When would you prefer one over the other?
- Move Lab 6's routes and webhook receivers into `alertmanager.config` in `values.yaml`, run the webhook receiver as a Deployment, and see `ItemsHighErrorRate` arrive.
- Add Lab 10's SLO rules as a second PrometheusRule, with `job="app"` filters.
