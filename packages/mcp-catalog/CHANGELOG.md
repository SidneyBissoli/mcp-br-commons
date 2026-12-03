# Changelog — @sbissoli/mcp-catalog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem semver; em 0.x,
superfície publicada que muda é minor (o caret `^0.x` não cobre o minor seguinte — cada servidor faz
bump explícito).

## [0.1.0] — 2026-12-03

### Adicionado

- `conferirTamanho`, `renovarCatalogo`, `comandosDeSubstituicao`, `CatalogoRecusado`,
  `FRACAO_MINIMA_PADRAO` e os tipos `BancoD1`/`ComandoD1`. Extraído do
  `ilo-mcp-server/src/ilostat/catalog-refresh.ts` (cron de 02/12/2026) quando o uis-mcp-server foi o
  segundo servidor com catálogo parado (sonda de 03/12/2026). Provado contra SQLite de verdade
  (`node:sqlite`): guarda, troca, tabela inexistente, parte recusada barrando as outras e rollback
  de comando que falha no meio.
