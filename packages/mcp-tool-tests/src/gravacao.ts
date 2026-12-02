/**
 * Gravação e reprodução das idas às fontes pela costura que todo servidor do portfólio oferece: a ida
 * passa por `globalThis.fetch`, resolvido na HORA da chamada (o `fetchImpl` do `@sbissoli/mcp-upstream`
 * faz ligação tardia). Trocar o `fetch` global basta — sem `nock`, sem tocar no código de produção, e
 * vale igual para o código que roda no Worker e no Node.
 *
 * De cada ida se guarda: método, URL completa, corpo do pedido (quando houver), status, `content-type`
 * e o corpo da resposta — JSON quando interpreta (legível no diff), texto quando não (HTML lido por
 * regex tem de voltar byte a byte). Cabeçalhos de pedido nunca são gravados.
 *
 * Origem: `senado-br-mcp-cloudflare/tests/support/gravacao.ts` (30/11/2026), extraído em 02/12/2026.
 */

import { gunzipSync, gzipSync } from "node:zlib";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

export interface Interacao {
  metodo: string;
  url: string;
  corpoPedido?: string;
  status: number;
  contentType?: string;
  json?: unknown;
  texto?: string;
}

export interface Gravacao {
  caso: string;
  tool: string;
  args: Record<string, unknown>;
  /** Instante da gravação (ISO). */
  gravadoEm: string;
  interacoes: Interacao[];
}

/**
 * Gravação acima disto vai comprimida (`<caso>.json.gz`): no senado, a folha de pagamento de um mês
 * tem ~5,5 MB e a CEAPS de um ano ~10 MB, e o JSON cru faria o repositório crescer dezenas de MB.
 */
export const LIMITE_SEM_COMPRESSAO = 64 * 1024;

export function lerGravacao(base: string): Gravacao | undefined {
  if (existsSync(`${base}.json`)) return JSON.parse(readFileSync(`${base}.json`, "utf8")) as Gravacao;
  if (existsSync(`${base}.json.gz`)) return JSON.parse(gunzipSync(readFileSync(`${base}.json.gz`)).toString("utf8")) as Gravacao;
  return undefined;
}

/** Grava em `.json` ou `.json.gz` conforme o tamanho e devolve o caminho escrito (o outro formato, se existia, é apagado pelo chamador). */
export function escreverGravacao(base: string, g: Gravacao): string {
  const texto = JSON.stringify(g, null, 2) + "\n";
  if (Buffer.byteLength(texto) <= LIMITE_SEM_COMPRESSAO) {
    writeFileSync(`${base}.json`, texto);
    return `${base}.json`;
  }
  // Compacto dentro do gz: a indentação não serve a ninguém num arquivo binário.
  writeFileSync(`${base}.json.gz`, gzipSync(JSON.stringify(g) + "\n", { level: 9 }));
  return `${base}.json.gz`;
}

function urlDe(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function metodoDe(input: Parameters<typeof fetch>[0], init?: RequestInit): string {
  return (init?.method ?? (typeof input === "object" && "method" in input ? input.method : "GET")).toUpperCase();
}

function corpoDe(init?: RequestInit): string | undefined {
  const b = init?.body;
  return typeof b === "string" && b !== "" ? b : undefined;
}

/** Liga a gravação: o `fetch` real continua respondendo, e cada ida fica na lista devolvida. */
export function gravarFetch(): { interacoes: Interacao[]; parar: () => void } {
  const original = globalThis.fetch;
  const interacoes: Interacao[] = [];
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const resp = await original(input, init);
    const corpo = await resp.clone().text();
    const contentType = resp.headers.get("content-type") ?? undefined;
    let json: unknown;
    let ehJson = false;
    try {
      json = JSON.parse(corpo);
      ehJson = true;
    } catch {
      /* texto */
    }
    const pedido = corpoDe(init);
    interacoes.push({
      metodo: metodoDe(input, init),
      url: urlDe(input),
      ...(pedido !== undefined ? { corpoPedido: pedido } : {}),
      status: resp.status,
      ...(contentType ? { contentType } : {}),
      ...(ehJson ? { json } : { texto: corpo }),
    });
    return resp;
  }) as typeof fetch;
  return {
    interacoes,
    parar: () => {
      globalThis.fetch = original;
    },
  };
}

/**
 * Liga a reprodução: cada pedido é atendido pela interação gravada de mesmo
 * método + URL + corpo (fila por chave, então pedidos paralelos em outra
 * ordem continuam casando). Pedido sem gravação NÃO vai à rede: falha com a
 * URL, porque significa que a tool passou a perguntar outra coisa à fonte.
 */
export function reproduzirFetch(interacoes: Interacao[]): { pendentes: () => string[]; naoGravados: string[]; parar: () => void } {
  const original = globalThis.fetch;
  const fila = new Map<string, Interacao[]>();
  const chave = (m: string, u: string, c?: string) => `${m} ${u}${c !== undefined ? ` ${c}` : ""}`;
  for (const i of interacoes) {
    const k = chave(i.metodo, i.url, i.corpoPedido);
    fila.set(k, [...(fila.get(k) ?? []), i]);
  }
  const naoGravados: string[] = [];
  globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    const k = chave(metodoDe(input, init), urlDe(input), corpoDe(init));
    const i = fila.get(k)?.shift();
    if (!i) {
      naoGravados.push(k);
      throw new TypeError(`fetch failed: pedido sem gravação — ${k}`);
    }
    const corpo = i.json !== undefined ? JSON.stringify(i.json) : (i.texto ?? "");
    const headers = new Headers(i.contentType ? { "content-type": i.contentType } : {});
    // 204/304 não aceitam corpo no construtor de Response.
    return new Response(i.status === 204 || i.status === 304 ? null : corpo, { status: i.status, headers });
  }) as typeof fetch;
  return {
    pendentes: () => [...fila.entries()].flatMap(([k, v]) => v.map(() => k)),
    naoGravados,
    parar: () => {
      globalThis.fetch = original;
    },
  };
}
