import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fromJsonSchema, McpServer } from "@modelcontextprotocol/server";
import {
  LIMITE_SEM_COMPRESSAO,
  algum,
  argsDoTeto,
  casosSemGravacao,
  citamToolInexistente,
  contem,
  escreverGravacao,
  gravacoesOrfas,
  gravarFetch,
  guardaDeModo,
  lerGravacao,
  limiteSemPaginador,
  limitesAnunciados,
  objetosSemTotal,
  reproduzirFetch,
  semCobertura,
  soCodigo,
  todos,
  type Gravacao,
} from "../src/index.js";
import { criarClienteDeTeste } from "../src/cliente.js";

const fetchOriginal = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = fetchOriginal;
});

describe("casos: ajudantes de asserção", () => {
  it("algum, todos e contem passam e falham com mensagem útil", () => {
    expect(() => algum([1, 2], (x) => x === 2, "lista")).not.toThrow();
    expect(() => algum([1], (x) => x === 2, "lista")).toThrow(/nenhum elemento casou/);
    expect(() => todos([2, 4], (x) => x % 2 === 0, "pares")).not.toThrow();
    expect(() => todos([2, 3], (x) => x % 2 === 0, "pares")).toThrow(/1 elemento\(s\) fora do critério — 3/);
    expect(() => todos([], () => true, "vazia")).toThrow(/não vazia/);
    expect(() => contem("abc", "b", "t")).not.toThrow();
    expect(() => contem("abc", "z", "t")).toThrow(/não contém "z"/);
  });
});

describe("gravação e reprodução pelo fetch", () => {
  it("grava método, URL, corpo e resposta (JSON e texto); reproduz casando por chave e acusa sobra e falta", async () => {
    globalThis.fetch = (async (input: Parameters<typeof fetch>[0]) => {
      const u = String(input);
      return u.endsWith("/json")
        ? new Response(JSON.stringify({ a: 1 }), { status: 200, headers: { "content-type": "application/json" } })
        : new Response("<html>oi</html>", { status: 200, headers: { "content-type": "text/html" } });
    }) as typeof fetch;
    const g = gravarFetch();
    await fetch("https://x.test/json");
    await fetch("https://x.test/html", { method: "POST", body: "q=1" });
    g.parar();
    expect(g.interacoes).toEqual([
      { metodo: "GET", url: "https://x.test/json", status: 200, contentType: "application/json", json: { a: 1 } },
      { metodo: "POST", url: "https://x.test/html", corpoPedido: "q=1", status: 200, contentType: "text/html", texto: "<html>oi</html>" },
    ]);

    const r = reproduzirFetch(g.interacoes);
    expect(await (await fetch("https://x.test/json")).json()).toEqual({ a: 1 });
    await expect(fetch("https://x.test/nova")).rejects.toThrow(/pedido sem gravação/);
    r.parar();
    expect(r.naoGravados).toEqual(["GET https://x.test/nova"]);
    expect(r.pendentes()).toEqual(["POST https://x.test/html q=1"]);
  });

  it("grava em .json abaixo do limite e em .json.gz acima; lerGravacao lê os dois", () => {
    const dir = mkdtempSync(join(tmpdir(), "grav-"));
    const pequeno: Gravacao = { caso: "p", tool: "t", args: {}, gravadoEm: "2026-12-02T00:00:00Z", interacoes: [] };
    expect(escreverGravacao(join(dir, "p"), pequeno)).toMatch(/p\.json$/);
    const grande: Gravacao = { ...pequeno, caso: "g", interacoes: [{ metodo: "GET", url: "u", status: 200, texto: "x".repeat(LIMITE_SEM_COMPRESSAO + 1) }] };
    expect(escreverGravacao(join(dir, "g"), grande)).toMatch(/g\.json\.gz$/);
    expect(lerGravacao(join(dir, "p"))?.caso).toBe("p");
    expect(lerGravacao(join(dir, "g"))?.interacoes[0]?.texto?.length).toBe(LIMITE_SEM_COMPRESSAO + 1);
    expect(lerGravacao(join(dir, "nao-existe"))).toBeUndefined();
    expect(existsSync(join(dir, "g.json"))).toBe(false);
  });
});

describe("cobertura", () => {
  it("sem cobertura, citação de tool inexistente, gravação faltando e órfã", () => {
    expect(semCobertura(["a", "b", "c"], ["a", "c"])).toEqual(["b"]);
    expect(citamToolInexistente(["a", "b"], ["a", "z", "z"])).toEqual(["z"]);
    expect(casosSemGravacao(["c1", "c2"], (id) => id === "c1")).toEqual(["c2"]);
    expect(gravacoesOrfas(["c1.json", "velho.json.gz"], ["c1"])).toEqual(["velho"]);
  });

  it("limite sem paginador; exceção com motivo; exceção morta", () => {
    const limites = new Map([
      ["com", { maximo: 100, paginador: "pagina" as const }],
      ["sem", { maximo: 100 }],
      ["excecao", { maximo: 500 }],
    ]);
    expect(limiteSemPaginador(limites, { excecao: "medido", com: "não precisa mais" })).toEqual({ semPagina: ["sem"], excecoesMortas: ["com"] });
  });
});

