# mcp-br-commons

🇺🇸 [Read in English](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/README.md)

Componentes compartilhados do meu portfólio de servidores MCP (dados abertos
brasileiros e internacionais: Senado Federal, DATASUS, BCB, IBGE, ILOSTAT,
terminologias médicas).

> **Aviso**: estes pacotes são mantidos para o meu portfólio. São publicados
> abertamente e você pode usá-los, mas o roadmap, as decisões de design e o
> ritmo de manutenção seguem as necessidades dos meus servidores — não há
> compromisso de estabilidade de API para terceiros.

Os nomes exportados são em português; o README de cada pacote (em inglês) explica os que usa.

## Pacotes

| Pacote | O quê | Versão publicada |
|---|---|---|
| [`@sbissoli/mcp-provenance`](packages/mcp-provenance) | Contrato de proveniência: todo retorno de tool carrega fonte, endpoint, período, data de extração e licença, em dois modos (`concise`/`detailed`) | [npm](https://www.npmjs.com/package/@sbissoli/mcp-provenance) |
| [`@sbissoli/mcp-stats`](packages/mcp-stats) | Motor de estatísticas (média/mediana/distribuição/topN/agruparPor) para tools tabulares, exibição por idioma | [npm](https://www.npmjs.com/package/@sbissoli/mcp-stats) |
| [`@sbissoli/mcp-evals`](packages/mcp-evals) | Harness de evals de seleção de tool: extrator de catálogo (fake McpServer, captura `.tool` e `.registerTool`), validação de fixtures, scorer offline (top-1/top-k/por-área), gate de acurácia e runner via Anthropic Messages API | [npm](https://www.npmjs.com/package/@sbissoli/mcp-evals) |
| [`@sbissoli/mcp-search`](packages/mcp-search) | As tools `search`/`fetch` do contrato Deep Research do ChatGPT: schemas, envelope (JSON em `content` + `structuredContent`), índice em memória com ranking simples e a fábrica `registerDeepResearchTools` — o servidor fornece só o índice e o renderizador | [npm](https://www.npmjs.com/package/@sbissoli/mcp-search) |
| [`@sbissoli/mcp-surface`](packages/mcp-surface) | Impressão digital da superfície: `initialize` (instructions + capabilities) + tools/resources/prompts + quem responde sem token, travados ao lado da versão no `surface.lock.json` — mudou sem subir a versão = build vermelho e deploy recusado; CLI `mcp-surface` para regravar, conferir o endpoint no ar e fazer o replay das versões publicadas | [npm](https://www.npmjs.com/package/@sbissoli/mcp-surface) |
| [`@sbissoli/mcp-upstream`](packages/mcp-upstream) | Fetch comum dos servidores MCP: retry com backoff e Retry-After, timeout por tentativa e orçamento por chamada, e a contagem de tentativas e anomalias que alimenta o `retrieval` do contrato de proveniência | [npm](https://www.npmjs.com/package/@sbissoli/mcp-upstream) |
| [`@sbissoli/mcp-live-source`](packages/mcp-live-source) | Repórter de teste contra a fonte viva (contrato, smoke, sonda): separa "a fonte mudou" de "a fonte está fora" pelo veredito do mcp-upstream, disjuntor, retentativa, e o resumo e as anotações do GitHub Actions num contrato fixo que o painel lê (`Fonte indisponível` = verde com aviso) | [npm](https://www.npmjs.com/package/@sbissoli/mcp-live-source) |
| [`@sbissoli/mcp-telemetry`](packages/mcp-telemetry) | Leitura do envelope da resposta para a telemetria: desfecho por mensagem JSON-RPC (SSE ou JSON cru) num ramo teado do corpo, sem segurar bytes do cliente, com prazo para streams sem fim (`subscriptions/listen`); diagnóstico de obtenção (idas, tentativas, anomalias) em colunas fixas; a classe do erro vem do classificador de cada servidor | [npm](https://www.npmjs.com/package/@sbissoli/mcp-telemetry) |
| [`@sbissoli/mcp-catalog`](packages/mcp-catalog) | Renovação do catálogo no D1 pelo próprio Worker (cron): guarda de tamanho — resposta truncada da fonte nunca substitui um catálogo bom — e troca numa transação só | [npm](https://www.npmjs.com/package/@sbissoli/mcp-catalog) |
| [`@sbissoli/mcp-tool-tests`](packages/mcp-tool-tests) | As camadas de teste por ferramenta: tabela de casos com conteúdo conferido, gravação e reprodução das fontes pelo `fetch`, cliente MCP de teste, guarda de cobertura derivada do `tools/list`, portões de tamanho e de teto do `limite` e as guardas estáticas de `total` e de parâmetro de modo | [npm](https://www.npmjs.com/package/@sbissoli/mcp-tool-tests) |

A versão de cada pacote fica no npm (e no `package.json` e no `CHANGELOG.md` dele), não
nesta tabela: número copiado à mão envelhece calado.

Além dos pacotes, o monorepo abriga como **pastas copiáveis** (não importáveis):

- [`templates/cloudflare-worker/`](templates/cloudflare-worker) — esqueleto de
  hosting Cloudflare: Worker + Streamable HTTP (`createMcpHandler`, MCP SDK v2) +
  rate limit + Durable Object de estatísticas de uso + health/status + tool de
  exemplo com proveniência (instruções de instanciação no README
  da pasta)
- [`templates/cloudflare-worker-container/`](templates/cloudflare-worker-container) — a
  mesma borda para servidor que roda num Cloudflare Container (DuckDB nativo, Python):
  landing, descoberta, Host/Origin, bearer opcional, rate limit e telemetria no Worker, `/mcp`
  encaminhado ao contêiner (contrato do contêiner no README da pasta)
- [`templates/pipeline-dados/`](templates/pipeline-dados) — receita R → parquet
  versionado → consulta, com `datapackage.json` (Frictionless v2), CHANGELOG de
  dataset, licença e citação (receita no README da pasta)
- [`templates/privacy/`](templates/privacy) — a política de privacidade do servidor
  hospedado: um texto e as mesmas seções para todos, preenchidos a partir do código do
  servidor (o que a telemetria grava, as fontes, a licença); o Claude Connectors Directory
  a pede

## Desenvolvimento

```bash
npm install
npm run build
npm run typecheck
npm test
```

Monorepo com npm workspaces. Cada pacote tem seus próprios testes (vitest) e
`tsconfig.json` estendendo `tsconfig.base.json`. Build antes do typecheck: o template
importa os irmãos pelo nome público, que resolve no `dist/`.

## Como contribuir

Defeitos e sugestões pelas [issues](https://github.com/SidneyBissoli/mcp-br-commons/issues). Antes de
abrir um pull request, rode `npm run build`, `npm run typecheck` e `npm test` na raiz.

## Licença

MIT — ver [`LICENSE`](LICENSE). Cada pacote leva o mesmo arquivo na sua pasta.
