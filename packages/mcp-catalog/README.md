# @sbissoli/mcp-catalog

🇧🇷 [Leia em Português](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-catalog/LEIA-ME.md)


Refreshing the catalogue an MCP server keeps in Cloudflare D1, from the Worker itself, on a cron.

The catalogue (the list of indicators, dataflows, geo units… that a server's search tools query)
changes only when someone runs the seed by hand, and it ages silently: months-old catalogues leave hundreds of new source entries invisible to search. This package holds the part of the refresh that is the same everywhere — the
**safety of the swap**. Reading the source stays in each server.

```ts
import { comandosDeSubstituicao, renovarCatalogo } from "@sbissoli/mcp-catalog";

const r = await renovarCatalogo(env.CATALOG_DB, {
  partes: [{ tabela: "indicators", novas: rows.length, minimo: 1000 }],
  comandos: () => [
    env.CATALOG_DB.prepare("CREATE TABLE IF NOT EXISTS indicators (code TEXT PRIMARY KEY, name TEXT NOT NULL)"),
    ...comandosDeSubstituicao(env.CATALOG_DB, "indicators", ["code", "name"], rows.map((x) => [x.code, x.name])),
  ],
});
```

| Export | What |
|---|---|
| `conferirTamanho(nome, novo, atual, { minimo, fracaoMinima })` | size guard: refuses (throws `CatalogoRecusado`) a new catalogue below an absolute floor, or more than 10% smaller than the current one — a truncated or empty source answer never replaces a good catalogue |
| `renovarCatalogo(db, { partes, comandos })` | checks every table against what is in D1 (a missing table counts 0), then swaps everything in one `db.batch` — one transaction: readers see the old catalogue or the new one, never half |
| `comandosDeSubstituicao(db, tabela, colunas, linhas)` | `DELETE` plus one `INSERT` per row. One row per statement on purpose: a D1 batch counts as a single query against the 1,000-per-invocation limit, and each statement is capped at 100 bound parameters and 100 KB |
| `BancoD1`, `ComandoD1` | the minimal shape of `D1Database` this package uses — no dependency on Cloudflare's types |

Table names go into SQL verbatim: they come from the server's code, never from user input.

## Glossary

| Name | Meaning |
|---|---|
| `renovar` / `renovação` | refresh |
| `catálogo` | catalogue |
| `parte` | part (one table of the catalogue) |
| `tabela` / `colunas` / `linhas` | table / columns / rows |
| `conferir tamanho` | check size |
| `recusado` | refused |
| `substituição` | replacement |

## License

MIT
