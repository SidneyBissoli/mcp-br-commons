# Changelog — @sbissoli/mcp-tool-tests

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem semver; em 0.x,
superfície publicada que muda é minor (o caret `^0.x` não cobre o minor seguinte — cada servidor faz
bump explícito).

## [Não publicado]

### Alterado

- Dependência `@sbissoli/mcp-surface` de `^0.7.0` para `^0.7.0 || ^0.8.0`. Este pacote só usa
  o `./cliente`, que a 0.8.0 não muda; a faixa larga deixa o workspace ligar o mcp-surface
  local e não obriga servidor nenhum a trocar de versão. Vai na próxima publicação deste pacote.

## [0.6.1] — 2026-12-08

### Alterado

- Dependência `@sbissoli/mcp-surface` de `^0.6.0` para `^0.7.0`. Sem mudança no que este pacote
  usa dele; os servidores que já subiram o mcp-surface para a 0.7.0 (o `esperar-npm` do
  `publish.yml`) deixam de carregar uma segunda cópia, a 0.6.0, só para este pacote.

## [0.6.0] — 2026-12-05

### Adicionado

- **A sentinela dos `overrides` do npm** (pedido do dono em 05/12/2026: todo remendo de defeito de
  terceiro precisa de um mecanismo que descubra o conserto de lá e chegue a nós). Nasceu como
  `tests/overrides-sentinela.test.ts` do senado-br-mcp-cloudflare (PR #243); aqui vira peça comum:
  - `avaliarOverrides(manifesto, lock, subset)` no entrypoint principal (puro, sem vitest): cada
    override do package.json achatado (aninhado em qualquer nível, pai com faixa, chave `"."`) e
    classificado em `necessario`, `redundante` (todo pedido da dependência no escopo cabe na faixa)
    ou `orfao` (ninguém a puxa), com a mensagem do que fazer. Escopo do aninhado = a subárvore de cada
    cópia do pai, resolvida como o Node resolve. Raiz, pastas de workspace (links) e peer opcional
    ficam fora; faixa que o semver não entende mantém o remendo.
  - `suiteDosOverrides({ raiz?, mantidos? })` em `./vitest`: um teste por override, que reprova no
    CI do PR (o do Dependabot que traz o pai consertado reprova com a instrução). `mantidos` guarda
    um redundante de propósito, com o motivo, e reprova quando ele volta a ser necessário ou some.
- Dependência nova: `semver` (`subset`).
- Medido antes de publicar, contra os locks reais: os 5 overrides do senado seguem necessários (o
  mesmo veredito do teste dele); `minimatch` no ibge e `sharp` no ilo, no uis e na raiz deste
  monorepo já eram redundantes.

### Removido

- O override `sharp` da raiz do monorepo: redundante (o miniflare já pede 0.35.5); o lock não mudou
  ao tirá-lo. A sentinela passa a vigiar a raiz (`tests/overrides-raiz.test.ts`).

## [0.5.0] — 2026-12-03

### Adicionado

- **A cola das camadas**, que era copiada de servidor em servidor (dívida declarada em 03/12/2026:
  no ilo, o gravador veio do ibge, e a reprodução, a camada ao vivo e os portões repetiam a mesma
  forma nos cinco servidores com camadas, a menos de uma tabela):
  - `gravarCasos({ casos, cliente, pasta, filtros })` no entrypoint principal (sem vitest): grava
    só o caso cujo check passa ao vivo, fecha o cliente, devolve `{ escritos, falhos }`.
  - Subcaminho **`./vitest`** (vitest como peer opcional): `suiteDeReproducao` (camada 3 — gravação
    da mesma chamada, portão de tamanho, `campoDoTotal` por tool com a guarda de que o mapa cobre
    toda tool com limite, `conferir`/`antes`/`depois` para o que é de cada servidor),
    `suiteAoVivoDosCasos` (camada 2) e `suiteDeTamanho` (portões de tamanho e de teto). O `aoVivo`
    chega por parâmetro: o pacote não passa a depender do `@sbissoli/mcp-live-source`.
- Provado no ilo-mcp-server contra o build local: a reprodução com a suíte nova dá os mesmos 12
  verdes; URL gravada adulterada e mapa de total incompleto reprovam; `gravarCasos` gravou contra a
  OIT real e o processo terminou sozinho.

## [0.4.0] — 2026-12-02

### Adicionado

- `criarClienteDeTeste({ nomesDosParametros })`: os nomes do tamanho da página e do paginador, que
  `limitesDasTools` repassa ao `limitesAnunciados`. Até aqui o cliente lia só `limite`/`pagina`: no
  ilo (`limit`/`offset`) devolvia um mapa vazio, e o portão de teto passaria sem conferir nada. O
  medical (`max_results`) contornava lendo o próprio registro. Sem a opção, nada muda.

## [0.3.0] — 2026-12-02

### Adicionado

- `problemasDeCobertura(tools, tabelas, { minimoDeTools })` e o tipo `TabelaDeCobertura`: a guarda de
  cobertura inteira numa chamada, com uma mensagem por problema. Até aqui cada servidor (senado,
  ibge, sih) montava o mesmo teste com as funções soltas, e as cópias já divergiam.
- `problemasDeGravacao({ casos, pasta, comandoDeGravar })`: gravação da mesma chamada, órfãs e caso
  gravado em `.json` E `.json.gz` — esta última só o senado conferia; o ibge, copiado dele, não.

## [0.2.1] — 2026-12-02

### Interno

- Sem mudança de código. Primeira versão publicada pelo trusted publishing (OIDC do GitHub
  Actions), que o npm só dá por válido depois de uma publicação; a 0.2.0 saiu por token.

## [0.2.0] — 2026-12-02

### Adicionado

- Nomes de parâmetro e de chave configuráveis, com os do senado como padrão (nada muda para quem já usa): o
  portfólio mistura pt e en, e o medical chama o tamanho da página de `max_results` e o total de
  `total_count`. `limitesAnunciados(tools, { limite, paginadores })`, `argsDoTeto(caso, limite, nomeDoLimite)`
  e, em `objetosSemTotal`, `chaveDaContagem` e `chavesDoTotal`. Tipo novo `NomesDosParametros`;
  `LimiteDaTool.paginador` passa a `string`.

## [0.1.0] — 2026-12-02

### Adicionado

- Primeira versão: o núcleo da arquitetura de quatro camadas de teste por ferramenta (ordem do dono de
  29/11/2026), extraído da versão completa do `senado-br-mcp-cloudflare` (`tests/support/` e as guardas
  de 30/11 a 01/12/2026). Desenho aprovado pelo dono em 01/12/2026: o núcleo num pacote novo; a
  avaliação de respostas vai para o `@sbissoli/mcp-evals` e a camada ao vivo para o
  `@sbissoli/mcp-live-source`.
- Tabela de casos (`CasoDeTool`, `algum`, `todos`, `contem`), gravação e reprodução pelo `fetch`,
  cliente de teste (`./cliente`), funções da guarda de cobertura, portões de tamanho e de teto, guarda
  estática de `total` (com o espalhamento do paginador configurável) e guarda de parâmetro de modo.
