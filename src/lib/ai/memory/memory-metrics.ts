/**
 * Process-local A4 memory counters (no PII, no DB).
 */

export type MemoryMetricCounters = {
  upserted: number;
  superseded: number;
  expiredFiltered: number;
  compactRuns: number;
  factsDeleted: number;
  touchedOnRecall: number;
};

const counters: MemoryMetricCounters = {
  upserted: 0,
  superseded: 0,
  expiredFiltered: 0,
  compactRuns: 0,
  factsDeleted: 0,
  touchedOnRecall: 0,
};

export function bumpMemoryMetric(key: keyof MemoryMetricCounters, by = 1): void {
  counters[key] += by;
}

export function getMemoryMetricSnapshot(): MemoryMetricCounters {
  return { ...counters };
}

export function resetMemoryMetrics(): void {
  for (const k of Object.keys(counters) as Array<keyof MemoryMetricCounters>) {
    counters[k] = 0;
  }
}
