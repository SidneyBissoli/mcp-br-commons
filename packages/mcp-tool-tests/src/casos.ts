/**
 * A tabela de casos — UM caso com conteúdo conferido por ferramenta, por trás de três das quatro camadas
 * (ordem do dono de 29/11/2026, aplicada primeiro no medical-terminologies-mcp e completa no senado):
 *
 *  - camada 1, guarda de cobertura: toda tool anunciada em `tools/list` tem caso, gravação, consulta de
 *    escolha de tool e pergunta de avaliação de resposta (`cobertura.ts`);
 *  - camada 2, ao vivo: cada caso roda contra as fontes reais (cron semanal) — vermelho ali e verde na
 *    reprodução = a FONTE mudou;
 *  - camada 3, reprodução: cada caso roda no `npm test` contra a resposta GRAVADA (`gravacao.ts`) —
 *    vermelho ali = o NOSSO código.
 *
 * O `check` afirma CONTEÚDO em que um leitor confiaria (o código, o placar, o nome), nunca só "não deu
 * isError". Argumentos FIXOS e no passado sempre que a fonte permite: um caso que pergunta "hoje" grava
 * uma resposta que amanhã já é outra.
 *
 * Os ajudantes usam `node:assert/strict` (não o `expect` do vitest), para o gravador e a avaliação de
 * respostas importarem a tabela fora do vitest.
 */

import assert from "node:assert/strict";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export interface CasoDeTool<F extends string = string> {
  /** Único; é também o nome do arquivo de gravação. */
  id: string;
  tool: string;
  args: Record<string, unknown>;
  /** De onde a tool lê (vocabulário de cada servidor; `local` = dado embutido, sem rede). */
  fontes: F[];
  /** O que o check protege, numa linha (vai no nome do teste). */
  protege: string;
  check: (estruturado: Json, texto: string) => void;
}

/** Algum elemento da lista satisfaz o predicado. */
export function algum<T>(xs: T[] | undefined, pred: (x: T) => boolean, oque: string): void {
  assert.ok(Array.isArray(xs), `${oque}: esperava uma lista`);
  assert.ok(xs.some(pred), `${oque}: nenhum elemento casou`);
}

/** Lista não vazia em que todos os elementos satisfazem o predicado (o primeiro que falha vai na mensagem). */
export function todos<T>(xs: T[] | undefined, pred: (x: T) => boolean, oque: string): void {
  assert.ok(Array.isArray(xs) && xs.length > 0, `${oque}: esperava uma lista não vazia`);
  const fora = xs.filter((x) => !pred(x));
  if (fora.length > 0) {
    assert.fail(`${oque}: ${fora.length} elemento(s) fora do critério — ${String(JSON.stringify(fora[0])).slice(0, 200)}`);
  }
}

/** O texto contém o trecho. */
export function contem(texto: unknown, trecho: string, oque: string): void {
  assert.equal(typeof texto, "string", `${oque}: esperava texto`);
  assert.ok((texto as string).includes(trecho), `${oque}: não contém "${trecho}"`);
}
