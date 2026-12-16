# Session 6: Alertmanager

**Work from this directory:** `cd 06-alertmanager`

**Goal:** send firing alerts to people, without flooding them.  
Prometheus decides **when** an alert fires; **Alertmanager** decides **who** hears about it, **grouped** how, how **often**, and what to hold back while a bigger problem is going on (**inhibition**) or during planned work (**silences**).  
Notifications go to a small webhook receiver that prints them, standing in for Slack or PagerDuty.

**Starting state:** the Session 5 stack running, or nothing running.  
**Ending state:** the same stack plus Alertmanager (`:9093`) and the webhook receiver (`:9095`); no alert firing, no silence active.

Read `alertmanager/alertmanager.yml`, then the `alerting:` block in `prometheus/prometheus.yml`, then the new `MongoDBDown` rule in `prometheus/rules/alerts.yml`.  
`../lab-env/webhook/receiver.js` is the receiver (50 lines).

---

## Golden rule

**Page on causes people can act on, once.**  
One notification per incident, not one per symptom per instance.

## Prerequisites

    docker compose version

Ports **9093** and **9095** must be free.

---

## Starting checks

    curl -s localhost:9090/api/v1/alerts | jq '.data.alerts | length'    # 0 is best

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: Connect Prometheus to Alertmanager

**Do**

    docker compose up -d --remove-orphans
    docker compose logs webhook
    curl -s localhost:9090/api/v1/alertmanagers | jq -c '.data.activeAlertmanagers'
    docker compose exec alertmanager amtool check-config /etc/alertmanager/alertmanager.yml

Open <http://localhost:9093>.

**Expect**

- `webhook receiver listening on :9095`.
- `[{"url":"http://alertmanager:9093/api/v2/alerts"}]`.
- `SUCCESS`, with `1 inhibit rules` and `2 receivers`.
- The Alertmanager UI with no alerts (or only alerts still firing from Session 5).

**Why**

Prometheus **pushes** firing alerts to every Alertmanager in `alerting:`, again and again while they fire.  
Alertmanager deduplicates them, groups them, and sends **notifications** to **receivers**.  
Keeping the two apart means you can run several Prometheus servers with one Alertmanager, and change who gets paged without touching a single alert rule.

---

## Step 2: The routing tree

**Do**

    docker compose exec alertmanager amtool config routes show --config.file=/etc/alertmanager/alertmanager.yml
    docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml severity=critical alertname=TargetDown
    docker compose exec alertmanager amtool config routes test --config.file=/etc/alertmanager/alertmanager.yml severity=warning alertname=HighLatency

**Expect**

    Routing tree:
    .
    └── default-route  receiver: tickets
        └── {severity="critical"}  receiver: pager

then `pager`, then `tickets`.

**Why**

Every alert enters at the root `route` and walks down to the **first** child whose `matchers` match its labels (add `continue: true` to a route to keep looking after a match).  
No match: the parent's receiver.  
The children **inherit** the parent's settings (`group_by`, timings) unless they set their own, like `group_wait: 10s` on the pager route.

This is why the `severity` label in Session 5's rules matters: it is what the routing reads.  
`amtool config routes test` is the unit test for routing: put it in CI next to `promtool test rules`.

---

## Step 3: Grouping: two alerts, one notification

**Do**

    docker compose stop node-exporter cadvisor

Wait about a minute and a half, then:

    docker compose logs --no-log-prefix webhook | tail -6
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query
    curl -s localhost:9095/last | jq '{receiver, status, groupLabels, commonLabels, alerts: (.alerts | length)}'

Bring them back, and wait 2–3 minutes for the "resolved" message:

    docker compose start node-exporter cadvisor
    docker compose logs --no-log-prefix webhook | tail -6

**Expect**

- **One** notification on `/pager` with **two** alerts:

      10:07:24 /pager FIRING group={"alertname":"TargetDown"} alerts=2
          - firing   TargetDown {"instance":"cadvisor:8080","job":"cadvisor","severity":"critical"}
          - firing   TargetDown {"instance":"node-exporter:9100","job":"node","severity":"critical"}

- `amtool alert query` lists both as `active`.
- The payload: `groupLabels` is `{"alertname":"TargetDown"}`; `commonLabels` are the labels every alert in it shares.
- After the start: a `RESOLVED` notification for the group.

**Why**

`group_by: [alertname]` puts every alert with the same name in one **group**, and a group becomes one notification.  
Lose a rack of 30 servers and you get one message listing 30, not 30 messages.

The timers decide how chatty a group is:

| Setting | Here | Means |
|---|---|---|
| `group_wait` | 10 s (pager), 30 s | wait after the **first** alert of a new group, so the others can join |
| `group_interval` | 2 m | after that, send **changes** to the group (new alerts, resolved ones) at most this often |
| `repeat_interval` | 1 h | re-send a group that is still firing and **has not changed** |

The total delay from failure to page is `scrape` + `for:` + `group_wait`: here about 15 s + 1 min + 10 s.

---

## Step 4: Inhibition: the cause, not the symptoms

