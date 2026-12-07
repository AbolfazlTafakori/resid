import { Injectable } from '@nestjs/common';

interface HistogramState {
  name: string;
  labels: Record<string, string>;
  buckets: number[];
  counts: number[];
  sum: number;
  count: number;
}

const DEFAULT_LATENCY_BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5];

@Injectable()
export class MetricsService {
  private readonly counters = new Map<string, number>();
  private readonly gauges = new Map<string, number>();
  private readonly histograms = new Map<string, HistogramState>();

  incCounter(name: string, labels: Record<string, string> = {}, value = 1): void {
    const key = this.formatKey(name, labels);
    this.counters.set(key, (this.counters.get(key) ?? 0) + value);
  }

  setGauge(name: string, value: number, labels: Record<string, string> = {}): void {
    const key = this.formatKey(name, labels);
    this.gauges.set(key, value);
  }

  observeHistogram(
    name: string,
    value: number,
    labels: Record<string, string> = {},
    buckets: number[] = DEFAULT_LATENCY_BUCKETS,
  ): void {
    const key = this.formatKey(name, labels);
    let state = this.histograms.get(key);
    if (!state) {
      const sortedBuckets = [...buckets].sort((a, b) => a - b);
      state = {
        name,
        labels: { ...labels },
        buckets: sortedBuckets,
        counts: new Array<number>(sortedBuckets.length).fill(0),
        sum: 0,
        count: 0,
      };
      this.histograms.set(key, state);
    }
    state.sum += value;
    state.count += 1;
    state.buckets.forEach((bound, idx) => {
      if (value <= bound) {
        state.counts[idx] = (state.counts[idx] ?? 0) + 1;
      }
    });
  }

  toPrometheusText(): string {
    const lines: string[] = [
      '# HELP orders_reserved_total Total reserved payment orders',
      '# TYPE orders_reserved_total counter',
      '# HELP orders_paid_total Total confirmed paid orders',
      '# TYPE orders_paid_total counter',
      '# HELP unmatched_total Total inbound SMS/notifications marked unmatched',
      '# TYPE unmatched_total counter',
      '# HELP webhook_delivered_total Total outbound webhook deliveries succeeded',
      '# TYPE webhook_delivered_total counter',
      '# HELP webhook_failed_total Total outbound webhook delivery failures',
      '# TYPE webhook_failed_total counter',
      '# HELP ingest_latency_seconds Latency of inbound message ingest and matching in seconds',
      '# TYPE ingest_latency_seconds histogram',
      '# HELP resid_orders_reserved_total Legacy counter of reserved payment orders',
      '# TYPE resid_orders_reserved_total counter',
      '# HELP resid_orders_paid_total Legacy counter of confirmed paid orders',
      '# TYPE resid_orders_paid_total counter',
      '# HELP resid_ingest_messages_total Total inbound SMS/notification messages processed',
      '# TYPE resid_ingest_messages_total counter',
      '# HELP resid_webhooks_delivered_total Legacy counter of webhook delivery outcomes',
      '# TYPE resid_webhooks_delivered_total counter',
      '# HELP resid_devices_timed_out Number of active devices with stale heartbeats',
      '# TYPE resid_devices_timed_out gauge',
    ];

    for (const [metric, val] of this.counters.entries()) {
      lines.push(`${metric} ${val}`);
    }
    for (const [metric, val] of this.gauges.entries()) {
      lines.push(`${metric} ${val}`);
    }
    for (const h of this.histograms.values()) {
      for (let i = 0; i < h.buckets.length; i++) {
        const bound = h.buckets[i];
        if (bound === undefined) continue;
        const bucketKey = this.formatKey(`${h.name}_bucket`, { ...h.labels, le: String(bound) });
        lines.push(`${bucketKey} ${h.counts[i] ?? 0}`);
      }
      const infKey = this.formatKey(`${h.name}_bucket`, { ...h.labels, le: '+Inf' });
      lines.push(`${infKey} ${h.count}`);
      lines.push(`${this.formatKey(`${h.name}_sum`, h.labels)} ${h.sum.toFixed(6)}`);
      lines.push(`${this.formatKey(`${h.name}_count`, h.labels)} ${h.count}`);
    }

    return `${lines.join('\n')}\n`;
  }

  private formatKey(name: string, labels: Record<string, string>): string {
    const entries = Object.entries(labels).sort(([a], [b]) => a.localeCompare(b));
    if (entries.length === 0) {
      return name;
    }
    const labelStr = entries
      .map(([k, v]) => `${k}="${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
      .join(',');
    return `${name}{${labelStr}}`;
  }
}
