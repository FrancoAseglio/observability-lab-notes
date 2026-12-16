# Session 7: Grafana as code

**Work from this directory:** `cd 07-grafana-as-code`

**Goal:** add **Grafana** and configure it **only from files**: the data sources and a RED dashboard for the app are **provisioned** at start, so a new Grafana, on a laptop or in production, comes up identical.  
You use the dashboard's variable and annotations, see why the UI cannot save over a provisioned dashboard, change it the right way (in the file), and learn what is lost when Grafana's own storage goes away.

**Starting state:** the Session 6 stack running, or nothing running.  
**Ending state:** the same stack plus Grafana on <http://localhost:3000> (`admin` / `admin`), with the **Items app: RED** dashboard.

Read `grafana/provisioning/datasources/datasources.yml`, `grafana/provisioning/dashboards/dashboards.yml`, then the `grafana:` service in `compose.yaml`.  
`grafana/dashboards/items-red.json` is the dashboard: skim it, it is long.

---

## Golden rule

**If it only exists in the UI, it does not exist.**  
Every data source and dashboard you rely on lives in a file in Git.

## Prerequisites

    docker compose version

Port **3000** must be free.  
Grafana uses about 150 MB of memory.

---

## Starting checks

    ../lab-env/q 'up'          # all targets 1

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Data sources from a file

**Do**

    docker compose up -d --remove-orphans
    curl -s localhost:3000/api/health
    curl -s -u admin:admin localhost:3000/api/datasources | jq -r '.[] | "\(.uid) \(.type) \(.url) readOnly=\(.readOnly)"'

Open <http://localhost:3000> and log in as `admin` / `admin` (skip the password change: this Grafana is thrown away all the time).

**Expect**

- `"database": "ok"` and `"version": "13.3.3"`.
- Two data sources:

      alertmanager alertmanager http://alertmanager:9093 readOnly=true
      prometheus prometheus http://prometheus:9090 readOnly=true

**Why**

At start, Grafana reads every file in `/etc/grafana/provisioning/datasources/` and creates or updates those data sources.  
Three settings matter:

- `uid: prometheus`: dashboards refer to a data source by **uid**.  
  A fixed uid makes the dashboard JSON portable between Grafanas.
- `access: proxy`: the **Grafana server** calls `http://prometheus:9090`, a name that only resolves inside the Docker network.  
  Your browser never talks to Prometheus.
- `timeInterval: 15s`: the scrape interval.  
  Grafana uses it to compute `$__rate_interval`, so `rate()` windows are always long enough.

`editable: false` makes them read-only in the UI (`readOnly=true`).

---

## Step 2: A dashboard from a file

**Do**

    curl -s -u admin:admin 'localhost:3000/api/search?query=' | jq -r '.[] | "\(.type) \(.title)"'
    curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq '{title: .dashboard.title, provisioned: .meta.provisioned, file: .meta.provisionedExternalId}'

Open <http://localhost:3000/d/items-red>.

**Expect**

- A folder `Observability Lab` and the dashboard `Items app: RED` in it.
- `"provisioned": true`, `"file": "items-red.json"`.
- The dashboard: four stats at the top (requests/s, error ratio, p95, items stored), then rate by route, error ratio, latency percentiles, the share under 250 ms, and container CPU and memory at the bottom.
- Red regions on the graphs where alerts fired in Sessions 5 and 6.

**Why**

`dashboards.yml` is a **provider**: "load every JSON file in this folder into this Grafana folder, re-read it every 10 seconds".  
The JSON is the same format the UI exports (**Edit** → **Export** → **Export as JSON**), so the usual workflow is: sketch in the UI, export, commit the file, provision it.

Each panel's query is PromQL from Sessions 3–5.  
Two details:

- `[$__rate_interval]` instead of a fixed `[5m]`: Grafana picks a window that fits the zoom level and is at least 4 × the scrape interval.
- The **Error ratio by route** panel reads the recording rule `job_route:http_requests_errors:ratio_rate5m`: cheap to draw, and the same numbers the alert uses.

---

## Step 3: Variables

**Do**

On the dashboard, open the **Route** drop-down at the top, select only `/items`, then only `/healthz`.  
Look at the URL in the browser each time.

    curl -s -u admin:admin -G localhost:3000/api/datasources/uid/prometheus/resources/api/v1/label/route/values --data-urlencode 'match[]=http_requests_total{job="app"}' | jq -c .data

**Expect**

- Every panel of the RED row follows the selection; the URL gains `var-route=%2Fitems`.
- The variable's choices: `["/chaos","/healthz","/items","other"]`.

**Why**

The variable `route` is defined in the JSON's `templating` section with the query `label_values(http_requests_total{job="app"}, route)`: its choices come **from Prometheus**, so a new route appears in the list by itself.  
Panels use it as `route=~"$route"`.  
With **All** selected Grafana sends `allValue`, `.*`, which matches every route.

The selection lives in the URL, so you can send someone a link to exactly what you are looking at.

---

## Step 4: The UI cannot save; the file can

**Do**

