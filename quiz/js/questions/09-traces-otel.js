window.Quiz.questionData.push({
  "id": "traces-otel",
  "title": "Traces with OpenTelemetry and Tempo",
  "short": "Traces (OTel)",
  "description": "Lab 9: the OpenTelemetry SDK and Collector, Tempo, TraceQL, trace IDs in logs, span metrics and a service graph.",
  "questions": [
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Tracing",
      "assessmentArea": "fundamentals",
      "source": "09-traces-otel/README.md",
      "prompt": "Match each tracing term with its meaning:",
      "pairs": [
        {
          "left": "Trace",
          "right": "Everything one request did, across every component"
        },
        {
          "left": "Span",
          "right": "One timed operation inside it, such as a MongoDB find"
        },
        {
          "left": "Trace ID",
          "right": "The identifier every span of the request shares"
        },
        {
          "left": "Root span",
          "right": "The span with no parent: the incoming HTTP request"
        }
      ],
      "explanation": "In Lab 9 a `GET /items` produces about 13 spans: the HTTP server span, Express middleware and handler spans, and the MongoDB call."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Collector",
      "assessmentArea": "fundamentals",
      "source": "09-traces-otel/README.md",
      "prompt": "Why does the app send spans to the OpenTelemetry Collector instead of straight to Tempo?",
      "options": [
        "Tempo cannot receive OTLP",
        "The app only knows the Collector's address; batching, retries, sampling and the choice of backend live in the Collector's config, so they change without touching the app",
        "The Collector stores the traces",
        "It is faster for the app to send to a second process"
      ],
      "correct": 1,
      "explanation": "Lab 9's golden rule: instrument once, with a standard; choose backends later. Switching from Tempo to another OTLP backend is one exporter in `otel-collector/config.yaml`."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "SDK",
      "assessmentArea": "repo-recall",
      "source": "09-traces-otel/app-settings.yaml",
      "prompt": "Which environment variable tells the app's OpenTelemetry SDK where to send its spans in Lab 9?",
      "options": [
        "`TEMPO_URL=http://tempo:3200`",
        "`OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318`",
        "`OTEL_SERVICE_NAME=otel-collector`",
        "`TRACES_ENABLED=true`"
      ],
      "correct": 1,
      "explanation": "4318 is OTLP over HTTP (4317 is gRPC). `OTEL_SERVICE_NAME=items-app` names the service, and `OTEL_ENABLED=true` makes `server.js` load `observability/tracing.js` first."
    },
    {
      "type": "command",
      "difficulty": "Advanced",
      "category": "TraceQL",
      "assessmentArea": "artifact-application",
      "source": "09-traces-otel/README.md",
      "prompt": "Write the `curl` command that searches Tempo (localhost:3200) with the TraceQL query `{ status = error && span.http.route = \"/items\" }`, limited to 1 result, and prints the first trace ID with `jq`.",
      "placeholder": "curl -s -G localhost:3200/api/search --data-urlencode ...",
      "acceptedAnswers": [
        "curl -s -G localhost:3200/api/search --data-urlencode 'q={ status = error && span.http.route = \"/items\" }' --data-urlencode limit=1 | jq -r '.traces[0].traceID'",
        "curl -s -G localhost:3200/api/search --data-urlencode 'q={ status = error && span.http.route = \"/items\" }' --data-urlencode limit=1 | jq -r .traces[0].traceID",
        "curl -s -G localhost:3200/api/search --data-urlencode 'q={ span.http.route = \"/items\" && status = error }' --data-urlencode limit=1 | jq -r '.traces[0].traceID'"
      ],
      "canonicalAnswer": "curl -s -G localhost:3200/api/search --data-urlencode 'q={ status = error && span.http.route = \"/items\" }' --data-urlencode limit=1 | jq -r '.traces[0].traceID'",
      "explanation": "`-G` turns the `--data-urlencode` values into URL parameters. In the lab, an error trace has no MongoDB span: the chaos middleware answers before the handler runs."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Correlation",
      "assessmentArea": "repo-recall",
      "source": "09-traces-otel/README.md",
      "prompt": "In Lab 9, each JSON log line of a request carries the `trace_id` of that request, and Alloy keeps it as structured metadata, not as a label.",
      "correct": true,
      "explanation": "The logger reads the active span at the start of the request. Grafana's Loki data source turns `trace_id` into a link to Tempo, and Tempo's `tracesToLogsV2` goes back with `| trace_id=\"...\"`."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Span metrics",
      "assessmentArea": "repo-recall",
      "source": "09-traces-otel/tempo/tempo.yml",
      "prompt": "Where do `traces_spanmetrics_calls_total` and `traces_service_graph_request_total` come from in Lab 9?",
      "options": [
        "The app exposes them on `/metrics`",
        "Tempo's metrics-generator computes them from the spans and writes them to Prometheus with remote write",
        "The Collector's debug exporter",
        "Grafana computes them when the service graph is opened"
      ],
      "correct": 1,
      "explanation": "That is why Prometheus runs with `--web.enable-remote-write-receiver` in Lab 9. RED metrics from traces cover every service that is traced, even those that expose no metrics."
    },
    {
      "type": "tf",
      "difficulty": "Advanced",
      "category": "Collector",
      "assessmentArea": "repo-recall",
      "source": "09-traces-otel/README.md",
      "prompt": "The Collector's own metric for received spans is `otelcol_receiver_accepted_spans_total`.",
      "correct": false,
      "explanation": "In this Collector version, the counters are exposed without the `_total` suffix: `otelcol_receiver_accepted_spans` and `otelcol_exporter_sent_spans`. Always check the names on the real `/metrics` before writing queries."
    }
  ]
});
