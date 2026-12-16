# Session 4: PromQL

**Work from this directory:** `cd 04-promql`

**Goal:** answer real questions about the app with **PromQL**: how much traffic, how many errors, how slow (p95 per route), which container is the busiest, how today compares with ten minutes ago, and when the database will hold 10,000 items.  
You learn selectors, `rate`, aggregation with `by` and `without`, ratios, `histogram_quantile`, `topk`, `offset` and subqueries.

**Starting state:** the Session 3 stack running, for at least 15 minutes if possible (Step 6 compares with the past).  
**Ending state:** the same stack, fault injection back to zero.

Nothing new runs in this lab: `compose.yaml` and `prometheus/` are the same as Session 3's, so the lab also works on its own.

---

## Golden rule

**`rate()` first, then aggregate.** `sum(rate(x[5m]))`, never `rate(sum(x)[5m])`: summing counters first hides the restarts that `rate()` needs to see.

## Prerequisites

    ../lab-env/q 'up{job="app"}'     # 1

Every query in this lab also works in the UI: <http://localhost:9090/query>.  
Use the **Graph** tab for the ones that change over time.

---

## Starting checks

    docker compose ps --format '{{.Service}}\t{{.Status}}'

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Make the app misbehave a little

**Do**

    curl -s localhost:8000/chaos
    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.1,"delayMs":200}'

Wait **5 minutes** before Step 4, so the 5-minute windows only hold the new behaviour.  
Steps 2 and 3 can be done meanwhile.

**Expect**

- `{"errorRate":0,"delayMs":0}`, then `{"errorRate":0.1,"delayMs":200}`.

**Why**

`/chaos` (in `../app/observability/chaos.js`) is a fault-injection switch for the `/items` routes: 10 % of the requests now fail with `500`, and every request waits 100–300 ms (200 ms ± 50 %) before it is handled.  
Real systems fail like this: partly, and slowly.  
The rest of this lab measures it.

---

## Step 2: Selectors

**Do**

    ../lab-env/q 'http_requests_total{route="/items"}'
    ../lab-env/q 'http_requests_total{route!="other", status=~"2..|5.."}'
    ../lab-env/q 'http_requests_total{route="/items"}[1m]'
    ../lab-env/q '{job="app", __name__=~"http_.+_count"}'

**Expect**

- One line per method/status combination of `/items`, including `status="500"` now.
- The `=~` query: `2xx` and `5xx` only, no `route="other"`.
- The range vector: each series with its last four samples.
- The `__name__` query: every `http_*_count` series of the app.

**Why**

| Matcher | Means |
|---|---|
| `label="v"` | equal |
| `label!="v"` | not equal (also matches series **without** the label) |
| `label=~"re"` | regex match, **anchored**: `"2.."` matches `200`, not `1200` |
| `label!~"re"` | regex does not match |

The metric name is a label too (`__name__`).  
An **instant vector** has one value per series; a **range vector** (`[1m]`) has every sample in the window.  
Graphs and alerts need instant vectors, so range vectors are always passed to a function (`rate`, `max_over_time`...).

---

## Step 3: `rate`, and aggregating with `by` and `without`

**Do**

    ../lab-env/q 'sum by (status) (rate(http_requests_total[1m]))'
    ../lab-env/q 'sum without (instance, job, method) (rate(http_requests_total[1m]))'
    ../lab-env/q 'sum(increase(http_requests_total{status="500"}[5m]))'
    ../lab-env/q 'irate(http_requests_total{route="/items",status="200"}[1m])'

**Expect**

- Requests per second by status: about `4.5` for `200`, about `0.5` for `500`.
- The `without` query keeps `route` and `status`.
- About 150 failed requests in 5 minutes (once Step 1 has been on that long).
- `irate` close to `rate`, but it jumps around more if you graph it.

**Why**

`sum by (a, b)` keeps only `a` and `b`; `sum without (a, b)` keeps everything **except** `a` and `b`.  
`without` is safer in shared rules: a label added later (a `region`, say) is kept instead of silently summed away.

| Function | Returns | Use for |
|---|---|---|
| `rate(x[5m])` | average per-second increase over the window | graphs, alerts: the default |
| `irate(x[5m])` | per-second increase between the **last two** samples | zooming into spikes; too jumpy for alerts |
| `increase(x[5m])` | total increase over the window (`rate × 300`) | "how many in the last 5 minutes" |

`increase()` can return fractions (`149.7`): Prometheus extrapolates to the edges of the window.  
That is expected.

---

## Step 4: Ratios: the error rate

**Do**

    ../lab-env/q 'sum(rate(http_requests_total{status=~"5.."}[5m])) / sum(rate(http_requests_total[5m]))'
    ../lab-env/q 'sum by (route) (rate(http_requests_total{status=~"5.."}[5m])) / sum by (route) (rate(http_requests_total[5m]))'

**Expect**

- About `0.09`: 9 % of **all** requests fail.
- One line: `{route="/items"} 0.1`, 10 % of `/items` requests.

**Why**

Divide two aggregated rates to get a **ratio** that does not depend on the traffic: 10 % is 10 % at 5 requests per second or at 5,000.  
Alerts on ratios do not need re-tuning when traffic grows.

The whole-app ratio is lower because `route="other"` and `/healthz` never fail.  
A binary operator matches series with **identical labels** on both sides: both sides are `by (route)`, so `/items` is divided by `/items`.  
Routes with no errors are missing from the left side, so they are missing from the result.  
When the labels differ, say which to match on: `a / on (route) b`, or `a / ignoring (status) b`.

---

## Step 5: Latency: averages and percentiles

