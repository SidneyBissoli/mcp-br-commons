# Modelo de política de privacidade para servidor MCP hospedado

Uma política só, com as mesmas seções e o mesmo texto, para todo servidor do portfólio
que roda hospedado. Copiar `PRIVACY.md` para a raiz do servidor e preencher; **se copia,
não se importa**.

## Por que existe

O Claude Connectors Directory pede a URL de uma política de privacidade, e a revisão da
Anthropic compara o que ela diz com o que o servidor faz. Até 15/12/2026 cada servidor
tinha a sua, escrita à parte: as de bcb, ibge, ilo, medical e uis declararam a telemetria
por chamada só depois de um acerto um a um (PRs #135, #153, #101, #170 e #91 de cada repo),
a do senado não a declarava, e sih e geosgb não tinham nenhuma. O texto comum mora aqui;
cada servidor preenche só o que é dele.

## Como preencher

Cada `{{...}}` se preenche **lendo o código do servidor**, nunca de memória: a política
descreve o que ele grava, e o revisor pode conferir.

| Marcador | De onde vem | Exemplo |
|---|---|---|
| `{{REPO}}` | nome do repositório | `sih-br-mcp` |
| `{{DATA_DE_VIGENCIA}}` | dia em que a política passa a valer (AAAA-MM-DD) | `2026-12-17` |
| `{{URL_DO_SERVICO}}` | o endpoint público | `https://sih.sidneybissoli.com/mcp` |
| `{{O_QUE_O_SERVICO_DA}}` | uma frase sobre o dado servido | `aggregated Brazilian hospital admissions (DATASUS SIH/SUS)` |
| `{{PARAMETROS}}` | se a telemetria grava os NOMES dos parâmetros (`blob8` do `analytics.ts`): `the names of the parameters used (never their values), `; se a posição fica vazia, apagar | — |
| `{{IDAS}}` | se grava as idas à origem (`double4`/`double5`, `colunasDeObtencao` do `mcp-telemetry`): `, and how many requests to <a fonte> it took`; se não, apagar | `, and how many requests to the data mirror it took` |
| `{{NOMES_DAS_TOOLS_NO_LOG}}` | se o `logger.info("request", …)` leva os nomes das tools: `the names of the tools called, `; se não, apagar | — |
| `{{CONTEINER}}` | servidor em contêiner (modelo `cloudflare-worker-container`): ` and Cloudflare Containers`; se não, apagar | — |
| `{{FONTES}}` | cada host que o servidor consulta em execução, com o que vem de cada um; dado empacotado que não sai do servidor também se diz | `the public UIS Data API (api.uis.unesco.org)` |
| `{{ORIGEM_DO_DADO}}`, `{{LICENCA}}`, `{{ORGAO}}` | o bloco `license` da proveniência do próprio servidor | `the UNESCO Institute for Statistics` / `licensed CC BY-SA 4.0` / `UNESCO` |

Item que o servidor não tem sai inteiro (sem `/metrics`, a linha das métricas
agregadas; sem limite por IP, a do rate limiting). Item que só ele tem entra no lugar do
comentário `OPCIONAL`.

## Depois de preencher

1. Nenhum `{{` sobrando: `grep -n "{{" PRIVACY.md` vazio.
2. A URL que vai à ficha do diretório é a do arquivo no GitHub
   (`https://github.com/SidneyBissoli/<repo>/blob/<branch>/PRIVACY.md`), ou a rota que o
   próprio servidor serve, quando ele a tem (o senado serve `/privacy`).
3. Mudou o que a telemetria grava? A política muda no mesmo PR.
