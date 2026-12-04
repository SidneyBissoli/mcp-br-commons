/**
 * O ícone do servidor é declarado em TRÊS lugares que não podem discordar:
 *
 *   1. `worker/src/icon.ts` — os bytes, em base64, servidos pela rota pública
 *      `/icon.png` do Worker. É a FONTE: não há cópia em `assets/`;
 *   2. `src/server.ts` (raiz, roda no contêiner) — `serverInfo.icons`, o que
 *      todo cliente MCP vê no handshake;
 *   3. `server.json` (raiz) — o que o MCP Registry publica e o que os
 *      diretórios espelham (`icons[0]`).
 *
 * POR QUE ISTO EXISTE. Até 25/09/2026 este era o único servidor do portfólio
 * sem ícone: a landing já apontava `/icon.png` e o Worker respondia 404, o
 * `server.json` não declarava `icons` nem `websiteUrl`, e o mcpindex descontava
 * 10 pontos de completeness por isso (85 contra 95–100 dos irmãos). Com os três
 * lugares preenchidos, o modo de falha inverte: alguém edita um deles e não os
 * outros, e o handshake passa a anunciar uma imagem diferente da dos
 * diretórios. Nenhum lado dá erro; eles só discordam em silêncio.
 *
 * `mimeType` e `sizes` são conferidos contra o cabeçalho IHDR REAL do PNG. Um
 * manifesto que anuncia 512x512 servindo outra coisa é a mesma classe de
 * mentira que o output-contract pega nas respostas das tools. Nada aqui pina
 * literal além da URL pública, que é o que o manifesto promete a terceiros.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ICON_PNG_BASE64 } from "../src/icon.js";

const raizDoWorker = join(__dirname, "..");
const raizDoRepo = join(raizDoWorker, "..");

// Uint8Array + DataView, e não Buffer: este pacote é um Worker, e o `Buffer`
// que o TypeScript resolve aqui não tem os métodos do Node.
const bytesDoIcone = (): Uint8Array =>
  Uint8Array.from(atob(ICON_PNG_BASE64), (c) => c.charCodeAt(0));

const ASSINATURA_PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Dimensões lidas do cabeçalho IHDR do PNG — sem dependência de imagem. */
function dimensoesPng(buf: Uint8Array): { largura: number; altura: number } {
  if (!ASSINATURA_PNG.every((b, i) => buf[i] === b)) {
    throw new Error("não é um PNG");
  }
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  return { largura: dv.getUint32(16), altura: dv.getUint32(20) };
}


describe("ícone do servidor: bytes × rota", () => {
  it("os bytes embutidos são um PNG válido, e são a única cópia", () => {
    expect(() => dimensoesPng(bytesDoIcone())).not.toThrow();
    for (const copia of [join(raizDoRepo, "assets", "icon.png"), join(raizDoWorker, "assets", "icon.png")]) {
      expect(
        () => readFileSync(copia),
        "existe uma segunda cópia do ícone — worker/src/icon.ts é a fonte única",
      ).toThrow();
    }
  });

  it("é servido pelo próprio domínio, em rota pública ANTES da auth", () => {
    const indexTs = readFileSync(join(raizDoWorker, "src", "index.ts"), "utf8");
    const rota = indexTs.indexOf('url.pathname === "/icon.png"');
    const auth = indexTs.indexOf("checkAuth(");
    expect(rota).toBeGreaterThan(-1);
    expect(auth).toBeGreaterThan(-1);
    expect(rota, "a rota do ícone tem de vir ANTES da auth").toBeLessThan(auth);
  });

  it("o ícone cabe no teto de 1 MB do Smithery", () => {
    expect(bytesDoIcone().byteLength).toBeLessThan(1024 * 1024);
  });

  // Na INSTÂNCIA, acrescentar: server.json declara websiteUrl, icons ([0].src =
  // `${websiteUrl}/icon.png`, mimeType e sizes da imagem que existe) e remotes, e o serverInfo
  // do contêiner declara a mesma URL (o sih e o geosgb fazem isso no próprio icon.test.ts).
});
