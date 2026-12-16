// A one-minute burst of reads, much more than the steady load.
//   docker compose run --rm loadgen run /scripts/burst.js
import http from 'k6/http';

const BASE = __ENV.BASE_URL || 'http://app:3000';

export const options = {
  discardResponseBodies: true,
  // Look the app up again every few seconds: when a lab recreates the app
  // container it gets a new IP, and k6's default 5-minute DNS cache would
  // keep sending to the old one.
  dns: { ttl: '5s' },
  vus: 20,             // 20 virtual users...
  duration: '60s'      // ...each sending requests back to back, for a minute
};

export default function () {
  http.get(`${BASE}/items`);
}
