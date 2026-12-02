import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { escreverGravacao, problemasDeCobertura, problemasDeGravacao, type Gravacao } from "../src/index.js";

const TOOLS = ["a_contar", "a_listar", "a_obter"];

describe("problemasDeCobertura", () => {
  it("tudo coberto = vazio", () => {
    expect(
      problemasDeCobertura(TOOLS, [
        { onde: "casos", cobre: TOOLS, ids: ["c1", "c2", "c3"] },
        { onde: "4a", cobre: [["a_contar", "a_obter"], ["a_listar"]].flat() },
        { onde: "4b", cobre: TOOLS, cita: [...TOOLS, "a_contar"] },
      ]),
    ).toEqual([]);
  });

  it("acusa tool sem item, tool citada inexistente e id repetido, dizendo a tabela", () => {
    expect(
      problemasDeCobertura(TOOLS, [
        { onde: "tests/casos.ts", cobre: ["a_contar", "a_velha"], ids: ["x", "y", "x"] },
        { onde: "evals/answers.ts", cobre: TOOLS, cita: [...TOOLS, "a_sumiu"] },
      ]),
    ).toEqual([
      "tests/casos.ts: nenhum item para a_listar",
      "tests/casos.ts: nenhum item para a_obter",
      "tests/casos.ts: cita tool que não existe — a_velha",
      "tests/casos.ts: id repetido — x",
      "evals/answers.ts: cita tool que não existe — a_sumiu",
    ]);
  });

  it("aceita iteráveis de uma passada só (gerador) sem perder a checagem inversa", () => {
    function* gerar() {
      yield "a_contar";
      yield "a_fantasma";
    }
    expect(problemasDeCobertura(["a_contar"], [{ onde: "t", cobre: gerar() }])).toEqual(["t: cita tool que não existe — a_fantasma"]);
  });

  it("tools/list vazio não passa no vazio", () => {
    expect(problemasDeCobertura([], [{ onde: "t", cobre: [] }])).toEqual([
      "tools/list devolveu 0 tool(s), mínimo 1 — a guarda passaria no vazio",
    ]);
    expect(problemasDeCobertura(TOOLS, [], { minimoDeTools: 12 })[0]).toMatch(/devolveu 3 tool\(s\), mínimo 12/);
  });
});

describe("problemasDeGravacao", () => {
  const gravacao = (caso: string, tool: string, args: Record<string, unknown>): Gravacao => ({
    caso,
    tool,
    args,
    gravadoEm: "2026-12-02T00:00:00Z",
    interacoes: [],
  });

  it("em dia = vazio; pasta ausente = só os casos sem gravação", () => {
    const pasta = mkdtempSync(join(tmpdir(), "grav-"));
    escreverGravacao(join(pasta, "c1"), gravacao("c1", "a_contar", { ano: 2023 }));
    expect(problemasDeGravacao({ pasta, casos: [{ id: "c1", tool: "a_contar", args: { ano: 2023 } }] })).toEqual([]);
    expect(problemasDeGravacao({ pasta: join(pasta, "nao-existe"), casos: [{ id: "c1", tool: "a_contar", args: {} }] })).toEqual([
      "c1: sem gravação — npm run fixtures:record -- c1",
    ]);
  });

  it("acusa caso sem gravação, gravação de outra chamada, órfã e duplicada em .json e .json.gz", () => {
    const pasta = mkdtempSync(join(tmpdir(), "grav-"));
    escreverGravacao(join(pasta, "mudou"), gravacao("mudou", "a_contar", { ano: 2022 }));
    escreverGravacao(join(pasta, "orfa"), gravacao("orfa", "a_listar", {}));
    escreverGravacao(join(pasta, "dupla"), gravacao("dupla", "a_obter", { id: 1 }));
    writeFileSync(join(pasta, "dupla.json.gz"), gzipSync(JSON.stringify(gravacao("dupla", "a_obter", { id: 1 }))));
    writeFileSync(join(pasta, "LEIA.md"), "não é gravação");
    expect(
      problemasDeGravacao({
        pasta,
        comandoDeGravar: (id) => `gravar ${id}`,
        casos: [
          { id: "falta", tool: "a_contar", args: {} },
          { id: "mudou", tool: "a_contar", args: { ano: 2023 } },
          { id: "dupla", tool: "a_obter", args: { id: 1 } },
        ],
      }),
    ).toEqual([
      "falta: sem gravação — gravar falta",
      'mudou: gravado para a_contar {"ano":2022} — o caso mudou, regravar: gravar mudou',
      "orfa: gravação sem caso — apagar",
      "dupla: gravado em .json E .json.gz — apagar o velho",
    ]);
  });
});
