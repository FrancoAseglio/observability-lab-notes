// Tracing must start before express, http and mongoose are loaded, so the
// OpenTelemetry instrumentations can wrap them (Lab 9).
if (process.env.OTEL_ENABLED === 'true') {
  require('./observability/tracing');
} else {
  // Node runs as PID 1 in the container: exit at once on `docker stop`.
  process.on('SIGTERM', () => process.exit(0));
}

const express      = require('express');
const connectDB    = require('./config/db');
const itemRoutes   = require('./routes/itemRoutes');
const healthRoutes = require('./routes/healthRoutes');
const chaosRoutes  = require('./routes/chaosRoutes');
const metrics      = require('./observability/metrics');
const logger       = require('./observability/logger');
const { swaggerUi, swaggerDocs } = require('./config/swagger');

const app  = express();
const PORT = process.env.APP_PORT_INTERNAL || 3000;

app.use(express.json());
app.use(logger.requestLogger());       // "dev" lines, or JSON lines (Lab 8)
app.use(metrics.middleware());         // no-op unless METRICS_ENABLED=true (Lab 3)
app.use(express.static('public'));

connectDB();

app.get('/metrics', metrics.handler);  // 404 unless METRICS_ENABLED=true
app.use('/', healthRoutes);
app.use('/', chaosRoutes);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocs));
app.use('/', itemRoutes);

app.listen(PORT, () => {
  logger.info(`Server running on http://localhost:${PORT}`, { port: Number(PORT) });
});
