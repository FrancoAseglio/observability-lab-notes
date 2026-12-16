# Session 9: Traces with OpenTelemetry and Tempo

**Work from this directory:** `cd 09-traces-otel`

**Goal:** add the third signal, **traces**: follow single requests through the app and into MongoDB, and see **where the time goes**.  
The app uses the **OpenTelemetry** SDK; spans go to the **OpenTelemetry Collector**, then to **Tempo**.  
You search traces with **TraceQL**, jump between a log line and its trace in both directions, and read the RED metrics Tempo derives from the spans.

**Starting state:** the Session 8 stack running, or nothing running.  
**Ending state:** the same stack plus the Collector and Tempo (`:3200`); every app request traced, and every app log line carrying its `trace_id`.

Read `app-settings.yaml`, then `../app/observability/tracing.js` (the SDK setup, 30 lines), `otel-collector/config.yaml`, `tempo/tempo.yml`, and the new `trace_id` part of `alloy/config.alloy`.

---

## Golden rule

**Instrument once, with a standard; choose backends later.**  
The app speaks OTLP to a Collector it does not own.  
Changing Tempo for another tracing backend is a Collector change, not an app change.

## Prerequisites

    docker compose version
    docker info --format '{{.MemTotal}}'     # this is the heaviest lab: about 2.5 GB in use

Port **3200** must be free.

---

## Starting checks

    curl -s localhost:3100/ready          # Loki, from Session 8

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Spans leave the app

**Do**

    docker compose up -d --remove-orphans
    docker compose logs --tail 1 --no-log-prefix app
    docker compose logs --tail 2 --no-log-prefix otel-collector
    ../lab-env/q 'sum by (receiver) (rate(otelcol_receiver_accepted_spans[1m]))'
    ../lab-env/q 'sum by (exporter) (rate(otelcol_exporter_sent_spans[1m]))'

**Expect**

- The app's log lines now start with `"trace_id":"c5809e47...","span_id":"4e5fa02f..."`.
- The Collector's `debug` exporter logs a `Traces` line every few seconds.
- About **60–70 spans per second** accepted on `otlp`, and the same number sent by `otlp/tempo` (and `debug`).

**Why**

A **trace** is the story of one request; each step in it is a **span**: a name, a start, a duration, attributes, and the ID of its parent span.  
All spans of a request share one **trace ID**, passed between services in the `traceparent` HTTP header (W3C Trace Context).

`tracing.js` starts the SDK with **auto-instrumentations**: libraries that wrap `http`, `express`, `mongoose` and the `mongodb` driver and create spans for them, with no change to the route code.  
It is loaded **before** `express` is required, or there would be nothing to wrap.  
Everything else comes from standard `OTEL_*` variables (`app-settings.yaml`), the same in every language.

About 13 spans per request × 5 requests per second gives the 65 spans per second.  
Remember that number for Step 6.

The Collector's counters have no `_total` suffix: OpenTelemetry metric names are translated to Prometheus names with the newer naming rules.

---

## Step 2: One trace, end to end

**Do**

    curl -s -G localhost:3200/api/search --data-urlencode 'q={ span.http.route = "/items" }' --data-urlencode limit=3 | jq -c '.traces[] | {traceID, rootTraceName, durationMs}'

Copy one `traceID`, then:

    T=<the trace ID>
    curl -s localhost:3200/api/v2/traces/$T | jq -r '.trace.resourceSpans[].scopeSpans[] | .scope.name as $lib | .spans[] | "\(.name)  \(((.endTimeUnixNano|tonumber)-(.startTimeUnixNano|tonumber))/1e6)ms  \($lib)"'

Now open the same trace in Grafana: <http://localhost:3000/explore>, choose the **Tempo** data source, **TraceQL**, paste the ID, run.

**Expect**

- Three recent `GET /items` traces of a few milliseconds.
- About 13 spans, for example:

      GET /items                 7.2ms   @opentelemetry/instrumentation-http
      middleware - jsonParser    0.04ms  @opentelemetry/instrumentation-express
      router - /items            0.005ms @opentelemetry/instrumentation-express
      request handler - /items   5.2ms   @opentelemetry/instrumentation-express
      find items                 3.2ms   @opentelemetry/instrumentation-mongoose
      find items                 1.4ms   @opentelemetry/instrumentation-mongodb