Try to save a change through the API, as the UI's **Save** button does:

    curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red \
      | jq '{dashboard: (.dashboard | .title = "Changed in the UI"), overwrite: true}' \
      | curl -s -u admin:admin -H 'Content-Type: application/json' -X POST localhost:3000/api/dashboards/db -d @-

Now change the file instead:

    sed -i.bak 's/"title": "Items app: RED"/"title": "Items app: RED (edited in the file)"/' grafana/dashboards/items-red.json
    sleep 15
    curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq -r .dashboard.title

Put it back:

    mv grafana/dashboards/items-red.json.bak grafana/dashboards/items-red.json

**Expect**

- `{"message":"Cannot save provisioned dashboard"}`.
- After the file change: `Items app: RED (edited in the file)`, without a restart.  
  After the `mv`, the old title returns within 10 seconds.

**Why**

`allowUiUpdates: false` makes the **file** the only source of truth.  
In the UI you can still change things to explore, but **Save** is refused and offers to export the JSON instead.  
If the UI could save, the next file update would silently overwrite those changes, or the file in Git would stop describing what is running.

The same applies to the data sources: try changing the Prometheus URL in **Connections** → **Data sources**: `Cannot update read-only data source`.

---

## Step 5: Annotations

**Do**

    curl -s -u admin:admin -H 'Content-Type: application/json' -X POST localhost:3000/api/annotations \
      -d '{"tags":["deploy"],"text":"items-app 1.0 deployed"}'
    curl -s -u admin:admin 'localhost:3000/api/annotations?tags=deploy' | jq -c '.[] | {text, tags}'

Reload the dashboard and hover over the new green marker at the bottom of a graph.  
Then switch the **Deploys** and **Firing alerts** toggles at the top off and on.

**Expect**

- `{"id":1,"message":"Annotation added"}`.
- A green vertical line at "now" on every graph, with the text `items-app 1.0 deployed`.
- The red regions are the **Firing alerts** annotation; the toggles hide and show each kind.

**Why**

Annotations mark **events** on the time axis, so you can see whether a change lines up with a deploy or an alert.  
This dashboard has two sources:

- **Deploys**: Grafana's own annotations with the tag `deploy`.  
  A deploy script or CI job posts one with a single `curl`, as above.
- **Firing alerts**: a PromQL query, `ALERTS{alertstate="firing"}`, so every alert from Session 5 appears where it fired, with no extra work.

---

## Step 6: Throw Grafana away

**Do**

    docker compose up -d --force-recreate grafana
    until curl -s localhost:3000/api/health | grep -q ok; do sleep 2; done
    curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq -r .dashboard.title
    curl -s -u admin:admin 'localhost:3000/api/annotations?tags=deploy' | jq length

**Expect**

- The dashboard is back: `Items app: RED`, same data sources.
- `0` annotations: the deploy marker is gone.

**Why**

The Grafana container has **no volume** for `/var/lib/grafana`, so recreating it deletes its database.  
Everything provisioned from files comes back on its own.  
What was stored **only** in Grafana's database (users, API annotations, dashboards someone saved in the UI) is gone.

In production, Grafana keeps its database on a volume or in PostgreSQL, so annotations and users survive.  
The provisioned parts should still be rebuildable from Git at any moment: that is the test this step runs.  
Alert annotations survived because they come from Prometheus, not from Grafana.

---

## End of Session 7: checkpoint

    curl -s -u admin:admin 'localhost:3000/api/search?query=' | jq -r '.[].title'
    docker compose ps --format '{{.Service}}' | wc -l       # 9 services

Session 8 (`../08-logs-loki/`) adds logs, in the same Grafana: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down

---

## Troubleshooting

| Symptom | Check |
|---|---|
| Panels say `No data` | The data source uid in the JSON must match `uid:` in `datasources.yml`. Then try the query in Prometheus |
| `Datasource prometheus was not found` | The provisioning file was not read: `docker compose logs grafana \| grep -i provisioning` |
| A file change does not show up | Invalid JSON is skipped: `jq . grafana/dashboards/items-red.json`, then the Grafana logs |
| Two dashboards with the same name | Two files with the same `uid`, or a copy (`.bak` is ignored, `.json` is not) |
| `Cannot save provisioned dashboard` | Expected (Step 4): export the JSON and change the file |
| Login fails with `admin` / `admin` | You changed the password, and the database kept it: `docker compose up -d --force-recreate grafana` |

## Done when you can, without looking

- [ ] provision a data source with a fixed uid, and explain `access: proxy`
- [ ] provision a folder of dashboards, and explain `allowUiUpdates: false`
- [ ] explain `$__rate_interval` and why `timeInterval` is set
- [ ] add a query variable and use it in a panel
- [ ] post a deploy annotation from a script
- [ ] say what survives a Grafana without storage, and what does not

## Stretch ideas

- Add a panel for `nodejs_eventloop_lag_p99_seconds` in the UI, export the JSON, and paste it into the file.
- Add a second variable, `status`, and a repeat: one panel per status code.
- Add `GF_AUTH_ANONYMOUS_ENABLED=true` and `GF_AUTH_ANONYMOUS_ORG_ROLE=Viewer` for a wall screen that needs no login.  
  What can an anonymous user see?
- Session 12 creates a folder and a dashboard with Terraform: compare the two ways.
