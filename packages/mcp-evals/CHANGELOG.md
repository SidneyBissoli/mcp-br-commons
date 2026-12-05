# Changelog — @sbissoli/mcp-evals

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões seguem
semver; em 0.x, superfície publicada que muda é minor.

## [0.4.1] — 2026-12-05

### Corrigido

- Seleção de tool com os modelos novos: Sonnet 5.5, Opus 5.5 e Fable 5.1+ recusam
  `tool_choice` forçado (`any`/`tool`) com HTTP 400, e a rodada saía com 0/24 avaliadas
  (medido no sih-br-mcp em 05/12/2026). O runner começa em `any` e, na primeira recusa, segue a
  rodada inteira em `auto` (a nova tentativa não gasta retry); o relatório diz com qual
  `tool_choice` a rodada terminou e quantas respostas vieram sem tool — no modo livre,
  responder sem tool conta como erro de roteamento. Modelo que aceita o forçado segue em `any`,
  comparável às rodadas antigas. `EVAL_TOOL_CHOICE=auto` começa no modo livre.
- `max_tokens` de 1024 para 16000: nos modelos com raciocínio sempre ligado, o pensamento
  conta dentro do teto e 1024 podia cortar a resposta antes da chamada. Só o gerado é cobrado.

## [0.4.0] — 2026-12-02

### Adicionado

- `catalogFromToolList(tools, { areaByTool?, defaultArea? })`: catálogo a partir de tools já em JSON
  Schema — o `tools/list` de qualquer servidor, ou a lista que o servidor registra. O `buildCatalog`
  só lê zod; o sih-br-mcp declara o input em JSON Schema escrito à mão e montou o catálogo à mão em
  02/12/2026, contornando a lacuna no servidor em vez de fechá-la aqui. Com `areaByTool`, a partição
  das áreas é exigida na construção (tool sem área e área de tool inexistente lançam com a lista), e
  o servidor dispensa o teste próprio de partição.

## [0.3.0] — 2026-12-02

### Adicionado

- **Avaliação de respostas (camada 4b) em `@sbissoli/mcp-evals/answers`**: uma pergunta por tool, feita a um modelo real
  pelo `claude -p` contra UM servidor MCP (`--strict-mcp-config`, `--restricted`, `--tools ""`), julgada por fatos em
  regex que a resposta final tem de ter (e não ter) e pela tool chamada. Roda na assinatura da CLI: o executor tira
  `ANTHROPIC_API_KEY`/`ANTHROPIC_AUTH_TOKEN` do ambiente do filho. `runAnswerEval({ server, defaultUrl, questions })`
  e as funções puras `parseStreamJson`, `judge`, `passed`, `reportLines`, `writeReport`. Extraída das duas cópias
  (senado e medical), que só diferiam no nome do servidor, no endereço e no conserto da rodada parcial do senado: uma
  rodada `--only` se ACRESCENTA ao relatório do dia em vez de apagá-lo.

## [0.2.2] — 2026-10-08

Documentação, licença e o piso de um peer: código e API NÃO mudam.

### Alterado

- **README em inglês** (`README.md`), o que o npm exibe, com glossário das decisões do gate, que seguem em português; o texto em português
  passa a `LEIA-ME.md`. O npm empacota todo `README*` da pasta e pode exibir o
  traduzido, por isso o par fica fora desse prefixo.
- **`LICENSE`** (MIT) no tarball e autor com o nome completo no `package.json` (#39).
- Peer `@modelcontextprotocol/client` `^2.0.0` → `^2.1.0` (#24); as devDependencies
  subiram junto (#24, #36).

## [0.2.1] — 2026-09-28

Achado pela primeira rodada PAGA do item 3 (bcb-br-mcp, 96 sessões, Sonnet 5, 28/09/2026): o
runner morria na primeira conexão com nível de falha injetada, no Windows. O `--dry` nunca
exercita o `--import` com regras, então a classe passou pelo passo 1.

### Corrigido
- `mcp-evals-session`: o preload de falha (`dist/session/fault.js`) ia ao `node --import` como
  caminho com letra de unidade (`C:/...`); o Node lê isso como URL de protocolo `c:` e o
  servidor morre na subida (`ERR_UNSUPPORTED_ESM_URL_SCHEME`, `SdkError: Connection closed`).
  Agora vai a URL `file://` (`new URL("./fault.js", import.meta.url).href`), que o `--import`
  aceita nas três plataformas. Provado com preload mínimo no Windows; a rodada do bcb terminou
  com o dist corrigido (48 sessões no nível 20, sem dropout).

## [0.2.0] — 2026-09-27

O item 3 do fio do fetch comum (comentário no dev.to, 26/09/2026): medir em SESSÃO LONGA se
o `provenance.retrieval` reduz chamadas ruins. O pacote só media turno único. Publicado em
27/09 (tag `mcp-evals-v0.2.0`) para o bcb-br-mcp depender do pacote real, não de um build local.

### Adicionado
- Subpath `./session` e bin `mcp-evals-session`: runner de sessão longa com loop client-side
  por stdio (`@modelcontextprotocol/client`, peer opcional), A/B do bloco `retrieval`
  (filtro do braço B no texto do `tool_result`, objeto ou array, mesmo formato), injeção de
  falha determinística na origem (`dist/session/fault.js` por `--import`), métricas
  mecânicas a–c por trace, juiz (d) separado, teto de gasto obrigatório com tabela de preços
  (`claude-opus-5`, `claude-sonnet-5`, `claude-haiku-4-5`, `claude-fable-5-1`, `claude-opus-4-8`,
  `claude-sonnet-4-6`), NDJSON com resume por (data, sha, braço, nível), relatório Markdown
  gerado, `validateTaskSet` e modo `--dry` (servidor real, modelo dublado, contagem exata
  opcional por `count_tokens`).
- 51 testes offline novos (modelo e servidor dublados).

### Inalterado
- Entry `.` (seleção de tool em turno único): mesma API, sem dependência de runtime.

## [0.1.1] — 2026-09-14

Republicação com atestação (sem mudança de código).

## [0.1.0] — 2026-08-30

Primeira publicação: extrator de catálogo, fixtures, scorer, gate, runner de seleção.