describe("tamanho", () => {
  it("limitesAnunciados lê máximo, padrão e paginador do JSON Schema; argsDoTeto usa o máximo", () => {
    const tools = [
      { name: "a", inputSchema: { properties: { limite: { maximum: 120, default: 20 }, pagina: {} } } },
      { name: "b", inputSchema: { properties: { limite: { maximum: 50 } } } },
      { name: "c", inputSchema: { properties: { q: {} } } },
      { name: "d" },
    ];
    const l = limitesAnunciados(tools);
    expect([...l.entries()]).toEqual([
      ["a", { maximo: 120, padrao: 20, paginador: "pagina" }],
      ["b", { maximo: 50 }],
    ]);
    expect(argsDoTeto({ tool: "a", args: { x: 1 } }, l.get("a")!)).toEqual({ x: 1, limite: 120 });
    expect(argsDoTeto({ tool: "a", args: { x: 1 }, teto: { modo: "detalhe" } }, l.get("a")!)).toEqual({ modo: "detalhe", limite: 120 });
  });
});

describe("nomes de parâmetro configuráveis (0.2.0 — o medical usa max_results e total_count)", () => {
  it("limitesAnunciados e argsDoTeto com outro nome de limite e de paginador", () => {
    const tools = [
      { name: "en", inputSchema: { properties: { max_results: { maximum: 100, default: 25 }, offset: {} } } },
      { name: "pt", inputSchema: { properties: { limite: { maximum: 50 } } } },
    ];
    const l = limitesAnunciados(tools, { limite: "max_results", paginadores: ["offset"] });
    expect([...l.entries()]).toEqual([["en", { maximo: 100, padrao: 25, paginador: "offset" }]]);
    expect(argsDoTeto({ tool: "en", args: { q: "x" } }, l.get("en")!, "max_results")).toEqual({ q: "x", max_results: 100 });
  });

  it("objetosSemTotal com outra chave de contagem e de total", () => {
    const src = `export function registerX(server) {
  server.tool(
    "x_busca",
    "d",
    {},
    async () => ({ returned: r.length, results: r }),
  );
}
`;
    const opcoes = { chaveDaContagem: "returned", chavesDoTotal: ["total_count", "total"] };
    expect(objetosSemTotal("x.ts", src, opcoes)).toHaveLength(1);
    expect(objetosSemTotal("x.ts", src.replace("returned: r.length,", "returned: r.length, total_count: n,"), opcoes)).toEqual([]);
    // Com os padrões, `returned` não é a chave da contagem: nada a acusar.
    expect(objetosSemTotal("x.ts", src)).toEqual([]);
  });
});

describe("guarda estática de total", () => {
  const src = `export function registerX(server) {\n  server.tool(\n    "x_lista",\n    "d",\n    {},\n    async (params) => {\n      const s = "count: 1 // não conta";\n      return resultWithProvenance({ count: itens.length, itens, aviso: \`\${a ? "{" : "}"}\` }, prov);\n    },\n  );\n}\n`;

  it("acha o objeto com count e sem total, com a tool dona e a linha", () => {
    expect(objetosSemTotal("x.ts", src)).toEqual([{ arquivo: "x.ts", linha: 8, tool: "x_lista", funcao: null }]);
  });

  it("total, ou espalhamento do paginador, absolve; espalhamento condicional não", () => {
    expect(objetosSemTotal("x.ts", src.replace("count: itens.length,", "total: n, count: itens.length,"))).toEqual([]);
    expect(objetosSemTotal("x.ts", src.replace("count: itens.length,", "...pagina, count: itens.length,"))).toEqual([]);
    expect(objetosSemTotal("x.ts", src.replace("count: itens.length,", "...(c ? { total: 1 } : {}), count: itens.length,"))).toHaveLength(1);
  });

  it("fora de handler sai com o nome da função; espalhamento do paginador é configurável", () => {
    const aux = `export function montarLista(x) {\n  return { count: x.length, x };\n}\n`;
    expect(objetosSemTotal("a.ts", aux)).toEqual([{ arquivo: "a.ts", linha: 2, tool: null, funcao: "montarLista" }]);
    const proprio = `export function montar(x) {\n  return { ...minhaPagina, count: x.length };\n}\n`;
    expect(objetosSemTotal("a.ts", proprio)).toHaveLength(1);
    expect(objetosSemTotal("a.ts", proprio, { espalhamentoDoPaginador: /\.\.\.minhaPagina\b/ })).toEqual([]);
  });

  it("soCodigo apaga strings, templates e comentários sem mudar posições", () => {
    const t = 'a = "x{y"; // {z\nb = `t${ {k:1} }u`;';
    const c = soCodigo(t);
    expect(c.length).toBe(t.length);
    expect(c).not.toContain("x{y");
    expect(c).not.toContain("{z");
  });
});