- In Grafana, a waterfall: each span as a bar under its parent.

**Why**

The waterfall reads from top to bottom: the **server span** (`GET /items`, from `http`) covers the whole request; Express's middleware and the route handler are children; inside the handler, Mongoose's `find`, and inside that the driver's `find`.  
Two libraries instrument the same database call at two levels: you see how long Mongoose itself adds on top of the driver.

`kind` tells the role of a span: `SERVER` (handled a request), `CLIENT` (made one: here, to MongoDB), `INTERNAL` (work inside the process).

---

## Step 3: Where does the time go?

**Do**

Make `/items` slow and partly failing, and wait 30 seconds:

    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.2,"delayMs":300}'

Find a slow trace that did **not** fail, and a failed one:

    curl -s -G localhost:3200/api/search --data-urlencode 'q={ span.http.route = "/items" && duration > 300ms && status != error }' --data-urlencode limit=1 | jq -r '.traces[0].traceID'
    curl -s -G localhost:3200/api/search --data-urlencode 'q={ status = error && span.http.route = "/items" }' --data-urlencode limit=1 | jq -r '.traces[0].traceID'

Print each with the Step 2 command (or open it in Grafana).

**Expect**

- The slow trace: `GET /items` about 350 ms, `request handler - /items` about 350 ms, and the two `find items` spans **1–3 ms**.
- The failed trace: `GET /items` with `status=STATUS_CODE_ERROR`, and **no `find items` span at all**.

**Why**

The metrics of Session 4 said "p95 is 450 ms".  
The trace says **where**: not in MongoDB (3 ms), but in the handler before the database is called.  
Without traces, the database is usually the first suspect.

The failed request never reached MongoDB: the error happened before.  
A trace shows what **did not** happen too.

**TraceQL** selects spans by their attributes, inside `{ }`:

| Query | Finds traces with |
|---|---|
| `{ span.http.route = "/items" }` | a span with that attribute |
| `{ duration > 300ms }` | a span longer than 300 ms |
| `{ status = error }` | a span marked as an error |
| `{ kind = client && span.db.system.name = "mongodb" }` | a database call |
| `{ resource.service.name = "items-app" } \| rate() by (span.http.route)` | (a TraceQL **metrics** query: spans per second, per route) |

`span.` attributes belong to one span; `resource.` attributes to the whole process (`service.name`, `deployment.environment` from `OTEL_RESOURCE_ATTRIBUTES`).

---

## Step 4: From a log line to its trace, and back

**Do**

Take the failed trace's ID from Step 3:

    docker compose run --rm logcli query --limit 2 --quiet '{service="app"} | trace_id="<the trace ID>"'

In Grafana: open <http://localhost:3000/d/items-logs>, click an error line, and press **View trace** next to `trace_id`.  
In the trace, press **Related logs** at the top right.

**Expect**

- `logcli` prints the request's log line, with `"status":500`.
- **View trace** opens the trace beside the logs; **Related logs** opens the log lines of that trace.

**Why**

The same trace ID is in the span (Tempo) and in the log line (Loki), because `logger.js` reads it from the active span.  
Two provisioned settings connect them (`grafana/provisioning/datasources/datasources.yml`):

- Loki's `derivedFields`: the `trace_id` field becomes a link to Tempo.
- Tempo's `tracesToLogsV2`: a span opens a Loki query for its trace ID.

Alloy stores `trace_id` as **structured metadata**, not as a label: it is attached to the line and can be filtered (`| trace_id="..."`), but it is not in the index.  
As a label, every request would be a new stream.

In those files, `$${__value.raw}` is written with **two** dollar signs: Grafana replaces `${...}` in provisioning files with environment variables, and `$$` keeps a literal `$`.

---

## Step 5: Metrics from traces

**Do**

    ../lab-env/q 'sum by (span_name, status_code) (rate(traces_spanmetrics_calls_total{service="items-app", span_kind="SPAN_KIND_SERVER"}[5m]))'
    ../lab-env/q 'sum by (client, server, connection_type) (rate(traces_service_graph_request_total[5m]))'

