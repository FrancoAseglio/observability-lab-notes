# Session 2: Exporters: the host and the containers

**Work from this directory:** `cd 02-exporters`

**Goal:** start the items app, and collect metrics **about** it without changing its code: **node-exporter** for the machine (CPU, memory, disks), **cAdvisor** for each container.  
You learn what an exporter is, read the most useful host and container series, and drop the series you do not want with `metric_relabel_configs`.

**Starting state:** Prometheus from Session 1 running, or nothing running.  
**Ending state:** the app, MongoDB, the load generator, Prometheus, node-exporter and cAdvisor running; three targets up.

Read `../lab-env/compose.yaml` (the app, its database and the load generator), then `compose.yaml` and `prometheus/prometheus.yml`.

---

## Golden rule

**Every label value is a new series.**  
Before you store a metric, know how many series it creates; drop the ones nobody will query.

## Prerequisites

    docker compose version                 # Compose v2.20 or later (for include:)
    docker info --format '{{.MemTotal}}'   # 6 GB or more for the later labs

Ports **8000** and **9090** must be free.  
The first start builds the app image (a minute).

---

## Starting checks

    docker compose ps

All match: go straight to Step 1.

### Bootstrap (if anything above is missing)

    docker compose up -d --remove-orphans

---

## Step 1: The app joins the stack

**Do**

    docker compose up -d --remove-orphans
    docker compose ps --format '{{.Service}}\t{{.Status}}'
    curl -s localhost:8000/healthz
    curl -s localhost:8000/items | jq length
    curl -s localhost:8000/metrics

Open <http://localhost:8000> and <http://localhost:9090/targets>.

**Expect**

- Six services: `app`, `mongodb`, `loadgen`, `prometheus`, `node-exporter`, `cadvisor`.  
  `app` and `mongodb` are `(healthy)`.
- `/healthz` answers `{"status":"ok"}`; the item count grows by one a minute.
- `/metrics` answers `Metrics are off. Start the app with METRICS_ENABLED=true.` The app does not expose metrics yet; that is Session 3.
- Three targets, all **UP**: `prometheus`, `node`, `cadvisor`.

**Why**

`compose.yaml` starts with `include: ../lab-env/compose.yaml`: the app, MongoDB and the k6 load generator are defined once and reused by every lab.  
Every lab also uses the same project name, `name: obs-lab`, so `docker compose up -d --remove-orphans` from a new lab's folder **changes the running stack** into that lab's, removing what it no longer needs and keeping the data volumes.

The `loadgen` service sends about 5 reads per second and adds an item every minute (`../lab-env/loadgen/load.js`), so every graph in this repo moves.

---

## Step 2: node-exporter: the machine

**Do**

    ../lab-env/q 'count(count by (cpu) (node_cpu_seconds_total))'
    ../lab-env/q '100 * (1 - avg(rate(node_cpu_seconds_total{mode="idle"}[1m])))'
    ../lab-env/q 'node_memory_MemTotal_bytes / 2^30'
    ../lab-env/q '100 * node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes'
    ../lab-env/q 'node_filesystem_avail_bytes{mountpoint="/var/lib/docker"} / 2^30'
    ../lab-env/q 'node_uname_info'
    docker info --format 'cpus={{.NCPU}} mem={{.MemTotal}}'

**Expect**

- The CPU count and the total memory match `docker info`, **not** your Mac.
- CPU use in percent (a few % at rest), memory available in percent, free disk in GiB.
- `node_uname_info` says `sysname="Linux"`, `release="...-linuxkit"`.

**Why**

An **exporter** is a small program that reads numbers from something that does not speak Prometheus (the Linux kernel, a database, a router) and serves them on `/metrics`. node-exporter reads `/proc` and `/sys`.

On a Mac, Docker runs inside a Linux **virtual machine**, so "the host" is that VM.  
On a real Linux server you would run node-exporter directly on the machine (Session 12 does this with Ansible).  
The `/:/host:ro` mount and `--path.rootfs=/host` let it read the host's filesystems from inside a container; on Linux you add `,rslave` to the mount, which Docker Desktop refuses.

`node_cpu_seconds_total` is a **counter per CPU and per mode** (idle, user, system, iowait...).  
"CPU in use" is therefore `1 - (share of time spent idle)`, averaged over the CPUs.  
`node_uname_info` is an **info metric**: its value is always `1`, and the information is in its labels.

---

## Step 3: cAdvisor: the containers

**Do**

    ../lab-env/q 'sum by (container_label_com_docker_compose_service) (rate(container_cpu_usage_seconds_total{container_label_com_docker_compose_project="obs-lab"}[1m]))'
    ../lab-env/q 'container_memory_working_set_bytes{container_label_com_docker_compose_service="app"} / 2^20'

In the UI, graph the first query: <http://localhost:9090/query>.

**Expect**

- One line per Compose service: CPU in **cores** (`0.02` = 2 % of one CPU).  
  `app` and `mongodb` are the busiest.
- The app uses about 40–60 MiB of memory.  
  The labels include `name="obs-lab-app-1"` and `image="obs-lab/items-app:1.0"`.

**Why**

cAdvisor reads each container's **cgroup** (the kernel feature that limits and accounts for a container's CPU and memory), and asks Docker for the container's name and labels.  
It needs a lot of access: `privileged`, the host filesystem, the Docker socket and, with Docker's containerd image store, the containerd socket too.  
Without the sockets it still reports cgroups, but with no names, so you cannot tell the containers apart.

