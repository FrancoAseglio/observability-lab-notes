// Logging for the items app.
//   LOG_FORMAT=dev  (default): short coloured lines from morgan, for humans.
//   LOG_FORMAT=json (Lab 8):   one JSON object per line, for Loki and LogQL.
// With tracing on (Lab 9), every JSON line also carries the trace_id.
const morgan = require('morgan');

const json    = process.env.LOG_FORMAT === 'json';
const tracing = process.env.OTEL_ENABLED === 'true';
const otelApi = tracing ? require('@opentelemetry/api') : null;

// Requests that would only add noise: Prometheus scrapes and health checks.
const QUIET_PATHS = ['/metrics', '/healthz'];

function traceFields(span) {
  const s = span || (otelApi && otelApi.trace.getActiveSpan());
  if (!s) return {};
  const { traceId, spanId } = s.spanContext();
  return { trace_id: traceId, span_id: spanId };
}

function write(level, msg, fields = {}, span) {
  if (json) {
    const line = { time: new Date().toISOString(), level, msg, ...traceFields(span), ...fields };
    console.log(JSON.stringify(line));
  } else {
    const extra = Object.keys(fields).length ? ' ' + JSON.stringify(fields) : '';
    (level === 'error' ? console.error : console.log)(`${level}: ${msg}${extra}`);
  }
}

function requestLogger() {
  if (!json) return morgan('dev', { skip: req => QUIET_PATHS.includes(req.path) });

  const { routeOf } = require('./metrics');
  return (req, res, next) => {
    if (QUIET_PATHS.includes(req.path)) return next();
    const start = process.hrtime.bigint();
    const span  = otelApi && otelApi.trace.getActiveSpan();   // the request's span, captured now
    res.on('finish', () => {
      const status = res.statusCode;
      const level  = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
      write(level, 'request', {
        method: req.method,
        path: req.originalUrl,
        route: routeOf(req),
        status,
        duration_ms: Number(process.hrtime.bigint() - start) / 1e6
      }, span);
    });
    next();
  };
}

module.exports = {
  requestLogger,
  info:  (msg, fields) => write('info', msg, fields),
  warn:  (msg, fields) => write('warn', msg, fields),
  error: (msg, fields) => write('error', msg, fields)
};
