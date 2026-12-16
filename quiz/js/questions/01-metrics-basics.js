window.Quiz.questionData.push({
  "id": "metrics-basics",
  "title": "Metrics basics",
  "short": "Metrics basics",
  "description": "Lab 1: Prometheus alone. Targets and `up`, the exposition format, the HTTP API, checking and reloading the config.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Targets",
      "assessmentArea": "repo-recall",
      "source": "01-metrics-basics/README.md",
      "prompt": "In Lab 1, the job `node` points at `node-exporter:9100`, which does not exist yet. What does `up{job=\"node\"}` return?",
      "options": [
        "Nothing: a target that cannot be scraped is ignored",
        "1, because the job is configured",
        "0: Prometheus tried to scrape it and failed",
        "An error from the query API"
      ],
      "correct": 2,
      "explanation": "Prometheus writes `up` for every configured target at every scrape: 1 when the scrape worked, 0 when it did not. The target page shows why (`no such host`)."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "promtool",
      "assessmentArea": "repo-recall",
      "source": "01-metrics-basics/README.md",
      "prompt": "Prometheus runs in Compose as service `prometheus`. Write the command that checks `/etc/prometheus/prometheus.yml` inside the container **before** reloading it.",
      "placeholder": "docker compose exec ...",
      "acceptedAnswers": [
        "docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml"
      ],
      "canonicalAnswer": "docker compose exec prometheus promtool check config /etc/prometheus/prometheus.yml",
      "explanation": "`promtool` ships in the Prometheus image. Lab 1's golden rule: check a configuration before you load it. A bad file loaded by a restart can keep Prometheus from starting."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "Reload",
      "assessmentArea": "repo-recall",
      "source": "01-metrics-basics/README.md",
      "prompt": "Prometheus runs with `--web.enable-lifecycle` on port 9090. Write the `curl` command that makes it reload its configuration.",
      "placeholder": "curl ...",
      "acceptedAnswers": [
        "curl -s -X POST localhost:9090/-/reload",
        "curl -X POST localhost:9090/-/reload",
        "curl -X POST http://localhost:9090/-/reload",
        "curl -s -X POST http://localhost:9090/-/reload",
        "curl -XPOST localhost:9090/-/reload"
      ],
      "canonicalAnswer": "curl -s -X POST localhost:9090/-/reload",
      "explanation": "Without `--web.enable-lifecycle` the endpoint is disabled. A `SIGHUP` to the process does the same."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Reload",
      "assessmentArea": "repo-recall",
      "source": "01-metrics-basics/README.md",
      "prompt": "In Lab 1, when the reload fails (`scrape_interval: 5 seconds`), Prometheus stops scraping until the file is fixed.",
      "correct": false,
      "explanation": "A failed reload keeps the last good configuration running. `prometheus_config_last_reload_successful` drops to 0, which is worth an alert (Lab 5 has one)."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Exposition format",
      "assessmentArea": "fundamentals",
      "source": "01-metrics-basics/README.md",
      "prompt": "What does a scrape of `/metrics` return?",
      "options": [
        "A JSON document with every value since the process started",
        "Plain text: `# HELP` and `# TYPE` lines, then one `name{labels} value` line per series, with the current values",
        "A binary protobuf file only Prometheus can read",
        "An HTML page with graphs"
      ],
      "correct": 1,
      "explanation": "The exposition format is readable with `curl`. A target only exposes its current values; Prometheus builds the history by scraping again and again."
    },
    {
      "type": "command",
      "difficulty": "Advanced",
      "category": "HTTP API",
      "assessmentArea": "fundamentals",
      "source": "01-metrics-basics/README.md",
      "prompt": "Write the `curl` command that runs the instant query `up` against Prometheus's HTTP API on localhost:9090 and pretty-prints the JSON with `jq`.",
      "placeholder": "curl ... | jq",
      "acceptedAnswers": [
        "curl -s localhost:9090/api/v1/query --data-urlencode 'query=up' | jq",
        "curl -s localhost:9090/api/v1/query --data-urlencode query=up | jq",
        "curl -s 'localhost:9090/api/v1/query?query=up' | jq",
        "curl -s http://localhost:9090/api/v1/query --data-urlencode 'query=up' | jq",
        "curl -s localhost:9090/api/v1/query --data-urlencode 'query=up' | jq .",
        "curl localhost:9090/api/v1/query --data-urlencode 'query=up' | jq"
      ],
      "canonicalAnswer": "curl -s localhost:9090/api/v1/query --data-urlencode 'query=up' | jq",
      "explanation": "`--data-urlencode` encodes braces, quotes and spaces of longer queries correctly. The repo's `lab-env/q` helper wraps exactly this call."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Storage",
      "assessmentArea": "repo-recall",
      "source": "01-metrics-basics/README.md",
      "prompt": "Lab 1 mounts the `prometheus/` folder instead of the single file `prometheus.yml`. Why?",
      "options": [
        "Docker cannot mount single files",
        "Editors such as `sed -i` replace the file with a new one; a single-file mount would keep pointing at the old file, so the container would not see the change",
        "Prometheus needs write access to the folder",
        "It makes the container start faster"
      ],
      "correct": 1,
      "explanation": "A single-file bind mount follows the file's inode. Tools that write a new file and rename it leave the container with the old content. Mounting the folder avoids that."
    }
  ]
});