**Do**

    docker compose stop mongodb

Wait 3 minutes, then:

    curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname) \(.state)"'
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query --inhibited
    docker compose logs --no-log-prefix webhook | grep -A2 MongoDBDown

Bring it back:

    docker compose start mongodb

**Expect**

- Prometheus: `MongoDBDown firing`, `HighErrorRate firing` (and maybe `HighLatency pending`): the app answers 500s and 503s, and slowly.
- Alertmanager: only `MongoDBDown` is `active`.  
  `HighErrorRate` is listed with `--inhibited` as **suppressed**.
- The receiver got **one** page: `FIRING group={"alertname":"MongoDBDown"}`.
- After the start: everything resolves within a few minutes.

**Why**

The `inhibit_rules` entry says: while an alert matching `alertname="MongoDBDown"` (the **source**) fires, do not send alerts matching `alertname=~"HighErrorRate|HighLatency"` (the **targets**) that have the same `job`.  
The errors are a **symptom**; the lost database is the **cause**, and the person paged needs the cause.

Look at the route of `HighErrorRate` while MongoDB is down: probably `/healthz` (it answers `503` when the database is gone) and later `/items` (its requests wait 10 s for the database, then fail).  
Without inhibition that is two more pages, then `HighLatency`.  
`equal: [job]` keeps one service's database outage from hiding another service's errors.

---

## Step 5: Silences: planned work

**Do**

    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 silence add alertname=TargetDown job=cadvisor --duration=30m --author=me --comment="cAdvisor upgrade"
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 silence query
    docker compose stop cadvisor

Wait a minute and a half:

    curl -s localhost:9090/api/v1/alerts | jq -r '.data.alerts[] | "\(.labels.alertname) \(.state)"'
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query --silenced
    docker compose logs --no-log-prefix webhook | tail -3

Now end the silence early, using the ID printed by `silence add`:

    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 silence expire <ID>

Wait 2 minutes, check the receiver, then bring cAdvisor back:

    docker compose logs --no-log-prefix webhook | tail -3
    docker compose start cadvisor

**Expect**

- `silence add` prints an ID; `silence query` shows the matchers, the end time, the author and the comment.
- Prometheus: `TargetDown firing`.  
  Alertmanager: the alert is **suppressed**, and the receiver prints nothing new.
- After `expire`: within about 2 minutes (`group_interval`), a `FIRING` notification for `cadvisor:8080`.

**Why**

A **silence** mutes matching alerts for a time window, and is created at runtime (UI, `amtool`, API), not in the config file.  
Use it for planned work, or while someone is already working on an incident.  
Always give it an **end time** and a **comment**: a forgotten silence with no end hides the next real failure.

| | Inhibition | Silence |
|---|---|---|
| Defined | in `alertmanager.yml` | at runtime, by a person |
| Active | while the source alert fires | for a fixed time window |
| For | known cause/symptom pairs | maintenance, known incidents |

Silences are stored in the `am-data` volume, so they survive a restart.

---

## End of Session 6: checkpoint

    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 alert query    # nothing, after a few minutes
    docker compose exec alertmanager amtool --alertmanager.url=http://localhost:9093 silence query  # nothing active
    curl -s localhost:9095/count

Session 7 (`../07-grafana-as-code/`) adds Grafana: leave the stack running.

## Cleanup

Only if you stop here:

    docker compose down               # keeps silences (am-data) and metrics (prom-data)
    docker compose down --volumes

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `activeAlertmanagers` is empty | `alerting:` missing in `prometheus.yml`, or Prometheus not reloaded |
| Alert firing in Prometheus, nothing in Alertmanager | `curl -s localhost:9090/api/v1/alertmanagers`, then `docker compose logs prometheus \| grep -i notify` |
| Alertmanager has it, the receiver got nothing | Still in `group_wait`, or silenced/inhibited: `amtool alert query --silenced --inhibited` |
| `amtool: error: ... connection refused` | Pass `--alertmanager.url=http://localhost:9093` (inside the container) |
| Every alert goes to `tickets` | The route's matcher does not match: `amtool config routes test` with the alert's labels |
| The same alert comes back every hour | `repeat_interval`: it is still firing. Fix it, or silence it |

## Done when you can, without looking

- [ ] explain what Prometheus does and what Alertmanager does
- [ ] read a routing tree, and test it with `amtool config routes test`
- [ ] explain `group_by`, `group_wait`, `group_interval` and `repeat_interval`
- [ ] write an inhibit rule, and explain why `equal:` matters
- [ ] create, list and expire a silence, and say when to use one instead of inhibition
- [ ] estimate how long it takes from a failure to a page

## Stretch ideas

- Add a route for `alertname="PrometheusConfigReloadFailed"` to a third receiver, `/platform`, with `continue: true` so it still reaches `tickets`.
- Add `time_intervals` for working hours, and `active_time_intervals` on the `tickets` route.
- Replace the webhook receiver with a real Slack or Discord webhook URL (the `slack_configs` receiver), and write a `templates/` file for the message.
