# Session 1: Metrics basics

**Work from this directory:** `cd 01-metrics-basics`

**Goal:** run **Prometheus** on its own, watch it **scrape** its own metrics, and learn to read what it collects: the exposition format, labels, and the three metric types you meet everywhere: **counters**, **gauges** and **histograms**.  
On the way: the pull model, the HTTP API, and a safe way to change the configuration.

**Starting state:** nothing from this repo running.  
**Ending state:** Prometheus running on `localhost:9090`, with one healthy target and one that is down on purpose.

Read `compose.yaml`, then `prometheus/prometheus.yml`.

---

## Golden rule

**Check a configuration before you load it.**

    docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml

A bad file is refused on reload, but a bad file on a restart stops Prometheus from starting at all.

## Prerequisites

    docker compose version       # Compose v2.20 or later
    curl --version
    jq --version

Port **9090** must be free.

---

## The three signals

Everything in this repo collects one of three kinds of data:

| Signal | Answers | Example | Tool in this repo |
|---|---|---|---|
| **Metrics** | *How much, how often, how fast?* Numbers over time, cheap to keep for months | 5 requests/s, p95 = 40 ms | Prometheus (Labs 1–7, 10–12) |
| **Logs** | *What happened, exactly?* One line per event, with details | `POST /items 500 "cannot read items"` | Loki (Lab 8) |
| **Traces** | *Where did the time go?* One request followed through every service | 3 ms in Express, 37 ms in MongoDB | Tempo (Lab 9) |

Metrics tell you **that** something is wrong, logs and traces tell you **why**.  
This lab starts with metrics, because alerts and dashboards are built on them.

---

## Starting checks

    docker ps --format '{{.Names}}'       # nothing named obs-lab-*

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d

---

## Step 1: Prometheus and its targets

**Do**

    docker compose up -d
    docker compose ps
    curl -s localhost:9090/-/ready

Then open <http://localhost:9090/targets> in a browser.

**Expect**

- `prometheus` is `Up`, and `/-/ready` answers `Prometheus Server is Ready.`
- Two targets:
  - `prometheus` → `localhost:9090` is **UP**.
  - `node` → `node-exporter:9100` is **DOWN**, with an error like `lookup node-exporter ... no such host`.

**Why**

Prometheus **pulls**: every `scrape_interval` (15 s here) it sends an HTTP `GET /metrics` to every **target** and stores what comes back.  
A target is just a host and port that serves metrics.  
Each `job_name` groups targets that do the same thing.

The `node` target is down because nothing runs there yet; Lab 2 starts it.  
Pulling has a useful side effect: **Prometheus always knows when a target stopped answering**.  
A system that pushes its metrics cannot tell "all quiet" from "dead".

---

## Step 2: What a scrape returns

**Do**

    curl -s localhost:9090/metrics | grep -A2 '^# HELP prometheus_http_requests_total'
    curl -s localhost:9090/metrics | grep -A2 '^# HELP go_goroutines'
    curl -s localhost:9090/metrics | grep 'prometheus_http_request_duration_seconds' | grep 'handler="/metrics"'

**Expect**

    # HELP prometheus_http_requests_total Counter of HTTP requests.
    # TYPE prometheus_http_requests_total counter
    prometheus_http_requests_total{code="200",handler="/"} 0

    # HELP go_goroutines Number of goroutines that currently exist.
    # TYPE go_goroutines gauge
    go_goroutines 35

    prometheus_http_request_duration_seconds_bucket{handler="/metrics",le="0.1"} 6
    ...
    prometheus_http_request_duration_seconds_bucket{handler="/metrics",le="+Inf"} 6
    prometheus_http_request_duration_seconds_sum{handler="/metrics"} 0.0153
    prometheus_http_request_duration_seconds_count{handler="/metrics"} 6

**Why**

This is the **exposition format**: plain text, one sample per line.

    metric_name{label="value",other="value"}  number

