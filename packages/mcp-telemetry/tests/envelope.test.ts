/**
 * Leitura do envelope — portada das guardas do senado-br-mcp-cloudflare (tests/envelope.test.ts),
 * que portou as do sih. Os CORPOS são os medidos em produção no senado em 24/09/2026 (recusa de
 * esquema, ferramenta e método inexistentes, erro-mole, sucesso). O classificador aqui é um dublê:
 * o pacote decide SE falhou; o NOME da falha é de cada servidor, e é testado lá.
 */
import { describe, expect, it } from "vitest";
import {
  LeitorDeEnvelope,
  MAX_DESFECHOS,
  MAX_EVENTO_BYTES,
  PRAZO_LEITURA_ENVELOPE_MS,
  desfechoDaResposta,
  desfechosDoCorpo,
  resolveDesfecho,
  teeResposta,
  type ClassificadorDeErro,
  type Desfecho,
} from "../src/index.js";

type Classe = "contrato" | "defeito" | "fonte" | "outro";

/** Dublê com a forma dos classificadores reais: código reservado decide; fora dele, a frase. */
const CL: ClassificadorDeErro<Classe> = {
  erroRpc(codigo, mensagem) {
    if (codigo === -32603) return "defeito";
    if (codigo !== undefined && codigo <= -32600 && codigo >= -32700) return "contrato";
    return /tempo|timeout/i.test(mensagem) ? "fonte" : "outro";
  },
  erroDeFerramenta(result) {
    const txt = JSON.stringify(result);
    return /validation|desconhecida/i.test(txt) ? "contrato" : "outro";
  },
};

const SSE = {
  recusaDeEsquema:
    'event: message\ndata: {"result":{"content":[{"type":"text","text":"Input validation error: Invalid arguments for tool senado_buscar_materias: palavraChave: Invalid input: expected string, received number"}],"isError":true},"jsonrpc":"2.0","id":1}\n\n',
  toolInexistente: 'event: message\ndata: {"jsonrpc":"2.0","id":1,"error":{"code":-32602,"message":"Tool nao_existe not found"}}\n\n',
  metodoInexistente: 'event: message\ndata: {"jsonrpc":"2.0","id":1,"error":{"code":-32601,"message":"Method not found"}}\n\n',
  erroMole:
    'event: message\ndata: {"result":{"content":[{"type":"text","text":"{\\"resultados\\": [], \\"aviso\\": \\"Nenhuma materia casa com o termo.\\"}"}]},"jsonrpc":"2.0","id":1}\n\n',
  sucesso: 'event: message\ndata: {"result":{"content":[{"type":"text","text":"{}"}]},"jsonrpc":"2.0","id":7}\n\n',
};

function ler(texto: string): Map<string, Desfecho<Classe>> {
  const leitor = new LeitorDeEnvelope(CL);
  leitor.push(texto);
  leitor.end();
  return leitor.desfechos;
}

function stream(pedacos: string[], falhaNoFim = false): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (i < pedacos.length) {
        controller.enqueue(enc.encode(pedacos[i++]));
        return;
      }
      if (falhaNoFim) controller.error(new Error("stream cortado"));
      else controller.close();
    },
  });
}

describe("desfechoDaResposta", () => {
  it("isError: true é falha, e a classe vem do classificador de ferramenta", () => {
    expect(
      desfechoDaResposta({ id: 1, result: { content: [{ type: "text", text: "Input validation error" }], isError: true } }, CL),
    ).toEqual({ id: "1", desfecho: { erro: true, classe: "contrato" } });
  });

  it("erro JSON-RPC vai ao classificador com o código e a mensagem", () => {
    expect(desfechoDaResposta({ id: 1, error: { code: -32601, message: "Method not found" } }, CL)?.desfecho).toEqual({ erro: true, classe: "contrato" });
    expect(desfechoDaResposta({ id: 1, error: { code: -32603, message: "x" } }, CL)?.desfecho).toEqual({ erro: true, classe: "defeito" });
    expect(desfechoDaResposta({ id: 1, error: { code: -32000, message: "Tempo de resposta excedido" } }, CL)?.desfecho).toEqual({ erro: true, classe: "fonte" });
    expect(desfechoDaResposta({ id: 1, error: { message: "sem código" } }, CL)?.desfecho).toEqual({ erro: true, classe: "outro" });
  });

  it("o classificador recebe o result inteiro (o sih lê a classe do _meta antes da frase)", () => {
    const visto: unknown[] = [];
    const cl: ClassificadorDeErro = { erroRpc: () => "x", erroDeFerramenta: (r) => (visto.push(r), "y") };
    const result = { isError: true, _meta: { classe: "fonte" }, content: [] };
    desfechoDaResposta({ id: 2, result }, cl);
    expect(visto).toEqual([result]);
  });

  it("id de texto casa e vira chave de texto; result primitivo é sucesso", () => {
    expect(desfechoDaResposta({ id: "abc", result: {} }, CL)).toEqual({ id: "abc", desfecho: { erro: false, classe: "" } });
    expect(desfechoDaResposta({ id: 3, result: 0 }, CL)).toEqual({ id: "3", desfecho: { erro: false, classe: "" } });
  });

  it("sem id, id nulo, ou sem result e sem error: não há o que casar", () => {
    expect(desfechoDaResposta({ result: {} }, CL)).toBeNull();
    expect(desfechoDaResposta({ id: null, error: { code: -32700, message: "Parse error" } }, CL)).toBeNull();
    expect(desfechoDaResposta({ id: 1, method: "notifications/initialized" }, CL)).toBeNull();
    expect(desfechoDaResposta(null, CL)).toBeNull();
    expect(desfechoDaResposta("texto", CL)).toBeNull();
    expect(desfechoDaResposta([{ id: 1, result: {} }], CL)).toBeNull();
  });
});

