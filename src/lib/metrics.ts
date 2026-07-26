/**
 * Lightweight metrics collection — Prometheus-compatible.
 *
 * Per master spec §10: "Metrics (Prometheus) for RED (Rate, Errors,
 * Duration) + business metrics (licenses issued, MRR, wallet balance)."
 *
 * DESIGN:
 *   - In-memory counters + histograms (no external dependency)
 *   - Prometheus text exposition format (https://prometheus.io/docs/instrumenting/exposition_formats/)
 *   - Thread-safe via atomic operations on Maps (JS is single-threaded)
 *   - For multi-instance prod: replace with `prom-client` + a /metrics
 *     endpoint scraped by Prometheus. The contract is identical.
 *
 * METRICS TRACKED:
 *   - aegis_http_requests_total{method,status} — counter
 *   - aegis_http_request_duration_seconds{method} — histogram (bucketed)
 *   - aegis_auth_logins_total{method} — counter (password, totp, passkey)
 *   - aegis_auth_failures_total{reason} — counter
 *   - aegis_webhook_deliveries_total{status} — counter
 *   - aegis_audit_log_entries_total — counter
 *   - aegis_db_queries_total — counter
 *
 * USAGE:
 *   import { metrics } from '@/lib/metrics';
 *   metrics.increment('http_requests_total', { method: 'GET', status: '200' });
 *   metrics.observe('http_request_duration_seconds', { method: 'GET' }, 0.045);
 */

type LabelSet = Record<string, string>;

interface CounterEntry {
  value: number;
  labels: LabelSet;
}

interface HistogramEntry {
  count: number;
  sum: number;
  buckets: number[]; // cumulative counts per bucket boundary
  labels: LabelSet;
}

// Histogram bucket boundaries (seconds) — Prometheus standard for HTTP latency.
const DEFAULT_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

class MetricsRegistry {
  private counters = new Map<string, Map<string, CounterEntry>>();
  private histograms = new Map<string, Map<string, HistogramEntry>>();
  private counterHelp = new Map<string, string>();
  private histogramHelp = new Map<string, string>();
  private histogramBuckets = new Map<string, number[]>();

  /**
   * Register a counter metric.
   */
  registerCounter(name: string, help: string): void {
    this.counterHelp.set(name, help);
    if (!this.counters.has(name)) this.counters.set(name, new Map());
  }

  /**
   * Register a histogram metric.
   */
  registerHistogram(name: string, help: string, buckets: number[] = DEFAULT_BUCKETS): void {
    this.histogramHelp.set(name, help);
    this.histogramBuckets.set(name, buckets);
    if (!this.histograms.has(name)) this.histograms.set(name, new Map());
  }

  /**
   * Increment a counter by 1 (or a custom delta).
   */
  increment(name: string, labels: LabelSet = {}, delta: number = 1): void {
    let metricMap = this.counters.get(name);
    if (!metricMap) {
      this.registerCounter(name, `Counter: ${name}`);
      metricMap = this.counters.get(name)!;
    }
    const key = this.labelKey(labels);
    const entry = metricMap.get(key);
    if (entry) {
      entry.value += delta;
    } else {
      metricMap.set(key, { value: delta, labels });
    }
  }

  /**
   * Observe a value in a histogram.
   */
  observe(name: string, labels: LabelSet, value: number): void {
    let metricMap = this.histograms.get(name);
    if (!metricMap) {
      this.registerHistogram(name, `Histogram: ${name}`);
      metricMap = this.histograms.get(name)!;
    }
    const key = this.labelKey(labels);
    const buckets = this.histogramBuckets.get(name) ?? DEFAULT_BUCKETS;
    const entry = metricMap.get(key);
    if (entry) {
      entry.count += 1;
      entry.sum += value;
      for (let i = 0; i < buckets.length; i++) {
        if (value <= buckets[i]!) entry.buckets[i]! += 1;
      }
    } else {
      const bucketCounts = buckets.map((b) => (value <= b ? 1 : 0));
      metricMap.set(key, {
        count: 1,
        sum: value,
        buckets: bucketCounts,
        labels,
      });
    }
  }

  /**
   * Export all metrics in Prometheus text exposition format.
   */
  export(): string {
    const lines: string[] = [];

    // Counters
    for (const [name, metricMap] of this.counters) {
      const help = this.counterHelp.get(name) ?? name;
      lines.push(`# HELP ${name} ${help}`);
      lines.push(`# TYPE ${name} counter`);
      for (const [, entry] of metricMap) {
        const labelStr = this.formatLabels(entry.labels);
        lines.push(`${name}${labelStr} ${entry.value}`);
      }
    }

    // Histograms
    for (const [name, metricMap] of this.histograms) {
      const help = this.histogramHelp.get(name) ?? name;
      const buckets = this.histogramBuckets.get(name) ?? DEFAULT_BUCKETS;
      lines.push(`# HELP ${name} ${help}`);
      lines.push(`# TYPE ${name} histogram`);
      for (const [, entry] of metricMap) {
        const labelStr = this.formatLabels(entry.labels);
        // Bucket lines
        for (let i = 0; i < buckets.length; i++) {
          const bucketLabels = { ...entry.labels, le: String(buckets[i]) };
          lines.push(`${name}_bucket${this.formatLabels(bucketLabels)} ${entry.buckets[i]}`);
        }
        // +Inf bucket
        const infLabels = { ...entry.labels, le: '+Inf' };
        lines.push(`${name}_bucket${this.formatLabels(infLabels)} ${entry.count}`);
        // Sum + count
        lines.push(`${name}_sum${labelStr} ${entry.sum}`);
        lines.push(`${name}_count${labelStr} ${entry.count}`);
      }
    }

    return lines.join('\n') + '\n';
  }

  private labelKey(labels: LabelSet): string {
    return Object.keys(labels)
      .sort()
      .map((k) => `${k}=${labels[k]}`)
      .join(',');
  }

  private formatLabels(labels: LabelSet): string {
    const keys = Object.keys(labels).sort();
    if (keys.length === 0) return '';
    const pairs = keys.map((k) => `${k}="${this.escapeLabelValue(labels[k])}"`);
    return `{${pairs.join(',')}}`;
  }

  private escapeLabelValue(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
  }

  /**
   * Reset all metrics (for testing).
   */
  reset(): void {
    this.counters.clear();
    this.histograms.clear();
  }

  /**
   * Get a snapshot of all metrics as a plain object (for JSON API).
   */
  snapshot(): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const [name, metricMap] of this.counters) {
      result[name] = Array.from(metricMap.values()).map((e) => ({ ...e.labels, value: e.value }));
    }
    for (const [name, metricMap] of this.histograms) {
      result[name] = Array.from(metricMap.values()).map((e) => ({
        ...e.labels,
        count: e.count,
        sum: e.sum,
      }));
    }
    return result;
  }
}

// Singleton registry.
export const metrics = new MetricsRegistry();

// Pre-register standard metrics.
metrics.registerCounter('aegis_http_requests_total', 'Total HTTP requests by method and status');
metrics.registerCounter('aegis_auth_logins_total', 'Total successful logins by method');
metrics.registerCounter('aegis_auth_failures_total', 'Total auth failures by reason');
metrics.registerCounter('aegis_webhook_deliveries_total', 'Total webhook deliveries by status');
metrics.registerCounter('aegis_audit_log_entries_total', 'Total audit log entries');
metrics.registerCounter('aegis_db_queries_total', 'Total Prisma DB queries');
metrics.registerHistogram('aegis_http_request_duration_seconds', 'HTTP request duration in seconds');
