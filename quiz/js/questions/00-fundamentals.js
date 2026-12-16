window.Quiz.questionData.push({
  "id": "fundamentals",
  "title": "Observability fundamentals",
  "short": "Fundamentals",
  "description": "The three signals, the pull model, metric types, RED and USE, and why cardinality matters.",
  "questions": [
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Signals",
      "assessmentArea": "fundamentals",
      "source": "README.md",
      "prompt": "Match each signal with the question it answers best:",
      "pairs": [
        {
          "left": "Metrics",
          "right": "How much, how often, how fast, over time?"
        },
        {
          "left": "Logs",
          "right": "What exactly happened in this one event?"
        },
        {
          "left": "Traces",
          "right": "Where did this request spend its time, across services?"
        },
        {
          "left": "Alerts",
          "right": "Does someone need to act now?"
        }
      ],
      "explanation": "Metrics are cheap numbers aggregated over time, logs are detailed events, traces follow one request through every component. Alerts are rules over those signals that decide when a human is told."
    },
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Pull model",
      "assessmentArea": "fundamentals",
      "source": "01-metrics-basics/README.md",
      "prompt": "Prometheus uses a pull model. What does that mean?",
      "options": [
        "Applications send their metrics to Prometheus whenever they change",
        "Prometheus reads the current values from each target's HTTP endpoint (usually `/metrics`) at a fixed interval",
        "Prometheus pulls log files from the servers over SSH",
        "Grafana pulls metrics from the apps and writes them into Prometheus"
      ],
      "correct": 1,
      "explanation": "Prometheus scrapes every target every `scrape_interval`. A failed scrape is itself information: `up` becomes 0 for that target."
    },
    {
      "type": "match",
      "difficulty": "Intermediate",
      "category": "Metric types",
      "assessmentArea": "fundamentals",
      "source": "03-instrument-app/README.md",
      "prompt": "Match each metric type with an example from the labs:",
      "pairs": [
        {
          "left": "Counter",
          "right": "`http_requests_total`: only goes up, resets on restart"
        },
        {
          "left": "Gauge",
          "right": "`items_total`: goes up and down"
        },
        {
          "left": "Histogram",
          "right": "`http_request_duration_seconds`: observations counted into buckets"
        },
        {
          "left": "Info-style gauge",
          "right": "`nodejs_version_info`: always 1, the facts are in the labels"
        }
      ],
      "explanation": "A counter is read with `rate()`, a gauge as is, and a histogram with `histogram_quantile()` over the rate of its `_bucket` series."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "RED and USE",
      "assessmentArea": "fundamentals",
      "source": "03-instrument-app/README.md",
      "prompt": "The RED method describes a service by three things. Which?",
      "options": [
        "Rate, Errors, Duration",
        "Reads, Executions, Deletes",
        "Requests, Exceptions, Disk",
        "Retries, Events, Dependencies"
      ],
      "correct": 0,
      "explanation": "RED is for request-driven services (the app): how many requests, how many fail, how long they take. USE (Utilization, Saturation, Errors) is its counterpart for resources such as CPU, memory and disks."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Cardinality",
      "assessmentArea": "fundamentals",
      "source": "02-exporters/README.md",
      "prompt": "Adding a `user_id` label to `http_requests_total` is fine, because Prometheus stores labels once per metric name, not per value.",
      "correct": false,
      "explanation": "Every distinct combination of label values is its own time series. A `user_id` label multiplies the series by the number of users: memory, disk and query time grow with it. Labels must come from a short, fixed list."
    },
    {
      "type": "tf",
      "difficulty": "Easy",
      "category": "Pull model",
      "assessmentArea": "fundamentals",
      "source": "05-recording-alerting-rules/README.md",
      "prompt": "With a pull model, a target that dies stops being scraped, and Prometheus records that as `up == 0` for it.",
      "correct": true,
      "explanation": "That is why `up == 0` is the first alert most setups have (Lab 5's `TargetDown`). In a push model, silence is ambiguous: the app could be dead, or just idle."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Signals",
      "assessmentArea": "fundamentals",
      "source": "09-traces-otel/README.md",
      "prompt": "What ties the three signals together, so you can jump from a slow request in a graph to its logs and its trace?",
      "options": [
        "The same timestamp on every signal",
        "A shared trace ID written in the log lines, and the same labels (such as `service` and `route`) on metrics and logs",
        "Grafana stores all three signals in one database",
        "Prometheus scrapes the logs and the traces too"
      ],
      "correct": 1,
      "explanation": "Lab 8 links a graph to logs through shared labels. Lab 9 puts the `trace_id` in every log line, so Grafana can open the trace from a line, and the lines from a trace."
    }
  ]
});