describe("LeitorDeEnvelope — corpos medidos na produção", () => {
  it("recusa de esquema, ferramenta e método inexistentes: falha", () => {
    expect(ler(SSE.recusaDeEsquema).get("1")).toEqual({ erro: true, classe: "contrato" });
    expect(ler(SSE.toolInexistente).get("1")).toEqual({ erro: true, classe: "contrato" });
    expect(ler(SSE.metodoInexistente).get("1")).toEqual({ erro: true, classe: "contrato" });
  });

  it("ERRO-MOLE continua sendo acerto: ausência respondida como dado não é falha", () => {
    expect(ler(SSE.erroMole).get("1")).toEqual({ erro: false, classe: "" });
  });

  it("sucesso comum é ok sem classe", () => {
    expect(ler(SSE.sucesso).get("7")).toEqual({ erro: false, classe: "" });
  });
});

describe("LeitorDeEnvelope — formatos e bordas", () => {
  it("JSON cru, sem SSE", () => {
    expect(ler('{"jsonrpc":"2.0","id":3,"error":{"code":-32602,"message":"Tool x not found"}}').get("3")).toEqual({ erro: true, classe: "contrato" });
  });

  it("lote JSON-RPC: um desfecho por mensagem", () => {
    const d = ler('data: [{"jsonrpc":"2.0","id":1,"result":{}},{"jsonrpc":"2.0","id":2,"error":{"code":-32601,"message":"Method not found"}}]\n\n');
    expect(d.get("1")).toEqual({ erro: false, classe: "" });
    expect(d.get("2")).toEqual({ erro: true, classe: "contrato" });
  });

  it("evento partido em chunks e linha sem \\n final ainda são lidos", () => {
    const leitor = new LeitorDeEnvelope(CL);
    leitor.push("event: message\nda");
    leitor.push('ta: {"jsonrpc":"2.0","id":9,"err');
    leitor.push('or":{"code":-32601,"message":"Method not found"}}');
    leitor.end();
    expect(leitor.desfechos.get("9")).toEqual({ erro: true, classe: "contrato" });
  });

  it("várias linhas data: do mesmo evento são juntadas por \\n", () => {
    expect(ler('data: {"jsonrpc":"2.0","id":4,\ndata: "result":{}}\n\n').get("4")).toEqual({ erro: false, classe: "" });
  });

  it("CRLF e linhas de controle do SSE não atrapalham", () => {
    const d = ler(': ping\r\nevent: message\r\nid: 12\r\nretry: 3000\r\ndata: {"jsonrpc":"2.0","id":5,"result":{"isError":true,"content":[{"type":"text","text":"Ferramenta desconhecida: x"}]}}\r\n\r\n');
    expect(d.get("5")).toEqual({ erro: true, classe: "contrato" });
  });

  it("stream cortado no meio de um JSON não inventa desfecho; corpo sem JSON-RPC também não", () => {
    expect(ler('data: {"jsonrpc":"2.0","id":1,"result":{"isEr').size).toBe(0);
    expect(ler("Internal Server Error").size).toBe(0);
    expect(ler("").size).toBe(0);
  });

  it("evento maior que o teto é descartado e o seguinte continua sendo lido", () => {
    const gigante = "x".repeat(MAX_EVENTO_BYTES + 10);
    expect(ler(`data: {"texto":"${gigante}"}\n\n${SSE.toolInexistente}`).get("1")).toEqual({ erro: true, classe: "contrato" });
  });

  it("linha gigante SEM quebra não faz o buffer crescer com o corpo", () => {
    const leitor = new LeitorDeEnvelope(CL);
    for (let i = 0; i < 40; i++) leitor.push("y".repeat(16 * 1024));
    leitor.push("\n\n");
    leitor.push(SSE.metodoInexistente);
    leitor.end();
    expect(leitor.desfechos.get("1")).toEqual({ erro: true, classe: "contrato" });
  });

  it("no máximo MAX_DESFECHOS respostas por corpo", () => {
    const lote = Array.from({ length: MAX_DESFECHOS + 5 }, (_, i) => ({ jsonrpc: "2.0", id: i, result: {} }));
    expect(ler(`data: ${JSON.stringify(lote)}\n\n`).size).toBe(MAX_DESFECHOS);
  });
});

