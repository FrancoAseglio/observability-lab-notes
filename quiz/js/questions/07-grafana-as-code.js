window.Quiz.questionData.push({
  "id": "grafana-as-code",
  "title": "Grafana as code",
  "short": "Grafana",
  "description": "Lab 7: provisioned data sources and dashboards, variables, annotations, and why the UI refuses to save.",
  "questions": [
    {
      "type": "mcq",
      "difficulty": "Easy",
      "category": "Provisioning",
      "assessmentArea": "fundamentals",
      "source": "07-grafana-as-code/README.md",
      "prompt": "What does Grafana provisioning do?",
      "options": [
        "It buys more Grafana licenses",
        "At start, Grafana reads YAML files that declare data sources and dashboard folders, and creates them: nothing is clicked",
        "It copies dashboards from grafana.com",
        "It backs up the Grafana database every night"
      ],
      "correct": 1,
      "explanation": "Lab 7 mounts `grafana/provisioning/` (data sources, dashboard providers) and `grafana/dashboards/` (the JSON files). A new Grafana with no database comes up complete."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "Provisioning",
      "assessmentArea": "repo-recall",
      "source": "07-grafana-as-code/README.md",
      "prompt": "In Lab 7, saving a change to the provisioned **Items app: RED** dashboard from the UI fails with `Cannot save provisioned dashboard`.",
      "correct": true,
      "explanation": "The provider sets `allowUiUpdates: false`. The change has to be made in the JSON file, which Grafana re-reads every `updateIntervalSeconds` (10 s in the lab)."
    },
    {
      "type": "mcq",
      "difficulty": "Intermediate",
      "category": "Data sources",
      "assessmentArea": "fundamentals",
      "source": "07-grafana-as-code/grafana/provisioning/datasources/datasources.yml",
      "prompt": "Why does the lab give the Prometheus data source a fixed `uid: prometheus`?",
      "options": [
        "Grafana requires it to be the same as the name",
        "Dashboards refer to data sources by uid; a fixed uid lets the same dashboard JSON work on every Grafana that provisions the same data source",
        "It makes queries faster",
        "To hide the URL from viewers"
      ],
      "correct": 1,
      "explanation": "Without a fixed uid, Grafana generates a random one, and an exported dashboard only works on the Grafana it came from. Lab 11 reuses the same JSON because kube-prometheus-stack's data source also has uid `prometheus`."
    },
    {
      "type": "tf",
      "difficulty": "Intermediate",
      "category": "State",
      "assessmentArea": "repo-recall",
      "source": "07-grafana-as-code/README.md",
      "prompt": "In Lab 7, a deploy annotation created through the API survives `docker compose up -d --force-recreate grafana`.",
      "correct": false,
      "explanation": "Grafana has no volume for `/var/lib/grafana` on purpose: everything that comes from files returns, everything stored only in Grafana's database (annotations, UI changes) is gone. That shows what is, and what is not, code."
    },
    {
      "type": "command",
      "difficulty": "Intermediate",
      "category": "API",
      "assessmentArea": "repo-recall",
      "source": "07-grafana-as-code/README.md",
      "prompt": "Write the `curl` command that fetches the dashboard with uid `items-red` from Grafana on localhost:3000 (user and password `admin`) and prints only its title with `jq`.",
      "placeholder": "curl -s -u ... | jq ...",
      "acceptedAnswers": [
        "curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq -r .dashboard.title",
        "curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq .dashboard.title",
        "curl -s -u admin:admin http://localhost:3000/api/dashboards/uid/items-red | jq -r .dashboard.title",
        "curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq -r '.dashboard.title'"
      ],
      "canonicalAnswer": "curl -s -u admin:admin localhost:3000/api/dashboards/uid/items-red | jq -r .dashboard.title",
      "explanation": "The response also has `meta.provisioned` and `meta.provisionedExternalId`: the file the dashboard comes from."
    },
    {
      "type": "match",
      "difficulty": "Advanced",
      "category": "Dashboards",
      "assessmentArea": "artifact-application",
      "source": "07-grafana-as-code/grafana/dashboards/items-red.json",
      "prompt": "Match each part of the RED dashboard with what it does:",
      "pairs": [
        {
          "left": "Variable `route` from `label_values(http_requests_total{job=\"app\"}, route)`",
          "right": "A drop-down filled with the routes Prometheus knows"
        },
        {
          "left": "`route=~\"$route\"` in a query",
          "right": "Applies the selected routes to a panel"
        },
        {
          "left": "Annotation query `ALERTS{alertstate=\"firing\"}`",
          "right": "Marks on every graph while an alert fires"
        },
        {
          "left": "`$__rate_interval`",
          "right": "A rate window that is safe for the scrape interval and the zoom level"
        }
      ],
      "explanation": "`=~` (not `=`) is needed because a multi-value variable becomes a regex like `(/items|/)`. `$__rate_interval` is at least four scrape intervals, so `rate()` always has enough samples."
    },
    {
      "type": "mcq",
      "difficulty": "Advanced",
      "category": "Provisioning",
      "assessmentArea": "repo-recall",
      "source": "07-grafana-as-code/README.md",
      "prompt": "What happens when you try to edit the provisioned Prometheus data source in the lab's Grafana?",
      "options": [
        "The change is saved and written back to `datasources.yml`",
        "The change is saved until the next restart",
        "It is refused (`Cannot update read-only data source`): `editable: false` makes it read-only",
        "Grafana deletes the data source"
      ],
      "correct": 2,
      "explanation": "Data sources from files are read-only by design. Change the file and restart Grafana: there is nothing to click."
    }
  ]
});