The **name** says what is measured; the **labels** say which one.  
Each unique combination of name and labels is one **time series**.  
`HELP` is the description, `TYPE` the kind of metric:

| Type | Behaviour | Use it for | Read it with |
|---|---|---|---|
| **counter** | Only goes up (back to 0 when the process restarts). Name ends in `_total` | requests, errors, bytes sent | `rate()`, never the raw value |
| **gauge** | Goes up and down | memory in use, queue length, items stored | the value itself |
| **histogram** | Counts observations into buckets, plus `_sum` and `_count` | request duration, response size | `histogram_quantile()` (Lab 4) |

Histogram buckets are **cumulative**: `le="0.1"` counts everything that took **0.1 s or less**, so every bucket includes the ones before it, and `le="+Inf"` always equals `_count`.

---

## Step 3: The HTTP API, and the `q` helper

**Do**

    curl -s localhost:9090/api/v1/query --data-urlencode 'query=up' | jq
    ../lab-env/q 'up'
    ../lab-env/q 'up == 0'

**Expect**

- The raw JSON: `"resultType": "vector"`, and one result per target, each with a `metric` (its labels) and a `value` (`[<unix time>, "<value>"]`).
- The helper prints the same, one line per series:

      up{instance="node-exporter:9100",job="node"}  0
      up{instance="localhost:9090",job="prometheus"}  1

- `up == 0` keeps only the `node` line.

**Why**

`up` is not exposed by any target: Prometheus **adds** it after every scrape, `1` if the scrape worked and `0` if not.  
It is the first thing to alert on.  
Prometheus also adds two labels to every series: `job` (from `job_name`) and `instance` (the target address).

`/api/v1/query` is what Grafana, scripts and the expression browser use.  
The labs from here on use `../lab-env/q '<expression>'`, a short script that runs this same `curl` and formats the result.  
Read it: it is 30 lines.

The same queries work in the UI: <http://localhost:9090/query>.  
Try the **Graph** tab there for every query in this lab.

---

## Step 4: Counters need `rate()`

**Do**

    ../lab-env/q 'prometheus_http_requests_total{handler="/metrics"}'
    ../lab-env/q 'prometheus_http_requests_total{handler="/metrics"}[1m]'
    ../lab-env/q 'rate(prometheus_http_requests_total{handler="/metrics"}[1m])'

**Expect**

- The first is a single, growing number: how many times `/metrics` was requested since Prometheus started.
- The second is a **range vector**: the raw samples of the last minute, shown as `value@time`, 15 seconds apart:

      prometheus_http_requests_total{...}  14@1796981484 15@1796981499 16@1796981514 17@1796981529

- The third is about `0.067`: one scrape every 15 s = 1/15 per second.

**Why**

The raw value of a counter depends on when the process started, so on its own it says nothing.  
`rate(counter[1m])` takes the samples of the last minute and returns the **average increase per second**.  
It also handles **resets**: when a process restarts and its counter falls back to 0, `rate()` treats the drop as a restart, not as a negative rate.

`[1m]` must contain at least **two samples**, so it must be longer than the scrape interval.  
A common rule: at least 4 × the scrape interval, so `[1m]` with a 15 s interval.

---

## Step 5: Gauges, and how many series you store

**Do**

    ../lab-env/q 'go_goroutines'
    ../lab-env/q 'process_resident_memory_bytes / 1024 / 1024'
    ../lab-env/q 'prometheus_tsdb_head_series'
    ../lab-env/q 'count by (job) ({__name__=~".+"})'

**Expect**

- `go_goroutines` around 30–40; run it again and it may go up or down.
- Prometheus's memory in MiB: roughly 50–150.
- Around 800 series for `job="prometheus"`, and exactly 5 for `job="node"`: the target is down, so it only has `up` and the four `scrape_*` series Prometheus adds for every target.

**Why**

A gauge is read as it is: no `rate()`.  
You can do arithmetic on it (`/ 1024 / 1024`).

