# @sbissoli/mcp-tool-tests

🇺🇸 [Read in English](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-tool-tests/README.md)


As camadas de teste por ferramenta dos servidores MCP do portfólio, como biblioteca: tabela de casos com
**conteúdo conferido**, **gravação e reprodução das fontes pelo `fetch`**, **cliente MCP de teste**,
**guarda de cobertura** derivada do `tools/list`, **portões de tamanho de resposta e de teto do `limite`**
e duas **guardas estáticas** (toda resposta paginada traz `total`; todo parâmetro que depende do modo
avisa quando é ignorado).

*In English: [README.md](./README.md).*

## Por quê

Um teste pós-deploy que chama um punhado de ferramentas deixa os defeitos que não levantam erro ("resposta convincente porém incorreta") para serem achados à mão. As quatro camadas passam toda ferramenta por: (1) guarda de cobertura, (2) rodada ao vivo com conteúdo
conferido, (3) reprodução das fontes gravadas dentro do `npm test`, (4) avaliações. Copiada de servidor em servidor, essa maquinaria diverge. Este pacote é o núcleo comum; cada
servidor guarda os próprios casos, verificações, exceções e o jeito de criar o seu servidor.

## O que tem aqui

| Módulo | O quê |
|---|---|
| `CasoDeTool`, `algum`, `todos`, `contem` | o tipo do caso e ajudantes de `node:assert` (servem fora do vitest) |
| `gravarFetch`, `reproduzirFetch`, `lerGravacao`, `escreverGravacao` | gravação e reprodução trocando o `globalThis.fetch`; a reprodução casa método + URL + corpo, falha em pedido sem gravação e acusa ida gravada que sobrou; `.json.gz` acima de 64 KB |
| `@sbissoli/mcp-tool-tests/cliente` → `criarClienteDeTeste` | chama uma ferramenta como um cliente de verdade (`tools/list` antes, JSON no fio) a partir da fábrica do servidor; lista nomes, `limite`s e esquemas de entrada (`nomesDosParametros` para servidor cujo parâmetro de página tem outro nome, ex.: `limit`/`offset`) |
| `gravarCasos` | o gravador da camada 3: roda cada caso contra a fonte REAL e grava só quando o check do próprio caso passa; fecha o cliente e devolve o que gravou e o que falhou (o `scripts/record-tool-fixtures.ts` do servidor vira três linhas) |
| `@sbissoli/mcp-tool-tests/vitest` → `suiteDeReproducao`, `suiteAoVivoDosCasos`, `suiteDeTamanho` | os laços de teste da camada 3 (reprodução, com o portão de tamanho e o campo de `total` por tool), da camada 2 (ao vivo, pelo `aoVivo` do `@sbissoli/mcp-live-source/vitest`, passado por parâmetro) e dos portões de tamanho e de teto — uma chamada por arquivo de teste; vitest é peer opcional |
| `problemasDeCobertura`, `TabelaDeCobertura` | a guarda de cobertura inteira numa chamada: para cada tabela (casos, consultas de escolha, perguntas de resposta…), tool anunciada sem item, tool citada que não existe e id repetido — uma mensagem por problema, vazio = coberto |
| `problemasDeGravacao` | camada 3: todo caso tem gravação da MESMA chamada, nenhuma gravação órfã, nenhum caso gravado duas vezes (`.json` e `.json.gz`) |
| `semCobertura`, `citamToolInexistente`, `casosSemGravacao`, `gravacoesOrfas`, `limiteSemPaginador` | as peças das duas acima, e a checagem de teto sem paginador |
| `LIMITE_RESPOSTA_CARACTERES`, `CasoAmplo`, `limitesAnunciados`, `argsDoTeto` | portão de tamanho (80 mil caracteres — o que o Claude Code deixa passar) e de teto |
| `objetosSemTotal`, `soCodigo` | guarda estática: objeto com `count` e sem `total` dentro do handler de uma ferramenta que anuncia `limite` |
| `guardaDeModo`, `MARCADOR_DE_MODO` | todo parâmetro cuja descrição diz depender do modo tem regra (ou exceção listada) |
| `avaliarOverrides` · `@sbissoli/mcp-tool-tests/vitest` → `suiteDosOverrides` | a sentinela dos `overrides` do npm: lê `package.json` e `package-lock.json` e reprova, dizendo qual override remover, quando o terceiro consertou (todo pacote que puxa a dependência — no override aninhado, todo pacote sob o pai — já pede dentro da faixa do override) ou ninguém mais a puxa. O remendo continua correto depois do conserto de lá, e por isso ninguém o tira; este é o teste que avisa. Raiz, pastas de workspace e peer opcional ficam fora da conta; `mantidos` guarda um redundante de propósito, com o motivo |

## Licença

MIT
