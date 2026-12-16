# Session 5: Recording and alerting rules

**Work from this directory:** `cd 05-recording-alerting-rules`

**Goal:** turn the queries from Session 4 into **rules** that Prometheus evaluates on its own: **recording rules** that precompute the RED metrics, and **alerting rules** that say when something is wrong.  
Then test them like code: `promtool check rules` for syntax, `promtool test rules` for behaviour, with input series you write by hand.

**Starting state:** the Session 4 stack running, or nothing running.  
**Ending state:** the same stack, with 5 recording rules and 5 alerting rules loaded, no alert firing, and both test files passing.

Read `prometheus/prometheus.yml` (the new `rule_files:`), then `prometheus/rules/recording.yml`, `prometheus/rules/alerts.yml`, and the two files in `prometheus/tests/`.

---

## Golden rule

**An alert rule without a test is a guess.**  
Write the test with the rule, and run `promtool test rules` before every reload.

## Prerequisites

    docker compose version

---

## Starting checks

    ../lab-env/q 'up{job="app"}'          # 1
    curl -s localhost:8000/chaos          # {"errorRate":0,"delayMs":0}

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Load the rules

**Do**

    docker compose up -d --remove-orphans
    docker compose exec prometheus sh -c 'promtool check rules /etc/prometheus/rules/*.yml'
    ../lab-env/q '{__name__=~"job_route:.+"}'

Open <http://localhost:9090/rules> and <http://localhost:9090/alerts>.

**Expect**

- `SUCCESS: 5 rules found` for each file.
- Within 15 seconds, new series named `job_route:...`: the request rate, error ratio and p95 for every route.
- `/rules` lists two groups of alerting rules and one of recording rules, each with its last evaluation time.  
  `/alerts` shows 5 rules, all **Inactive** (green).

**Why**

`rule_files:` is a list of globs; every matching file is read at start and on every reload.  
Rules live in **groups**: the rules of a group run in order, every `evaluation_interval`, so a rule can use the series recorded by the rule just above it (`job:http_requests:rate5m` is built from `job_route:http_requests:rate5m`).

`promtool check rules` checks the YAML and the PromQL of every rule, but not whether the rule does what you meant.  
That is Step 5.

---

## Step 2: Recording rules

**Do**

    ../lab-env/q 'job_route:http_request_duration_seconds:p95_5m'
    ../lab-env/q 'histogram_quantile(0.95, sum by (job, route, le) (rate(http_request_duration_seconds_bucket[5m])))'
    ../lab-env/q 'job:http_requests:rate5m'

**Expect**

- The recorded series and the full query return the same values (they can differ in the last digits: they were computed a few seconds apart).
- `job:http_requests:rate5m{job="app"}`: about 5.6 requests per second for the whole app.

**Why**

A **recording rule** runs a query on a schedule and stores the result as a new series.  
Use one when:

- a query is **expensive** and used often (dashboards that refresh every 10 s for 20 people, the subqueries of Session 4);
- the **same expression** is used in several places: write it once;
- an alert needs it: alerts on recorded series are shorter and easier to test.

The naming convention is `level:metric:operations`: what labels are left, which metric it came from, what was done to it.  
Anyone reading `job_route:http_requests_errors:ratio_rate5m` knows it keeps `job` and `route`, comes from `http_requests_total`, and is a ratio of 5-minute rates.

---

## Step 3: An alert goes pending, then firing

**Do**

    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.2}'
    ../lab-env/q 'job_route:http_requests_errors:ratio_rate5m'
    ../lab-env/q 'ALERTS'

Repeat the last two every 30 seconds for about 4 minutes, and keep <http://localhost:9090/alerts> open.

    curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname) \(.state) \(.annotations.summary)"'

**Expect**

- The error ratio for `/items` climbs from `0` towards `0.2` over 5 minutes.
- After about 1–2 minutes (when it passes `0.05`): `ALERTS{alertname="HighErrorRate",alertstate="pending",route="/items",...} 1`.
- Two minutes later: `alertstate="firing"`, and the API prints `HighErrorRate firing /items: 11.5% of requests fail` (the percentage is the ratio at that moment).

**Why**

An alerting rule is a query: **every series it returns is one alert**, with that series' labels.  
The life of an alert:

| State | When |
|---|---|
| **inactive** | the expression returns nothing for this series |
| **pending** | it returns the series, but for less than `for:` |
| **firing** | it has returned it for at least `for:`. This is what gets sent to Alertmanager (Session 6) |

`for: 2m` stops one bad scrape from waking someone up.  
The price is delay: the 5-minute rate first has to pass the threshold, then stay there 2 minutes.

`labels:` are added to the alert (`severity` is used for routing in Session 6).  
`annotations:` are text for humans, with **templates**: `{{ $labels.route }}`, `{{ $value }}`, and functions like `humanizePercentage` and `humanizeDuration`.  
Prometheus keeps the alert states in the `ALERTS` series, so you can query and graph them.

---

## Step 4: A target goes down

**Do**

    docker compose stop app
    ../lab-env/q 'up{job="app"}'