describe("guarda de parâmetro de modo", () => {
  const esquemas = new Map<string, Record<string, { description?: string }>>([
    ["t", { cod: { description: "efetivo apenas em tipo=autoria" }, q: { description: "busca" }, fim: { description: "ignorado no modo resumo" } }],
  ]);
  it("pede regra para o que a descrição diz depender do modo; aceita exceção; acusa exceção morta e órfã", () => {
    expect(guardaDeModo(esquemas, { t: ["cod"] })).toEqual({ semRegra: ["t.fim"], excecoesMortas: [], orfas: [] });
    expect(guardaDeModo(esquemas, { t: ["cod"] }, { "t.fim": "motivo" }).semRegra).toEqual([]);
    expect(guardaDeModo(esquemas, { t: ["cod", "fim"] }, { "t.q": "motivo" })).toEqual({ semRegra: [], excecoesMortas: ["t.q"], orfas: [] });
    expect(guardaDeModo(esquemas, { t: ["cod", "fim", "sumiu"] }).orfas).toEqual(["t.sumiu"]);
  });
});

describe("cliente de teste", () => {
  function servidor(): McpServer {
    const s = new McpServer({ name: "teste", version: "0.0.0" });
    s.registerTool(
      "listar",
      {
        description: "lista",
        inputSchema: fromJsonSchema({
          type: "object",
          properties: {
            limite: { type: "integer", maximum: 50, default: 10, description: "máximo" },
            pagina: { type: "integer", description: "página" },
          },
        }),
      },
      async (args) => ({
        content: [{ type: "text", text: `ok ${String((args as { limite?: unknown }).limite ?? "")}` }],
        structuredContent: { count: 1, total: 1 },
      }),
    );
    s.registerTool(
      "falhar",
      { description: "falha", inputSchema: fromJsonSchema({ type: "object", properties: {} }) },
      async () => ({ content: [{ type: "text", text: "deu ruim" }], isError: true }),
    );
    return s;
  }

  it("chama a tool como cliente, lista nomes, limites e esquemas; erroDaTool reescreve a falha", async () => {
    let antes = 0;
    const c = criarClienteDeTeste({
      criarServidor: servidor,
      antesDeCadaChamada: () => antes++,
      erroDaTool: (e) => new Error(`reescrito: ${(e as Error).message}`),
    });
    try {
      const r = await c.chamarTool("listar", { limite: 5 });
      expect(r).toEqual({ isError: false, estruturado: { count: 1, total: 1 }, texto: "ok 5" });
      expect(antes).toBe(1);
      expect(await c.nomesDasTools()).toEqual(["falhar", "listar"]);
      expect([...(await c.limitesDasTools()).entries()]).toEqual([["listar", { maximo: 50, padrao: 10, paginador: "pagina" }]]);
      expect((await c.esquemasDasTools()).get("listar")?.limite?.description).toBe("máximo");
      await expect(c.chamarTool("falhar", {})).rejects.toThrow(/^reescrito: falhar respondeu isError: deu ruim/);
    } finally {
      await c.fechar();
    }
  });

  it("nomesDosParametros: o cliente lê o teto de quem chama o parâmetro de limit/offset", async () => {
    const servidorEn = () => {
      const s = new McpServer({ name: "en", version: "0.0.0" });
      s.registerTool(
        "get_data",
        {
          description: "dados",
          inputSchema: fromJsonSchema({
            type: "object",
            properties: { limit: { type: "integer", maximum: 75, default: 50 }, offset: { type: "integer" } },
          }),
        },
        async () => ({ content: [{ type: "text", text: "ok" }] }),
      );
      return s;
    };
    const semNomes = criarClienteDeTeste({ criarServidor: servidorEn });
    const comNomes = criarClienteDeTeste({
      criarServidor: servidorEn,
      nomesDosParametros: { limite: "limit", paginadores: ["offset"] },
    });
    try {
      expect((await semNomes.limitesDasTools()).size).toBe(0);
      expect([...(await comNomes.limitesDasTools()).entries()]).toEqual([
        ["get_data", { maximo: 75, padrao: 50, paginador: "offset" }],
      ]);
    } finally {
      await semNomes.fechar();
      await comNomes.fechar();
    }
  });
});
