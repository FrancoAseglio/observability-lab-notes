window.Quiz.questionData.push({
  "id": "instrument-app",
  "title": "Instrument the app",
  "short": "Instrumentation",
  "description": "Lab 3: prom-client, a counter, a histogram and gauges, route labels that stay bounded, and the RED metrics.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Instrumentation",
      "assessmentArea": "repo-recall",
      "source": "03-instrument-app/README.md",
      "prompt": "What turns the app's `/metrics` endpoint on in Lab 3?",
      "options": [
        "A new image with a different Dockerfile",
        "The override file that sets `METRICS_ENABLED=true` on the app service",
        "A Prometheus plugin",
        "It is always on; Lab 3 only adds a scrape job"
      ],
      "correct": 1,
      "explanation": "The code is already in `app/observability/metrics.js`. Before Lab 3 the endpoint answers `404 Metrics are off`. The override file is merged over `lab-env/compose.yaml` with `include:`."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Labels",
      "assessmentArea": "fundamentals",
      "source": "app/observability/metrics.js",
      "prompt": "The app labels requests with `route` (the Express pattern such as `/items/:id`), not with the URL path. Why?",
      "options": [
        "Express does not expose the path",
        "The path contains IDs and query strings: one series per item would grow without limit; the pattern is a short, fixed list",
        "Prometheus labels cannot contain slashes",
        "The route is shorter to type in queries"
      ],
      "correct": 1,
      "explanation": "Lab 3 sends 50 requests to random `/items/<n>` paths: they all land in one `route=\"/items/:id\"` series. Unmatched paths are labelled `other`."
    },
    {
      "type": "tf",
      "difficulty": "Easy",
      "category": "Counters",
      "assessmentArea": "fundamentals",
      "source": "03-instrument-app/README.md",
      "prompt": "The raw value of `http_requests_total` is useful on its own: it is the number of requests per second.",
      "correct": false,
      "explanation": "It is the number of requests since the process started, and it resets to 0 on a restart. `rate(http_requests_total[1m])` turns it into requests per second and handles the resets."
    },
    {
      "type": "match",
      "difficulty": "Intermediate",
      "category": "Histograms",
      "assessmentArea": "fundamentals",
      "source": "03-instrument-app/README.md",
      "prompt": "A histogram `http_request_duration_seconds` exposes several series. Match each with what it holds:",
      "pairs": [
        {
          "left": "`_bucket{le=\"0.25\"}`",
          "right": "How many requests took 0.25 s or less"
        },
        {
          "left": "`_bucket{le=\"+Inf\"}`",
          "right": "All requests, whatever their duration"
        },
        {
          "left": "`_sum`",
          "right": "The total time of all requests"
        },
        {
          "left": "`_count`",
          "right": "The number of requests observed"
        }
      ],
      "explanation": "Buckets are cumulative. `_sum / _count` gives the mean; `histogram_quantile()` over the rate of the buckets estimates a percentile."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Gauges",
      "assessmentArea": "repo-recall",
      "source": "app/observability/metrics.js",
      "prompt": "How does the gauge `items_total` get its value?",
      "options": [
        "The app increments it on every POST and decrements it on every DELETE",
        "A `collect()` function counts the documents in MongoDB when Prometheus scrapes",
        "Prometheus queries MongoDB directly",
        "The load generator reports it"
      ],
      "correct": 1,
      "explanation": "Reading at scrape time keeps the number right even when items change outside the app. It is a business metric, next to the technical RED metrics."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "PromQL",
      "assessmentArea": "artifact-application",
      "source": "03-instrument-app/README.md",
      "prompt": "Using the lab's helper `../lab-env/q`, write the query for requests per second **per route**, over a 1-minute window.",
      "placeholder": "../lab-env/q '...'",
      "acceptedAnswers": [
        "../lab-env/q 'sum by (route) (rate(http_requests_total[1m]))'",
        "../lab-env/q 'sum(rate(http_requests_total[1m])) by (route)'",
        "../lab-env/q \"sum by (route) (rate(http_requests_total[1m]))\""
      ],
      "canonicalAnswer": "../lab-env/q 'sum by (route) (rate(http_requests_total[1m]))'",
      "explanation": "`rate()` per series first, then `sum by (route)` adds up the methods and statuses of each route."
    },
    {
      "type": "tf",
      "difficulty": "Advanced",
      "category": "Instrumentation",
      "assessmentArea": "repo-recall",
      "source": "app/observability/metrics.js",
      "prompt": "Requests to `/metrics` itself are counted in `http_requests_total`.",
      "correct": false,
      "explanation": "The middleware skips `/metrics`: otherwise every scrape would add a request, and the app's traffic graphs would show Prometheus instead of users."
    }
  ]
});
