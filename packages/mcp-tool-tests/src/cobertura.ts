/**
 * Camada 1 — a GUARDA DE COBERTURA, em funções puras. Tudo é derivado do que o servidor ANUNCIA em
 * `tools/list`, nunca de lista mantida à mão: tool nova reprova até ter caso, gravação, consulta de
 * escolha de tool, pergunta de avaliação de resposta e caso amplo; e o caminho inverso também — o que
 * cita tool que não existe mais é erro, para as tabelas não apodrecerem caladas.
 *
 * Cada servidor monta o próprio teste com estas funções (o vitest e as tabelas são dele).
 */

import type { LimiteDaTool } from "./tamanho.js";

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
