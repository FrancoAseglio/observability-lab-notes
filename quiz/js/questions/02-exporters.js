window.Quiz.questionData.push({
  "id": "exporters",
  "title": "Exporters: the host and the containers",
  "short": "Exporters",
  "description": "Lab 2: node-exporter, cAdvisor, what an exporter is, label cardinality, and dropping series with relabeling.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Exporters",
      "assessmentArea": "fundamentals",
      "source": "02-exporters/README.md",
      "prompt": "What is an exporter?",
      "options": [
        "A Prometheus plugin that writes metrics to another database",
        "A small program that reads the state of something that has no `/metrics` endpoint (a host, containers, a database) and exposes it in Prometheus format",
        "A Grafana panel that exports a CSV",
        "The part of Prometheus that sends alerts"
      ],
      "correct": 1,
      "explanation": "node-exporter reads `/proc` and `/sys` of the host, cAdvisor reads the containers' cgroups. Prometheus scrapes them like any other target."
    },
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Exporters",
      "assessmentArea": "repo-recall",
      "source": "02-exporters/README.md",
      "prompt": "Match each metric with the exporter that provides it in Lab 2:",
      "pairs": [
        {
          "left": "`node_cpu_seconds_total`",
          "right": "node-exporter"
        },
        {
          "left": "`container_memory_working_set_bytes`",
          "right": "cAdvisor"
        },
        {
          "left": "`prometheus_tsdb_head_series`",
          "right": "Prometheus itself"
        },
        {
          "left": "`up`",
          "right": "Written by Prometheus for every target"
        }
      ],
      "explanation": "Prometheus scrapes itself (job `prometheus`), and `up` is not exposed by anyone: Prometheus records it after each scrape attempt."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Docker Desktop",
      "assessmentArea": "repo-recall",
      "source": "02-exporters/README.md",
      "prompt": "On a Mac, node-exporter in Lab 2 reports the CPU and memory of macOS.",
      "correct": false,
      "explanation": "It reports the Linux VM that Docker Desktop runs. The containers share that VM's kernel, which is also why the four Ansible servers in Lab 12 all report the same memory."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "cAdvisor",
      "assessmentArea": "repo-recall",
      "source": "02-exporters/compose.yaml",
      "prompt": "Lab 2 starts cAdvisor with `--store_container_labels=false` and a short list of `--whitelisted_container_labels`. Why?",
      "options": [
        "cAdvisor crashes when it reads labels",
        "Each Docker label would become a metric label on every container series; keeping only the Compose project and service keeps the series small and stable",
        "Prometheus refuses labels that contain dots",
        "To hide the container names"
      ],
      "correct": 1,
      "explanation": "Docker labels include build dates, image digests and more. Turned into metric labels they multiply the data and change on every rebuild. The lab keeps `com.docker.compose.project` and `com.docker.compose.service` only."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "Relabeling",
      "assessmentArea": "artifact-application",
      "source": "02-exporters/prometheus/prometheus.yml",
      "prompt": "Write the `metric_relabel_configs` part of the `cadvisor` job that **drops** every `container_network_...` series whose `interface` label is one of the tunnel interfaces `tunl0`, `gre0` or `sit0`.",
      "placeholder": "metric_relabel_configs:\n  - ...",
      "checks": [
        {
          "label": "Uses metric_relabel_configs",
          "pattern": "metric_relabel_configs\\s*:"
        },
        {
          "label": "Reads the metric name and the interface label",
          "pattern": "source_labels\\s*:\\s*\\[\\s*__name__\\s*,\\s*interface\\s*\\]"
        },
        {
          "label": "Matches container_network_ metrics",
          "pattern": "regex\\s*:.*container_network_"
        },
        {
          "label": "Matches the tunnel interfaces",
          "pattern": "regex\\s*:.*(tunl|gre|sit)"
        },
        {
          "label": "Drops the matching series",
          "pattern": "action\\s*:\\s*drop"
        }
      ],
      "canonicalAnswer": "metric_relabel_configs:\n  - source_labels: [__name__, interface]\n    regex: \"container_network_.+;(gre|sit|tunl)0\"\n    action: drop",
      "explanation": "`metric_relabel_configs` runs after the scrape, on every series, before storage. The source labels are joined with `;`, so the regex sees `container_network_receive_bytes_total;tunl0`."
    },
    {
      "type": "tf",
      "difficulty": "Advanced",
      "category": "Relabeling",
      "assessmentArea": "repo-recall",
      "source": "02-exporters/README.md",
      "prompt": "After adding the drop rule in Lab 2, the tunnel series disappear from queries at the very next scrape.",
      "correct": false,
      "explanation": "They linger for about 5 minutes: cAdvisor sends explicit timestamps, so Prometheus does not mark the dropped series stale at once. They vanish when the lookback window passes."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "Load",
      "assessmentArea": "repo-recall",
      "source": "02-exporters/README.md",
      "prompt": "Write the command that runs the lab's burst script (`/scripts/burst.js`) once, with the `loadgen` service's k6 image, removing the container afterwards and without k6's progress output.",
      "placeholder": "docker compose run ...",
      "acceptedAnswers": [
        "docker compose run --rm loadgen run --quiet /scripts/burst.js",
        "docker compose run --rm loadgen run -q /scripts/burst.js"
      ],
      "canonicalAnswer": "docker compose run --rm loadgen run --quiet /scripts/burst.js",
      "explanation": "`run` replaces the service's command with `run --quiet /scripts/burst.js`. 20 virtual users for 60 seconds make the CPU and container graphs move."
    }
  ]
});
