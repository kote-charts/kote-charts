# Contributing

Issues and pull requests are welcome — especially new client integrations, examples and SDK fixes.

- **Python SDK:** `cd python && pip install -e ".[pandas]" pytest && pytest`
- **TypeScript SDK:** `cd typescript && npm ci && npm run typecheck && npm test && npm run build`
- **MCP proxy:** `cd mcp-proxy && npm ci && npm run build && KOTE_MCP_URL=https://kotecharts.com/api/v1/mcp npm test`
- **Docs:** `docs/mcp.md`, `docs/metrics.md` and `docs/rest-api.md` are generated — run `node scripts/sync-docs.mjs`
  instead of editing them by hand.

For offline contract checks and the REST reference, use a pinned public OpenAPI artifact:

```sh
node contract/fixtures/run.mjs "$OPENAPI_ARTIFACT" node --test contract/public-api.test.mjs
node contract/fixtures/run.mjs "$OPENAPI_ARTIFACT" node scripts/sync-docs.mjs --rest-only --check
```

The runner binds a free loopback port and passes the URL to the child. Its synthetic catalog is
for contract tests only; do not use it to regenerate the MCP or metrics references.

The data pipeline and the hosted servers are not part of this repository; data questions and
metric requests go to an issue with the `data` label.