In Grafana Explore, Tempo, choose **Service Graph** and run it.

**Expect**

- Requests per second per server span, split by status: `GET /items` with `STATUS_CODE_UNSET` (fine) and `STATUS_CODE_ERROR`.
- Edges of the service graph: `user` → `items-app`, and `items-app` → the database (twice: `mongodb` from Mongoose, and the container's IP from the driver, which reports the address it connected to).
- A node graph: **user → items-app → mongodb**.

**Why**

Tempo's **metrics generator** (`metrics_generator` in `tempo.yml`) turns every span into counters and histograms and **writes** them to Prometheus (`--web.enable-remote-write-receiver` in `compose.yaml`): RED metrics for every operation, without any metric code in the app.  
The **service graph** pairs client and server spans to draw who calls whom, which is how you discover dependencies nobody documented.

---

## Step 6: Sampling, and back to normal

**Do**

    ../lab-env/q 'sum(rate(otelcol_receiver_accepted_spans[5m])) * 86400'
    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0,"delayMs":0}'

**Expect**

- About **4–6 million spans a day**, from one small app at 5 requests per second.

**Why**

Tracing every request is fine in a lab, and too expensive in production.  
**Sampling** keeps a share:

| Where | How | Trade-off |
|---|---|---|
| **Head** sampling, in the SDK | `OTEL_TRACES_SAMPLER=parentbased_traceidratio`, `OTEL_TRACES_SAMPLER_ARG=0.1` | cheap, decided at the start: keeps 10 %, **blind** to errors and slowness |
| **Tail** sampling, in the Collector | the `tail_sampling` processor | waits for the whole trace, then keeps all errors and slow ones plus a share of the rest; needs memory |

`parentbased_` means: if the caller already decided (the `traceparent` header), follow its decision, so a trace is never half-sampled across services.  
Span metrics (Step 5) should be generated **before** sampling, or the rates are wrong.

---

## End of Session 9: checkpoint

    curl -s -G localhost:3200/api/search --data-urlencode 'q={ resource.service.name = "items-app" }' --data-urlencode limit=1 | jq '.traces | length'    # 1
    ../lab-env/q 'up{job=~"otel-collector|tempo"}'          # both 1

Session 10 (`../10-slos/`) puts the RED metrics to work as an SLO: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down
    docker compose down --volumes     # also deletes traces, logs and metrics

---

## Troubleshooting

| Symptom | Check |
|---|---|
| Log lines have no `trace_id` | Tracing is off: `docker compose exec app env \| grep OTEL_ENABLED` |
| No traces in Tempo | `docker compose logs otel-collector`: export errors? Then `rate(otelcol_exporter_send_failed_spans[5m])` |
| Tempo logs `error calling scheduler ... no jobs found` | Harmless: the background compaction worker has nothing to do |
| Search finds nothing right after a start | Tempo needs a few seconds after receiving spans. Search without a time range |
| **View trace** link is empty | `${__value.raw}` was not escaped as `$${__value.raw}` in the provisioning file |
| No `traces_*` series in Prometheus | Prometheus needs `--web.enable-remote-write-receiver`; then `docker compose logs tempo \| grep remote` |

## Done when you can, without looking

- [ ] explain trace, span, parent and trace ID, and how the ID crosses services
- [ ] explain why `tracing.js` must load before `express`
- [ ] say what the Collector adds between the app and Tempo
- [ ] read a waterfall and say where a request spent its time
- [ ] write TraceQL for slow, failed, and database spans
- [ ] link logs and traces both ways, and say why `trace_id` is not a label
- [ ] choose between head and tail sampling

## Stretch ideas

- Add a span by hand around the chaos delay in `chaos.js` with `trace.getTracer('items-app').startActiveSpan('chaos delay', ...)`, rebuild (`docker compose up -d --build app`), and see the gap in the trace get a name.
- Add the `tail_sampling` processor to the Collector: keep every trace with an error or longer than 250 ms, and 10 % of the rest.
- Turn on **exemplars** (prom-client with OpenMetrics, Prometheus `--enable-feature=exemplar-storage`) to jump from a latency graph point to one of its traces.
