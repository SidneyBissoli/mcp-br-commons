/**
 * @sbissoli/mcp-catalog — renovação do catálogo que um servidor MCP guarda no D1 (Cloudflare), pelo
 * próprio Worker, num cron.
 *
 * Por que existe: o catálogo (a lista de indicadores, dataflows, geo units… que as tools de busca
 * consultam) só mudava quando alguém rodava o seed à mão, e envelhecia calado. Sondas de 02 e
 * 03/12/2026: o do ilo era de 07/08 (8 dataflows novos invisíveis), o do uis de 03/09 (~240
 * indicadores novos invisíveis). O ilo ganhou um cron próprio; o uis foi o segundo, e a parte comum
 * veio para cá.
 *
 * A parte comum é a SEGURANÇA da troca, não a leitura da fonte (que é de cada servidor):
 *  - a guarda de tamanho: resposta truncada ou vazia da fonte nunca substitui um catálogo bom
 *    (`conferirTamanho`);
 *  - a troca numa transação só (`db.batch`): quem consulta no meio vê o catálogo velho inteiro ou o
 *    novo inteiro (`renovarCatalogo`);
 *  - os comandos de substituição de uma tabela, uma linha por comando (`comandosDeSubstituicao`):
 *    no D1, um `batch` conta como UMA consulta no limite de 1.000 por invocação, e cada comando tem
 *    teto de 100 parâmetros e 100 KB (limites da Cloudflare, lidos em 03/12/2026).
 *
 * Sem dependência dos tipos da Cloudflare: `BancoD1` é a forma mínima que o `D1Database` satisfaz.
 */

/** O que este pacote usa de um comando preparado do D1. */
export interface ComandoD1 {
  bind(...valores: unknown[]): ComandoD1;
  first<T = unknown>(): Promise<T | null>;
}

/** O que este pacote usa do `D1Database`. */
export interface BancoD1 {
  prepare(sql: string): ComandoD1;
  batch(comandos: ComandoD1[]): Promise<unknown>;
}

/** Piso relativo padrão: sumir mais de 10% de uma vez não é edição normal de catálogo. */
export const FRACAO_MINIMA_PADRAO = 0.9;

/** O catálogo novo foi recusado — o antigo fica. O cron deve falhar (visível no painel de Cron Triggers). */
export class CatalogoRecusado extends Error {
  override name = "CatalogoRecusado";
}

export interface OpcoesDaGuarda {
  /** Piso absoluto: abaixo disto a resposta da fonte está quebrada (ex.: a OIT publica ~1.200; 100). */
  minimo: number;
  /** Piso relativo ao que já está no banco. Padrão `FRACAO_MINIMA_PADRAO`. */
  fracaoMinima?: number;
}

/** Recusa (lança `CatalogoRecusado`) um catálogo novo pequeno demais; não faz nada se ele serve. */
export function conferirTamanho(nome: string, novo: number, atual: number, opcoes: OpcoesDaGuarda): void {
  const fracao = opcoes.fracaoMinima ?? FRACAO_MINIMA_PADRAO;
  if (novo < opcoes.minimo) {
    throw new CatalogoRecusado(`${nome} suspeito: ${novo} linhas (piso ${opcoes.minimo}); catálogo mantido`);
  }
  if (atual > 0 && novo < atual * fracao) {
    throw new CatalogoRecusado(
      `${nome} encolheu de ${atual} para ${novo} (> ${Math.round((1 - fracao) * 100)}%); catálogo mantido`,
    );
  }
}

/** Uma tabela do catálogo e o tamanho que ela vai ter. */
export interface ParteDoCatalogo extends OpcoesDaGuarda {
  /** Nome da tabela no D1 (vai cru no SQL — nunca de entrada do usuário). */
  tabela: string;
  /** Quantas linhas a tabela terá depois da troca. */
  novas: number;
}

export interface RelatorioDaRenovacao {
  partes: { tabela: string; antes: number; depois: number }[];
}

/**
 * Confere CADA parte contra o que está no banco e só então troca tudo num `batch` (uma transação: ou
 * entra tudo, ou nada). Tabela que ainda não existe conta 0 linhas (D1 novo). Os comandos vêm de quem
 * chama — esquema (`CREATE TABLE IF NOT EXISTS`), limpeza e linhas, tipicamente montados com
 * `comandosDeSubstituicao`.
 */
export async function renovarCatalogo(
  db: BancoD1,
  opcoes: { partes: readonly ParteDoCatalogo[]; comandos: () => ComandoD1[] },
): Promise<RelatorioDaRenovacao> {
  const partes: RelatorioDaRenovacao["partes"] = [];
  for (const p of opcoes.partes) {
    const antes = await db
      .prepare(`SELECT COUNT(*) AS n FROM ${p.tabela}`)
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0)
      .catch(() => 0);
    conferirTamanho(p.tabela, p.novas, antes, p);
    partes.push({ tabela: p.tabela, antes, depois: p.novas });
  }
  await db.batch(opcoes.comandos());
  return { partes };
}

/**
 * `DELETE FROM <tabela>` e um `INSERT` por linha, com os valores nas colunas dadas. Uma linha por
 * comando de propósito: cabe sempre no teto de 100 parâmetros por comando, e o `batch` inteiro conta
 * como uma consulta só no limite por invocação.
 */
export function comandosDeSubstituicao(
  db: BancoD1,
  tabela: string,
  colunas: readonly string[],
  linhas: readonly (readonly unknown[])[],
): ComandoD1[] {
  if (colunas.length === 0 || colunas.length > 100) {
    throw new RangeError(`${tabela}: ${colunas.length} colunas — o D1 aceita de 1 a 100 parâmetros por comando`);
  }
  const ins = db.prepare(
    `INSERT INTO ${tabela} (${colunas.join(", ")}) VALUES (${colunas.map((_, i) => `?${i + 1}`).join(", ")})`,
  );
  return [
    db.prepare(`DELETE FROM ${tabela}`),
    ...linhas.map((l, k) => {
      if (l.length !== colunas.length) {
        throw new RangeError(`${tabela}: linha ${k} com ${l.length} valores para ${colunas.length} colunas`);
      }
      return ins.bind(...l);
    }),
  ];
}
