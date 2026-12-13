import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const generator = fileURLToPath(new URL('./sync-docs.mjs', import.meta.url));

async function check(base) {
  const child = spawn(process.execPath, [generator, '--local-snapshot', '--check'], {
    env: { KOTE_BASE_URL: base }, stdio: ['ignore', 'ignore', 'pipe'], timeout: 5000,
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (data) => { stderr += data; });
  const [status] = await once(child, 'close');
  assert.equal(status, 1, stderr);
  return stderr;
}

test('local snapshot mode rejects non-loopback URLs before fetching', async () => {
  assert.match(await check('http://example.invalid'), /--local-snapshot requires an explicit HTTP loopback KOTE_BASE_URL/);
});

test('local snapshot mode rejects a catalog that disagrees with discovered chart resources', async () => {
  // Deliberately inconsistent input for the rejection path only; not a docs source.
  const server = createServer(async (req, res) => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/api/v1/mcp') {
      let text = '';
      for await (const chunk of req) text += chunk;
      const { id, method } = JSON.parse(text);
      const result = {
        initialize: { serverInfo: { name: 'test', version: '1' } },
        'tools/list': { tools: [] },
        'resources/list': { resources: [{ uri: 'kote://charts/sopr' }] },
        'resources/templates/list': { resourceTemplates: [] },
        'prompts/list': { prompts: [] },
      }[method];
      res.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
    } else if (req.url === '/api/v1/metrics') {
      res.end(JSON.stringify({ success: true, data: { total: 1, metrics: [{ id: 'mvrv' }], sources: {}, units: {} } }));
    } else {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    assert.match(await check(`http://127.0.0.1:${server.address().port}`), /snapshot metrics and MCP chart resources disagree/);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
