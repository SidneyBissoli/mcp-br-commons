/**
 * A cola das camadas (0.5.0): o gravador e as suítes da camada 3, da 2 e dos portões, exercitados de
 * ponta a ponta com um cliente falso que vai ao `globalThis.fetch` — a mesma costura dos servidores.
 */

import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { describe, expect, it } from "vitest";
import { gravarCasos, type CasoDeTool, type LimiteDaTool } from "../src/index.js";
import { camadaAoVivoLigada, suiteAoVivoDosCasos, suiteDeReproducao, suiteDeTamanho } from "../src/vitest.js";

const URL_FONTE = "https://fonte.exemplo/itens?q=agua";

/** Cliente falso: a "tool" lê a fonte pelo fetch global e devolve o JSON — como um servidor real. */
function clienteFalso(): {
  chamarTool: (n: string, a: Record<string, unknown>) => Promise<{ estruturado: unknown; texto: string }>;
  limitesDasTools: () => Promise<Map<string, LimiteDaTool>>;
  fechar: () => Promise<void>;
  fechado: () => number;
} {
  let fechamentos = 0;
  return {
    async chamarTool(nome, args) {
      const r = await fetch(`https://fonte.exemplo/itens?q=${String(args.q)}`);
      const j = (await r.json()) as { itens: string[] };
      const estruturado = { tool: nome, itens: j.itens, total: j.itens.length };
      return { estruturado, texto: JSON.stringify(estruturado) };
    },
    limitesDasTools: async () => new Map([["x_listar", { maximo: 50, padrao: 10, paginador: "offset" } satisfies LimiteDaTool]]),
    fechar: async () => {
      fechamentos++;
    },
    fechado: () => fechamentos,
  };
}

const CASOS: CasoDeTool[] = [
  {
    id: "listar-agua",
    tool: "x_listar",
    args: { q: "agua" },
    fontes: ["fonte"],
    protege: "a lista traz o item pedido",
    check: (s) => assert.ok((s as { itens: string[] }).itens.includes("agua mineral")),
  },
];

// Grava com a fonte falsa no fetch global, ANTES de registrar a suíte (topo do módulo).
const PASTA = mkdtempSync(join(tmpdir(), "cola-"));
const fetchOriginal = globalThis.fetch;
globalThis.fetch = (async (url: string | URL | Request) => {
  expect(String(url)).toBe(URL_FONTE);
  return new Response(JSON.stringify({ itens: ["agua mineral", "agua de coco"] }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;
const linhas: string[] = [];
const clienteDoGravador = clienteFalso();
const gravado = await gravarCasos({
  casos: [
    ...CASOS,
    { ...CASOS[0]!, id: "check-reprova", check: () => assert.fail("conteúdo errado") },
  ],
  cliente: clienteDoGravador,
  pasta: PASTA,
  log: (l) => linhas.push(l),
});
globalThis.fetch = fetchOriginal;

describe("gravarCasos", () => {
  it("grava o caso cujo check passa, recusa o que reprova, e fecha o cliente", () => {
    expect(gravado.escritos).toEqual(["listar-agua"]);
    expect(gravado.falhos.map((f) => f.id)).toEqual(["check-reprova"]);
    expect(readdirSync(PASTA)).toEqual(["listar-agua.json"]);
    expect(linhas.at(-1)).toContain("1 gravado(s), 1 falho(s)");
    expect(clienteDoGravador.fechado()).toBe(1);
  });

  it("filtros escolhem os casos pelo id", async () => {
    const r = await gravarCasos({ casos: CASOS, cliente: clienteFalso(), pasta: PASTA, filtros: ["nada"], log: () => {} });
    expect(r).toEqual({ escritos: [], falhos: [] });
  });
});

// A camada 3 de verdade, sobre a gravação acima — sem rede (a reprodução troca o fetch).
const clienteDaReproducao = clienteFalso();
suiteDeReproducao({ casos: CASOS, cliente: clienteDaReproducao, pasta: PASTA, campoDoTotal: { x_listar: "total" } });

describe("camada ao vivo", () => {
  it("INTEGRATION_TESTS liga a camada", () => {
    expect(camadaAoVivoLigada({ INTEGRATION_TESTS: "1" })).toBe(true);
    expect(camadaAoVivoLigada({ INTEGRATION_TESTS: "true" })).toBe(true);
    expect(camadaAoVivoLigada({})).toBe(false);
  });
});

// Ligada, com um `aoVivo` falso que só registra: prova que cada caso vira um teste com o endpoint do id.
const registrados: { nome: string; endpoint: string; timeout: number | undefined }[] = [];
const aoVivoFalso = (nome: string, _fn: () => Promise<void>, o: { endpoint: string; timeout?: number }) => {
  registrados.push({ nome, endpoint: o.endpoint, timeout: o.timeout });
  // Um `it` vazio no lugar do teste ao vivo: o describe precisa de teste, e aqui não há fonte.
  it(`(registrado) ${nome}`, () => {});
};
suiteAoVivoDosCasos({ casos: CASOS, cliente: clienteFalso(), aoVivo: aoVivoFalso, ligada: true });
await suiteDeTamanho({
  casos: [{ tool: "x_listar", args: { q: "agua", limit: 10 } }],
  cliente: clienteFalso(),
  aoVivo: aoVivoFalso,
  nomeDoLimite: "limit",
  ligada: true,
});

describe("suítes ao vivo registram um teste por caso", () => {
  it("camada 2 por id; portões de tamanho e de teto pelo limite anunciado", () => {
    expect(registrados).toEqual([
      { nome: "x_listar — a lista traz o item pedido", endpoint: "listar-agua", timeout: 160_000 },
      { nome: 'x_listar {"q":"agua","limit":10}', endpoint: "tamanho:x_listar", timeout: 160_000 },
      { nome: "teto x_listar limit=50", endpoint: "teto:x_listar", timeout: 160_000 },
    ]);
  });
});