Wait about a minute and a half:

    curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname) \(.state) \(.annotations.summary)"'
    docker compose start app
    curl -s localhost:8000/chaos

**Expect**

- `up{job="app"} 0` at the next scrape.
- About 70 seconds after the stop: `TargetDown firing app target app:3000 is down`.  
  `HighErrorRate` is still listed for a while.
- After the start, `/chaos` answers `{"errorRate":0,"delayMs":0}`: the settings live in the app's memory and were lost with the process.

**Why**

`up == 0` is the most important alert there is: with the app down, it sends **no requests and no errors**.  
`HighErrorRate` keeps firing only on the samples still inside its 5-minute window; after that the ratio has no data, and the alert **resolves while the app is down**.  
Alerts on rates and ratios need traffic; `up` and `absent()` cover the case where there is none.

`AppMetricsMissing` uses `absent()`: if someone deletes the `app` job from the config, `up{job="app"}` does not become 0, it **disappears**, and `up == 0` matches nothing.

Wait until the alerts page shows everything **Inactive** again (about 5 minutes) before the checkpoint.

---

## Step 5: Unit tests for rules

**Do**

    docker compose exec -w /etc/prometheus prometheus promtool test rules tests/recording.test.yml tests/alerts.test.yml

Now change the error threshold from 5 % to 25 % and run the tests again:

    sed -i.bak 's/ratio_rate5m > 0.05/ratio_rate5m > 0.25/' prometheus/rules/alerts.yml
    docker compose exec -w /etc/prometheus prometheus promtool test rules tests/alerts.test.yml
    mv prometheus/rules/alerts.yml.bak prometheus/rules/alerts.yml

**Expect**

- `SUCCESS` for both files.
- With 25 %: `FAILED: alertname: HighErrorRate, time: 5m`, with the expected alert under `exp:` and an empty `got:[]`.

**Why**

Read `tests/alerts.test.yml`.  
A test file lists the rule files to load, then **test groups**, each with:

- `input_series`: made-up series, written in **expanding notation**: `'1x7 0x20'` is eight samples of 1 then 21 of 0, one per `interval`; `'0+3x60'` starts at 0 and adds 3 each interval (a counter at 0.2/s with a 15 s interval).
- `alert_rule_test`: at `eval_time`, which alerts are firing, with exactly which labels and annotations.  
  `exp_alerts: []` means "none firing yet" (pending alerts do not count).
- `promql_expr_test`: the value of any expression at a given time, for recording rules.

The tests run in a fake Prometheus, in milliseconds, without touching the running one.  
They catch what `check rules` cannot: a wrong threshold, a missing label used by routing, an annotation template that renders badly, a `for:` that is too long.  
Put both `promtool` commands in CI.

---

## Step 6: Reload safely

**Do**

    docker compose exec prometheus sh -c 'promtool check rules /etc/prometheus/rules/*.yml' \
      && docker compose exec -w /etc/prometheus prometheus promtool test rules tests/recording.test.yml tests/alerts.test.yml \
      && curl -s -X POST localhost:9090/-/reload && echo reloaded

**Expect**

- Both checks pass, then `reloaded`.

**Why**

Like the config in Session 1, a rule file that does not parse is refused at reload, and Prometheus keeps the old rules.  
Chaining the commands with `&&` makes the reload happen **only** if the checks pass.  
This is the shape of the CI job for a rules repository.

---

## End of Session 5: checkpoint

    curl -s localhost:9090/api/v1/alerts | jq '.data.alerts | length'     # 0
    curl -s localhost:9090/api/v1/rules | jq '[.data.groups[].rules[]] | length'   # 10

Session 6 (`../06-alertmanager/`) sends the firing alerts somewhere: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down

---

## Troubleshooting

| Symptom | Check |
|---|---|
| No `job_route:*` series | The rules are not loaded: `rule_files:` glob, then `curl -s localhost:9090/api/v1/rules \| jq '.data.groups[].name'` |
| `promtool test rules`: `could not load rule files` | `rule_files:` in the test is relative to the **test file**: `../rules/...` |
| A test fails with `0.9999999999999999` vs `1` | Floating point: compare `round(expr, 0.001)` |
| An alert stays pending forever | The expression flips between true and false; every false resets `for:` |
| An alert never resolves | The series it fires on is still returned. Query the alert's `expr` directly |
| Annotation shows `<no value>` | A label used in the template does not exist on that series |

## Done when you can, without looking

- [ ] explain when a recording rule is worth it, and name one with `level:metric:operations`
- [ ] explain inactive, pending and firing, and what `for:` costs
- [ ] write an alert with labels and a templated annotation
- [ ] explain why `up == 0` and `absent()` are needed next to ratio alerts
- [ ] write `input_series` in expanding notation and an `alert_rule_test`
- [ ] chain `check`, `test` and reload so a broken rule never loads

## Stretch ideas

- Add an alert `ItemsNotGrowing` on `delta(items_total[15m]) == 0` and a test for it.  
  What does it say about the load generator?
- Add `keep_firing_for: 5m` to `TargetDown`, and a test showing it stays firing after `up` returns to 1.
- Write a test for `HighLatency` using a histogram as input: three `_bucket` series with different `le` values.
