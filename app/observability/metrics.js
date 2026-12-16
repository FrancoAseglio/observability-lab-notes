// Prometheus metrics for the items app (Lab 3).
// Off by default: set METRICS_ENABLED=true to expose them on GET /metrics.
const client   = require('prom-client');
const mongoose = require('mongoose');

const enabled  = process.env.METRICS_ENABLED === 'true';
const register = new client.Registry();

// process_* and nodejs_* series: CPU, memory, event loop lag, GC.
client.collectDefaultMetrics({ register });

// RED metrics: Rate and Errors come from the counter, Duration from the histogram.
const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'HTTP requests handled, by method, route and status code.',
  labelNames: ['method', 'route', 'status'],
  registers: [register]
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time to answer an HTTP request, by method, route and status code.',
  labelNames: ['method', 'route', 'status'],
  // Bucket upper bounds in seconds. Choose them around the latencies you care about.
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [register]
});

// A business metric. Its value is read from MongoDB at scrape time.
new client.Gauge({
  name: 'items_total',
  help: 'Items stored in MongoDB.',
  registers: [register],
  async collect() {
    // Skip while MongoDB is down: the count would hang until the scrape times out.
    if (mongoose.connection.readyState !== 1) return;
    this.set(await mongoose.connection.db.collection('items').estimatedDocumentCount());
  }
});

// Is the app connected to its database? 1 = yes, 0 = no (Lab 6 alerts on it).
new client.Gauge({
  name: 'mongodb_connection_up',
  help: 'Whether the app is connected to MongoDB (1) or not (0).',
  registers: [register],
  collect() {
    this.set(mongoose.connection.readyState === 1 ? 1 : 0);
  }
});

// The route TEMPLATE ("/items"), never the raw URL ("/items?x=1", "/items/42"):
// every distinct label value is a new time series. Anything that did not match
// a route (static files, 404s) shares the value "other".
function routeOf(req) {
  return req.route ? req.baseUrl + req.route.path : 'other';
}

function middleware() {
  if (!enabled) return (req, res, next) => next();
  return (req, res, next) => {
    if (req.path === '/metrics') return next();    // do not count the scrapes
    const stopTimer = httpDuration.startTimer();
    res.on('finish', () => {
      const labels = { method: req.method, route: routeOf(req), status: String(res.statusCode) };
      httpRequests.inc(labels);
      stopTimer(labels);
    });
    next();
  };
}

async function handler(req, res) {
  if (!enabled) {
    return res.status(404).type('text/plain').send('Metrics are off. Start the app with METRICS_ENABLED=true.\n');
  }
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
}

module.exports = { middleware, handler, routeOf };