Every unique label combination is stored as its own series, so **series count is the main cost** of Prometheus: memory, disk and query speed.  
A label whose values never stop growing (user IDs, raw URLs, timestamps) creates a new series for every new value.  
That is called a **cardinality explosion**, and Lab 3 shows how to avoid it in your own code.

---

## Step 6: Change the configuration safely

**Do**

Scrape every 5 seconds instead of 15:

    sed -i.bak 's/scrape_interval: 15s /scrape_interval: 5s /' prometheus/prometheus.yml
    docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml
    curl -s -X POST localhost:9090/-/reload
    curl -s localhost:9090/api/v1/status/config | jq -r .data.yaml | grep -m1 scrape_interval

Now break it on purpose:

    sed -i.bak 's/scrape_interval: 5s /scrape_interval: 5 seconds /' prometheus/prometheus.yml
    docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml
    curl -s -X POST localhost:9090/-/reload
    ../lab-env/q 'up'
    sleep 15; ../lab-env/q 'prometheus_config_last_reload_successful'

Put the original back:

    sed -i.bak 's/scrape_interval: 5 seconds /scrape_interval: 15s /' prometheus/prometheus.yml
    rm prometheus/prometheus.yml.bak
    curl -s -X POST localhost:9090/-/reload

**Expect**

- `SUCCESS: ... is valid prometheus config file syntax`, then the running config shows `scrape_interval: 5s`.
- With the broken file: `FAILED: ... unknown unit " seconds" in duration`, and the reload answers `failed to reload config: ...`.
- `up` still works: Prometheus **kept the last good configuration**.
- `prometheus_config_last_reload_successful` is `0`.

**Why**

`--web.enable-lifecycle` (in `compose.yaml`) turns on `POST /-/reload`, which re-reads the files without a restart and without losing data.  
A file that does not parse is refused, and the old configuration stays in use.  
Sending `SIGHUP` to the process (`docker compose kill -s HUP prometheus`) does the same.

`prometheus_config_last_reload_successful == 0` is worth an alert: it means the file on disk is **not** what Prometheus is running, and the next restart will fail.  
`promtool check config` catches this before it happens, so run it in CI too.

The config folder is mounted as a **folder** (`./prometheus:/etc/prometheus`), not as a single file.  
Editors and `sed -i` replace a file with a new one, and a single-file mount would keep showing the old one inside the container.

---

## End of Session 1: checkpoint

    ../lab-env/q 'up'
    ../lab-env/q 'prometheus_config_last_reload_successful'      # 1

Session 2 (`../02-exporters/`) adds the app and the exporters to this same stack: leave Prometheus running.

## Cleanup

Only if you stop here:

    docker compose down            # keeps the data volume
    docker compose down --volumes  # removes it too

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `Bind for 0.0.0.0:9090 failed: port is already allocated` | Another Prometheus is running: `docker ps --filter publish=9090` |
| `rate()` returns `(no data)` | The range holds fewer than two samples: wait 30 s after starting, or use a longer range |
| The reload answers `Lifecycle API is not enabled` | `--web.enable-lifecycle` is missing from `command:` in `compose.yaml` |
| A change to `prometheus.yml` is not picked up | You did not reload. Check `curl -s localhost:9090/api/v1/status/config` |
| `jq: command not found` | `brew install jq` |

## Done when you can, without looking

- [ ] explain the pull model, and why it makes "target down" easy to detect
- [ ] read a line of the exposition format: name, labels, value
- [ ] say which of counter, gauge and histogram to use for a measurement, and how to read each one
- [ ] explain why `rate()` is used on counters, and how long its range must be
- [ ] explain what `up` is and where it comes from
- [ ] change the config, check it with `promtool`, and reload it without a restart

## Stretch ideas

- Add `scrape_timeout: 2s` to the `node` job and compare the error on the targets page.
- Query `scrape_samples_scraped` and `scrape_duration_seconds`: how many samples each target returns and how long it takes.
- Open <http://localhost:9090/tsdb-status>: which metric names have the most series?
