// OpenTelemetry tracing for the items app (Lab 9).
// Loaded first by server.js when OTEL_ENABLED=true. Configured with the
// standard OTEL_* variables, for example:
//   OTEL_SERVICE_NAME=items-app
//   OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
const { NodeSDK } = require('@opentelemetry/sdk-node');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');

const QUIET_PATHS = ['/metrics', '/healthz'];

const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter(),          // sends to $OTEL_EXPORTER_OTLP_ENDPOINT/v1/traces
  instrumentations: [
    getNodeAutoInstrumentations({
      // Every file read would become a span: too noisy for this lab.
      '@opentelemetry/instrumentation-fs': { enabled: false },
      // No traces for Prometheus scrapes and health checks.
      '@opentelemetry/instrumentation-http': {
        ignoreIncomingRequestHook: req => QUIET_PATHS.includes(req.url)
      }
    })
  ]
});

sdk.start();

// Send the spans still in memory before the container stops.
process.on('SIGTERM', () => {
  sdk.shutdown().finally(() => process.exit(0));
});
