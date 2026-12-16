# Session 10: SLOs and error budgets

**Work from this directory:** `cd 10-slos`

**Goal:** stop alerting on "the error rate is above 5 %" and start alerting on what users are promised: an **SLO** (service level objective).  
You define an availability SLO for the items API, compute its **error budget** and **burn rate**, and replace threshold alerts with **multi-window, multi-burn-rate** alerts that page fast for a real outage, stay quiet for noise, and resolve once the problem is over.  
You test the alerts' speed with `promtool` first, then break the app and watch it happen.

**Starting state:** the Session 9 stack running, or nothing running.  
**Ending state:** the same stack, with `rules/slo.yml` loaded, the **Items app: SLO** dashboard, and the app healthy again.

Read `prometheus/rules/slo.yml` from top to bottom (the comments explain the numbers), then `prometheus/tests/slo.test.yml`.

---

## Golden rule

**Page on the budget, not on the blip.**  
Would this rate of failure, if it lasted, break the promise to users?  
Then wake someone.  
If not, it is a ticket, or nothing.

## Prerequisites

    docker compose version

This lab takes about 30 minutes of waiting in Step 5: start it when you can leave the stack running.

---

## Starting checks

    curl -s localhost:8000/chaos      # {"errorRate":0,"delayMs":0}

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: SLI, SLO, error budget

**Do**

    docker compose up -d --remove-orphans
    docker compose exec prometheus sh -c 'promtool check rules /etc/prometheus/rules/*.yml'
    ../lab-env/q '{__name__=~"slo:sli_error:.+"}'
    ../lab-env/q 'slo:objective:ratio'

**Expect**

- `SUCCESS: 13 rules found` for `slo.yml` (plus the files from Sessions 5–6).
- One error ratio per window: `ratio_rate5m`, `30m`, `1h`, `6h`, `3d`, `30d`.  
  Most are **above 0**: they still contain the errors you caused in Sessions 4–9.
- `slo:objective:ratio{slo="items-availability"} 0.99`.

**Why**

| Term | Here | Means |
|---|---|---|
| **SLI** (indicator) | share of `/items` requests that are not `5xx` | a measurement of what users feel |
| **SLO** (objective) | 99 % over 30 days | the target for that measurement |
| **Error budget** | 1 % of requests | how much failure the SLO allows: `1 - SLO` |
| **Burn rate** | error ratio ÷ budget | how fast the budget is spent. `1` = exactly on budget |

The budget changes the conversation: while there is budget left, ship features and run experiments; when it is spent, work on reliability.  
Every chaos experiment of the earlier sessions spent real budget: look at `slo:error_budget_remaining:ratio`, probably **far below 0**.  
In this lab the "30-day" window holds only the hours Prometheus has run, so a few minutes of 20 % errors weigh much more than they would over a month.

`or vector(0)` in each SLI rule turns "no 5xx series at all" into `0` errors, so the ratio exists even on a perfect day.

---

## Step 2: Why not a threshold alert?

**Do**

    ../lab-env/q 'slo:burn_rate:1h'
    ../lab-env/q 'slo:burn_rate:6h'

Work out, with a burn rate of **14.4**, how long the budget lasts, and how much of it one hour uses:

    echo "days to empty: $(echo '30 / 14.4' | bc -l)"
    echo "budget used in 1h: $(echo '14.4 / (30 * 24)' | bc -l)"

**Expect**

- The two burn rates (probably several times 1 from the old chaos).
- About **2.08 days** to empty, and **0.02** (2 %) of the budget per hour.

**Why**

Session 5's `HighErrorRate` (more than 5 % for 2 minutes) has two problems:

- **5 % is arbitrary.**  
  With a 1 % budget, 5 % errors is a burn rate of 5: the budget is gone in 6 days. 2 % errors all month is a burn rate of 2, misses the SLO, and never fires.
- **2 minutes is noise.**  
  A short spike pages someone at 3 a.m. and is gone before they open the laptop.

A **burn-rate** alert asks the real question: "at this pace, when is the budget gone?" The Google SRE workbook's standard set:

| Alert | Burn rate | Long window | Short window | Budget used when it fires | Goes to |
|---|---|---|---|---|---|
| `ItemsErrorBudgetBurnFast` | 14.4 | 1 h | 5 m | 2 % | pager |
| `ItemsErrorBudgetBurnSlow` | 6 | 6 h | 30 m | 5 % | pager |
| `ItemsErrorBudgetBurnTicket` | 1 | 3 d | 6 h | 10 % | ticket |

The **long window** decides whether enough budget is at stake to act.  
The **short window** (1/12 of the long one) confirms it is **still happening**, so the alert resolves minutes after a fix instead of an hour later.

---

## Step 3: Test the speed before trusting it

**Do**

    docker compose exec -w /etc/prometheus prometheus promtool test rules tests/slo.test.yml

Read the first test group in `tests/slo.test.yml` while it runs.

**Expect**

- `SUCCESS`.

**Why**

The tests prove three things:

1. **The fast page fires at the right speed.**  
   After 7 healthy hours, a total outage starts at minute 420.  
   The 1-hour error ratio passes 14.4 % after 0.144 h = 8.6 minutes: no alert at 7 minutes, firing at
   10. The 6-hour ratio passes 6 % after 21.6 minutes: nothing at 20,
