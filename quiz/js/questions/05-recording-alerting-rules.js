window.Quiz.questionData.push({
  "id": "recording-alerting-rules",
  "title": "Recording and alerting rules",
  "short": "Rules",
  "description": "Lab 5: recording rules and their names, alert rules with for, labels and annotations, and unit tests with promtool.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Recording rules",
      "assessmentArea": "fundamentals",
      "source": "05-recording-alerting-rules/README.md",
      "prompt": "What does a recording rule do?",
      "options": [
        "It records Prometheus's logs to disk",
        "It evaluates a query at every evaluation interval and stores the result as a new series, so dashboards and alerts read a cheap, precomputed value",
        "It saves a dashboard",
        "It replays old data into Prometheus"
      ],
      "correct": 1,
      "explanation": "A dashboard that opens with 10 panels over 30 days recomputes every rate each time. A recording rule computes it once, every 15 seconds, for everyone."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Naming",
      "assessmentArea": "fundamentals",
      "source": "05-recording-alerting-rules/prometheus/rules/recording.yml",
      "prompt": "The lab names a rule `job_route:http_requests_errors:ratio_rate5m`. What do the three parts mean?",
      "options": [
        "Owner : team : priority",
        "The labels it keeps (`level`) : the metric it is built from : the operations applied",
        "Prometheus version : job : alert",
        "File name : group name : rule number"
      ],
      "correct": 1,
      "explanation": "The convention is `level:metric:operations`. The name alone tells you it is aggregated by `job` and `route`, built from `http_requests_errors`, as a ratio of 5-minute rates."
    },
    {
      "type": "tf",
      "difficulty": "Easy",
      "category": "Alerting rules",
      "assessmentArea": "fundamentals",
      "source": "05-recording-alerting-rules/README.md",
      "prompt": "An alert rule with `for: 2m` is `pending` while its expression is true for less than 2 minutes, and only then becomes `firing`.",
      "correct": true,
      "explanation": "`for` filters out short blips. If the expression turns false while pending, the alert goes back to inactive and nobody is told. Only firing alerts go to Alertmanager."
    },
    {
      "type": "artifact",
      "difficulty": "Intermediate",
      "category": "Alerting rules",
      "assessmentArea": "artifact-application",
      "source": "05-recording-alerting-rules/prometheus/rules/alerts.yml",
      "prompt": "Write a rule file with one group `availability` holding an alert `TargetDown`: it fires when a target has been down (`up == 0`) for 1 minute, with label `severity: critical` and a `summary` annotation that names the job and the instance.",
      "placeholder": "groups:\n  - name: availability\n    rules:\n      - alert: ...",
      "checks": [
        {
          "label": "Has a group named availability",
          "pattern": "groups\\s*:[\\s\\S]*name\\s*:\\s*availability"
        },
        {
          "label": "Declares the alert TargetDown",
          "pattern": "alert\\s*:\\s*TargetDown"
        },
        {
          "label": "Expression up == 0",
          "pattern": "expr\\s*:\\s*['\"]?up\\s*==\\s*0"
        },
        {
          "label": "Waits 1 minute",
          "pattern": "for\\s*:\\s*1m"
        },
        {
          "label": "Sets severity critical",
          "pattern": "severity\\s*:\\s*['\"]?critical"
        },
        {
          "label": "Summary uses the job and instance labels",
          "pattern": "summary\\s*:.*\\$labels\\.(job|instance)[\\s\\S]*\\$labels\\.(job|instance)"
        }
      ],
      "canonicalAnswer": "groups:\n  - name: availability\n    rules:\n      - alert: TargetDown\n        expr: up == 0\n        for: 1m\n        labels:\n          severity: critical\n        annotations:\n          summary: \"{{ $labels.job }} target {{ $labels.instance }} is down\"",
      "explanation": "Labels route the alert (Alertmanager matches on `severity`); annotations are text for humans. `{{ $labels.x }}` and `{{ $value }}` are filled in when the alert fires."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "promtool",
      "assessmentArea": "repo-recall",
      "source": "05-recording-alerting-rules/README.md",
      "prompt": "Write the command that runs the unit tests in `tests/alerts.test.yml` inside the `prometheus` service, working from `/etc/prometheus`.",
      "placeholder": "docker compose exec -w ... prometheus promtool ...",
      "acceptedAnswers": [
        "docker compose exec -w /etc/prometheus prometheus promtool test rules tests/alerts.test.yml",
        "docker compose exec --workdir /etc/prometheus prometheus promtool test rules tests/alerts.test.yml"
      ],
      "canonicalAnswer": "docker compose exec -w /etc/prometheus prometheus promtool test rules tests/alerts.test.yml",
      "explanation": "The test file lists `../rules/*.yml` relative to itself. `promtool test rules` feeds the input series, evaluates the rules at the given times and compares the alerts: no live traffic needed."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Testing",
      "assessmentArea": "artifact-application",
      "source": "05-recording-alerting-rules/prometheus/tests/alerts.test.yml",
      "prompt": "In a rule test, `values: '1x7 0x20'` with `interval: 15s` describes `up`. When does `TargetDown` (`up == 0`, `for: 1m`) fire?",
      "options": [
        "At 1m45s, the first 0",
        "At about 3m: 0 from 2m, plus 1 minute",
        "At 2m30s",
        "Never: 20 samples of 0 are not enough"
      ],
      "correct": 1,
      "explanation": "`1x7` is 8 samples of 1 (0 to 1m45s), so the first 0 is at 2m. The lab's test expects nothing at 2m30s (pending) and the alert at 3m30s (firing)."
    },
    {
      "type": "tf",
      "difficulty": "Advanced",
      "category": "Alerting rules",
      "assessmentArea": "repo-recall",
      "source": "05-recording-alerting-rules/prometheus/rules/alerts.yml",
      "prompt": "`AppMetricsMissing` uses `absent(up{job=\"app\"})` because `up{job=\"app\"} == 0` cannot catch the case where the `app` job is removed from the configuration.",
      "correct": true,
      "explanation": "With the job gone, there is no `up{job=\"app\"}` series at all, so `== 0` returns nothing and nothing fires. `absent()` returns 1 exactly when the series is missing."
    }
  ]
});
