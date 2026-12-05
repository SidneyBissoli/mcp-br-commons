import { describe, expect, it } from "vitest";
import { RetrievalAnomalyKindSchema } from "../../mcp-provenance/src/schema.js";
import { colunasDeObtencao, ORDEM_DAS_ANOMALIAS } from "../src/index.js";

describe("colunasDeObtencao: o diagnóstico de obtenção nas posições fixas da telemetria", () => {
  it("a ordem do vocabulário é a do contrato de proveniência", () => {
    expect([...ORDEM_DAS_ANOMALIAS]).toEqual([...RetrievalAnomalyKindSchema.options]);
  });

  it("chamada que não foi à origem: '', 0, 0 — não medido, nunca 1/1 inventado", () => {
    for (const r of [null, undefined, { requests: 0, attempts: 0 }]) {
      expect(colunasDeObtencao(r)).toEqual({ anomalias: "", idas: 0, tentativas: 0 });
    }
  });

  it("ida limpa: sem anomalia", () => {
    expect(colunasDeObtencao({ requests: 2, attempts: 2, anomalies: [] })).toEqual({
      anomalias: "",
      idas: 2,
      tentativas: 2,
    });
  });

  it("soma por classe e ordena pelo vocabulário, não pela coleta; classe estranha vai ao fim", () => {
    const c = colunasDeObtencao({
      requests: 2,
      attempts: 6,
      anomalies: [
        { kind: "malformed_body", count: 1 },
        { kind: "zzz_novo", count: 1 },
        { kind: "http_5xx", count: 1 },
        { kind: "timeout", count: 1 },
        { kind: "http_5xx", count: 1 },
      ],
    });
    expect(c).toEqual({ anomalias: "timeout:1,http_5xx:2,malformed_body:1,zzz_novo:1", idas: 2, tentativas: 6 });
  });

  it("entrada torta não lança", () => {
    expect(colunasDeObtencao({ requests: 1, attempts: 0, anomalies: [{ kind: "timeout", count: 0 }] })).toEqual({
      anomalias: "",
      idas: 1,
      tentativas: 1,
    });
  });

  it("aceita a medição com anomalies: undefined (exactOptionalPropertyTypes)", () => {
    // O RetrievalInput do mcp-provenance admite a chave presente e indefinida.
    const r: { requests: number; attempts: number; anomalies: undefined } = {
      requests: 1,
      attempts: 1,
      anomalies: undefined,
    };
    expect(colunasDeObtencao(r)).toEqual({ anomalias: "", idas: 1, tentativas: 1 });
  });
});
