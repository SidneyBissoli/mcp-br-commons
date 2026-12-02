/**
 * Camada 1 — a GUARDA DE COBERTURA, em funções puras. Tudo é derivado do que o servidor ANUNCIA em
 * `tools/list`, nunca de lista mantida à mão: tool nova reprova até ter caso, gravação, consulta de
 * escolha de tool, pergunta de avaliação de resposta e caso amplo; e o caminho inverso também — o que
 * cita tool que não existe mais é erro, para as tabelas não apodrecerem caladas.
 *
 * Cada servidor monta o próprio teste com estas funções (o vitest e as tabelas são dele).
 */

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { lerGravacao } from "./gravacao.js";
import type { LimiteDaTool } from "./tamanho.js";

/**
 * Uma tabela que tem de cobrir TODA tool anunciada: a de casos (camadas 2 e 3), a de consultas de
 * escolha de tool (4a), a de perguntas de resposta (4b), a de casos amplos do portão de tamanho…
 */
export interface TabelaDeCobertura {
  /** Onde a tabela mora — vai na mensagem (ex.: `"tests/support/tool-cases.ts"`). */
  onde: string;
  /** As tools que a tabela cobre: a `tool` de cada caso; numa consulta de escolha, as aceitas. */
  cobre: Iterable<string>;
  /** Toda tool que a tabela CITA, para a checagem inversa. Padrão: `cobre` (na 4b, `tool` + `alsoOk`). */
  cita?: Iterable<string> | undefined;
  /** Os ids dos itens, quando a tabela tem: id repetido é problema. */
  ids?: Iterable<string> | undefined;
}

/**
 * A guarda de cobertura inteira numa chamada: para cada tabela, as tools anunciadas sem item, as
 * tools citadas que não existem e os ids repetidos. Devolve uma mensagem por problema (vazio =
 * coberto), para o teste do servidor ser só `expect(problemasDeCobertura(...)).toEqual([])`.
 *
 * `minimoDeTools` protege do caso em que o `tools/list` volta vazio e tudo "passa" (padrão 1).
 */
export function problemasDeCobertura(
  tools: readonly string[],
  tabelas: readonly TabelaDeCobertura[],
  opcoes: { minimoDeTools?: number | undefined } = {},
): string[] {
  const problemas: string[] = [];
  const minimo = opcoes.minimoDeTools ?? 1;
  if (tools.length < minimo) {
    problemas.push(`tools/list devolveu ${tools.length} tool(s), mínimo ${minimo} — a guarda passaria no vazio`);
  }
  for (const t of tabelas) {
    const cobre = [...t.cobre];
    for (const tool of semCobertura(tools, cobre)) problemas.push(`${t.onde}: nenhum item para ${tool}`);
    for (const nome of citamToolInexistente(tools, t.cita ?? cobre)) problemas.push(`${t.onde}: cita tool que não existe — ${nome}`);
    if (t.ids) {
      const vistos = new Set<string>();
      const repetidos = new Set<string>();
      for (const id of t.ids) (vistos.has(id) ? repetidos : vistos).add(id);
      for (const id of repetidos) problemas.push(`${t.onde}: id repetido — ${id}`);
    }
  }
  return problemas;
}

export interface OpcoesDaGuardaDeGravacao {
  /** Os casos da tabela (só `id`, `tool` e `args` importam). */
  casos: readonly { id: string; tool: string; args: unknown }[];
  /** Pasta das gravações: `<pasta>/<id>.json` ou `<id>.json.gz`. */
  pasta: string;
  /** Como gravar um caso, para a mensagem. Padrão: `npm run fixtures:record -- <id>`. */
  comandoDeGravar?: ((id: string) => string) | undefined;
}

/**
 * Camada 3: todo caso tem gravação da MESMA chamada (tool e args), nenhuma gravação está órfã e
 * nenhum caso está gravado duas vezes (`.json` E `.json.gz` — sobra de quando o tamanho cruzou
 * `LIMITE_SEM_COMPRESSAO`). Uma mensagem por problema; vazio = em dia.
 */
export function problemasDeGravacao(opcoes: OpcoesDaGuardaDeGravacao): string[] {
  const gravar = opcoes.comandoDeGravar ?? ((id: string) => `npm run fixtures:record -- ${id}`);
  const problemas: string[] = [];
  for (const c of opcoes.casos) {
    const g = lerGravacao(join(opcoes.pasta, c.id));
    if (!g) problemas.push(`${c.id}: sem gravação — ${gravar(c.id)}`);
    else if (g.tool !== c.tool || JSON.stringify(g.args) !== JSON.stringify(c.args)) {
      problemas.push(`${c.id}: gravado para ${g.tool} ${JSON.stringify(g.args)} — o caso mudou, regravar: ${gravar(c.id)}`);
    }
  }
  const arquivos = existsSync(opcoes.pasta) ? readdirSync(opcoes.pasta).filter((f) => /\.json(\.gz)?$/.test(f)) : [];
  for (const id of new Set(gravacoesOrfas(arquivos, opcoes.casos.map((c) => c.id)))) {
    problemas.push(`${id}: gravação sem caso — apagar`);
  }
  const bases = arquivos.map((f) => f.replace(/\.json(\.gz)?$/, ""));
  for (const b of new Set(bases)) {
    if (bases.filter((x) => x === b).length > 1) problemas.push(`${b}: gravado em .json E .json.gz — apagar o velho`);
  }
  return problemas;
}

/** As tools anunciadas que nenhum item cobre. */
export function semCobertura(tools: readonly string[], cobertas: Iterable<string>): string[] {
  const set = new Set(cobertas);
  return tools.filter((t) => !set.has(t));
}

/** Os nomes citados que não são tool anunciada (tabela apodrecendo). */
export function citamToolInexistente(tools: readonly string[], citadas: Iterable<string>): string[] {
  const anunciadas = new Set(tools);
  return [...new Set(citadas)].filter((n) => !anunciadas.has(n));
}

/** Casos sem gravação: `existe(id)` diz se o arquivo do caso existe (`.json` ou `.json.gz`). */
export function casosSemGravacao(ids: Iterable<string>, existe: (id: string) => boolean): string[] {
  return [...ids].filter((id) => !existe(id));
}

/** Gravações que não são de nenhum caso (arquivo órfão): nomes de arquivo sem a extensão. */
export function gravacoesOrfas(arquivos: Iterable<string>, ids: Iterable<string>): string[] {
  const casos = new Set(ids);
  return [...arquivos]
    .map((a) => a.replace(/\.json(\.gz)?$/, ""))
    .filter((id) => !casos.has(id));
}

/**
 * Tools com `limite` e SEM parâmetro que alcance o que o teto corta (`pagina`, `offset`,
 * `sequenciaInicio`): teto sem página deixa dado inalcançável. `excecoes` = tool → motivo medido;
 * exceção que deixou de ser necessária também é devolvida, para sair da lista.
 */
export function limiteSemPaginador(
  limites: ReadonlyMap<string, LimiteDaTool>,
  excecoes: Readonly<Record<string, string>> = {},
): { semPagina: string[]; excecoesMortas: string[] } {
  const semPagina: string[] = [];
  const excecoesMortas: string[] = [];
  for (const [tool, l] of limites) {
    if (!l.paginador && !(tool in excecoes)) semPagina.push(tool);
  }
  for (const tool of Object.keys(excecoes)) {
    const l = limites.get(tool);
    if (!l || l.paginador) excecoesMortas.push(tool);
  }
  return { semPagina: semPagina.sort(), excecoesMortas: excecoesMortas.sort() };
}
