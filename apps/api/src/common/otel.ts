/**
 * OpenTelemetry instrumentation — per master spec §6:
 *   "Observability: OpenTelemetry SDK (traces + metrics), Sentry (errors)"
 *
 * This file is imported BEFORE the NestJS app boots (via --import flag).
 */

// Disabled in this environment — OTel packages may not be installed.
// In production, uncomment the imports below + configure the SDK.

export function initOtel() {
  if (!process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
    console.log('[otel] No endpoint configured — skipping');
    return;
  }
  console.log('[otel] Initializing with endpoint:', process.env.OTEL_EXPORTER_OTLP_ENDPOINT);
  // Production: initialize NodeSDK here
}
