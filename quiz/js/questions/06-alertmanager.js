window.Quiz.questionData.push({
  "id": "alertmanager",
  "title": "Alertmanager",
  "short": "Alertmanager",
  "description": "Lab 6: routing, grouping and its timers, inhibition, silences, and amtool.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Roles",
      "assessmentArea": "fundamentals",
      "source": "06-alertmanager/README.md",
      "prompt": "How is the work split between Prometheus and Alertmanager?",
      "options": [
        "Prometheus decides when an alert fires; Alertmanager decides who hears about it, how they are grouped, and how often",
        "Alertmanager evaluates the alert rules; Prometheus sends the e-mails",
        "Alertmanager stores the metrics for alerts",
        "They do the same thing; Alertmanager is the newer one"
      ],
      "correct": 0,
      "explanation": "Prometheus sends every firing alert to Alertmanager again and again. Alertmanager deduplicates, groups, routes, silences and inhibits them, then notifies the receivers."
    },
    {
      "type": "match",
      "difficulty": "Intermediate",
      "category": "Grouping",
      "assessmentArea": "fundamentals",
      "source": "06-alertmanager/alertmanager/alertmanager.yml",
      "prompt": "Match each timer with what it controls:",
      "pairs": [
        {
          "left": "`group_wait: 30s`",
          "right": "How long to wait for more alerts before the first notification of a new group"
        },
        {
          "left": "`group_interval: 2m`",
          "right": "How often to send changes (new or resolved alerts) of a group"
        },
        {
          "left": "`repeat_interval: 1h`",
          "right": "How often to re-send a group that has not changed and still fires"
        },
        {
          "left": "`resolve_timeout: 5m`",
          "right": "When to consider an alert resolved if Prometheus stops sending it"
        }
      ],
      "explanation": "In Lab 6, stopping node-exporter and cAdvisor together produces **one** `/pager` notification listing two `TargetDown` alerts: `group_by: [alertname]` put them in one group."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Routing",
      "assessmentArea": "repo-recall",
      "source": "06-alertmanager/alertmanager/alertmanager.yml",
      "prompt": "In Lab 6's config, where does an alert with `severity=\"warning\"` go?",
      "options": [
        "To `pager`",
        "Nowhere: only critical alerts are routed",
        "To `tickets`, the root route's default receiver",
        "To both receivers"
      ],
      "correct": 2,
      "explanation": "The only child route matches `severity=\"critical\"` and sends to `pager`. Anything that matches no child stays at the root and goes to its receiver, `tickets`."
    },
    {
      "type": "command",
      "difficulty": "Advanced",
      "category": "amtool",
      "assessmentArea": "repo-recall",
      "source": "06-alertmanager/README.md",
      "prompt": "Write the `amtool` command, run in the `alertmanager` service, that shows which receiver an alert with `severity=critical alertname=TargetDown` would go to, using the config file `/etc/alertmanager/alertmanager.yml`.",
      "placeholder": "docker compose exec alertmanager amtool config routes test ...",
      "acceptedAnswers": [
        "docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml severity=critical alertname=TargetDown",
        "docker compose exec alertmanager amtool config routes test --config.file /etc/alertmanager/alertmanager.yml severity=critical alertname=TargetDown",
        "docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml alertname=TargetDown severity=critical"
      ],
      "canonicalAnswer": "docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml severity=critical alertname=TargetDown",
      "explanation": "It prints the receiver (`pager`). Testing routes with made-up labels is how you check a routing tree before an incident does."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "Inhibition",
      "assessmentArea": "artifact-application",
      "source": "06-alertmanager/alertmanager/alertmanager.yml",
      "prompt": "Write an `inhibit_rules` entry: while `MongoDBDown` fires, mute `HighErrorRate` and `HighLatency`, but only for alerts with the same `job` label.",
      "placeholder": "inhibit_rules:\n  - ...",
      "checks": [
        {
          "label": "Has inhibit_rules",
          "pattern": "inhibit_rules\\s*:"
        },
        {
          "label": "Source is MongoDBDown",
          "pattern": "source_matchers\\s*:[\\s\\S]*alertname\\s*=\\s*\"?MongoDBDown"
        },
        {
          "label": "Targets HighErrorRate and HighLatency",
          "pattern": "target_matchers\\s*:[\\s\\S]*alertname\\s*=~\\s*\"?\\(?(HighErrorRate\\|HighLatency|HighLatency\\|HighErrorRate)"
        },
        {
          "label": "Requires the same job",
          "pattern": "equal\\s*:\\s*\\[?\\s*['\"]?job"
        }
      ],
      "canonicalAnswer": "inhibit_rules:\n  - source_matchers:\n      - alertname=\"MongoDBDown\"\n    target_matchers:\n      - alertname=~\"HighErrorRate|HighLatency\"\n    equal: [job]",
      "explanation": "When the database is down, the error rate and latency alerts are symptoms of the same cause. Inhibition keeps the one notification that tells people what to fix. `amtool alert query --inhibited` lists the muted alerts."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Silences",
      "assessmentArea": "fundamentals",
      "source": "06-alertmanager/README.md",
      "prompt": "A silence stops Prometheus from evaluating the matching alert rules.",
      "correct": false,
      "explanation": "Prometheus keeps evaluating and sending the alert; Alertmanager just does not notify while a silence matches it. When the silence expires and the alert still fires, the notification goes out."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "amtool",
      "assessmentArea": "repo-recall",
      "source": "06-alertmanager/README.md",
      "prompt": "Write the `amtool` command (run in the `alertmanager` service against `http://localhost:9093`) that lists the alerts Alertmanager currently holds.",
      "placeholder": "docker compose exec alertmanager amtool ...",
      "acceptedAnswers": [
        "docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query",
        "docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert",
        "docker compose exec alertmanager amtool alert query --alertmanager.url=http://localhost:9093"
      ],
      "canonicalAnswer": "docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query",
      "explanation": "Add `--silenced` or `--inhibited` to see the alerts that are held back, and why nobody was told."
    }
  ]
});
