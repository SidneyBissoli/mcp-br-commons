# @sbissoli/mcp-tool-tests

🇧🇷 [Leia em Português](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-tool-tests/LEIA-ME.md)


The per-tool test layers of the portfolio's MCP servers, as a library: a case table with
**content-checked** assertions, **record and replay of the data sources through `fetch`**, an MCP
**test client**, a **coverage guard** derived from `tools/list`, the **response-size and `limite`-ceiling
gates**, and two **static guards** (every paginated response carries `total`; every mode-dependent
parameter warns when it is ignored).

*Em português: [LEIA-ME.md](./LEIA-ME.md).* Names in the API are in Portuguese; the glossary is at the end.

## Why

A deploy smoke that calls a handful of tools leaves defects that raise no error ("a convincing but wrong answer") to be found by hand. The four layers put every tool through: (1) a coverage guard, (2) a live run with content checks, (3) a replay of the recorded
sources inside `npm test`, (4) evals. Copied from server to server, that machinery drifts. This package is the shared core; each server keeps its own cases, checks,
exceptions and server factory.

## What is here

| Module | What |
|---|---|
| `CasoDeTool`, `algum`, `todos`, `contem` | the case type and `node:assert` helpers (usable outside vitest) |
| `gravarFetch`, `reproduzirFetch`, `lerGravacao`, `escreverGravacao` | record/replay by swapping `globalThis.fetch`; replay matches method + URL + body, fails on an unrecorded request and reports recorded trips left unused; `.json.gz` above 64 KB |
| `@sbissoli/mcp-tool-tests/cliente` → `criarClienteDeTeste` | calls a tool as a real client would (`tools/list` first, JSON on the wire) from a server factory; also lists names, `limite`s and input schemas (`nomesDosParametros` for a server whose page parameter has another name, e.g. `limit`/`offset`) |
| `gravarCasos` | the layer-3 recorder: runs each case against the REAL source and writes the recording only when the case's own check passes; closes the client and returns what was written and what failed (the server's `scripts/record-tool-fixtures.ts` becomes three lines) |
| `@sbissoli/mcp-tool-tests/vitest` → `suiteDeReproducao`, `suiteAoVivoDosCasos`, `suiteDeTamanho` | the test loops of layer 3 (replay, with the size gate and the per-tool `total` field), layer 2 (live, through the `aoVivo` of `@sbissoli/mcp-live-source/vitest`, passed in) and the size/ceiling gates — one call per test file; vitest is an optional peer |
| `problemasDeCobertura`, `TabelaDeCobertura` | the whole coverage guard in one call: for each table (cases, tool-selection queries, answer questions…), advertised tools with no item, cited tools that do not exist and repeated ids — one message per problem, empty = covered |
| `problemasDeGravacao` | layer 3: every case has a recording of the SAME call, no orphan recording, no case recorded twice (`.json` and `.json.gz`) |
| `semCobertura`, `citamToolInexistente`, `casosSemGravacao`, `gravacoesOrfas`, `limiteSemPaginador` | the building blocks of the two above, and the ceiling-without-pager check |
| `LIMITE_RESPOSTA_CARACTERES`, `CasoAmplo`, `limitesAnunciados`, `argsDoTeto` | size gate (80k characters — what Claude Code passes through) and ceiling gate |
| `objetosSemTotal`, `soCodigo` | static guard: an object with `count` and no `total` inside the handler of a tool that advertises `limite` |
| `guardaDeModo`, `MARCADOR_DE_MODO` | every parameter whose description says it depends on the mode has a rule (or a listed exception) |
| `avaliarOverrides` · `@sbissoli/mcp-tool-tests/vitest` → `suiteDosOverrides` | the npm `overrides` sentinel: reads `package.json` and `package-lock.json` and fails, naming the override to remove, when the third party fixed it (every package that pulls the dependency — in a nested override, every package under the parent — already asks within the override's range) or nobody pulls it any more. A patch stays correct after the upstream fix, so nobody removes it; this is the test that tells. Root, workspace folders and optional peers are out of the count; `mantidos` keeps a redundant one on purpose, with the reason |

## Glossary

| Name | Meaning |
|---|---|
| `caso` | test case (one per tool, content-checked) |
| `gravação` / `reprodução` | recording / replay |
| `cobertura` | coverage |
| `problemas` | problems |
| `tabela` | table |
| `limite` / `pagina` | page size / page number parameters |
| `teto` | ceiling (the maximum `limite` a tool advertises) |
| `modo` | mode (a parameter like `tipo`, `modo`, `estatisticas`) |
| `mantidos` | kept (overrides kept on purpose) |

## License

MIT
