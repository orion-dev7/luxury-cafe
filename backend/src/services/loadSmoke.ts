export interface LoadSample {
  status: number;
  ms: number;
}

export interface LoadSummary {
  total: number;
  ok2xx: number;
  rateLimited: number;
  clientErrors: number;
  serverErrors: number;
  statusCounts: Record<string, number>;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

const percentile = (sorted: number[], ratio: number): number => {
  if (sorted.length === 0) return 0;
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(sorted.length * ratio) - 1)
  );
  return Math.round(sorted[index]);
};

/** Summarize concurrent request results for the launch load-smoke script. */
export const summarizeLoad = (samples: readonly LoadSample[]): LoadSummary => {
  const durations = samples.map((sample) => sample.ms).sort((a, b) => a - b);
  const statusCounts: Record<string, number> = {};
  let ok2xx = 0;
  let rateLimited = 0;
  let clientErrors = 0;
  let serverErrors = 0;

  for (const sample of samples) {
    statusCounts[String(sample.status)] =
      (statusCounts[String(sample.status)] ?? 0) + 1;
    if (sample.status >= 200 && sample.status < 300) ok2xx += 1;
    else if (sample.status === 429) rateLimited += 1;
    else if (sample.status >= 400 && sample.status < 500) clientErrors += 1;
    else if (sample.status >= 500) serverErrors += 1;
  }

  return {
    total: samples.length,
    ok2xx,
    rateLimited,
    clientErrors,
    serverErrors,
    statusCounts,
    p50Ms: percentile(durations, 0.5),
    p95Ms: percentile(durations, 0.95),
    maxMs: durations.length ? Math.round(durations[durations.length - 1]) : 0,
  };
};