`container_cpu_usage_seconds_total` counts CPU-seconds used, so its `rate()` is "CPU-seconds per second" = cores.  
`working_set_bytes` is the memory the kernel would not reclaim, and is what the OOM killer looks at.

`--store_container_labels=false` plus `--whitelisted_container_labels` keeps only two Docker labels as Prometheus labels.  
By default cAdvisor turns **every** label and environment variable of every container into a label: many series, and possibly secrets in your metrics.

---

## Step 4: Watch a burst

**Do**

Run one minute of heavy reads (20 users sending requests back to back):

    docker compose run --rm loadgen run --quiet /scripts/burst.js

When it ends, before 1 minute passes:

    ../lab-env/q 'sum by (container_label_com_docker_compose_service) (rate(container_cpu_usage_seconds_total{container_label_com_docker_compose_service=~"app|mongodb"}[1m]))'
    ../lab-env/q '100 * (1 - avg(rate(node_cpu_seconds_total{mode="idle"}[1m])))'

Graph the first query over the last 15 minutes.

**Expect**

- k6's summary: thousands of requests per second (`http_reqs`) and a median latency of a few milliseconds.
- `app` close to **1.0 core**, `mongodb` a fraction of that; the host's CPU use jumps too.
- On the graph: a one-minute plateau, then back to the steady level.

**Why**

The app's CPU stops at about **one core** however hard you push: Node.js runs your JavaScript on a **single thread**.  
That is the kind of fact a container graph tells you and a request count does not: the app is CPU-bound, and the fix is more replicas (or processes), not a bigger machine.

Notice what you **cannot** see yet: how many requests the app served, how many failed, and how long they took. cAdvisor sees the container from the outside.  
For that, the app must report on itself: Session 3.

---

## Step 5: Drop series before they are stored

**Do**

    docker compose exec prometheus wget -qO- cadvisor:8080/metrics | grep -c '^container_network_receive_bytes_total'
    ../lab-env/q 'count by (interface) (container_network_receive_bytes_total{name=~"obs-lab.+"})'
    ../lab-env/q 'count by (job) ({__name__=~".+"})'

**Expect**

- cAdvisor itself exposes about **100** `container_network_receive_bytes_total` lines.
- Prometheus stores only `interface="eth0"`: one per container.
- `cadvisor` stores about 700 series; without the drop rule it would be about 1,500.  
  `node` stores about 1,500 on its own.

**Why**

Read the `cadvisor` job in `prometheus/prometheus.yml`.  
**Relabeling** rules change or drop labels and series:

| Where | Runs on | Typical use |
|---|---|---|
| `relabel_configs` | the **target**, before the scrape | choose targets, set labels from service discovery (Sessions 11–12) |
| `metric_relabel_configs` | **every sample**, after the scrape, before storage | drop noisy series or labels |

`source_labels` are joined with `;`, and the `regex` must match the **whole** string: here `<metric name>;<interface>`.  
`action: drop` throws the sample away.  
Scraping still costs the exporter and the network; dropping saves the storage and every query after it.  
When an exporter has a flag to switch a collector off (cAdvisor's `--disable_metrics`, node-exporter's `--no-collector.<name>`), that is better still.

Dropped series do not vanish at once: cAdvisor sends its own timestamps, so Prometheus keeps answering with the last value for up to 5 minutes (the **lookback** window).

---

## End of Session 2: checkpoint

    ../lab-env/q 'up'                 # prometheus, node, cadvisor: all 1
    curl -s localhost:8000/healthz    # {"status":"ok"}

Session 3 (`../03-instrument-app/`) switches the app's own metrics on: leave everything running.

## Cleanup

Only if you stop here:

    docker compose down               # keeps the volumes (Prometheus data, MongoDB)
    docker compose down --volumes     # removes them too

---

## Troubleshooting

| Symptom | Check |
|---|---|
| `path / is mounted on / but it is not a shared or slave mount` | node-exporter's mount has `,rslave`: Docker Desktop refuses it. Use `/:/host:ro` |
| cAdvisor series have no `name` label | It cannot reach Docker: check the `docker.sock` and `containerd.sock` mounts, then `docker compose logs cadvisor \| grep factory` |
| `Registration of the docker container factory failed: unable to create containerd client` | The containerd socket mount is missing |
| `include` is not supported | Compose is older than v2.20: update Docker Desktop |
| `app` keeps restarting | `docker compose logs app`; MongoDB must be `(healthy)` first |
| Port 8000 already in use | `docker ps --filter publish=8000`; stop the other container |

## Done when you can, without looking

- [ ] explain what an exporter is, and why the app needs none for its own metrics
- [ ] compute "CPU in use" from `node_cpu_seconds_total`
- [ ] explain what "the host" is for node-exporter on Docker Desktop
- [ ] graph container CPU in cores, per Compose service
- [ ] explain why one Node.js container stops at about one core
- [ ] choose between `relabel_configs` and `metric_relabel_configs`, and write a drop rule

## Stretch ideas

- Drop the `id` label from cAdvisor's series with `action: labeldrop`.  
  Is it safe?  
  (Hint: are two series left with the same labels?)
- Add `--no-collector.arp --no-collector.bonding` to node-exporter and compare `count by (job)`.
- Add a memory limit to the app (`mem_limit: 128m` in an override) and graph `container_spec_memory_limit_bytes` next to the working set.
