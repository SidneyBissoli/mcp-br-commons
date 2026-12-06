/**
 * `@sbissoli/mcp-tool-tests/vitest` — os laços das camadas 2 e 3 e dos portões de tamanho, ligados ao
 * vitest (peer opcional; o entrypoint "." não o importa). Importar SÓ em arquivo de teste.
 *
 * Eram arquivos copiados de servidor em servidor (`tests/tools/tool-replay.test.ts`,
 * `tests/live/tools-live.live.test.ts`, `tests/live/tamanho.live.test.ts` — ilo, ibge, sih, senado,
 * medical; dívida declarada em 03/12/2026), iguais a menos de uma tabela. Cada um vira uma chamada:
 *
 * ```ts
 * // tests/tools/tool-replay.test.ts
 * suiteDeReproducao({ casos: TOOL_CASES, cliente, pasta: DIR, campoDoTotal: { x_list: "total" } });
 * // tests/live/tools-live.live.test.ts
 * suiteAoVivoDosCasos({ casos: TOOL_CASES, cliente, aoVivo: suiteAoVivo().aoVivo });
 * // tests/live/tamanho.live.test.ts
 * await suiteDeTamanho({ casos: CASOS_AMPLOS, cliente, aoVivo: suiteAoVivo().aoVivo, nomeDoLimite: "limit" });
 * ```
 *
 * O `aoVivo` chega por parâmetro (o de `@sbissoli/mcp-live-source/vitest`): este pacote não depende
 * daquele, e quem não tem camada ao vivo não o instala.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CasoDeTool } from "./casos.js";
import { lerGravacao, reproduzirFetch } from "./gravacao.js";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { avaliarOverrides, type LockfileNpm, type ManifestoComOverrides, type Subset } from "./overrides.js";

const semverSubset: Subset = (createRequire(import.meta.url)("semver") as { subset: Subset }).subset;
import { LIMITE_RESPOSTA_CARACTERES, argsDoTeto, type CasoAmplo, type LimiteDaTool } from "./tamanho.js";

/** O que as suítes precisam do cliente de teste (`criarClienteDeTeste` de `./cliente` serve). */
export interface ClienteDasSuites {
  chamarTool(nome: string, args: Record<string, unknown>): Promise<{ estruturado: unknown; texto: string }>;
  limitesDasTools(): Promise<Map<string, LimiteDaTool>>;
  fechar(): Promise<void>;
}

/** A forma do `aoVivo` de `@sbissoli/mcp-live-source/vitest` que as suítes usam. */
export type AoVivoDasSuites = (
  nome: string,
  fn: () => Promise<void>,
  opcoes: { endpoint: string; tentativas?: number; timeout?: number },
) => void;

/** `INTEGRATION_TESTS=1|true` — a convenção das camadas ao vivo do portfólio. */
export function camadaAoVivoLigada(env: Record<string, string | undefined> = process.env): boolean {
  return env.INTEGRATION_TESTS === "1" || env.INTEGRATION_TESTS === "true";
}

export interface OpcoesDaReproducao {
  casos: readonly CasoDeTool[];
  cliente: ClienteDasSuites;
  /** A pasta das gravações (a mesma do `gravarCasos`). */
  pasta: string;
  /**
   * O campo do total da seleção, por tool que anuncia limite: lista cortada pelo limite sem total faz o
   * modelo ler o tamanho da página como a contagem. Presente = a suíte também confere que as chaves são
   * EXATAMENTE as tools com limite do `tools/list` (tool nova com limite reprova até entrar aqui).
   */
  campoDoTotal?: Readonly<Record<string, string>>;
  /** Conferência própria do servidor sobre cada resposta reproduzida (ex.: amostra parcial com `total: null`). */
  conferir?: (caso: CasoDeTool, resposta: { estruturado: unknown; texto: string }) => void;
  /** Antes de todos os casos (ex.: desligar o balde de taxa — idas reproduzidas são instantâneas). */
  antes?: () => void | Promise<void>;
  /** Depois de todos, antes de fechar o cliente. */
  depois?: () => void | Promise<void>;
  /** Por caso, em ms; padrão 30 000. */
  timeout?: number;
  /** Comando que regrava um caso, citado nas mensagens; padrão `npm run fixtures:record --`. */
  comandoDeGravar?: string;
}

/**
 * Camada 3: todo caso roda dentro do `npm test`, sem rede, contra a resposta GRAVADA da própria fonte.
 * Vermelho aqui = o NOSSO código mudou o que a tool responde aos mesmos bytes da fonte. A reprodução
 * casa método + URL + corpo, falha em pedido sem gravação, e toda ida gravada precisa ser consumida.
 * Portões: nenhuma resposta passa de `LIMITE_RESPOSTA_CARACTERES`; lista cortada traz o total.
 */
