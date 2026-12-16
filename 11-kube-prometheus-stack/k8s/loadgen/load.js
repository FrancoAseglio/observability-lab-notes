// k6 load generator for the items app: a copy of ../../../lab-env/loadgen/load.js.
// Runs for a day, then Kubernetes restarts it. Change the rates here, then:
//   kubectl apply -k k8s/ && kubectl -n items rollout restart deployment loadgen
import http from 'k6/http';

const BASE = __ENV.BASE_URL || 'http://app:3000';

export const options = {
  discardResponseBodies: true,
  // Look the app up again every few seconds: when a lab recreates the app
  // container it gets a new IP, and k6's default 5-minute DNS cache would
  // keep sending to the old one.
  dns: { ttl: '5s' },
  scenarios: {
    // Users reading the list, and now and then loading the page itself.
    browse: {
      executor: 'constant-arrival-rate',
      exec: 'browse',
      rate: 5,
      timeUnit: '1s',
      duration: '24h',
      preAllocatedVUs: 5,
      maxVUs: 50
    },
    // Users adding an item. Kept slow: GET /items returns every item.
    create: {
      executor: 'constant-arrival-rate',
      exec: 'create',
      rate: 1,
      timeUnit: '1m',
      duration: '24h',
      preAllocatedVUs: 1,
      maxVUs: 5
    }
  }
};

export function browse() {
  http.get(`${BASE}/items`);
  if (Math.random() < 0.1) http.get(`${BASE}/`);
}

export function create() {
  http.post(`${BASE}/items`, JSON.stringify({ name: `load-${Date.now()}` }), {
    headers: { 'Content-Type': 'application/json' }
  });
}
