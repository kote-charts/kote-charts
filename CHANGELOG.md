# Changelog

SDK, MCP-bridge and registry releases. Every public change to the service itself — API, MCP server,
data corrections, methodology, incidents — is listed at https://kotecharts.com/changelog
(Atom: https://kotecharts.com/changelog/feed.xml).

## Unreleased — Freshness v1

- The public status contract checks all four freshness buckets and keeps the legacy counters:
  `fresh` means confirmed fresh, and legacy `stale` includes delayed, stale, and unknown charts.
- The deprecated per-chart `stale` flag follows the same rule as the legacy counters: the v1 verdict
  where there is one (`delayed` or `stale`), otherwise the catalog-date check. It is no longer
  `true` on every chart without a verdict (service change of 2026-12-14; types regenerated).
- The TypeScript SDK exposes OpenAPI `FreshnessV1` and `FreshnessCounts` types. The Python SDK
  adds read-only `ChartData.freshness`, `freshness_revision`, and `range_last_real_point_at`
  accessors without changing `.raw` or how `latest` selects the newest closed row.
- [REST reference](docs/rest-api.md): scoped freshness, snapshot revisions and fixed examples.
  The MCP Registry manifest tracks backend server version 1.3.0; the stdio bridge is unchanged.

## 2026-11-26 — spreadsheets, notebooks, one credit line for apps

- New [Google Sheets template](examples/google-sheets/) (Apps Script): `=KOTE_LATEST`,
  `=KOTE_SERIES`, `=KOTE_CHARTS` (keyless) and `=KOTE_CREDIT`, with a 10-minute cache and `429`
  retries for the 3 requests/second key limit.
- New [Jupyter quickstart](examples/jupyter/quickstart.ipynb) (opens in Colab): methodology without a
  key, MVRV Z-Score across halving cycles, today's readings, citations.
- Data licence wording (Terms §12, [DATA-LICENSE.md](DATA-LICENSE.md), the skill): apps, bots,
  dashboards and notebooks that show the data to others may carry one visible credit,
  `Data: Kote Charts — kotecharts.com`, instead of a link per chart; publications still link each
  chart page; private use needs no credit. Nothing else in the licence changed.
- The metric catalog's `updateCadence` now names three tiers — per-block, every 30 minutes, daily.
  No SDK, MCP-bridge or registry release: code and tools are unchanged.

## 2026-11-20 — "new data every block": MCP server 1.2.2, registry 1.2.2, SDKs 0.2.2

- Hosted MCP server 1.2.2: the server instructions state the cadence — flow and spending metrics are
  republished after each Bitcoin block as 5-minute buckets (last 30 days), network-activity charts
  every 30 minutes, daily series once the UTC day is closed. Tools, arguments, results and limits are
  unchanged. MCP Registry `com.kotecharts/charts` 1.2.2 carries the same description and pins
  `kotecharts-mcp` 0.1.4 (the 0.1.3 behaviour — it names itself with a `User-Agent` — plus docs).
- The public OpenAPI description states the same cadence;
  [docs/mcp.md](docs/mcp.md) and [docs/rest-api.md](docs/rest-api.md) regenerated from the live service.
- `kotecharts` 0.2.2 (Python, npm) and `kotecharts-mcp` 0.1.4: documentation and package
  descriptions only — the READMEs state that flow and spending metrics are republished after every
  Bitcoin block as 5-minute buckets (`granularity="5m"` / `'5m'`, last 30 days) and show how to read
  them. No code changes.

## 2026-11-19 — data follows every block

- Hosted service: flow and spending metrics (SOPR, adjusted SOPR, realized profit/loss, coin days
  destroyed, spent and transfer volume, issuance, exchange / miner / fund / whale flows) are now
  recalculated and published after **every Bitcoin block**, typically within a couple of minutes of
  the block being mined (`granularity=5m`, last 30 days); network-activity charts refresh every
  30 minutes. Formulas, values and response shapes are unchanged — no SDK or MCP release is needed.
- README: new section "Data that follows every block" with the keyless freshness check
  (`GET /api/v1/status` → `dataPipeline`) and the per-response block watermark (`asOf`,
  `watermark`); [docs/methodology.md](docs/methodology.md) states the cadence.

## 2026-11-18 — limits counted per call

- Hosted MCP server 1.2.1: the keyless limit is counted in **tool calls** — 60 per minute per IP for
  `tools/call` and reads of `kote://charts/{id}`. The handshake and discovery requests (`initialize`,
  `tools/list`, `resources/list`, prompts, `ping`) have their own allowance and are not counted
  against it; each message of a JSON-RPC batch counts separately. With an API key: 3 requests per
  second, as before. MCP Registry `com.kotecharts/charts` 1.2.1 (the `kotecharts-mcp` pin stays at 0.1.0).
- `kotecharts` 0.2.1 (Python, npm): a 429 / 503 whose `Retry-After` is longer than 30 s is raised at
  once instead of being slept through and retried; the hint is available as `retry_after` /
  `retryAfter` on 503 errors too.
- `kotecharts-mcp` 0.1.3: names itself to the hosted server (`User-Agent: kotecharts-mcp/<version>`).
- Contract tests name themselves (`User-Agent: kote-charts-contract/…`) and check that discovery
  requests are not charged against the tool-call budget.
- Docs state the limits the same way everywhere; [DATA-LICENSE.md](DATA-LICENSE.md) and the agent
  skill note that programmatic access goes through the documented interfaces (REST API, MCP server,
  metric catalog), not through the requests the website makes for its own pages.

## 2026-11-18

- **Data licence made explicit** (Terms of Use §12, https://kotecharts.com/license): non-commercial use
  only, attribution **required**, commercial use by prior written permission; the official widget may
  be embedded anywhere. [DATA-LICENSE.md](DATA-LICENSE.md), READMEs, docstrings and package
  descriptions no longer call the data "free" without that qualification.
- Hosted API 1.2.0: keyless `GET /api/v1/health` and `GET /api/v1/status`; `license` / `attribution`
  on the chart catalog and `pageUrl` / `cite` / `license` on chart payloads (additive); every public
  response carries `Link: <https://kotecharts.com/license>; rel="license"`.
- Hosted MCP server 1.2.0: `license` on `list_charts`, `get_chart`, `get_latest`; instructions state the
  licence. MCP Registry `com.kotecharts/charts` 1.2.0 (description without "Free").
- `kotecharts` 0.2.0 (Python, npm): types regenerated from the 1.2.0 OpenAPI document (new status /
  health schemas and licence fields), clearer "needs an API key" errors.
- `kotecharts-mcp` 0.1.2: package description only (the registry pin stays at 0.1.0).
- New: [`contract/`](contract/) — keyless public contract tests (OpenAPI schemas vs live responses,
  freshness, licence, one public chart count across site / API / MCP), run daily in
  [`contract.yml`](.github/workflows/contract.yml) and locally with `node --test contract/*.test.mjs`.

## 2026-11-17

- `kotecharts` 0.1.1 and `kotecharts-mcp` 0.1.1 (npm): the bundled LICENSE is now the canonical MIT
  text (the code/data note lives in the README and DATA-LICENSE.md). First releases published from
  GitHub Actions via npm Trusted Publishing, with provenance.

## 2026-11-16

- First public release of the Kote Charts developer kit.
- `kotecharts` 0.1.0 (Python): sync + async client, typed errors, retries honouring `Retry-After`,
  `ChartData.to_pandas()`.
- `kotecharts` 0.1.0 (npm): zero-dependency fetch client, types generated from the public OpenAPI.
- `kotecharts-mcp` 0.1.0 (npm): stdio bridge to the hosted MCP server.
- Hosted MCP server 1.1.0: `list_charts`, `describe_chart`, `get_chart`, `get_latest`; resources
  `kote://charts/{id}`, `kote://catalog`, `kote://methodology`; prompts `explain_metric`,
  `cycle_position_brief`.
- Machine-readable methodology: `GET /api/v1/metrics` (no key).
- Official MCP Registry: `com.kotecharts/charts` 1.1.0 (remote) and 1.1.1 (+ repository) published;
  1.1.2 adds the `kotecharts-mcp` npm package once it is on npm.
