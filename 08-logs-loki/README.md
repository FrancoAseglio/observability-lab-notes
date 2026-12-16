# Session 8: Logs with Loki

**Work from this directory:** `cd 08-logs-loki`

**Goal:** add the second signal, **logs**.  
The app writes one **JSON line** per request; **Grafana Alloy** collects the output of every container and pushes it to **Loki**, which indexes only a few **labels** and keeps the text compressed.  
You query it with **LogQL** (from `logcli` and from Grafana), turn log lines into numbers, and jump from an error-rate graph straight to the failing requests.

**Starting state:** the Session 7 stack running, or nothing running.  
**Ending state:** the same stack plus Loki (`:3100`) and Alloy (`:12345`), the app logging JSON, and a second dashboard, **Items app: logs**.

Read `app-settings.yaml`, then `alloy/config.alloy` (the collector, commented step by step), then `loki/loki.yml`.  
In the app, `../app/observability/logger.js` writes the lines.

> **Promtail or Alloy?** Older guides use **Promtail** to ship logs to Loki.
> Promtail has reached end of life; **Grafana Alloy** replaces it (and can
> also collect metrics and traces). This repo uses Alloy.

---

## Golden rule

**Labels are for finding streams; the line is for details.**  
A handful of labels with few values (`service`, `level`); everything else stays in the line and is filtered at query time.

## Prerequisites

    docker compose version

Ports **3100** and **12345** must be free.  
The stack now uses about 2 GB of memory.

---

## Starting checks

    docker compose ps --format '{{.Service}}' | wc -l      # 9 (Session 7)

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: JSON lines, collected

**Do**

    docker compose up -d --remove-orphans
    docker compose logs --tail 2 --no-log-prefix app
    until curl -s localhost:3100/ready | grep -q ready; do sleep 2; done; echo loki ready
    curl -s localhost:12345/api/v0/web/components | jq -r '.[] | .localID + " " + .health.state'

Open <http://localhost:12345> (Alloy's UI) and click **Graph**.

**Expect**

- App lines are now JSON:

      {"time":"2026-12-11T10:34:53.169Z","level":"info","msg":"request","method":"GET","path":"/items","route":"/items","status":200,"duration_ms":5.36}

- Loki answers `ready` (it waits about 15 s after starting).
- Five Alloy components, all `healthy`; the graph shows them connected: `discovery.docker` → `discovery.relabel` → `loki.source.docker` → `loki.process` → `loki.write`.

**Why**

The app writes to **stdout**, like any well-behaved container: it does not know Loki exists.  
Docker keeps the output; **Alloy** asks the Docker API which containers exist, reads their output, and pushes it.  
Moving logs is the collector's job, so changing log backends never means changing the app.

**Structured** (JSON) lines matter: every field has a name, so a query can filter on `status >= 500` instead of guessing with a regex.

---

## Step 2: Labels, streams and logcli

**Do**

    curl -s localhost:3100/loki/api/v1/labels | jq -c .data
    curl -s localhost:3100/loki/api/v1/label/service/values | jq -c .data
    docker compose run --rm logcli series --quiet '{service="app"}'
    docker compose run --rm logcli query --limit 3 --quiet '{service="app"}'

**Expect**

- Labels: `container`, `level`, `service`, `service_name`.
- One `service` value per container of the stack: `alertmanager`, `alloy`, `app`, ...  
  `webhook`.
- Three **streams** for the app: the same labels, one per `level` (`info`, `warn`, `error`).
- The last three app lines.

**Why**

A **stream** is one unique set of labels, like a series in Prometheus.  
Loki's index holds **only the labels**; the lines themselves are stored in compressed **chunks**, per stream.  
A query first picks streams with the labels (cheap), then reads and filters their lines (the work).

So the same cardinality rule as Session 3 applies, harder: a label with a user ID or a request path would create a stream per value, and each stream gets its own small chunks.  
`alloy/config.alloy` sets three labels (`service`, `container`, and for the app `level`); `route`, `status`, `path` and `duration_ms` stay in the line.

`logcli` is Loki's command-line client.  
It runs in a container (`profiles: ["tools"]` keeps `up` from starting it) and finds Loki through `LOKI_ADDR`.  
Compose prints `Creating ... Created` lines first: ignore them.

---

## Step 3: LogQL: find lines

**Do**

Break 20 % of the requests, as in Session 4, and wait a minute:

    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.2}'

Then:

    docker compose run --rm logcli query --limit 3 --quiet '{service="app", level="error"}'
    docker compose run --rm logcli query --limit 3 --quiet '{service="app"} |= "chaos"'
    docker compose run --rm logcli query --limit 3 --quiet --output raw '{service="app"} | json | route="/items" and duration_ms > 5'
    docker compose run --rm logcli query --limit 3 --quiet '{service="app", level="error"} | json | line_format "{{.method}} {{.path}} -> {{.status}} in {{.duration_ms}}ms"'
    docker compose run --rm logcli query --limit 3 --quiet '{service="mongodb"} | json | line_format "{{.c}} {{.msg}}"'

**Expect**

- Error lines: `"level":"error",...,"route":"/items","status":500`.
- `|= "chaos"`: the `chaos settings changed` line (level `warn`) and the `PUT /chaos` request that caused it.
- Only `/items` requests that took more than 5 ms.
- `GET /items -> 500 in 1.04ms`: the line rewritten.
- MongoDB's own lines (it logs JSON too): `NETWORK Connection ended`...

**Why**

A LogQL query is a **stream selector** followed by a **pipeline**:

