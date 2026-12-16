# Session 3: Instrument the app

**Work from this directory:** `cd 03-instrument-app`

**Goal:** make the items app report on **itself**: how many requests it serves, how many fail, how long they take, and how many items it stores.  
You read the instrumentation code (`prom-client`, the Prometheus library for Node.js), switch it on, and see the series it produces.  
On the way: the **RED** method, label design, and why `route="/items"` is safe while `url="/items?page=7"` is not.

**Starting state:** the Session 2 stack running, or nothing running.  
**Ending state:** the same stack, the app with `/metrics` on, and a fourth target, `app`, up.

Read `../app/observability/metrics.js` first (80 lines, the whole lesson is there), then `app-metrics.yaml`, then the `app` job at the end of `prometheus/prometheus.yml`.

---

## Golden rule

**Label values must come from a short, fixed list.**  
Method, route template, status code: yes.  
User ID, raw URL, error message: never.

## Prerequisites

    docker compose version       # Compose v2.20 or later

Ports **8000** and **9090** must be free (or used by this stack).

---

## Starting checks

    curl -s localhost:8000/metrics        # Session 2: "Metrics are off..."

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Switch the metrics on

**Do**

    docker compose up -d --remove-orphans
    docker compose ps --format '{{.Service}}\t{{.Status}}'
    curl -s localhost:8000/metrics | grep -A4 '^# HELP http_requests_total'
    ../lab-env/q 'up'

**Expect**

- Compose recreates **only** `app` and `prometheus`; MongoDB, the exporters and the load generator keep running.
- `/metrics` now answers:

      # HELP http_requests_total HTTP requests handled, by method, route and status code.
      # TYPE http_requests_total counter
      http_requests_total{method="GET",route="/items",status="200"} 227
      http_requests_total{method="GET",route="other",status="200"} 20
      http_requests_total{method="GET",route="/healthz",status="200"} 5

- Four targets up; the new one is `app:3000`.

**Why**

The instrumentation is already in the app; `METRICS_ENABLED` decides whether it runs.  
`compose.yaml` includes **two** files as one:

    include:
      - path:
          - ../lab-env/compose.yaml      # the app as in Session 2
          - ./app-metrics.yaml           # merged over it: METRICS_ENABLED=true

The second file is an **override**: it only lists what changes.  
Compose merges it, sees the app's environment changed, and recreates that one container.

---

## Step 2: Read the instrumentation

**Do**

    sed -n '/RED metrics/,/^});/p' ../app/observability/metrics.js
    sed -n '/^function middleware/,/^}/p' ../app/observability/metrics.js

**Expect**

- A **Counter** `http_requests_total` and a **Histogram** `http_request_duration_seconds`, both with the labels `method`, `route`, `status`.
- A middleware that starts a timer when a request arrives and, when the response is **finished**, increments the counter and observes the duration with the same labels.

**Why**

This is the **RED method**, the minimum for any request-driven service:

| | Question | Series |
|---|---|---|
| **R**ate | How many requests per second? | `rate(http_requests_total[1m])` |
| **E**rrors | How many of them fail? | the same, with `status=~"5.."` |
| **D**uration | How long do they take? | `http_request_duration_seconds` (Session 4) |

The labels are set at `finish`, because only then are the status code and the matched route known.  
The histogram's `buckets` are chosen around the latencies that matter for this app (5 ms to 5 s): a histogram can only tell you "between two bounds", so put bounds where your targets are.

For machines and queues the equivalent is the **USE** method: **U**tilisation, **S**aturation, **E**rrors.  
Session 2's CPU and memory graphs were USE.

---

## Step 3: Rate, errors and duration, per route

**Do**

    ../lab-env/q 'sum by (route, status) (rate(http_requests_total[1m]))'
    ../lab-env/q 'sum(rate(http_requests_total{status=~"5.."}[1m])) or vector(0)'
    curl -s localhost:8000/metrics | grep 'http_request_duration_seconds' | grep 'method="GET",route="/items",status="200"'

**Expect**

