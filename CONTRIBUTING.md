# Contributing

Issues and pull requests are welcome — especially new client integrations, examples and SDK fixes.

- **Python SDK:** `cd python && pip install -e ".[pandas]" pytest && pytest`
- **TypeScript SDK:** `cd typescript && npm ci && npm run typecheck && npm test && npm run build`
- **MCP proxy:** `cd mcp-proxy && npm ci && npm run build && KOTE_MCP_URL=https://kotecharts.com/api/v1/mcp npm test`
- **Docs:** `docs/mcp.md`, `docs/metrics.md` and `docs/rest-api.md` are generated. Use the pinned local
  reference workflow below instead of editing them by hand. The unqualified generator targets the hosted service.

For offline contract checks and the REST reference, use a pinned public OpenAPI artifact:

```sh
node contract/fixtures/run.mjs "$OPENAPI_ARTIFACT" node --test contract/public-api.test.mjs
node contract/fixtures/run.mjs "$OPENAPI_ARTIFACT" node scripts/sync-docs.mjs --rest-only --check
```

The runner binds a free loopback port and passes the URL to the child. Its synthetic catalog is
for contract tests only; do not use it to regenerate the MCP or metrics references.

## Pinned local reference

Run from the root of this repository, with Node 22, the baseline commit in your local Git history,
and the backend commit available in a local Git repository. Set `API_GIT` to that repository path,
`OPENAPI_ARTIFACT` to the pinned public OpenAPI JSON, and `NPM_CACHE` to an existing offline npm cache.
Use a new scratch directory (`DOCS_SCRATCH`), and isolate the commands from external traffic and
shared services (for example with the loopback-only macOS sandbox below).

```bash
set -euo pipefail
api_sha=5b7a601f620ce8ce471cde43d877931a75f160b3
mkdir -p "$DOCS_SCRATCH/api" "$DOCS_SCRATCH/home" "$DOCS_SCRATCH/tmp"
git --no-replace-objects -C "$API_GIT" archive -o "$DOCS_SCRATCH/api.tar" "$api_sha" \
  src scripts/lib package.json package-lock.json tsconfig.json prisma
test "$(git get-tar-commit-id < "$DOCS_SCRATCH/api.tar")" = "$api_sha"
tar -xf "$DOCS_SCRATCH/api.tar" -C "$DOCS_SCRATCH/api"
offline() {
  sandbox-exec -p '(version 1)(allow default)(deny network*)' \
    env -i HOME="$DOCS_SCRATCH/home" TMPDIR="$DOCS_SCRATCH/tmp" PATH="$PATH" "$@"
}
loopback() {
  sandbox-exec -p '(version 1)(allow default)(deny network*)(allow network* (local ip "localhost:*")(remote ip "localhost:*"))' \
    env -i HOME="$DOCS_SCRATCH/home" TMPDIR="$DOCS_SCRATCH/tmp" PATH="$PATH" LC_ALL=C "$@"
}
(cd "$DOCS_SCRATCH/api" && offline npm ci --offline --ignore-scripts --no-audit --no-fund \
  --cache "$NPM_CACHE" --userconfig /dev/null)
sync_local() {
  loopback env NODE_ENV=test DBITCOIN_URI=mongodb://127.0.0.1:1/fixture MAX_LOOP=1 SMALL_TX_PERCENT=1 \
    node scripts/with-docs-candidate.cjs "$DOCS_SCRATCH/api" "$OPENAPI_ARTIFACT" "$@"
}
sync_local          # regenerate all three references
sync_local --check  # compare all three references byte for byte
loopback node --test scripts/sync-docs.test.mjs
loopback node contract/fixtures/run.mjs "$OPENAPI_ARTIFACT" node --test contract/public-api.test.mjs
```

The harness verifies OpenAPI SHA-256 `19c3fd18558aec1ee7e158036a51706df7e1459b1a4dd8e95e8e31c037d18575`.
For membership only, it supplies the 121 public IDs from `docs/metrics.md` at
`06054b40901c3454d752cf15b145d78bc6dcae6a`. The pinned backend's catalog and publication gates must
accept every ID. The real MCP controller/SDK handles `initialize`, `tools/list`, `resources/list`,
`resources/templates/list`, and `prompts/list` over HTTP. The real `/metrics` controller supplies the
descriptors and dictionaries, and the generator requires the metrics and MCP chart IDs to agree.
The harness substitutes only the publication metadata input and the MCP auth/rate and demand
recording boundaries; it starts no database or background jobs. It does not confirm current
production visibility or freshness, and does not publish the entire static registry. The hosted
drift check remains separate and compares reference contents without the local provenance note.

The data pipeline and the hosted servers are not part of this repository; data questions and
metric requests go to an issue with the `data` label.
