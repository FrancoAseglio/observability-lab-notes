// A stand-in for Slack, PagerDuty or e-mail: it receives Alertmanager's
// webhook notifications and prints them. No dependencies: plain Node.js.
//
//   docker compose logs -f webhook          one block per notification
//   curl -s localhost:9095/last | jq        the last payload, in full
//   curl -s localhost:9095/count            notifications per receiver path
//
// Alertmanager posts to http://webhook:9095/<path>; the path names the
// receiver (/pager, /tickets...), so the log shows where each one went.
const http = require('http');

let last = null;
const count = {};

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/last') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(last, null, 2));
  }
  if (req.method === 'GET' && req.url === '/count') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(count) + '\n');
  }
  if (req.method !== 'POST') {
    res.writeHead(404);
    return res.end();
  }

  let body = '';
  req.on('data', chunk => (body += chunk));
  req.on('end', () => {
    try {
      const n = JSON.parse(body);
      last = n;
      count[req.url] = (count[req.url] || 0) + 1;
      const time = new Date().toISOString().slice(11, 19);
      console.log(`${time} ${req.url} ${n.status.toUpperCase()} group=${JSON.stringify(n.groupLabels)} alerts=${n.alerts.length}`);
      for (const a of n.alerts) {
        const { alertname, ...labels } = a.labels;
        console.log(`    - ${a.status.padEnd(8)} ${alertname} ${JSON.stringify(labels)}`);
        if (a.annotations.summary) console.log(`      ${a.annotations.summary}`);
      }
    } catch (err) {
      console.log(`not JSON: ${err.message}`);
    }
    res.writeHead(200);
    res.end('ok\n');
  });
}).listen(9095, () => console.log('webhook receiver listening on :9095'));
