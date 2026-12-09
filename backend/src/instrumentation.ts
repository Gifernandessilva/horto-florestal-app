import 'dotenv/config';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';

const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT?.replace(/^"|"$/g, '').trim();
const otlpHeadersRaw = process.env.OTEL_EXPORTER_OTLP_HEADERS?.replace(/^"|"$/g, '').trim();

const headers: Record<string, string> = {};
if (otlpHeadersRaw) {
  for (const pair of otlpHeadersRaw.split(',')) {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      headers[pair.slice(0, idx).trim()] = pair.slice(idx + 1).trim();
    }
  }
}

const metricReader = otlpEndpoint
  ? new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter({
        url: `${otlpEndpoint.replace(/\/$/, '')}/v1/metrics`,
        headers,
      }),
      exportIntervalMillis: 15000,
    })
  : undefined;

const sdk = new NodeSDK({
  serviceName:
    process.env.OTEL_SERVICE_NAME?.replace(/^"|"$/g, '').trim() ||
    'horto-florestal-backend',
  traceExporter: otlpEndpoint
    ? new OTLPTraceExporter({
        url: `${otlpEndpoint.replace(/\/$/, '')}/v1/traces`,
        headers,
      })
    : undefined,
  ...(metricReader ? { metricReader } : {}),
  instrumentations: [
    getNodeAutoInstrumentations({
      '@opentelemetry/instrumentation-fs': { enabled: false },
    }),
  ],
});

if (otlpEndpoint) {
  sdk.start();
  console.log('OpenTelemetry (http/protobuf) conectado ao Grafana Cloud!');
}

process.on('SIGTERM', () => {
  sdk.shutdown().catch((err) => console.error('Erro ao encerrar OTEL:', err));
});
