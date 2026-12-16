window.Quiz.questionData.push({
  "id": "kube-prometheus-stack",
  "title": "kube-prometheus-stack on Kubernetes",
  "short": "Kubernetes",
  "description": "Lab 11: the Helm chart, the Prometheus Operator, ServiceMonitor, PrometheusRule, and dashboards from ConfigMaps.",
  "questions": [
    {
      "type": "match",
      "difficulty": "Easy",
      "category": "Operator",
      "assessmentArea": "fundamentals",
      "source": "11-kube-prometheus-stack/README.md",
      "prompt": "Match each Compose-lab practice with its kube-prometheus-stack equivalent:",
      "pairs": [
        {
          "left": "A `scrape_configs` job in `prometheus.yml`",
          "right": "A `ServiceMonitor` object"
        },
        {
          "left": "A file in `rules/` plus a reload",
          "right": "A `PrometheusRule` object"
        },
        {
          "left": "A JSON file in Grafana's provisioning folder",
          "right": "A ConfigMap labelled `grafana_dashboard: \"1\"`"
        },
        {
          "left": "Editing and reloading Prometheus by hand",
          "right": "The Prometheus Operator writes the config and reloads it"
        }
      ],
      "explanation": "Lab 11's golden rule: describe what to monitor next to the app, and let the operator wire it. Nobody edits `prometheus.yml`."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "ServiceMonitor",
      "assessmentArea": "repo-recall",
      "source": "11-kube-prometheus-stack/README.md",
      "prompt": "Lab 11 removes the `release: kps` label from the app's ServiceMonitor. What happens?",
      "options": [
        "`kubectl` refuses the change",
        "Prometheus reports an error for the job",
        "Within about a minute the app's targets disappear, with no error anywhere: the Prometheus object only selects monitors labelled `release: kps`",
        "Nothing: the label is only documentation"
      ],
      "correct": 2,
      "explanation": "The chart sets `serviceMonitorSelector` (and `ruleSelector`) to `matchLabels: {release: kps}`. The other way out is `serviceMonitorSelectorNilUsesHelmValues: false`, which selects every ServiceMonitor."
    },
    {
      "type": "artifact",
      "difficulty": "Advanced",
      "category": "ServiceMonitor",
      "assessmentArea": "artifact-application",
      "source": "11-kube-prometheus-stack/k8s/servicemonitor.yaml",
      "prompt": "Write a ServiceMonitor `items-app` in namespace `items`, selected by the release `kps`: it scrapes Services labelled `app.kubernetes.io/name: items-app` on their port **named** `http`, path `/metrics`, every 15 s.",
      "placeholder": "apiVersion: monitoring.coreos.com/v1\nkind: ServiceMonitor\n...",
      "checks": [
        {
          "label": "Right apiVersion and kind",
          "pattern": "apiVersion\\s*:\\s*monitoring\\.coreos\\.com/v1[\\s\\S]*kind\\s*:\\s*ServiceMonitor|kind\\s*:\\s*ServiceMonitor[\\s\\S]*apiVersion\\s*:\\s*monitoring\\.coreos\\.com/v1"
        },
        {
          "label": "Name and namespace",
          "pattern": "name\\s*:\\s*items-app[\\s\\S]*namespace\\s*:\\s*items|namespace\\s*:\\s*items[\\s\\S]*name\\s*:\\s*items-app"
        },
        {
          "label": "Has the release: kps label",
          "pattern": "release\\s*:\\s*['\"]?kps"
        },
        {
          "label": "Selects the Service by label",
          "pattern": "selector\\s*:[\\s\\S]*matchLabels\\s*:[\\s\\S]*app\\.kubernetes\\.io/name\\s*:\\s*['\"]?items-app"
        },
        {
          "label": "Endpoint on the port named http",
          "pattern": "endpoints\\s*:[\\s\\S]*port\\s*:\\s*['\"]?http['\"]?\\s*$"
        },
        {
          "label": "Path /metrics",
          "pattern": "path\\s*:\\s*['\"]?/metrics"
        },
        {
          "label": "Interval 15s",
          "pattern": "interval\\s*:\\s*['\"]?15s"
        }
      ],
      "canonicalAnswer": "apiVersion: monitoring.coreos.com/v1\nkind: ServiceMonitor\nmetadata:\n  name: items-app\n  namespace: items\n  labels:\n    release: kps\nspec:\n  selector:\n    matchLabels:\n      app.kubernetes.io/name: items-app\n  namespaceSelector:\n    matchNames: [items]\n  endpoints:\n    - port: http\n      path: /metrics\n      interval: 15s",
      "explanation": "`port` refers to the Service port's **name**, not its number. Discovery goes from the Service to its endpoints, so every ready pod becomes its own target."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Targets",
      "assessmentArea": "repo-recall",
      "source": "11-kube-prometheus-stack/README.md",
      "prompt": "With 2 replicas of the app, Prometheus in Lab 11 has one target per pod, each labelled with its `pod` name and the pod IP as `instance`.",
      "correct": true,
      "explanation": "That is why the per-pod chaos test works: a `PUT /chaos` through the Service reaches one pod, and `sum by (pod)` of the 5xx rate shows which one."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "Images",
      "assessmentArea": "repo-recall",
      "source": "11-kube-prometheus-stack/README.md",
      "prompt": "Docker Desktop's Kubernetes runs as the kind cluster `desktop`. Write the command that loads the local image `obs-lab/items-app:1.0` into it.",
      "placeholder": "kind load ...",
      "acceptedAnswers": [
        "kind load docker-image obs-lab/items-app:1.0 --name desktop",
        "kind load docker-image --name desktop obs-lab/items-app:1.0"
      ],
      "canonicalAnswer": "kind load docker-image obs-lab/items-app:1.0 --name desktop",
      "explanation": "The node runs in its own container with its own image store. Without the load, the pods fail with `ErrImageNeverPull` or `ErrImagePull`."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Dashboards",
      "assessmentArea": "repo-recall",
      "source": "11-kube-prometheus-stack/values.yaml",
      "prompt": "The dashboard ConfigMap has the annotation `grafana_folder: Observability Lab`, yet the dashboard first landed in **General**. What was missing?",
      "options": [
        "The label `grafana_dashboard: \"1\"`",
        "`sidecar.dashboards.provider.foldersFromFilesStructure: true` in `values.yaml`",
        "A Grafana restart",
        "The folder must be created by hand first"
      ],
      "correct": 1,
      "explanation": "The sidecar writes each dashboard into a subfolder named by the annotation; Grafana only turns subfolders into folders with `foldersFromFilesStructure`."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Relabeling",
      "assessmentArea": "repo-recall",
      "source": "11-kube-prometheus-stack/k8s/servicemonitor.yaml",
      "prompt": "Why does the lab's ServiceMonitor relabel `job` to `app`?",
      "options": [
        "Kubernetes forbids the job name `items-app`",
        "Without it the job is the Service name (`items-app`), and Lab 5's rules and the RED dashboard, which use `job=\"app\"`, would find nothing",
        "The operator requires a `job` label",
        "To hide the namespace"
      ],
      "correct": 1,
      "explanation": "Keeping the same label values lets the same queries, rules and dashboard JSON work in Compose and on Kubernetes."
    }
  ]
});