firing at 25.
2. **Being within budget never pages.** 0.5 % errors for 7 hours (burn rate 0.5): no alert.
3. **A fixed problem stops paging.**  
   After a 15-minute outage, the fast alert resolves within 10 minutes, while the 1-hour ratio still reads 26 %.

The healthy history matters: with no history, an outage is 100 % of every window and everything fires at once.  
All SLO rules and alerts are in **one rule group**, so each alert reads the ratios recorded in the same evaluation.  
In separate groups they would run independently, and an alert could read the previous evaluation's values (the tests become flaky).

---

## Step 4: The SLO dashboard

**Do**

Open <http://localhost:3000/d/items-slo> (`admin` / `admin`).

**Expect**

- Four stats: availability over 30 days, error budget remaining, burn rate over 1 hour and over 6 hours.
- **Burn rate by window**: four lines (5m, 30m, 1h, 6h) and two dashed thresholds at 6 and 14.4.
- The lines start when you loaded the rules, not earlier.

**Why**

Recording rules only record from the moment they are loaded: they do not **backfill**.  
(`promtool tsdb create-blocks-from rules` can compute the past, if you need it.)

The burn-rate graph shows how the windows behave: the 5m line jumps first and drops first; the 6h line moves slowly and remembers for hours.  
The alerts fire where a long **and** a short line are both above their dashed line.

---

## Step 5: An outage, live

**Do**

Note the time, and break every `/items` request:

    date +%T
    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":1}'

Every minute or two, until the page arrives:

    ../lab-env/q 'slo:burn_rate:1h'
    curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname) \(.state)"'
    docker compose logs --no-log-prefix webhook | grep -A2 ItemsErrorBudget | tail -3

Then fix it, note the time, and watch the alert resolve:

    date +%T
    curl -s -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0}'
    ../lab-env/q 'slo:sli_error:ratio_rate5m'
    ../lab-env/q 'slo:sli_error:ratio_rate1h'

**Expect**

- `ItemsErrorBudgetBurnFast firing`, and on the receiver:

      10:53:12 /pager FIRING group={"alertname":"ItemsErrorBudgetBurnFast"} alerts=1
          - firing   ItemsErrorBudgetBurnFast {"severity":"critical","slo":"items-availability"}
            items API is burning its error budget 14x too fast

**Within 9 minutes** if the last hour was clean; sooner if it still held errors (6 minutes with the leftovers of Session 9).
- `ItemsErrorBudgetBurnSlow` and probably `ItemsErrorBudgetBurnTicket` follow: in this lab the 6-hour and 3-day windows hold only a few hours.
- After the fix: the fast alert **resolves in about 5 minutes**, while the 1-hour ratio is still around 15 %.

**Why**

This is the timing the tests in Step 3 promised, now on live data.  
The short window is what makes the alert stop: one window alone would keep paging for the hour after the fix, for a problem that is over.

Notice `HighErrorRate` from Session 5 fired too.  
With SLO alerts in place, the threshold alerts are redundant: in a real setup you remove them (or send them to a ticket queue) and keep `TargetDown` for "no data at all".

---

## End of Session 10: checkpoint

    curl -s localhost:8000/chaos                     # {"errorRate":0,"delayMs":0}
    docker compose exec -w /etc/prometheus prometheus promtool test rules tests/slo.test.yml tests/alerts.test.yml tests/recording.test.yml

Session 11 (`../11-kube-prometheus-stack/`) moves to Kubernetes.  
It does not need this stack: stop it to free memory.

## Cleanup

    docker compose down               # keeps the volumes, for Session 12
    docker compose down --volumes     # removes everything this repo stored

---

## Troubleshooting

| Symptom | Check |
|---|---|
| Prometheus restarts in a loop after a rule change | A rule does not parse. `docker compose logs prometheus \| tail -3`, fix, run `promtool check rules` **before** restarting |
| `parse error: unexpected number ... in grouping opts` | `group_left (1 - x)`: the brackets after `group_left` are for label names. Use `on (slo) (1 - x)` |
| The SLI has no data | No `/items` traffic: is `loadgen` running? |
| Budget remaining is hugely negative | Expected here: the "30-day" window only holds the lab's hours, including the chaos of Sessions 4–9 |
| The fast alert fires sooner than 9 minutes | The 1-hour window already held errors. Wait an hour of clean traffic to see the exact timing |
| A test passes sometimes and fails sometimes | Alerts and the recording rules they read are in different groups |

## Done when you can, without looking

- [ ] define SLI, SLO, error budget and burn rate for an HTTP API
- [ ] compute how long the budget lasts at a given burn rate, and how much one hour uses
- [ ] explain what is wrong with a fixed error-rate threshold
- [ ] explain the job of the long window and of the short window
- [ ] write a burn-rate alert, and a `promtool` test that proves when it fires
- [ ] explain why SLO rules and their alerts belong in one rule group

## Stretch ideas

- Add a **latency SLO**: 95 % of `/items` requests under 250 ms, with `http_request_duration_seconds_bucket{le="0.25"}` as the "good" counter.  
  Test it with `"delayMs":300`.
- Route `ItemsErrorBudgetBurnTicket` to the `tickets` receiver (it already is, by severity) and read `amtool config routes test` for each SLO alert.
- Compare with a generator: [Sloth](https://sloth.dev) or [Pyrra](https://github.com/pyrra-dev/pyrra) write these rules from a 10-line SLO definition.
