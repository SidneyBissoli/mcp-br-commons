/**
 * O gravador da camada 3: roda cada caso da tabela contra a fonte REAL e grava as idas em
 * `<pasta>/<id>.json` (`.json.gz` acima de `LIMITE_SEM_COMPRESSAO`). Era o
 * `scripts/record-tool-fixtures.ts` copiado de servidor em servidor (ilo, ibge, medical, senado —
 * a dívida declarada em 03/12/2026); o script de cada servidor passa a ser três linhas.
 *
 * Um caso só é gravado quando o PRÓPRIO check passa na resposta ao vivo: gravação que fixa resposta
 * errada faria da reprodução uma guarda do defeito. Gravação nunca se escreve à mão — fixture escrita
 * a partir das suposições do parser confirma o parser.
 *
 * Sem vitest: roda como script (`tsx scripts/record-tool-fixtures.ts`).
 */

import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { CasoDeTool } from "./casos.js";
import { escreverGravacao, gravarFetch } from "./gravacao.js";

/** O que o gravador precisa do cliente de teste (`criarClienteDeTeste` de `./cliente` serve). */
export interface ChamadorDeTool {
  chamarTool(nome: string, args: Record<string, unknown>): Promise<{ estruturado: unknown; texto: string }>;
  fechar(): Promise<void>;
}

export interface OpcoesDoGravador {
  casos: readonly CasoDeTool[];
  cliente: ChamadorDeTool;
  /** Onde as gravações vivem (a mesma pasta que a reprodução lê). */
  pasta: string;
  /** Só os casos cujo id contém um destes termos; vazio = todos (tipicamente `process.argv.slice(2)`). */
  filtros?: readonly string[];
  /** Uma linha por caso e o resumo; padrão `console.log`. */
  log?: (linha: string) => void;
}

export interface ResultadoDoGravador {
  escritos: string[];
  falhos: { id: string; erro: string }[];
}

/**
 * Grava os casos e FECHA o cliente. Quem chama decide a saída — um servidor stdio segura o laço de
 * eventos, então o script termina com `process.exit(r.falhos.length > 0 ? 1 : 0)`.
 */
export async function gravarCasos(opcoes: OpcoesDoGravador): Promise<ResultadoDoGravador> {
  const { casos, cliente, pasta, filtros = [], log = (l: string) => console.log(l) } = opcoes;
  mkdirSync(pasta, { recursive: true });
  const r: ResultadoDoGravador = { escritos: [], falhos: [] };
  try {
    for (const c of casos) {
      if (filtros.length > 0 && !filtros.some((f) => c.id.includes(f))) continue;
      const gravadoEm = new Date().toISOString();
      const g = gravarFetch();
      let erro: string | undefined;
      try {
        const res = await cliente.chamarTool(c.tool, c.args);
        c.check(res.estruturado, res.texto);
      } catch (e) {
        erro = e instanceof Error ? e.message : String(e);
      } finally {
        g.parar();
      }
      if (erro !== undefined) {
        r.falhos.push({ id: c.id, erro });
        log(`FALHA ${c.id} — não gravado: ${erro.slice(0, 300)}`);
        continue;
      }
      const base = join(pasta, c.id);
      for (const ext of [".json", ".json.gz"]) if (existsSync(base + ext)) rmSync(base + ext);
      const arquivo = escreverGravacao(base, { caso: c.id, tool: c.tool, args: c.args, gravadoEm, interacoes: g.interacoes });
      r.escritos.push(c.id);
      log(`ok    ${c.id} (${g.interacoes.length} ida(s) → ${arquivo.slice(pasta.length + 1)})`);
    }
  } finally {
    await cliente.fechar();
  }
  log(`\n${r.escritos.length} gravado(s), ${r.falhos.length} falho(s)`);
  return r;
}
