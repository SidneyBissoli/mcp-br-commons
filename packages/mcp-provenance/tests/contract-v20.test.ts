import { describe, expect, it } from "vitest";
import { createProvenanceContext, type ProvenanceContextOptions } from "../src/context.js";
import {
  CONCISE_BLOCK_JSON_SCHEMA,
  ConciseBlockSchema,
  DETAILED_BLOCK_JSON_SCHEMA,
  DetailedBlockSchema,
} from "../src/json-schema.js";
import { renderConcise, renderDetailed } from "../src/render.js";
import { LATEST_CONTRACT_VERSION, type ProvenanceInput } from "../src/schema.js";

/**
 * Contrato 2.0 (lib 0.5.0, decisão do dono em 04/12/2026): a resposta leva proveniência, não
 * diagnóstico de obtenção. `retrieval` sai do concise, do detailed e do rodapé; quem precisa
 * dele é o construtor, pela telemetria. Medido antes, no geosgb: com o bloco na resposta, o
 * agente avisava o leitor em 9/9 respostas e repetia "erro HTTP 5xx" — sobre um dado que,
 * depois da repetição, é exatamente o mesmo.
 */

const base: ProvenanceContextOptions = { metaNamespace: "com.exemplo.teste", timezone: "utc" };
const v11 = createProvenanceContext(base);
const v13 = createProvenanceContext({ ...base, contractVersion: "1.3" });
const v20 = createProvenanceContext({ ...base, contractVersion: "2.0" });

const instavel: ProvenanceInput = {
  source: { name: "Banco Central do Brasil — SGS", agency: "BCB", database: "SGS", endpoint: null },
  source_url: "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados",
  retrieved_at: "2026-12-04T18:00:00Z",
  license: { name: "Uso livre com atribuição." },
  citation: "Fonte: Banco Central do Brasil — SGS.",
  retrieval: { requests: 1, attempts: 3, anomalies: [{ kind: "http_5xx", count: 2 }] },
};
const { retrieval: _r, ...semMedicao } = instavel;

describe("contrato 2.0: a resposta não fala de obtenção", () => {
  it("a 2.0 é a versão mais nova e é opt-in (o default segue 1.1)", () => {
    expect(LATEST_CONTRACT_VERSION).toBe("2.0");
  });

  it("concise 2.0: seis chaves, sem retrieval, mesmo com a origem tendo oscilado", () => {
    const c = renderConcise(v20.build(instavel));
    expect(Object.keys(c)).toEqual(["source", "source_url", "data_vintage", "retrieved_at", "citation", "license"]);
    expect(c).toEqual(renderConcise(v20.build(semMedicao)));
  });

  it("detailed 2.0: sem retrieval, contract_version 2.0, revision sempre presente (herdada da 1.3)", () => {
    const d = renderDetailed(v20.build(instavel));
    expect("retrieval" in d).toBe(false);
    expect(d.contract_version).toBe("2.0");
    expect(d.revision).toBeNull();
  });

  it("rodapé 2.0 sem a linha de obtenção; a 1.x continua com ela, byte a byte", () => {
    const f20 = v20.footer(v20.build(instavel));
    expect(f20).not.toMatch(/Obtenção instável|tentativa/);
    expect(f20).toBe(v20.footer(v20.build(semMedicao)));
    expect(v13.footer(v13.build(instavel))).toMatch(/Obtenção instável: 3 tentativas para 1 consulta à origem/);
  });

  it("result() 2.0: nem structuredContent, nem _meta, nem texto carregam o diagnóstico", () => {
    const r = v20.result({ valor: 1 }, v20.build(instavel));
    const tudo = JSON.stringify(r);
    expect(tudo).not.toMatch(/retrieval|unstable|http_5xx|attempts/);
  });

  it("a linha 1.x não mudou: 1.1 segue emitindo retrieval em concise e detailed", () => {
    expect(renderConcise(v11.build(instavel)).retrieval).toEqual({
      requests: 1,
      attempts: 3,
      anomalies: [{ kind: "http_5xx", count: 2 }],
      unstable: true,
    });
    expect("retrieval" in renderDetailed(v11.build(instavel))).toBe(true);
  });
});

describe("tempo 1: os schemas publicados aceitam o fio com e sem retrieval", () => {
  it("retrieval declarada e NÃO exigida, nos dois modos, na mesma posição", () => {
    expect(CONCISE_BLOCK_JSON_SCHEMA.required).not.toContain("retrieval");
    expect(Object.keys(CONCISE_BLOCK_JSON_SCHEMA.properties).indexOf("retrieval")).toBe(4);
    expect(DETAILED_BLOCK_JSON_SCHEMA.required).not.toContain("retrieval");
    expect(Object.keys(DETAILED_BLOCK_JSON_SCHEMA.properties)).toContain("retrieval");
  });

  it("zod estrito valida concise e detailed de 1.1, 1.3 e 2.0", () => {
    for (const ctx of [v11, v13, v20]) {
      const p = ctx.build(instavel);
      const c = renderConcise(p);
      const d = renderDetailed(p);
      expect(ConciseBlockSchema.parse(c)).toEqual(c);
      expect(DetailedBlockSchema.parse(d)).toEqual(d);
    }
  });
});