| Stage | Example | Does |
|---|---|---|
| selector | `{service="app", level="error"}` | picks streams by label (uses the index) |
| line filter | `\|= "chaos"`, `!= "healthz"`, `\|~ "5\\d\\d"` | keeps lines containing (or not, or matching) text: fast, no parsing |
| parser | `\| json`, `\| logfmt`, `\| pattern` | turns the line's fields into temporary labels |
| label filter | `\| status >= 500`, `\| route="/items"` | filters on those fields, with numbers compared as numbers |
| formatter | `\| line_format "{{.method}} ..."` | rewrites the line for reading |

Put line filters **before** the parser: they throw lines away cheaply, before Loki spends time parsing them.

---

## Step 4: LogQL: numbers from lines

**Do**

    docker compose run --rm logcli instant-query --quiet 'sum by (level) (count_over_time({service="app"}[5m]))'
    docker compose run --rm logcli instant-query --quiet 'sum by (route) (rate({service="app"} | json | status >= 500 [5m]))'
    docker compose run --rm logcli instant-query --quiet 'quantile_over_time(0.95, {service="app"} | json | route="/items" | unwrap duration_ms [5m]) by (route)'

**Expect**

- How many lines per level in the last 5 minutes: hundreds of `info`, tens of `error`.
- 5xx per second on `/items`, close to the Prometheus value (`../lab-env/q 'sum(rate(http_requests_total{status="500"}[5m]))'`).
- The p95 of `duration_ms` for `/items`, in milliseconds, computed from every single request.

**Why**

`count_over_time`, `rate`, `sum by` work like PromQL, but over **log lines** in a window.  
`unwrap duration_ms` uses a field's **value** as the sample, so `quantile_over_time` gives an **exact** percentile (no buckets), because every request is there.

Then why keep Prometheus?  
Cost.  
A metric query reads a few series; this one reads and parses every line of the window.  
Fine for a few minutes of one app, slow for a month of a hundred.  
The usual split: **metrics for dashboards and alerts, logs for the details** of what the metrics point at.  
Loki can also turn LogQL into recording rules and alerts (its ruler), for cases where no metric exists.

---

## Step 5: From the graph to the lines

**Do**

Open <http://localhost:3000/d/items-red> (`admin` / `admin`).  
On the **Error ratio by route** graph, click the `/items` line and choose **Error log lines for /items**.

Then open <http://localhost:3000/d/items-logs> directly, and try the **Route** drop-down there.

**Expect**

- The link opens **Items app: logs**, with the same time range and `Route = /items`: lines per level, 5xx per route counted from the logs, then the error lines themselves.
- Clicking a log line shows its fields (`method`, `path`, `status`, `duration_ms`...).

**Why**

This is the reason to run metrics and logs side by side: the graph says **that** 20 % of `/items` fails; one click shows **which** requests, with their details.  
The link is a **data link** in the RED dashboard's JSON:

    "url": "/d/items-logs/items-app-logs?${__url_time_range}&var-route=${__field.labels.route}"

`${__field.labels.route}` is the clicked series' `route` label, passed on as the logs dashboard's variable.  
It works because both signals use the **same names**: `route` is a Prometheus label and a JSON field in the log line.  
Agree on those names early; they are what connects the signals.

---

## Step 6: Back to normal

**Do**

    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0}'
    docker compose run --rm logcli query --limit 1 --quiet '{service="app"} |= "chaos settings changed"'

**Expect**

- The last chaos change, `{"errorRate":0,...}`, at level `warn`: who changed what, and when, is in the logs too.

---

## End of Session 8: checkpoint

    curl -s localhost:3100/loki/api/v1/label/level/values | jq -c .data     # ["error","info","warn"]
    curl -s -u admin:admin 'localhost:3000/api/search?query=' | jq -r '.[].title'

Session 9 (`../09-traces-otel/`) adds the third signal, traces: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down
    docker compose down --volumes     # also deletes the stored logs

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `Ingester not ready: waiting for 15s after being ready` | Normal for the first 15–30 s after Loki starts |
| No `service="app"` stream | Alloy refreshes its container list every minute: wait. Then `docker compose logs alloy \| grep -i error` |
| App lines are not JSON | The app was not recreated: `docker compose exec app env \| grep LOG_FORMAT` |
| `parse error` in LogQL | Label values need double quotes, and the regex escapes are doubled inside them: `\|~ "5\\d\\d"` |
| `maximum of series (500) reached` | A metric query grouped by a field with many values (`path`?). Group by `route` |
| `logcli`: `connection refused` | Use `docker compose run --rm logcli ...` from this folder: it needs the stack's network |

## Done when you can, without looking

- [ ] explain why the app writes to stdout and not to Loki
- [ ] explain what a stream is, and which fields should (not) be labels
- [ ] write a LogQL query with a selector, a line filter, `| json` and a label filter
- [ ] turn log lines into a rate, and a field into a percentile with `unwrap`
- [ ] say when to use a metric and when a log query
- [ ] build a data link from a graph to the matching log lines

## Stretch ideas

- Add a `drop` stage in `alloy/config.alloy` for MongoDB's `Connection ended` lines (Docker's health check opens one every 10 seconds).  
  How many lines per minute does it save?  
  (`count_over_time` before and after.)
- Use Grafana's **Drilldown** → **Logs** app: it shows streams, patterns and fields without writing LogQL.
- Write a Loki alerting rule (`loki/rules/fake/rules.yml`, plus a `ruler:` block in `loki.yml`) that fires on more than 10 error lines a minute.