export function suiteDeReproducao(opcoes: OpcoesDaReproducao): void {
  const { casos, cliente, pasta, campoDoTotal, conferir } = opcoes;
  const gravar = opcoes.comandoDeGravar ?? "npm run fixtures:record --";
  let limites = new Map<string, LimiteDaTool>();

  beforeAll(async () => {
    limites = await cliente.limitesDasTools();
    await opcoes.antes?.();
  });
  afterAll(async () => {
    await opcoes.depois?.();
    await cliente.fechar();
  });

  describe("Camada 3 — toda tool reproduzida contra a resposta gravada da fonte", () => {
    if (campoDoTotal) {
      it("toda tool com limite tem o campo do total mapeado", () => {
        expect([...limites.keys()].sort()).toEqual(Object.keys(campoDoTotal).sort());
      });
    }

    for (const c of casos) {
      it(
        `${c.tool} — ${c.protege}`,
        async () => {
          const g = lerGravacao(join(pasta, c.id));
          expect(g, `sem gravação — ${gravar} ${c.id}`).toBeDefined();
          expect(g!.args, "os args do caso mudaram desde a gravação — regravar").toEqual(c.args);

          const r = reproduzirFetch(g!.interacoes);
          try {
            const res = await cliente.chamarTool(c.tool, c.args);
            c.check(res.estruturado, res.texto);
            expect(res.texto.length, "resposta maior do que o cliente recebe — pagine, filtre ou pode").toBeLessThan(
              LIMITE_RESPOSTA_CARACTERES,
            );
            const campo = campoDoTotal?.[c.tool];
            if (campo) {
              const s = res.estruturado as Record<string, unknown> | undefined;
              expect(typeof s?.[campo], `lista cortada pelo limite sem ${campo}`).toBe("number");
            }
            conferir?.(c, res);
          } finally {
            r.parar();
          }
          expect(r.naoGravados, "pedidos sem gravação — a tool pergunta outra coisa à fonte; regravar").toEqual([]);
          expect(r.pendentes(), "idas gravadas que a tool não faz mais — regravar").toEqual([]);
        },
        opcoes.timeout ?? 30_000,
      );
    }
  });
}

export interface OpcoesDaCamadaAoVivo {
  casos: readonly CasoDeTool[];
  cliente: Pick<ClienteDasSuites, "chamarTool" | "fechar">;
  aoVivo: AoVivoDasSuites;
  /** Padrão: `camadaAoVivoLigada()`. Desligada = a suíte é registrada como pulada. */
  ligada?: boolean;
  /**
   * Por caso. Padrão: 1 tentativa (o servidor já repete por dentro, pela política de rede do
   * `@sbissoli/mcp-upstream`) e 160 000 ms (duas leituras de até 70 s e folga — medido no ilo).
   */
  tentativas?: number;
  timeout?: number;
}

/**
 * Camada 2: toda tool, pelo servidor real, contra a fonte REAL, com o check de CONTEÚDO do seu caso.
 * Como ler um vermelho: reprodução verde + ao vivo vermelho = a FONTE mudou (regravar depois de
 * entender); reprodução vermelha = o nosso código. Tool que responde `isError` chega ao `aoVivo` como
 * `Error` comum, lido como a fonte falhando (aviso, não vermelho); check que falha é asserção.
 */
export function suiteAoVivoDosCasos(opcoes: OpcoesDaCamadaAoVivo): void {
  const { casos, cliente, aoVivo } = opcoes;
  const caso = { tentativas: opcoes.tentativas ?? 1, timeout: opcoes.timeout ?? 160_000 };
  afterAll(async () => {
    await cliente.fechar();
  });
  describe.skipIf(!(opcoes.ligada ?? camadaAoVivoLigada()))("Camada 2 — toda tool, ao vivo, com conteúdo conferido", () => {
    for (const c of casos) {
      aoVivo(
        `${c.tool} — ${c.protege}`,
        async () => {
          const r = await cliente.chamarTool(c.tool, c.args);
          c.check(r.estruturado, r.texto);
        },
        { endpoint: c.id, ...caso },
      );
    }
  });
}

export interface OpcoesDoPortaoDeTamanho {
  /** O pior caso plausível de cada tool. */
  casos: readonly CasoAmplo[];
  cliente: ClienteDasSuites;
  aoVivo: AoVivoDasSuites;
  /** O nome do parâmetro de limite neste servidor (`argsDoTeto`); padrão `limite`. */
  nomeDoLimite?: string;
  ligada?: boolean;
  tentativas?: number;
  timeout?: number;
}

