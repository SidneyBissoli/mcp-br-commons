/**
 * A renovação contra um SQLite DE VERDADE (`node:sqlite`, o motor do D1), com um adaptador que roda o
 * `batch` numa transação, como o D1: ou entra tudo, ou nada.
 */

import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  CatalogoRecusado,
  comandosDeSubstituicao,
  conferirTamanho,
  renovarCatalogo,
  type BancoD1,
  type ComandoD1,
} from "../src/index.js";

function bancoSqlite(): { db: BancoD1; sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(":memory:");
  const comando = (sql: string, valores: unknown[] = []): ComandoD1 & { executar(): void } => ({
    bind: (...v: unknown[]) => comando(sql, v),
    first: async <T>() => (sqlite.prepare(sql).get(...(valores as SQLInputValue[])) ?? null) as T | null,
    executar: () => void sqlite.prepare(sql).run(...(valores as SQLInputValue[])),
  });
  const db: BancoD1 = {
    prepare: (sql) => comando(sql),
    batch: async (cs) => {
      sqlite.exec("BEGIN");
      try {
        for (const c of cs) (c as ReturnType<typeof comando>).executar();
        sqlite.exec("COMMIT");
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
      return [];
    },
  };
  return { db, sqlite };
}

const ESQUEMA = "CREATE TABLE IF NOT EXISTS itens (code TEXT PRIMARY KEY, name TEXT NOT NULL)";
const linhas = (n: number, prefixo = "I"): string[][] => Array.from({ length: n }, (_, i) => [`${prefixo}${i}`, `nome ${i}`]);
const nomes = (s: DatabaseSync): string[] => s.prepare("SELECT code FROM itens ORDER BY code").all().map((r) => String(r.code));

describe("conferirTamanho", () => {
  it("recusa abaixo do piso absoluto e encolhimento além da fração", () => {
    expect(() => conferirTamanho("itens", 50, 0, { minimo: 100 })).toThrow(CatalogoRecusado);
    expect(() => conferirTamanho("itens", 800, 1000, { minimo: 100 })).toThrow(/encolheu de 1000 para 800 \(> 10%\)/);
    expect(() => conferirTamanho("itens", 950, 1000, { minimo: 100 })).not.toThrow();
    expect(() => conferirTamanho("itens", 600, 1000, { minimo: 100, fracaoMinima: 0.5 })).not.toThrow();
  });

  it("catálogo que CRESCE sempre passa, e banco vazio não tem piso relativo", () => {
    expect(() => conferirTamanho("itens", 5302, 5063, { minimo: 1000 })).not.toThrow();
    expect(() => conferirTamanho("itens", 120, 0, { minimo: 100 })).not.toThrow();
  });
});

describe("renovarCatalogo", () => {
  it("D1 novo (tabela inexistente) conta 0 e cria pelo esquema", async () => {
    const { db, sqlite } = bancoSqlite();
    const r = await renovarCatalogo(db, {
      partes: [{ tabela: "itens", novas: 3, minimo: 1 }],
      comandos: () => [db.prepare(ESQUEMA), ...comandosDeSubstituicao(db, "itens", ["code", "name"], linhas(3))],
    });
    expect(r.partes).toEqual([{ tabela: "itens", antes: 0, depois: 3 }]);
    expect(nomes(sqlite)).toEqual(["I0", "I1", "I2"]);
  });

  it("troca o conteúdo inteiro: o que saiu da fonte sai do banco", async () => {
    const { db, sqlite } = bancoSqlite();
    sqlite.exec(ESQUEMA);
    for (const [c, n] of linhas(3, "VELHO")) sqlite.prepare("INSERT INTO itens VALUES (?, ?)").run(c!, n!);
    await renovarCatalogo(db, {
      partes: [{ tabela: "itens", novas: 3, minimo: 1 }],
      comandos: () => comandosDeSubstituicao(db, "itens", ["code", "name"], linhas(3, "NOVO")),
    });
    expect(nomes(sqlite)).toEqual(["NOVO0", "NOVO1", "NOVO2"]);
  });

  it("recusado pela guarda: o banco fica INTACTO e nenhum comando roda", async () => {
    const { db, sqlite } = bancoSqlite();
    sqlite.exec(ESQUEMA);
    for (const [c, n] of linhas(10)) sqlite.prepare("INSERT INTO itens VALUES (?, ?)").run(c!, n!);
    let montou = false;
    await expect(
      renovarCatalogo(db, {
        partes: [{ tabela: "itens", novas: 2, minimo: 1 }],
        comandos: () => ((montou = true), comandosDeSubstituicao(db, "itens", ["code", "name"], linhas(2))),
      }),
    ).rejects.toThrow(CatalogoRecusado);
    expect(montou).toBe(false);
    expect(nomes(sqlite)).toHaveLength(10);
  });

  it("uma parte recusada barra a troca das outras", async () => {
    const { db, sqlite } = bancoSqlite();
    sqlite.exec(ESQUEMA);
    await expect(
      renovarCatalogo(db, {
        partes: [
          { tabela: "itens", novas: 5, minimo: 1 },
          { tabela: "geo", novas: 3, minimo: 100 },
        ],
        comandos: () => comandosDeSubstituicao(db, "itens", ["code", "name"], linhas(5)),
      }),
    ).rejects.toThrow(/geo suspeito: 3 linhas \(piso 100\)/);
    expect(nomes(sqlite)).toEqual([]);
  });

  it("comando que falha no meio desfaz a troca inteira (transação)", async () => {
    const { db, sqlite } = bancoSqlite();
    sqlite.exec(ESQUEMA);
    for (const [c, n] of linhas(3, "VELHO")) sqlite.prepare("INSERT INTO itens VALUES (?, ?)").run(c!, n!);
    const repetida = [["NOVO0", "a"], ["NOVO0", "b"], ["NOVO1", "c"]]; // PRIMARY KEY repetida
    await expect(
      renovarCatalogo(db, {
        partes: [{ tabela: "itens", novas: 3, minimo: 1 }],
        comandos: () => comandosDeSubstituicao(db, "itens", ["code", "name"], repetida),
      }),
    ).rejects.toThrow(/UNIQUE/);
    expect(nomes(sqlite)).toEqual(["VELHO0", "VELHO1", "VELHO2"]);
  });
});

describe("comandosDeSubstituicao", () => {
  it("recusa linha com aridade errada e mais de 100 colunas (teto do D1)", () => {
    const { db } = bancoSqlite();
    expect(() => comandosDeSubstituicao(db, "itens", ["code", "name"], [["só um"]])).toThrow(/linha 0 com 1 valores/);
    expect(() => comandosDeSubstituicao(db, "t", Array.from({ length: 101 }, (_, i) => `c${i}`), [])).toThrow(/1 a 100/);
  });
});
