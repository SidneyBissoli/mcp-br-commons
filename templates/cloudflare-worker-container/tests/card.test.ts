/**
 * Server card (src/card.ts): vem do contêiner quando ele responde, e da lista estática quando não,
 * na mesma forma, sem 500 e sem cachear o fallback.
 *
 * O "contêiner" aqui é um servidor JSON-RPC mínimo em processo. Na INSTÂNCIA, trocar pelo handler
 * real do servidor quando ele roda em Node (o sih usa o `createServer` do build da raiz) ou manter
 * este dublê e provar a superfície real no CI de deploy (`mcp-surface verificar`).
 */

import { afterEach, describe, expect, it } from "vitest";

import { _resetServerCard, getServerCard } from "../src/card.js";
import { SERVER_CONFIG, TOOLS } from "../src/config.js";

afterEach(() => _resetServerCard());

const VERSAO_DO_CONTEINER = "9.9.9";

/** Responde initialize e tools/list; o resto, método inexistente — como um servidor só de tools. */
async function container(req: Request): Promise<Response> {
  const { id, method } = (await req.json()) as { id: number; method: string };
  const result =
    method === "initialize"
      ? {
          protocolVersion: "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: SERVER_CONFIG.name, version: VERSAO_DO_CONTEINER },
        }
      : method === "tools/list"
        ? { tools: TOOLS.map((t) => ({ name: t.name, title: t.title, inputSchema: { type: "object" } })) }
        : undefined;
  const corpo = result ? { jsonrpc: "2.0", id, result } : { jsonrpc: "2.0", id, error: { code: -32601, message: "Method not found" } };
  return new Response(JSON.stringify(corpo), { headers: { "content-type": "application/json" } });
}

describe("getServerCard — contêiner respondendo", () => {
  it("serverInfo e ferramentas vêm do contêiner, com a autenticação do config", async () => {
    const card = JSON.parse(await getServerCard(container)) as Record<string, unknown>;
    const serverInfo = card.serverInfo as Record<string, unknown>;
    expect(serverInfo.name).toBe(SERVER_CONFIG.name);
    expect(serverInfo.version).toBe(VERSAO_DO_CONTEINER);
    expect(card.authentication).toEqual({ required: SERVER_CONFIG.authRequired });
    expect(card.source).toBeUndefined();
    expect((card.tools as { name: string }[]).map((t) => t.name).sort()).toEqual(TOOLS.map((t) => t.name).sort());
  });

  it("cacheia o card do contêiner: a segunda chamada não bate no contêiner", async () => {
    let chamadas = 0;
    const f = (req: Request) => {
      chamadas++;
      return container(req);
    };
    await getServerCard(f);
    const depoisDaPrimeira = chamadas;
    expect(depoisDaPrimeira).toBeGreaterThan(0);
    await getServerCard(f);
    expect(chamadas).toBe(depoisDaPrimeira);
  });
});

describe("getServerCard — contêiner fora", () => {
  it("cai na lista estática, na forma da Smithery, e diz isso", async () => {
    const card = JSON.parse(
      await getServerCard(() => Promise.reject(new Error("cold start estourou"))),
    ) as Record<string, unknown>;
    expect(card.serverInfo).toEqual({
      name: SERVER_CONFIG.name,
      version: SERVER_CONFIG.version,
      websiteUrl: SERVER_CONFIG.websiteUrl,
    });
    expect(card.authentication).toEqual({ required: SERVER_CONFIG.authRequired });
    expect(card.tools).toEqual(TOOLS.map((t) => ({ name: t.name, title: t.title })));
    expect(card.source).toBe("static");
    expect(card).not.toHaveProperty("name");
    expect(card).not.toHaveProperty("version");
  });

  it("erro JSON-RPC no initialize também cai no fallback", async () => {
    const card = JSON.parse(
      await getServerCard(async () =>
        new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32600, message: "x" } }), {
          headers: { "content-type": "application/json" },
        }),
      ),
    ) as Record<string, unknown>;
    expect(card.source).toBe("static");
  });

  it("NÃO cacheia o fallback: quando o contêiner voltar, o card volta com ele", async () => {
    let fora = true;
    const f = (req: Request) => (fora ? Promise.reject(new Error("fora")) : container(req));
    expect(JSON.parse(await getServerCard(f)).source).toBe("static");
    fora = false;
    const card = JSON.parse(await getServerCard(f)) as Record<string, unknown>;
    expect(card.source).toBeUndefined();
    expect((card.serverInfo as Record<string, unknown>).version).toBe(VERSAO_DO_CONTEINER);
  });
});
