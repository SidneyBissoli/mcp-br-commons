# mcp-br-commons

🇧🇷 [Leia em Português](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/LEIA-ME.md)

Shared components of my portfolio of MCP servers (Brazilian and international open
data: Brazilian Federal Senate, DATASUS, BCB, IBGE, ILOSTAT, medical terminologies).

> **Notice**: these packages are maintained for my portfolio. They are published openly
> and you may use them, but the roadmap, design decisions and maintenance pace follow
> what my servers need — there is no API stability promise for third parties.

Exported names are in Portuguese; each package's README (in English) explains the ones it
uses.

## Packages

| Package | What it does | Published version |
|---|---|---|
| [`@sbissoli/mcp-provenance`](packages/mcp-provenance) | Provenance contract: every tool result carries source, endpoint, period, extraction date and license, in two modes (`concise`/`detailed`) | [npm](https://www.npmjs.com/package/@sbissoli/mcp-provenance) |
| [`@sbissoli/mcp-stats`](packages/mcp-stats) | Statistics engine (mean/median/distribution/topN/groupBy) for tabular tools, with display per language | [npm](https://www.npmjs.com/package/@sbissoli/mcp-stats) |
| [`@sbissoli/mcp-evals`](packages/mcp-evals) | Tool-selection eval harness: catalogue extractor (fake McpServer, captures `.tool` and `.registerTool`), fixture validation, offline scorer (top-1/top-k/per area), accuracy gate and a runner over the Anthropic Messages API | [npm](https://www.npmjs.com/package/@sbissoli/mcp-evals) |
| [`@sbissoli/mcp-search`](packages/mcp-search) | The `search`/`fetch` tools of ChatGPT's Deep Research contract: schemas, envelope (JSON in `content` + `structuredContent`), in-memory index with simple ranking and the `registerDeepResearchTools` factory — the server supplies only the index and the renderer | [npm](https://www.npmjs.com/package/@sbissoli/mcp-search) |
| [`@sbissoli/mcp-surface`](packages/mcp-surface) | Surface fingerprint: `initialize` (instructions + capabilities) + tools/resources/prompts + who answers without a token, locked next to the version in `surface.lock.json` — changed without a version bump = red build and refused deploy; `mcp-surface` CLI to rewrite the lock, check the live endpoint and replay published versions | [npm](https://www.npmjs.com/package/@sbissoli/mcp-surface) |
| [`@sbissoli/mcp-upstream`](packages/mcp-upstream) | Shared fetch for the MCP servers: retry with backoff and Retry-After, per-attempt timeout and per-call budget, and the count of attempts and anomalies that feeds the provenance contract's `retrieval` | [npm](https://www.npmjs.com/package/@sbissoli/mcp-upstream) |
| [`@sbissoli/mcp-live-source`](packages/mcp-live-source) | Reporter for tests against the live source (contract, smoke, probe): tells "the source changed" from "the source is down" by the mcp-upstream verdict, circuit breaker, retry, and the GitHub Actions summary and annotations in a fixed contract the panel reads (`Fonte indisponível` = green with a warning) | [npm](https://www.npmjs.com/package/@sbissoli/mcp-live-source) |
| [`@sbissoli/mcp-telemetry`](packages/mcp-telemetry) | Reads the response envelope for telemetry: outcome per JSON-RPC message (SSE or raw JSON) on a tee'd branch of the body, never holding the client's bytes, with a deadline for endless streams (`subscriptions/listen`); the error class comes from each server's classifier; retrieval diagnosis (trips, attempts, anomalies) in fixed columns | [npm](https://www.npmjs.com/package/@sbissoli/mcp-telemetry) |
| [`@sbissoli/mcp-catalog`](packages/mcp-catalog) | Catalogue refresh in D1 by the Worker itself (cron): size guard — a truncated source response never replaces a good catalogue — and a swap in a single transaction | [npm](https://www.npmjs.com/package/@sbissoli/mcp-catalog) |
| [`@sbissoli/mcp-tool-tests`](packages/mcp-tool-tests) | The per-tool test layers: case table with content checks, record and replay of the sources through `fetch`, MCP test client, coverage guard derived from `tools/list`, response-size and `limite`-ceiling gates, and the static `total` and mode-parameter guards | [npm](https://www.npmjs.com/package/@sbissoli/mcp-tool-tests) |

Each package's version lives on npm (and in its `package.json` and `CHANGELOG.md`), not in
this table: a number copied by hand ages silently.

Besides the packages, the monorepo holds **copyable folders** (not importable), documented
in Portuguese:

- [`templates/cloudflare-worker/`](templates/cloudflare-worker) — Cloudflare hosting
  skeleton: Worker + Streamable HTTP (`createMcpHandler`, MCP SDK v2) + rate limiting +
  usage-statistics Durable Object + health/status + an example tool with provenance
  (instantiation instructions in the folder's README)
- [`templates/cloudflare-worker-container/`](templates/cloudflare-worker-container) — the
  same edge for a server that runs in a Cloudflare Container (native DuckDB, Python): landing,
  discovery, Host/Origin, optional bearer, rate limiting and telemetry in the Worker, `/mcp`
  proxied to the container (container contract in the folder's README)
- [`templates/pipeline-dados/`](templates/pipeline-dados) — recipe R → versioned Parquet →
  query, with `datapackage.json` (Frictionless v2), dataset CHANGELOG, license and citation
  (recipe in the folder's README)
- [`templates/privacy/`](templates/privacy) — the privacy policy of a hosted server: one
  text and one set of sections for every server, filled from the server's own code (what the
  telemetry records, the upstreams, the license); the Claude Connectors Directory asks for it

## Development

```bash
npm install
npm run build
npm run typecheck
npm test
```

Monorepo with npm workspaces. Each package has its own tests (vitest) and a
`tsconfig.json` extending `tsconfig.base.json`. Build before typecheck: the template
imports its siblings by their public name, which resolves to `dist/`.

## Contributing

Bugs and suggestions through the [issues](https://github.com/SidneyBissoli/mcp-br-commons/issues).
Before opening a pull request, run `npm run build`, `npm run typecheck` and `npm test` at the
root.

## License

MIT — see [`LICENSE`](LICENSE). Each package carries the same file in its folder.
