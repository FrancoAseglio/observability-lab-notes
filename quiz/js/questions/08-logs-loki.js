window.Quiz.questionData.push({
  "id": "logs-loki",
  "title": "Logs with Loki",
  "short": "Logs (Loki)",
  "description": "Lab 8: Grafana Alloy, labels vs. structured metadata, LogQL filters, parsers and metric queries, logcli.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Loki",
      "assessmentArea": "fundamentals",
      "source": "08-logs-loki/README.md",
      "prompt": "How does Loki index logs?",
      "options": [
        "It indexes every word of every line, like a search engine",
        "It indexes only the labels of each stream; the lines are stored compressed and filtered at query time",
        "It does not store logs; it reads them from the containers on demand",
        "It turns every line into a Prometheus metric"
      ],
      "correct": 1,
      "explanation": "A small index keeps Loki cheap. A query first selects streams by label (`{service=\"app\"}`), then scans only their lines. Lab 8's golden rule: labels are for finding streams; the line is for details."
    },
    {
      "type": "tf",
      "difficulty": "Easy",
      "category": "Collector",
      "assessmentArea": "repo-recall",
      "source": "README.md",
      "prompt": "Lab 8 collects the containers' logs with Promtail.",
      "correct": false,
      "explanation": "Promtail is end-of-life. The lab uses Grafana Alloy: it discovers the containers through the Docker API, keeps those of project `obs-lab`, adds labels and pushes the lines to Loki."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Labels",
      "assessmentArea": "fundamentals",
      "source": "08-logs-loki/README.md",
      "prompt": "Making `trace_id` or `route` a Loki label is a good idea, because label queries are the fastest.",
      "correct": false,
      "explanation": "Every label value creates a new stream: a trace ID per request would create millions of tiny streams. The lab promotes only `level` (three values); `trace_id` goes into structured metadata, and the rest stays in the JSON line."
    },
    {
      "type": "match",
      "difficulty": "Intermediate",
      "category": "LogQL",
      "assessmentArea": "fundamentals",
      "source": "08-logs-loki/README.md",
      "prompt": "Match each LogQL piece with what it does:",
      "pairs": [
        {
          "left": "`{service=\"app\", level=\"error\"}`",
          "right": "Stream selector: which streams to read"
        },
        {
          "left": "`|= \"chaos\"`",
          "right": "Line filter: keep lines that contain the text"
        },
        {
          "left": "`| json`",
          "right": "Parser: turns the JSON fields into labels for this query"
        },
        {
          "left": "`| status >= 500`",
          "right": "Label filter on a parsed field"
        },
        {
          "left": "`| line_format \"{{.method}} {{.path}}\"`",
          "right": "Rewrites how each line is shown"
        }
      ],
      "explanation": "Cheap steps first: the stream selector uses the index, a line filter is a fast text search, and only then does `json` parse the lines that are left."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "logcli",
      "assessmentArea": "repo-recall",
      "source": "08-logs-loki/README.md",
      "prompt": "With the lab's `logcli` service (profile `tools`), write the command that shows the last 3 log lines of the app at level `error`, without logcli's extra output.",
      "placeholder": "docker compose run --rm logcli query ...",
      "acceptedAnswers": [
        "docker compose run --rm logcli query --limit 3 --quiet '{service=\"app\", level=\"error\"}'",
        "docker compose run --rm logcli query --limit 3 --quiet '{service=\"app\",level=\"error\"}'",
        "docker compose run --rm logcli query --quiet --limit 3 '{service=\"app\", level=\"error\"}'",
        "docker compose run --rm logcli query --limit=3 --quiet '{service=\"app\", level=\"error\"}'"
      ],
      "canonicalAnswer": "docker compose run --rm logcli query --limit 3 --quiet '{service=\"app\", level=\"error\"}'",
      "explanation": "`docker compose run` starts the service even though its profile keeps it out of `up`. `LOKI_ADDR` is set in the service, so no `--addr` is needed."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "Metric queries",
      "assessmentArea": "artifact-application",
      "source": "08-logs-loki/README.md",
      "prompt": "Write a LogQL metric query: the rate per second of the app's log lines (`service=\"app\"`) whose parsed JSON `status` is 500 or more, over 5 minutes, **per route**.",
      "placeholder": "sum by (route) (rate(... [5m]))",
      "checks": [
        {
          "label": "Selects the app stream",
          "pattern": "\\{\\s*service\\s*=\\s*\"app\"\\s*\\}"
        },
        {
          "label": "Parses the JSON",
          "pattern": "\\|\\s*json"
        },
        {
          "label": "Filters status >= 500",
          "pattern": "status\\s*>=\\s*500"
        },
        {
          "label": "Uses rate over 5 minutes",
          "pattern": "rate\\s*\\([\\s\\S]*\\[5m\\]\\s*\\)"
        },
        {
          "label": "Sums by route",
          "pattern": "sum\\s+by\\s*\\(\\s*route\\s*\\)|sum\\s*\\([\\s\\S]*\\)\\s*by\\s*\\(\\s*route\\s*\\)"
        }
      ],
      "canonicalAnswer": "sum by (route) (rate({service=\"app\"} | json | status >= 500 [5m]))",
      "explanation": "A metric query turns lines into numbers, as PromQL does with samples. The result should match the 5xx rate from Prometheus: two signals telling the same story."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Correlation",
      "assessmentArea": "repo-recall",
      "source": "08-logs-loki/README.md",
      "prompt": "How does Lab 8 take you from a line on the RED dashboard's error-ratio graph to the matching log lines?",
      "options": [
        "Grafana searches every data source for the same timestamp",
        "A data link on the panel opens the **Items app: logs** dashboard with the same time range and `var-route` set to the clicked series' `route` label",
        "Loki pushes the log lines into Prometheus",
        "The dashboards share one query"
      ],
      "correct": 1,
      "explanation": "The link uses `${__url_time_range}` and `${__field.labels.route}`. It works because metrics and logs share the label names `route` and `service`."
    }
  ]
});