**Do**

    ../lab-env/q 'sum by (route) (rate(http_request_duration_seconds_sum[5m])) / sum by (route) (rate(http_request_duration_seconds_count[5m]))'
    ../lab-env/q 'histogram_quantile(0.5, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'
    ../lab-env/q 'histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'
    ../lab-env/q 'sum(rate(http_request_duration_seconds_bucket{route="/items",le="0.25"}[5m])) / sum(rate(http_request_duration_seconds_count{route="/items"}[5m]))'

**Expect**

- The average for `/items`: about `0.2` s.
- p50 (the median) for `/items`: about `0.2` s; for `other` and `/healthz`, a few milliseconds.
- p95 for `/items`: about `0.45` s.  
  `/chaos` shows `NaN`: no request in the window.
- About `0.72`–`0.75`: three quarters of `/items` requests took 250 ms or less.

**Why**

`histogram_quantile(0.95, ...)` estimates the latency that 95 % of requests stay under.  
Its input must be `rate()` of the `_bucket` series, aggregated **keeping `le`** (the bucket bound): without `le` it cannot rebuild the histogram.

It is an **estimate**: Prometheus only knows how many requests fell **between** two bucket bounds, and assumes they are spread evenly there.  
The real p95 here is about 0.29 s (delays are spread from 100 to 300 ms), but it lies in the `0.25`–`0.5` bucket. 75 % of requests are under 0.25 s, so Prometheus places the 95th percentile 20/25 of the way through that bucket: 0.25 + 0.8 × 0.25 = **0.45 s**.  
Precision depends on where your buckets are: put a bound at your target (here `0.25`).

That is why the last query is often better than a percentile: "the share of requests faster than 250 ms" is **exact** when 0.25 is a bucket bound, and it is the form SLOs use (Session 10).

Averages hide the slow tail: the average says 0.2 s while 1 request in 20 takes over 0.29 s.  
Use percentiles or "share under X" for latency.

---

## Step 6: `topk`, `offset`, subqueries and predictions

**Do**

    ../lab-env/q 'topk(3, sum by (name) (rate(container_cpu_usage_seconds_total{name!=""}[1m])))'
    ../lab-env/q 'sum(rate(http_requests_total{status=~"5.."}[5m] offset 15m))'
    ../lab-env/q 'max_over_time(sum(rate(http_requests_total[1m]))[30m:1m])'
    ../lab-env/q 'predict_linear(items_total[30m], 3600)'
    ../lab-env/q 'absent(up{job="does-not-exist"})'

**Expect**

- The three busiest containers.  
  If Docker Desktop's Kubernetes is on, `desktop-control-plane` (the Kubernetes node) is probably first.
- The error rate 15 minutes ago: `(no data)` if Step 1 was less than 15 minutes ago.  
  No request had failed yet, so **no `5xx` series existed**: "no series" is not the same as `0`.
- The highest per-second request rate of the last 30 minutes, minute by minute: about 5, or thousands if you ran the Session 2 burst.
- How many items there will be in one hour, if the trend holds: today's count + about 60.
- `{job="does-not-exist"} 1`.

**Why**

- `topk(3, ...)` keeps the three largest series.  
  In a graph, each point can have a different top 3.
- `offset 15m` moves the query **into the past**.  
  `now / (same offset 1d)` is the classic "compared with yesterday" query.
- `expr[30m:1m]` is a **subquery**: it runs the inner instant query every minute over the last 30 minutes, giving a range vector that `max_over_time` can read.  
  Useful, but each one runs the inner query 30 times: keep them out of dashboards that refresh often, or precompute them (Session 5).
- `predict_linear(gauge[30m], 3600)` fits a straight line to the last 30 minutes and extends it one hour.  
  The classic use: "disk full in 4 hours".
- `absent()` returns `1` when nothing matches: the way to alert on a metric that **disappeared** (a missing series never crosses a threshold).

---

## Step 7: Back to normal

**Do**

    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0,"delayMs":0}'

**Expect**

- `{"errorRate":0,"delayMs":0}`.  
  Over the next 5 minutes, the error ratio falls back to 0 and p95 to a few milliseconds.

---

## End of Session 4: checkpoint

    curl -s localhost:8000/chaos      # {"errorRate":0,"delayMs":0}
    ../lab-env/q 'histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'

Session 5 (`../05-recording-alerting-rules/`) turns these queries into rules: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `histogram_quantile` returns `NaN` | No requests in the window for that series. Use a longer range, or filter the route |
| `histogram_quantile` returns one value for everything | `le` was aggregated away: it must be in `by (le, ...)` |
| A ratio returns `(no data)` | One side has no series (no errors yet). Add `or vector(0)` to the numerator for a graph |
| `vector cannot contain metrics with the same labelset` | A function dropped `__name__` and two series became identical. Aggregate first |
| `many-to-many matching not allowed` | Labels differ between the two sides: use `on (...)` or `ignoring (...)` |
| `offset` returns `(no data)` | Prometheus has no data that old yet |

## Done when you can, without looking

- [ ] write a selector with `=~` and `!=`, and explain how regexes are anchored
- [ ] choose between `rate`, `irate` and `increase`
- [ ] explain the difference between `sum by` and `sum without`
- [ ] write an error ratio per route
- [ ] write a p95 latency per route, and explain why `le` must be kept
- [ ] explain why `histogram_quantile` is an estimate, and how buckets affect it
- [ ] use `offset`, a subquery, `predict_linear` and `absent`

## Stretch ideas

- Graph `histogram_quantile(0.99, ...)` next to p95 and p50 while changing `delayMs`.  
  Which moves first?
- Write "requests per second, compared with 10 minutes ago, in percent".
- Find the busiest container over the last hour with `topk` and `avg_over_time` in a subquery.
- Try Prometheus 3's `/api/v1/format_query?query=...` on your longest query.
