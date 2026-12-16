window.Quiz.questionData.push({
  "id": "promql",
  "title": "PromQL",
  "short": "PromQL",
  "description": "Lab 4: selectors, rate / irate / increase, aggregation, ratios, histogram_quantile, offset, subqueries, predict_linear and absent.",
  "questions": [
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Selectors",
      "assessmentArea": "fundamentals",
      "source": "04-promql/README.md",
      "prompt": "Match each label matcher with its meaning:",
      "pairs": [
        {
          "left": "`status=\"500\"`",
          "right": "Exactly 500"
        },
        {
          "left": "`status!=\"200\"`",
          "right": "Anything but 200"
        },
        {
          "left": "`status=~\"5..\"`",
          "right": "Any 5xx status (regular expression)"
        },
        {
          "left": "`route!~\"/items.*\"`",
          "right": "Routes that do not start with /items"
        }
      ],
      "explanation": "Regular expressions in PromQL are fully anchored: `5..` matches `500` but not `1500`."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Rates",
      "assessmentArea": "fundamentals",
      "source": "04-promql/README.md",
      "prompt": "What is the difference between `rate(x[5m])` and `irate(x[5m])`?",
      "options": [
        "`irate` is for gauges, `rate` for counters",
        "`rate` averages the increase per second over the whole window; `irate` uses only the last two samples, so it is spikier",
        "`irate` returns an integer",
        "There is none: `irate` is an alias"
      ],
      "correct": 1,
      "explanation": "`rate` is the right choice for alerts and recording rules (smooth, stable). `irate` shows short spikes on a zoomed-in graph. `increase(x[5m])` is `rate` times the window: a count, not a speed."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Rates",
      "assessmentArea": "fundamentals",
      "source": "04-promql/README.md",
      "prompt": "`rate(sum(http_requests_total)[5m:])` and `sum(rate(http_requests_total[5m]))` give the same result, they only differ in speed.",
      "correct": false,
      "explanation": "Lab 4's golden rule: `rate()` first, then aggregate. Summing counters first hides the reset of any single series: when one pod restarts, the sum drops, and `rate` sees a reset of the whole sum, which produces a large false spike."
    },
    {
      "type": "artifact",
      "difficulty": "Intermediate",
      "category": "Ratios",
      "assessmentArea": "artifact-application",
      "source": "04-promql/README.md",
      "prompt": "Write a PromQL query for the share of the app's requests (`job=\"app\"`) that returned a 5xx status over the last 5 minutes, as a number between 0 and 1. It must return 0, not nothing, when there are no 5xx series yet.",
      "placeholder": "(sum(rate(...)) or vector(0)) / ...",
      "checks": [
        {
          "label": "Rate of the 5xx requests",
          "pattern": "rate\\(\\s*http_requests_total\\{[^}]*status\\s*=~\\s*\"5\\.\\.\"[^}]*\\}\\s*\\[5m\\]\\s*\\)"
        },
        {
          "label": "Filters on job=\"app\"",
          "pattern": "job\\s*=\\s*\"app\""
        },
        {
          "label": "Falls back to 0 with or vector(0)",
          "pattern": "or\\s+vector\\(\\s*0\\s*\\)"
        },
        {
          "label": "Divides by the rate of all requests",
          "pattern": "/\\s*sum\\s*\\(\\s*rate\\(\\s*http_requests_total"
        },
        {
          "label": "Sums both sides",
          "pattern": "sum\\s*\\(\\s*rate[\\s\\S]*sum\\s*\\(\\s*rate"
        }
      ],
      "canonicalAnswer": "(sum(rate(http_requests_total{job=\"app\", status=~\"5..\"}[5m])) or vector(0))\n  /\nsum(rate(http_requests_total{job=\"app\"}[5m]))",
      "explanation": "Before the first error, no 5xx series exists, so the top part is empty and the division returns nothing. `or vector(0)` turns \"no errors\" into 0. Both sides are summed, so their (empty) label sets match."
    },
    {
      "type": "command",
      "difficulty": "Advanced",
      "category": "Histograms",
      "assessmentArea": "artifact-application",
      "source": "04-promql/README.md",
      "prompt": "With the helper `../lab-env/q`, write the query for the 95th percentile of `http_request_duration_seconds` over 5 minutes, **per route**.",
      "placeholder": "../lab-env/q 'histogram_quantile(...)'",
      "acceptedAnswers": [
        "../lab-env/q 'histogram_quantile(0.95, sum by (route, le) (rate(http_request_duration_seconds_bucket[5m])))'",
        "../lab-env/q 'histogram_quantile(0.95, sum by (le, route) (rate(http_request_duration_seconds_bucket[5m])))'",
        "../lab-env/q 'histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (route, le))'",
        "../lab-env/q 'histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket[5m])) by (le, route))'"
      ],
      "canonicalAnswer": "../lab-env/q 'histogram_quantile(0.95, sum by (route, le) (rate(http_request_duration_seconds_bucket[5m])))'",
      "explanation": "Keep `le` in the `by` clause: `histogram_quantile` needs the buckets. Drop it and the query returns nothing."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Histograms",
      "assessmentArea": "repo-recall",
      "source": "04-promql/README.md",
      "prompt": "In Lab 4 the chaos switch adds a delay of 200 ms (random between 100 and 300 ms) to `/items`, yet the p95 shows about 0.45 s. Why?",
      "options": [
        "MongoDB adds 250 ms",
        "The real p95 falls in the bucket `0.25 < le <= 0.5`; `histogram_quantile` interpolates linearly inside that bucket, so the estimate is only as precise as the bucket bounds",
        "Prometheus rounds up to the next bucket bound",
        "The load generator measures with its own clock"
      ],
      "correct": 1,
      "explanation": "A histogram knows how many requests fell in each bucket, not where inside it. Choose bucket bounds around the values you care about (like an SLO threshold)."
    },
    {
      "type": "match",
      "difficulty": "Advanced",
      "category": "Functions",
      "assessmentArea": "fundamentals",
      "source": "04-promql/README.md",
      "prompt": "Match each function with the question it answers:",
      "pairs": [
        {
          "left": "`predict_linear(x[1h], 4*3600)`",
          "right": "Where will this gauge be in 4 hours at the current trend?"
        },
        {
          "left": "`absent(up{job=\"app\"})`",
          "right": "Is this series missing entirely?"
        },
        {
          "left": "`x offset 1h`",
          "right": "What was the value one hour ago?"
        },
        {
          "left": "`max_over_time(rate(x[1m])[30m:])`",
          "right": "What was the highest 1-minute rate in the last 30 minutes?"
        },
        {
          "left": "`topk(3, x)`",
          "right": "Which 3 series are the largest right now?"
        }
      ],
      "explanation": "The last example is a subquery: `[30m:]` evaluates the inner expression at many points over 30 minutes, then the outer function reduces them."
    }
  ]
});
