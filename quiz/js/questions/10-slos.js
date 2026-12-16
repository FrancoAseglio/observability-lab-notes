window.Quiz.questionData.push({
  "id": "slos",
  "title": "SLOs and error budgets",
  "short": "SLOs",
  "description": "Lab 10: SLI, SLO, error budget, burn rate, and multi-window multi-burn-rate alerts tested with promtool.",
  "questions": [
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Definitions",
      "assessmentArea": "fundamentals",
      "source": "10-slos/README.md",
      "prompt": "Match each term with its meaning for the items API:",
      "pairs": [
        {
          "left": "SLI",
          "right": "The measured share of good requests (not 5xx)"
        },
        {
          "left": "SLO",
          "right": "The target: 99 % good over 30 days"
        },
        {
          "left": "Error budget",
          "right": "The 1 % of requests allowed to fail"
        },
        {
          "left": "Burn rate",
          "right": "How fast the budget is used, relative to the pace that just lasts 30 days"
        }
      ],
      "explanation": "A burn rate of 1 uses exactly the whole budget in 30 days. The lab records `slo:burn_rate:1h` as the 1-hour error ratio divided by `1 - slo:objective:ratio`."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Burn rate",
      "assessmentArea": "fundamentals",
      "source": "10-slos/README.md",
      "prompt": "With a 30-day SLO, the budget burns at a rate of 14.4. How long until it is gone, and how much does one hour use?",
      "options": [
        "14.4 hours; 7 %",
        "About 2.08 days; 2 % per hour",
        "30 days; 0.14 % per hour",
        "About 6 days; 1 % per hour"
      ],
      "correct": 1,
      "explanation": "30 / 14.4 = 2.08 days. One hour at burn rate 14.4 uses 14.4 / 720 hours = 2 % of the budget: the threshold of the fast page."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Alert design",
      "assessmentArea": "fundamentals",
      "source": "10-slos/README.md",
      "prompt": "A multi-window alert checks a long window (1 h) **and** a short one (5 m). What is the short window for?",
      "options": [
        "It makes the alert fire sooner",
        "It confirms the problem is still happening, so the alert resolves minutes after a fix instead of an hour later",
        "It is a backup in case the long window has no data",
        "It catches slow burns"
      ],
      "correct": 1,
      "explanation": "The long window decides whether enough budget is at stake. Without the short one, the 1-hour ratio stays high for up to an hour after a fix, and the page keeps firing."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Alert design",
      "assessmentArea": "repo-recall",
      "source": "10-slos/README.md",
      "prompt": "Lab 5's `HighErrorRate` (more than 5 % errors for 2 minutes) never fires for 2 % errors all month, although that misses a 99 % SLO.",
      "correct": true,
      "explanation": "2 % errors is a burn rate of 2: the budget is gone in 15 days, and the threshold alert never notices. The ticket-level burn-rate alert (3 d window, burn rate 1) catches it."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "Burn-rate alert",
      "assessmentArea": "artifact-application",
      "source": "10-slos/prometheus/rules/slo.yml",
      "prompt": "Write the alert rule `ItemsErrorBudgetBurnFast`: it fires when both `slo:sli_error:ratio_rate1h` and `slo:sli_error:ratio_rate5m` are above 14.4 times the 1 % budget, with `severity: critical`.",
      "placeholder": "- alert: ItemsErrorBudgetBurnFast\n  expr: ...",
      "checks": [
        {
          "label": "Declares the alert",
          "pattern": "alert\\s*:\\s*ItemsErrorBudgetBurnFast"
        },
        {
          "label": "Checks the 1-hour ratio",
          "pattern": "slo:sli_error:ratio_rate1h\\s*>\\s*\\(?\\s*(14\\.4\\s*\\*\\s*0\\.01|0\\.144)"
        },
        {
          "label": "Combines the windows with and",
          "pattern": "\\band\\b"
        },
        {
          "label": "Checks the 5-minute ratio",
          "pattern": "slo:sli_error:ratio_rate5m\\s*>\\s*\\(?\\s*(14\\.4\\s*\\*\\s*0\\.01|0\\.144)"
        },
        {
          "label": "Sets severity critical",
          "pattern": "severity\\s*:\\s*['\"]?critical"
        }
      ],
      "canonicalAnswer": "- alert: ItemsErrorBudgetBurnFast\n  expr: |\n    slo:sli_error:ratio_rate1h > (14.4 * 0.01)\n      and\n    slo:sli_error:ratio_rate5m > (14.4 * 0.01)\n  labels:\n    severity: critical\n  annotations:\n    summary: \"Items API burns its error budget 14.4 times too fast\"",
      "explanation": "No `for:` is needed: the windows already smooth the signal. `and` keeps a result only when both sides have a series with the same labels (both carry `slo=\"items-availability\"`)."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Testing",
      "assessmentArea": "repo-recall",
      "source": "10-slos/README.md",
      "prompt": "Why does Lab 10 keep all SLO recording rules and their alerts in **one** rule group?",
      "options": [
        "Prometheus allows only one group per file",
        "Rules in a group run in order in the same evaluation; in separate groups, an alert could read the previous evaluation's ratios, and the tests become flaky",
        "Groups cost memory",
        "Alertmanager groups alerts by rule group"
      ],
      "correct": 1,
      "explanation": "Different groups are evaluated independently, at their own moments. The lab's tests failed now and then until the alerts moved into the group of the ratios they read."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "promtool",
      "assessmentArea": "repo-recall",
      "source": "10-slos/README.md",
      "prompt": "Write the command that runs the SLO tests `tests/slo.test.yml` inside the `prometheus` service, from `/etc/prometheus`.",
      "placeholder": "docker compose exec -w ... prometheus promtool ...",
      "acceptedAnswers": [
        "docker compose exec -w /etc/prometheus prometheus promtool test rules tests/slo.test.yml",
        "docker compose exec --workdir /etc/prometheus prometheus promtool test rules tests/slo.test.yml"
      ],
      "canonicalAnswer": "docker compose exec -w /etc/prometheus prometheus promtool test rules tests/slo.test.yml",
      "explanation": "The tests start with 7 healthy hours: without that history, an outage is 100 % of every window and every alert fires at once."
    }
  ]
});
