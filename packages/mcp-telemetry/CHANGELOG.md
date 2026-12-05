# Changelog — @sbissoli/mcp-telemetry

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem semver;
em 0.x, superfície publicada que muda é minor (o caret `^0.x` não cobre o minor seguinte —
cada servidor faz bump explícito).

## [0.2.1] — 2026-12-04

### Corrigido

- **`ObtencaoMedida.anomalies`** aceita `undefined` explícito. Com `exactOptionalPropertyTypes`, o
  `RetrievalInput` do `@sbissoli/mcp-provenance` (que admite a chave presente e indefinida) não
  era atribuível, e o ilo precisou normalizar à mão (`anomalies ?? []`).

## [0.2.0] — 2026-12-04

### Adicionado

- **`colunasDeObtencao`** (+ `ObtencaoMedida`, `ColunasDeObtencao`, `ORDEM_DAS_ANOMALIAS`):
  o diagnóstico de obtenção de uma chamada — idas à origem, tentativas, anomalias superadas
  — nas posições fixas da linha de telemetria, iguais em todo servidor do portfólio:
  `blob11` = anomalias (`"http_5xx:2,timeout:1"`, ordem do vocabulário), `double4` = idas,
  `double5` = tentativas. É para onde ele vai quando o servidor liga o contrato de
  proveniência 2.0 (`@sbissoli/mcp-provenance` 0.5.0), que o tirou da resposta. Chamada
  sem ida à origem grava `""`, 0, 0 (não medido). Tipo de entrada estrutural: o pacote
  segue sem depender de irmão.

## [0.1.1] — 2026-12-02

### Interno

- Sem mudança de código. Primeira versão publicada pelo trusted publishing (OIDC do GitHub
  Actions), que o npm só dá por válido depois de uma publicação; a 0.1.0 saiu por token.

## [0.1.0] — 2026-12-01

### Adicionado

- Primeira versão: a leitura do envelope que os sete servidores do portfólio copiavam
  (`src/envelope.ts` de cada um, nascida no sih-br-mcp), agora numa cópia só.
  `desfechoDaResposta`, `LeitorDeEnvelope`, `desfechosDoCorpo`, `resolveDesfecho`,
  `teeResposta`, `MAX_EVENTO_BYTES`, `MAX_DESFECHOS`.
- O que variava entre as cópias vem de fora: `ClassificadorDeErro` (`erroRpc`,
  `erroDeFerramenta`), com a classe tipada pelo vocabulário de cada servidor.
- **Prazo da leitura** (`PRAZO_LEITURA_ENVELOPE_MS` = 20 s, ou `{ prazoMs }`): o
  `subscriptions/listen` do protocolo MCP 2026-07-28 deixa o stream aberto enquanto o
  cliente ouve, e a leitura sem prazo era cancelada pela Cloudflare ("waitUntil() tasks did
  not complete…", 9 a 22 por hora no senado, medido em 01/12/2026). No prazo, grava o que
  leu e cancela só o seu ramo do tee.
