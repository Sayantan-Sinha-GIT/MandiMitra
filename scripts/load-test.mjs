import assert from 'node:assert/strict';

const BASE_URL = process.env.BASE_URL || 'http://localhost:8787';
const CONCURRENCY = Number(process.env.CONCURRENCY || 20);
const TOTAL_REQUESTS = Number(process.env.TOTAL_REQUESTS || 400);

const ENDPOINTS = [
  '/health',
  '/api/v1/catalog/crops',
  '/api/v1/listings?status=live',
  '/api/v1/prices/trends?cropId=crop-onion',
  '/api/v1/demands',
];

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round(sorted[idx] * 10) / 10;
}

async function main() {
  const latencies = [];
  let serverErrors = 0;
  let clientErrors = 0;
  let nextIdx = 0;
  const startAll = performance.now();

  async function worker() {
    while (true) {
      const idx = nextIdx++;
      if (idx >= TOTAL_REQUESTS) break;
      const path = ENDPOINTS[idx % ENDPOINTS.length];
      const t0 = performance.now();
      const res = await fetch(`${BASE_URL}${path}`);
      await res.arrayBuffer();
      const dt = performance.now() - t0;
      latencies.push(dt);
      if (res.status >= 500) serverErrors++;
      else if (res.status >= 400) clientErrors++;
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const totalSec = (performance.now() - startAll) / 1000;
  latencies.sort((a, b) => a - b);

  const summary = {
    baseUrl: BASE_URL,
    concurrency: CONCURRENCY,
    totalRequests: TOTAL_REQUESTS,
    durationSec: Math.round(totalSec * 100) / 100,
    rps: Math.round((TOTAL_REQUESTS / totalSec) * 10) / 10,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    serverErrors,
    clientErrors,
  };

  console.log('LOAD_TEST_RESULT:', JSON.stringify(summary));
  assert.equal(serverErrors, 0, `Expected 0 HTTP 5xx errors during load test, got ${serverErrors}`);
  assert.equal(clientErrors, 0, `Expected 0 HTTP 4xx errors on public read routes, got ${clientErrors}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