- About **5/s** for `route="/items",status="200"`, about 0.3–0.5/s for `route="other"` (the page itself), 0.1/s for `/healthz` (Docker's health check), and a small rate for `status="201"` (the new item every minute).
- `0` errors per second.
- The `/items` histogram: most requests in the first buckets (`le="0.005"`, `le="0.01"`), the later buckets all equal to `_count`.

**Why**

The page and its CSS and JavaScript files are served by `express.static`, not by a route, so they share `route="other"`.  
Without that fallback you would have to invent a label value per file, or worse, use the URL.

`... or vector(0)` returns `0` when there is no series at all.  
Until the first 500 happens, `status=~"5.."` matches nothing, and "no data" is not the same as "zero errors" in a graph or an alert.

---

## Step 4: Why the route template, not the URL

**Do**

    ../lab-env/q 'count by (route, status) (http_requests_total)'
    for i in $(seq 50); do curl -s -o /dev/null "localhost:8000/items/$RANDOM"; curl -s -o /dev/null "localhost:8000/items?page=$i"; done
    sleep 15
    ../lab-env/q 'count by (route, status) (http_requests_total)'

**Expect**

- Before: one series per method/route/status combination.
- After 100 different URLs, **one** new combination: `route="other", status="404"` (the `/items/<number>` URLs, which match no route).  
  The `?page=` requests are counted under `route="/items"`.

**Why**

`routeOf()` uses `req.route.path`, the **template** Express matched, never `req.originalUrl`.  
Had the label been the URL, those 100 requests would have created 100 counter series **and** 100 × 13 histogram series (one per bucket, plus `_sum` and `_count`), and every new URL forever after would add 14 more.  
That is a **cardinality explosion**: Prometheus memory grows until it falls over, and the queries slow down long before.

Put high-cardinality details (user, URL, item ID) in **logs** and **traces** (Sessions 8 and 9), which are built for them.

---

## Step 5: A business metric, and the free ones

**Do**

    ../lab-env/q 'items_total'
    ../lab-env/q 'delta(items_total[5m])'
    ../lab-env/q 'rate(process_cpu_seconds_total{job="app"}[1m])'
    ../lab-env/q 'nodejs_eventloop_lag_p99_seconds'
    ../lab-env/q 'nodejs_version_info'

**Expect**

- `items_total` is the number of items in MongoDB, and goes up by about 5 every 5 minutes (the load generator adds one a minute).
- The app's own CPU (a few % of a core), close to what cAdvisor reported for the container in Session 2.
- The event loop lag: a few milliseconds.
- `nodejs_version_info{version="v22.24.0",...} 1`.

**Why**

`items_total` is a **gauge** whose value is read **at scrape time**: its `collect()` function asks MongoDB for the count when Prometheus scrapes.  
It measures something the business cares about, not the machine.  
Note that it skips the update when MongoDB is down, rather than make the scrape hang.

`delta()` is the gauge version of `increase()`: last value minus first value in the range.  
Never use `rate()` or `increase()` on a gauge: they treat every drop as a counter reset.

`collectDefaultMetrics()` adds the `process_*` and `nodejs_*` series for free.  
**Event loop lag** matters most for Node.js: when it grows, every request waits, whatever the route.

---

## End of Session 3: checkpoint

    ../lab-env/q 'up{job="app"}'                                         # 1
    ../lab-env/q 'sum by (route) (rate(http_requests_total[1m]))'

Session 4 (`../04-promql/`) uses this same stack: leave it running.  
It needs some history, so the longer it runs, the better the graphs.

## Cleanup

Only if you stop here:

    docker compose down

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `/metrics` still says "Metrics are off" | The app was not recreated: `docker compose up -d --remove-orphans` from **this** folder, then `docker compose exec app env \| grep METRICS` |
| Target `app` is down: `connection refused` | The app is restarting: `docker compose logs app` |
| `items_total` has no data | MongoDB is not connected: `curl -s localhost:8000/healthz` |
| `rate()` of the app is `(no data)` right after the restart | The counters started again at 0; wait 30 s for two samples |
| Series with `route="other"` and `status="404"` | Requests to URLs that match no route; expected after Step 4 |

## Done when you can, without looking

- [ ] name the RED metrics and the series that give each one
- [ ] explain why the counter and histogram are updated on `finish`
- [ ] explain why `route` uses the template, and what a URL label would cost
- [ ] say where high-cardinality details belong instead
- [ ] write a gauge whose value is read at scrape time
- [ ] choose between `rate()`, `increase()` and `delta()`

## Stretch ideas

- Add a counter `items_created_total` in `routes/itemRoutes.js`, rebuild with `docker compose up -d --build app`, and compare its `increase()` with `delta(items_total[...])`.
- Change the histogram's buckets to `[0.001, 0.002, 0.004, 0.008]`: what happens to the information about slow requests?
- Read `register.contentType` in the code and compare the exposition format with what `node-exporter:9100/metrics` returns.
