'use strict';

// Docs-only loopback harness. It runs the pinned backend's Nest controllers,
// MCP SDK transport, and catalog projection, not canned protocol responses.
// Publication membership is the historical docs snapshot, not live DB state.
const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { once } = require('node:events');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { join, resolve } = require('node:path');

const BASELINE = '06054b40901c3454d752cf15b145d78bc6dcae6a';
const OPENAPI_HASH = '19c3fd18558aec1ee7e158036a51706df7e1459b1a4dd8e95e8e31c037d18575';
const root = resolve(__dirname, '..');

async function main() {
  const [exportDir, artifact, ...args] = process.argv.slice(2);
  assert.ok(exportDir && artifact && (args.length === 0 || (args.length === 1 && args[0] === '--check')),
    'usage: node scripts/with-docs-candidate.cjs API_EXPORT OPENAPI_ARTIFACT [--check]');
  const openapi = readFileSync(artifact);
  assert.equal(createHash('sha256').update(openapi).digest('hex'), OPENAPI_HASH, 'unexpected OpenAPI SHA-256');

  const baseline = execFileSync('git', ['--no-replace-objects', 'show', `${BASELINE}:docs/metrics.md`], {
    cwd: root, encoding: 'utf8',
  });
  const ids = [...baseline.matchAll(/^\| \[.*?\]\(https:\/\/kotecharts\.com\/c\/([a-z0-9-]+)\) `\1` \|/gm)]
    .map(([, id]) => id).sort();
  assert.equal(new Set(ids).size, ids.length, 'duplicate baseline public ID');
  assert.equal(ids.length, 121, 'incomplete baseline public membership');

  const exported = resolve(exportDir);
  // Resolve backend config from the fresh export, never a developer checkout.
  process.chdir(exported);
  const api = createRequire(join(exported, 'package.json'));
  api('ts-node').register({ project: join(exported, 'tsconfig.json'), transpileOnly: true });
  const { Test } = api('@nestjs/testing');
  const { AppConfigService } = api('./src/config');
  const { setupResponseEnvelope } = api('./src/common/interceptors/response-envelope.interceptor');
  const { ChartServingService } = api('./src/modules/charts/chart-serving.service');
  const { resolveBackendChartId } = api('./src/modules/charts/chart-id-aliases');
  const { McpCatalogService } = api('./src/modules/mcp/mcp-catalog.service');
  const { McpController } = api('./src/modules/mcp/mcp.controller');
  const { McpDemandService } = api('./src/modules/mcp/mcp-demand');
  const { McpPerimeterService } = api('./src/modules/mcp/mcp-perimeter.service');
  const { McpServerFactory } = api('./src/modules/mcp/mcp-server.factory');
  const { McpToolsService } = api('./src/modules/mcp/mcp-tools.service');
  const { MetricsController } = api('./src/modules/mcp/metrics.controller');
  const meta = { charts: ids.map((id) => ({ chart_id: resolveBackendChartId(id), published_version: 'docs-membership' })) };
  const serving = { meta: async () => meta };
  const mod = await Test.createTestingModule({
    controllers: [McpController, MetricsController],
    providers: [
      McpCatalogService, McpServerFactory, McpToolsService,
      { provide: ChartServingService, useValue: serving },
      { provide: AppConfigService, useValue: { get: (key) => {
        assert.equal(key, 'PUBLIC_BASE_URL');
        return 'https://kotecharts.com';
      } } },
      { provide: McpPerimeterService, useValue: { admit: async () => ({}) } },
      // Discovery needs the controller, not the database-backed demand recorder.
      { provide: McpDemandService, useValue: { observe: () => {} } },
    ],
  }).compile();
  const app = mod.createNestApplication({ logger: false });
  try {
    // Fail closed on missing catalog entries or IDs withheld by the canonical
    // backend publication gates. Never turn the entire static asset into docs.
    const catalog = app.get(McpCatalogService);
    const validated = (await catalog.list()).map(({ id }) => id).sort();
    const members = new Set(validated);
    assert.deepEqual(ids.filter((id) => !members.has(id)), [], 'baseline IDs missing from canonical public catalog');
    assert.deepEqual(validated, ids, 'canonical public catalog must match the pinned membership');
    console.log(`catalog: ${validated.length}/${ids.length} pinned public IDs; OpenAPI SHA-256 ${OPENAPI_HASH}`);
    setupResponseEnvelope(app);
    app.getHttpAdapter().get('/api/v1/openapi.json', (_req, res) => res.type('json').send(openapi));
    await app.listen(0, '127.0.0.1');
    const base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
    console.log(`Candidate listening at ${base}`);
    const child = spawn(process.execPath, [join(__dirname, 'sync-docs.mjs'), '--local-snapshot', ...args], {
      cwd: root, stdio: 'inherit', env: { ...process.env, KOTE_BASE_URL: base },
    });
    const [exit] = await once(child, 'close');
    process.exitCode = exit ?? 1;
  } finally {
    await app.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
