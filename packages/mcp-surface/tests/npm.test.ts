import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { afterEach, describe, expect, it } from "vitest";

import { esperarVersaoNoNpm, lerVersaoNoNpm, urlDaVersao } from "../src/index.js";

let servidor: Server | undefined;
afterEach(() => servidor?.close());

/** Registro falso: a versão aparece na `aparece`-ésima consulta ao documento DELA. */
async function registroFalso(aparece: number): Promise<{ base: string; caminhos: string[] }> {
  const caminhos: string[] = [];
  servidor = createServer((req, res) => {
    caminhos.push(req.url!);
    if (req.url === "/@escopo%2Fpacote/1.2.3" && caminhos.length >= aparece) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ version: "1.2.3", mcpName: "io.github.x/y", dist: { attestations: { url: "u" } } }));
      return;
    }
    res.writeHead(404).end("{}");
  });
  await new Promise<void>(r => servidor!.listen(0, "127.0.0.1", r));
  return { base: `http://127.0.0.1:${(servidor!.address() as AddressInfo).port}`, caminhos };
}

describe("urlDaVersao", () => {
  it("escapa como o url.PathEscape do validador do registro: / do escopo vira %2F, @ fica", () => {
    expect(urlDaVersao("@escopo/pacote", "1.2.3")).toBe("https://registry.npmjs.org/@escopo%2Fpacote/1.2.3");
    expect(urlDaVersao("senado-br-mcp", "4.1.5", "http://r/")).toBe("http://r/senado-br-mcp/4.1.5");
  });
});

describe("esperarVersaoNoNpm", () => {
  it("consulta o documento da VERSÃO (nunca o do pacote) até ele responder", async () => {
    const { base, caminhos } = await registroFalso(3);
    const r = await esperarVersaoNoNpm({ pacote: "@escopo/pacote", versao: "1.2.3", registro: base, intervaloMs: 1 });
    expect(r).toEqual({ atestada: true, mcpName: "io.github.x/y" });
    expect(caminhos).toEqual(Array(3).fill("/@escopo%2Fpacote/1.2.3"));
  });

  it("devolve o último motivo quando o prazo acaba; prazo 0 = uma consulta", async () => {
    const { base, caminhos } = await registroFalso(99);
    const r = await lerVersaoNoNpm({ pacote: "@escopo/pacote", versao: "1.2.3", registro: base });
    expect(r).toMatch(/respondeu 404/);
    const r0 = await esperarVersaoNoNpm({ pacote: "@escopo/pacote", versao: "1.2.3", registro: base, prazoMs: 0 });
    expect(r0).toMatch(/respondeu 404/);
    expect(caminhos).toHaveLength(2);
  });
});
