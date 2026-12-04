/**
 * O entrypoint (src/index.ts) nos métodos que NÃO vão ao contêiner. Sem o binding `MCP` no env,
 * qualquer pedido que chegasse ao proxy voltaria 503 ("container binding unavailable"). O 405
 * prova que a borda respondeu sozinha, sem acordar nada.
 */

import { describe, expect, it } from "vitest";

import worker from "../src/index.js";
import { SERVER_CONFIG } from "../src/config.js";

const HOST = SERVER_CONFIG.allowedHostnames[0]!;
const ctx = { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext;

const pedir = (method: string, headers: Record<string, string> = {}) =>
  worker.fetch(new Request(`https://${HOST}${SERVER_CONFIG.mcpRoute}`, { method, headers: { Host: HOST, ...headers } }), {}, ctx);

describe("/mcp — só POST vai ao contêiner", () => {
  for (const [method, headers] of [
    ["GET", { Accept: "text/event-stream" }],
    ["GET", { Accept: "text/html" }],
    ["DELETE", {}],
  ] as const) {
    it(`${method} ${headers.Accept ?? ""} → 405 JSON-RPC na borda, com Allow: POST`, async () => {
      const r = await pedir(method, headers);
      expect(r.status).toBe(405);
      expect(r.headers.get("Allow")).toBe("POST, OPTIONS");
      expect(await r.json()).toEqual({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed." }, id: null });
    });
  }

  it("POST segue para o proxy (sem binding: 503, prova de que passou da checagem de método)", async () => {
    const r = await pedir("POST", { "Content-Type": "application/json" });
    expect(r.status).toBe(503);
  });

  it("OPTIONS continua sendo o preflight na borda", async () => {
    expect((await pedir("OPTIONS")).status).toBe(204);
  });
});