/**
 * Portões de TAMANHO e de TETO, ao vivo: o pior caso de cada tool cabe no que o cliente recebe, e o
 * mesmo caso pedido com o limite MÁXIMO que a tool anuncia no `tools/list` também cabe — o modelo pede
 * o máximo quando quer "todos". Derivado do schema: tool nova com limite entra sozinha. Sem gravação:
 * o tamanho é da fonte, que cresce.
 *
 * Assíncrona porque lê os limites do `tools/list` ANTES de registrar os testes (sem rede: o servidor
 * responde em memória) — chamar com `await` no topo do arquivo.
 */
export async function suiteDeTamanho(opcoes: OpcoesDoPortaoDeTamanho): Promise<void> {
  const { casos, cliente, aoVivo } = opcoes;
  const limites = await cliente.limitesDasTools();
  const caso = { tentativas: opcoes.tentativas ?? 1, timeout: opcoes.timeout ?? 160_000 };
  afterAll(async () => {
    await cliente.fechar();
  });
  describe.skipIf(!(opcoes.ligada ?? camadaAoVivoLigada()))("Portões de tamanho e de teto — o pior caso de cada tool cabe no cliente", () => {
    for (const c of casos) {
      aoVivo(
        `${c.tool} ${JSON.stringify(c.args)}`,
        async () => {
          const r = await cliente.chamarTool(c.tool, c.args);
          expect(r.texto.length, `${r.texto.length} caracteres`).toBeLessThan(LIMITE_RESPOSTA_CARACTERES);
        },
        { endpoint: `tamanho:${c.tool}`, ...caso },
      );
      const limite = limites.get(c.tool);
      if (!limite) continue;
      const nome = opcoes.nomeDoLimite ?? "limite";
      const args = argsDoTeto(c, limite, nome);
      aoVivo(
        `teto ${c.tool} ${nome}=${limite.maximo}`,
        async () => {
          const r = await cliente.chamarTool(c.tool, args);
          expect(r.texto.length, `${r.texto.length} caracteres com ${nome}=${limite.maximo}`).toBeLessThan(
            LIMITE_RESPOSTA_CARACTERES,
          );
        },
        { endpoint: `teto:${c.tool}`, ...caso },
      );
    }
  });
}

export interface OpcoesDosOverrides {
  /** Pasta do package.json e do package-lock.json (padrão: o diretório de trabalho, a raiz do projeto). */
  raiz?: string;
  /**
   * Overrides que o projeto decidiu manter mesmo redundantes, com o motivo (ex.: piso de segurança
   * que o terceiro já cumpre, mas cuja regressão não se quer arriscar). Chave = o rótulo
   * (`dep` ou `pai > dep`). Exceção que deixa de ser redundante reprova, para sair da lista.
   */
  mantidos?: Readonly<Record<string, string>>;
}

/**
 * A SENTINELA DOS OVERRIDES como suíte: um teste por override do package.json, que reprova quando
 * o terceiro consertou (o remendo ficou redundante) ou ninguém mais puxa a dependência (órfão),
 * dizendo qual remover. Roda no CI de todo PR — o do Dependabot que traz o pai consertado reprova
 * com a instrução, no momento em que alguém decide o merge. Projeto sem `overrides` tem um teste
 * só, que passa. Ver `avaliarOverrides`.
 *
 * ```ts
 * // tests/overrides-sentinela.test.ts
 * import { suiteDosOverrides } from "@sbissoli/mcp-tool-tests/vitest";
 * suiteDosOverrides();
 * ```
 */
export function suiteDosOverrides(opcoes: OpcoesDosOverrides = {}): void {
  const raiz = opcoes.raiz ?? process.cwd();
  const manifesto = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")) as ManifestoComOverrides;
  const lock = JSON.parse(readFileSync(join(raiz, "package-lock.json"), "utf8")) as LockfileNpm;
  const avaliacoes = avaliarOverrides(manifesto, lock, semverSubset);
  const mantidos = opcoes.mantidos ?? {};
  describe("Sentinela dos overrides — o remendo sai quando o terceiro conserta", () => {
    it("o lockfile tem a forma v2/v3 (packages)", () => {
      expect(typeof lock.packages, "package-lock.json sem `packages`: regenere com npm 7 ou mais novo").toBe("object");
    });
    for (const a of avaliacoes) {
      const motivo = mantidos[a.rotulo];
      it(`${a.rotulo} ${a.faixa} ${motivo ? "é mantido de propósito" : "ainda é necessário"}`, () => {
        if (motivo) {
          expect(a.estado, `${a.rotulo} voltou a ser necessário: tire-o de \`mantidos\` (${motivo})`).not.toBe("necessario");
        } else {
          expect(a.estado, a.mensagem).toBe("necessario");
        }
      });
    }
    for (const rotulo of Object.keys(mantidos)) {
      it(`a exceção ${rotulo} ainda existe no package.json`, () => {
        expect(avaliacoes.some((a) => a.rotulo === rotulo), `${rotulo} não está mais nos overrides: tire-o de \`mantidos\``).toBe(true);
      });
    }
  });
}
