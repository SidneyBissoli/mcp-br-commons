import { describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/client";
import { fromJsonSchema, InMemoryTransport, McpServer } from "@modelcontextprotocol/server";

import { espelharTituloNasAnotacoes, toolsSemTituloNasAnotacoes } from "../src/anotacoes.js";

const vazio = fromJsonSchema({ type: "object", properties: {} });
const ok = async () => ({ content: [{ type: "text" as const, text: "ok" }] });

async function listar(server: McpServer) {
  const [cliente, servidor] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "teste", version: "0.0.0" });
  await Promise.all([server.connect(servidor), client.connect(cliente)]);
  try {
    return (await client.listTools()).tools;
  } finally {
    await client.close();
  }
}

describe("espelharTituloNasAnotacoes", () => {
  it("copia o title para annotations.title e preserva as outras dicas", async () => {
    const s = new McpServer({ name: "t", version: "1.0.0" });
    espelharTituloNasAnotacoes(s);
    s.registerTool(
      "a",
      { title: "Tool A", description: "a", inputSchema: vazio, annotations: { readOnlyHint: true } },
      ok,
    );
    const [a] = await listar(s);
    expect(a?.annotations).toEqual({ readOnlyHint: true, title: "Tool A" });
    expect(toolsSemTituloNasAnotacoes(await listar(s))).toEqual([]);
  });

  it("não inventa título para tool sem title, e a guarda a aponta", async () => {
    const s = new McpServer({ name: "t", version: "1.0.0" });
    espelharTituloNasAnotacoes(s);
    s.registerTool("sem", { description: "sem título", inputSchema: vazio }, ok);
    const [t] = await listar(s);
    expect(t?.annotations?.title).toBeUndefined();
    expect(toolsSemTituloNasAnotacoes([t!])).toEqual(["sem"]);
  });

  it("o title vence um annotations.title explícito diferente", async () => {
    const s = new McpServer({ name: "t", version: "1.0.0" });
    espelharTituloNasAnotacoes(s);
    s.registerTool(
      "a",
      { title: "Certo", description: "a", inputSchema: vazio, annotations: { title: "Velho" } },
      ok,
    );
    expect((await listar(s))[0]?.annotations?.title).toBe("Certo");
  });

  it("chamar duas vezes não embrulha duas vezes", async () => {
    const s = new McpServer({ name: "t", version: "1.0.0" });
    espelharTituloNasAnotacoes(s);
    const embrulhado = s.registerTool;
    espelharTituloNasAnotacoes(s);
    expect(s.registerTool).toBe(embrulhado);
  });

  it("tool registrada ANTES da chamada fica de fora, e a guarda pega", async () => {
    const s = new McpServer({ name: "t", version: "1.0.0" });
    s.registerTool("cedo", { title: "Cedo", description: "c", inputSchema: vazio }, ok);
    espelharTituloNasAnotacoes(s);
    s.registerTool("depois", { title: "Depois", description: "d", inputSchema: vazio }, ok);
    expect(toolsSemTituloNasAnotacoes(await listar(s))).toEqual(["cedo"]);
  });
});

describe("toolsSemTituloNasAnotacoes", () => {
  it("aponta títulos divergentes", () => {
    expect(
      toolsSemTituloNasAnotacoes([
        { name: "igual", title: "X", annotations: { title: "X" } },
        { name: "diverge", title: "X", annotations: { title: "Y" } },
        { name: "so-topo", title: "X" },
      ]),
    ).toEqual(["diverge", "so-topo"]);
  });
});