describe("desfechosDoCorpo — leitura do stream", () => {
  it("consome o stream inteiro e devolve os desfechos", async () => {
    const d = await desfechosDoCorpo(stream(["event: mes", "sage\n", SSE.toolInexistente.slice(14)]), CL);
    expect(d.get("1")).toEqual({ erro: true, classe: "contrato" });
  });

  it("stream que ERRA no meio não lança: vale o que deu para ler", async () => {
    const d = await desfechosDoCorpo(stream([SSE.metodoInexistente, 'data: {"id":2,"resu'], true), CL);
    expect(d.get("1")).toEqual({ erro: true, classe: "contrato" });
    expect(d.has("2")).toBe(false);
  });

  it("multibyte partido entre chunks não corrompe o texto", async () => {
    const enc = new TextEncoder();
    const corpo = 'data: {"jsonrpc":"2.0","id":6,"error":{"code":-32000,"message":"Tempo não cumprido"}}\n\n';
    const bytes = enc.encode(corpo);
    const corte = corpo.indexOf("não") + 2;
    const s = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(bytes.slice(0, corte));
        c.enqueue(bytes.slice(corte));
        c.close();
      },
    });
    expect((await desfechosDoCorpo(s, CL)).get("6")).toEqual({ erro: true, classe: "fonte" });
  });

  it("stream que NÃO termina (subscriptions/listen) para no prazo, grava o que leu e é cancelado", async () => {
    const enc = new TextEncoder();
    let cancelado = false;
    const s = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(SSE.metodoInexistente)); // e nunca fecha
      },
      cancel() {
        cancelado = true;
      },
    });
    const t0 = Date.now();
    const d = await desfechosDoCorpo(s, CL, { prazoMs: 50 });
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(d.get("1")).toEqual({ erro: true, classe: "contrato" });
    expect(cancelado).toBe(true);
  });

  it("o prazo padrão fica abaixo dos 30 s do waitUntil da Cloudflare", () => {
    expect(PRAZO_LEITURA_ENVELOPE_MS).toBeLessThan(30_000);
  });
});

describe("teeResposta", () => {
  it("cortar o ramo de leitura no prazo não corta o ramo do cliente", async () => {
    const enc = new TextEncoder();
    let ctl!: ReadableStreamDefaultController<Uint8Array>;
    const origem = new ReadableStream<Uint8Array>({ start: (c) => { ctl = c; } });
    const { paraCliente, paraLeitura } = teeResposta(new Response(origem));
    ctl.enqueue(enc.encode("data: um\n\n"));
    await desfechosDoCorpo(paraLeitura!, CL, { prazoMs: 30 });
    ctl.enqueue(enc.encode("data: dois\n\n"));
    ctl.close();
    expect(await paraCliente.text()).toBe("data: um\n\ndata: dois\n\n");
  });

  it("mantém status e cabeçalhos; sem corpo, devolve a Response intacta e nada a ler", async () => {
    const r = new Response("x", { status: 202, statusText: "Accepted", headers: { "mcp-session-id": "s1" } });
    const { paraCliente, paraLeitura } = teeResposta(r);
    expect([paraCliente.status, paraCliente.statusText, paraCliente.headers.get("mcp-session-id")]).toEqual([202, "Accepted", "s1"]);
    expect(await new Response(paraLeitura).text()).toBe("x");
    const vazia = new Response(null, { status: 204 });
    expect(teeResposta(vazia)).toEqual({ paraCliente: vazia, paraLeitura: null });
  });
});

describe("resolveDesfecho — o critério de reserva", () => {
  const lido = new Map<string, Desfecho<Classe>>([["1", { erro: true, classe: "contrato" }]]);
  it("o envelope vale sobre o HTTP; sem leitura, vale o HTTP, sem classe", () => {
    expect(resolveDesfecho("1", lido, false)).toEqual({ erro: true, classe: "contrato" });
    expect(resolveDesfecho("2", lido, true)).toEqual({ erro: true, classe: "" });
    expect(resolveDesfecho("", lido, false)).toEqual({ erro: false, classe: "" });
  });
});
