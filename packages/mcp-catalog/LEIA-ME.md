# @sbissoli/mcp-catalog

🇺🇸 [Read in English](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-catalog/README.md)


Renovação do catálogo que um servidor MCP guarda no D1 da Cloudflare, pelo próprio Worker, num cron.

O catálogo (a lista de indicadores, dataflows, geo units… que as tools de busca consultam) só muda quando alguém roda o seed à mão, e envelhece calado: um catálogo de meses atrás deixa centenas de entradas novas da fonte invisíveis à busca. Este pacote guarda a parte da renovação que é igual em todo lugar: a **segurança da troca**. A leitura da fonte fica em cada servidor.

| Export | O quê |
|---|---|
| `conferirTamanho(nome, novo, atual, { minimo, fracaoMinima })` | guarda de tamanho: recusa (lança `CatalogoRecusado`) catálogo novo abaixo do piso absoluto ou mais de 10% menor que o atual — resposta truncada ou vazia da fonte nunca substitui um catálogo bom |
| `renovarCatalogo(db, { partes, comandos })` | confere cada tabela contra o que está no D1 (tabela inexistente conta 0) e troca tudo num `db.batch` — uma transação: quem lê vê o catálogo velho ou o novo, nunca a metade |
| `comandosDeSubstituicao(db, tabela, colunas, linhas)` | `DELETE` e um `INSERT` por linha. Uma linha por comando de propósito: o `batch` conta como UMA consulta no limite de 1.000 por invocação, e cada comando tem teto de 100 parâmetros e 100 KB (limites da Cloudflare, lidos em 03/12/2026) |
| `BancoD1`, `ComandoD1` | a forma mínima do `D1Database` que o pacote usa — sem depender dos tipos da Cloudflare |

Nome de tabela entra cru no SQL: vem do código do servidor, nunca de entrada do usuário.

## Licença

MIT
