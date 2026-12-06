import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { achatarOverrides, avaliarOverrides, type LockfileNpm } from "../src/index.js";
import { suiteDosOverrides } from "../src/vitest.js";

const subset = (createRequire(import.meta.url)("semver") as { subset: (a: string, b: string) => boolean }).subset;
const primeiro = <T>(x: T[]): T => {
  if (x[0] === undefined) throw new Error("lista vazia");
  return x[0];
};
const lock = (packages: LockfileNpm["packages"]): LockfileNpm => ({ packages });

describe("achatarOverrides", () => {
  it("topo, aninhado, aninhado em dois níveis, pai com faixa e a chave '.'", () => {
    const o = achatarOverrides({
      overrides: { ws: "^8.23.0", exceljs: { minimatch: "^11.0.1" }, "a@^1": { b: { c: "^2.0.0" } }, d: { ".": "^3.0.0", e: "^1.0.0" } },
    });
    expect(o.map((x) => [x.rotulo, x.faixa])).toEqual([
      ["ws", "^8.23.0"],
      ["exceljs > minimatch", "^11.0.1"],
      ["a > b > c", "^2.0.0"],
      ["d", "^3.0.0"],
      ["d > e", "^1.0.0"],
    ]);
    expect(achatarOverrides({})).toEqual([]);
  });
});

describe("avaliarOverrides", () => {
  it("necessário quando algum pacote ainda pede fora da faixa do override", () => {
    const a = primeiro(avaliarOverrides(
      { overrides: { ws: "^8.23.0" } },
      lock({ "": {}, "node_modules/miniflare": { dependencies: { ws: "8.18.0" } }, "node_modules/ws": {} }),
      subset,
    ));
    expect(a.estado).toBe("necessario");
    expect(a.precisam).toEqual([{ quem: "miniflare", faixa: "8.18.0" }]);
  });

  it("redundante quando todo pedido já cabe na faixa — e a mensagem diz o que remover", () => {
    const a = primeiro(avaliarOverrides(
      { overrides: { ws: "^8.23.0" } },
      lock({ "": {}, "node_modules/miniflare": { dependencies: { ws: "^8.23.1" } }, "node_modules/ws": {} }),
      subset,
    ));
    expect(a.estado).toBe("redundante");
    expect(a.mensagem).toMatch(/o terceiro consertou.*miniflare \^8\.23\.1.*Remova o override ws/);
  });

  it("órfão quando ninguém puxa; a raiz e o workspace não contam como pedido", () => {
    const a = primeiro(avaliarOverrides(
      { overrides: { ws: "^8.23.0" } },
      lock({
        "": { dependencies: { ws: "^7.0.0" } },
        "packages/x": { dependencies: { ws: "^7.0.0" } },
        "node_modules/@s/x": { link: true },
      }),
      subset,
    ));
    expect(a.estado).toBe("orfao");
  });

  it("peer opcional não conta; peer obrigatório conta", () => {
    const base = (opcional: boolean) =>
      avaliarOverrides(
        { overrides: { ws: "^8.23.0" } },
        lock({
          "": {},
          "node_modules/a": { peerDependencies: { ws: "^7" }, peerDependenciesMeta: { ws: { optional: opcional } } },
          "node_modules/b": { dependencies: { ws: "^8.24.0" } },
        }),
        subset,
      )[0]?.estado;
    expect(base(true)).toBe("redundante");
    expect(base(false)).toBe("necessario");
  });

  it("aninhado: só a subárvore do pai conta, resolvida como o Node (a forma do exceljs > minimatch do senado)", () => {
    const l = lock({
      "": {},
      "node_modules/exceljs": { dependencies: { archiver: "^5" } },
      "node_modules/archiver": { dependencies: { minimatch: "^5.1.0" } },
      "node_modules/minimatch": {},
      "node_modules/outro": { dependencies: { minimatch: "^3.0.0" } }, // fora da subárvore
    });
    expect(avaliarOverrides({ overrides: { exceljs: { minimatch: "^11.0.1" } } }, l, subset)[0]?.estado).toBe("necessario");
    l.packages["node_modules/archiver"]!.dependencies = { minimatch: "^11.0.2" };
    expect(avaliarOverrides({ overrides: { exceljs: { minimatch: "^11.0.1" } } }, l, subset)[0]?.estado).toBe("redundante");
  });

  it("faixa que o semver não entende mantém o remendo (na dúvida, necessário)", () => {
    const a = primeiro(avaliarOverrides(
      { overrides: { ws: "^8.23.0" } },
      lock({ "": {}, "node_modules/a": { dependencies: { ws: "github:websockets/ws" } } }),
      subset,
    ));
    expect(a.estado).toBe("necessario");
  });
});

// A suíte pronta, contra a fixture: minimatch é necessário (archiver pede ^5.1.0); exceljs > glob é
// redundante e fica de propósito (`mantidos`).
suiteDosOverrides({
  raiz: join(import.meta.dirname, "fixtures", "overrides"),
  mantidos: { "exceljs > glob": "fixture: exceção declarada" },
});
