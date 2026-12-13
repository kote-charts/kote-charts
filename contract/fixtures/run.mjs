// Isolated synthetic HTTP fixture, not a backend or website acceptance test.
// Usage: node contract/fixtures/run.mjs <public-openapi.json> <command> [args...]
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [artifact, command, ...args] = process.argv.slice(2);
if (!artifact || !command) throw new Error('Expected <public-openapi.json> <command> [args...]');
const openapi = readFileSync(artifact);
const version = JSON.parse(readFileSync(new URL('../../server.json', import.meta.url))).version;
const apiVersion = JSON.parse(openapi).info.version;
const license = 'https://kotecharts.com/license';
const headers = { 'access-control-allow-origin': '*', link: `<${license}>; rel="license"` };
const at = '2026-12-12T10:00:00Z';
const revision = 'fr-fixture-1';
const entries = [
  ['mvrv-z-score', 'fresh', 'on_schedule', 0],
  ['nupl', 'delayed', 'block_lag', 3],
  ['sopr', 'stale', 'block_lag', 198],
  ['etf-flows', 'unknown', 'calendar_unverified', null],
];
const metrics = entries.map(([id, state, reason, lagBlocks]) => ({
  id,
  title: id,
  pageUrl: `https://kotecharts.com/c/${id}`,
  restApi: `https://kotecharts.com/api/v1/public/charts/${id}`,
  cite: `Kote Charts — ${id}`,
  license,
  formula: 'Example metric formula',
  fields: [{ key: 'value', label: 'Value', unit: null }],
  freshness: {
    schemaVersion: 1, state, reason, cadence: lagBlocks === null ? 'daily' : 'block',
    sourceKind: lagBlocks === null ? 'external' : 'chain', slice: lagBlocks === null ? 'closedDay' : 'head',
    exchange: null, lastIncludedBlockHeight: lagBlocks === null ? null : 900298 - lagBlocks,
    referenceHeight: lagBlocks === null ? null : 900298, lagBlocks,
    lastRealPointAt: lagBlocks === 198 ? '2026-12-10T10:00:00Z' : null,
    publishedAt: null, dataVersion: lagBlocks === null ? null : `${id}-v1`, checkedAt: at,
    validUntil: lagBlocks === null ? '2026-12-12T10:00:15Z' : '2026-12-12T10:00:45Z',
  },
})).map((metric) => ({ ...metric, freshnessSlices: [metric.freshness] }));
const catalog = {
  schemaVersion: 1, freshnessRevision: revision, total: metrics.length,
  sources: {}, units: {}, metrics, license, attribution: 'Non-commercial use only.',
};
const status = {
  freshnessRevision: revision, generatedAt: at, overall: 'degraded',
  components: [{ id: 'dataPipeline', status: 'operational', analysedBlockHeight: 900298, ageMinutes: 45 }],
  charts: {
    // The unknown chart passes the legacy date rule but remains unknown in v1.
    public: 4, categories: 2, fresh: 2, stale: 2,
    freshnessCounts: { fresh: 1, delayed: 1, stale: 1, unknown: 1 },
    staleCharts: [metrics[2], metrics[1]].map(({ id, freshness }) => ({ id, freshness })),
  },
  versions: { api: apiVersion, mcp: version, startedAt: at },
};
const tools = [
  { name: 'describe_chart' },
  {
    name: 'get_chart',
    inputSchema: {
      type: 'object', required: ['id'],
      properties: { id: { type: 'string' }, maxPoints: { type: 'integer', minimum: 2, maximum: 2000 } },
    },
  },
  { name: 'get_latest' },
  { name: 'list_charts' },
];
let remaining = 60;
const server = createServer(async (req, res) => {
  const reply = (code, body = '', type = 'application/json', extra = {}) =>
    res.writeHead(code, { ...headers, 'content-type': type, ...extra }).end(body);
  const json = (body, code = 200, extra) => reply(code, JSON.stringify(body), 'application/json', extra);
  const ok = (data) => json({ success: true, data });
  try {
    if (req.method === 'OPTIONS' && req.url === '/api/v1/public/charts') return reply(204);
    if (req.method === 'POST' && req.url === '/api/v1/mcp') {
      let body = '';
      for await (const chunk of req) body += chunk;
      const { id, method, params } = JSON.parse(body);
      let result;
      if (method === 'initialize') {
        result = { serverInfo: { name: 'kotecharts', version }, instructions: 'Non-commercial use only.' };
      } else if (method === 'tools/list') {
        result = { tools };
      } else if (method === 'tools/call') {
        let output;
        if (params.name === 'list_charts') {
          output = { total: metrics.length, charts: metrics, freshnessRevision: revision, license };
        } else if (params.name === 'get_latest') {
          const metric = metrics.find((m) => m.id === params.arguments.id);
          if (!metric) return reply(404);
          // A recent display row can coexist with delayed freshness (nupl).
          const lastT = new Date().toISOString().slice(0, 10);
          output = {
            id: metric.id,
            latest: { t: lastT, value: 1 },
            asOf: { lastT, publishedAt: at, analysedBlockHeight: 900298, processedAt: at },
            freshness: metric.freshness,
            freshnessRevision: revision,
            rangeLastRealPointAt: null,
            cite: metric.cite,
            license,
          };
        } else return reply(404);
        remaining -= 1;
        result = { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
      } else return reply(404);
      return json({ jsonrpc: '2.0', id, result }, 200, {
        'x-ratelimit-limit': '60', 'x-ratelimit-remaining': String(remaining),
      });
    }
    if (req.method !== 'GET') return reply(405);
    switch (req.url) {
      case '/api/v1/openapi.json': return reply(200, openapi);
      case '/api/v1/health': return ok({ status: 'ok' });
      case '/api/v1/status': return ok(status);
      case '/api/v1/metrics': return ok(catalog);
      case '/api/v1/metrics/mvrv-z-score': return ok({ ...metrics[0], freshnessRevision: revision });
      case '/api/v1/public/charts/mvrv-z-score':
        return json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Key required' } }, 401);
      case '/llms.txt': return reply(200, '4 public charts', 'text/plain');
      case '/sitemap.xml':
        return reply(200, `<urlset>${metrics.map(({ pageUrl }) => `<url><loc>${pageUrl}</loc></url>`).join('')}</urlset>`, 'application/xml');
      case '/': return reply(200, '0+ charts', 'text/html');
      case '/license': return reply(200, 'Non-commercial; prior written permission required for commercial use.', 'text/html');
      case '/status': return reply(200, 'Status fixture', 'text/html');
      case '/changelog/feed.xml': return reply(200, '<feed xmlns="http://www.w3.org/2005/Atom"></feed>', 'application/atom+xml');
      default: return reply(404);
    }
  } catch (error) {
    console.error(error);
    reply(500);
  }
});

// The kernel selects and reserves a free port before the child can make requests.
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;
console.log(`Fixture listening at ${base}`);
try {
  const child = spawn(command, args, {
    stdio: 'inherit',
    env: { ...process.env, KOTE_BASE_URL: base, KOTE_OPENAPI_URL: `${base}/api/v1/openapi.json` },
  });
  const [code] = await once(child, 'exit');
  process.exitCode = code ?? 1;
} finally {
  server.close();
  server.closeAllConnections();
}
