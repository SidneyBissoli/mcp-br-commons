/**
 * @sbissoli/mcp-telemetry — leitura do ENVELOPE da resposta de um servidor MCP, para a telemetria.
 *
 * O que transforma "o servidor devolveu HTTP 200" em "esta mensagem JSON-RPC deu certo / falhou, e
 * com que classe". O protocolo MCP manda escrever o erro DENTRO da mensagem e deixar o HTTP em 200:
 * recusa de esquema sai 200 com `result.isError: true`; ferramenta inexistente sai 200 com o código
 * −32602 (medido em produção em 24/09/2026 no ilo, uis, senado e bcb). Telemetria que decide pelo
 * HTTP conta essas falhas como acerto — ou, quando o hook da ferramenta nem chega a rodar, não conta.
 *
 * HISTÓRIA. Nasceu no `sih-br-mcp` (worker/src/envelope.ts) e foi COPIADA para os outros seis
 * servidores do portfólio. Em 01/12/2026 as sete cópias já divergiam (232 a 296 linhas) e o conserto
 * do prazo (abaixo) precisaria de sete PRs; este pacote é a cópia única. O que variava entre elas —
 * a regra que dá a CLASSE do erro — vem de fora, pelo `ClassificadorDeErro`, porque cada servidor
 * tem o seu vocabulário (`call-shape.ts`).
 *
 * POR QUE NÃO BUFFERIZAR. Segurar bytes para ler o fim trocaria um defeito de medição por um defeito
 * de produto (uma série de 34 anos do sih leva ~30 s). O corpo é TEADO (`teeResposta`): um ramo segue
 * intocado para o cliente, no mesmo ritmo, e o outro é lido em `ctx.waitUntil`, depois que a resposta
 * já saiu.
 *
 * REGRA DE OURO: nunca lança e nunca segura bytes do cliente. O que não for entendido vira "sem
 * desfecho", e quem chama cai no critério do HTTP (`resolveDesfecho`). Medir pior é aceitável;
 * atrapalhar a resposta do usuário não é.
 *
 * DOIS TETOS. Evento SSE acumulado acima de `MAX_EVENTO_BYTES` é descartado sem parsear (mensagem de
 * erro é curta; evento gigante é quase certamente resultado feliz). Mais de `MAX_DESFECHOS` respostas
 * no mesmo corpo: o resto é ignorado.
 *
 * O ERRO-MOLE FICA DE FORA, de propósito. Ferramenta que responde ausência como DADO (sucesso cujo
 * payload diz "não há") está funcionando e continua `ok`. Falha é `isError: true` ou erro JSON-RPC.
 *
 * O PRAZO (desde 0.1.0). Medido em 01/12/2026 no senado, com `wrangler tail`: o `subscriptions/listen`
 * do protocolo 2026-07-28 é um POST cujo stream fica aberto enquanto o cliente quiser ouvir (272 s no
 * caso visto). A leitura esperava o fim de um stream sem fim; a Cloudflare a cortava 30 s depois do
 * fim da invocação ("waitUntil() tasks did not complete…", 9–22 por hora nos logs) e a linha de
 * telemetria da chamada se perdia. Agora a leitura para em `PRAZO_LEITURA_ENVELOPE_MS`, grava com o
 * que leu e cancela só o SEU ramo do tee — o do cliente segue intacto.
 */

/** Teto de bytes acumulados por evento SSE (ou por linha) antes de desistir dele. */
export const MAX_EVENTO_BYTES = 64 * 1024;
/** Teto de respostas rastreadas por corpo. */
export const MAX_DESFECHOS = 64;
/** Prazo padrão da leitura do corpo: abaixo dos 30 s que a Cloudflare dá ao `waitUntil` depois da invocação. */
export const PRAZO_LEITURA_ENVELOPE_MS = 20_000;

/**
 * A regra de CLASSE de cada servidor (o vocabulário fechado da telemetria dele: `contrato`,
 * `nao_encontrado`, `fonte`, `defeito`, `outro`…). O pacote decide SE a mensagem falhou; o servidor
 * decide COMO a falha se chama.
 */
export interface ClassificadorDeErro<C extends string = string> {
  /** Erro JSON-RPC (`error.code`, `error.message`) → classe. */
  erroRpc(codigo: number | undefined, mensagem: string): C;
  /** `result` com `isError: true` (erro da ferramenta) → classe. Recebe o `result` inteiro. */
  erroDeFerramenta(result: unknown): C;
}

/** Desfecho de UMA mensagem JSON-RPC: falhou, e com que classe. */
export interface Desfecho<C extends string = string> {
  erro: boolean;
  /** Classe do vocabulário do servidor; "" quando não houve erro. */
  classe: C | "";
}

/**
 * Desfecho de uma resposta JSON-RPC, com o `id` que a liga ao pedido. `null` quando o objeto não é
 * uma resposta identificável: sem `id` (ou `id: null`, resposta a pedido que nem parseou), ou sem
 * `result` e sem `error` (notificação, lixo).
 */
export function desfechoDaResposta<C extends string>(
  msg: unknown,
  classificador: ClassificadorDeErro<C>,
): { id: string; desfecho: Desfecho<C> } | null {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return null;
  const m = msg as { id?: unknown; result?: unknown; error?: unknown };
  if (typeof m.id !== "string" && typeof m.id !== "number") return null;
  const id = String(m.id);

  if (m.error && typeof m.error === "object") {
    const e = m.error as { code?: unknown; message?: unknown };
    const codigo = typeof e.code === "number" ? e.code : undefined;
    const texto = typeof e.message === "string" ? e.message : "";
    return { id, desfecho: { erro: true, classe: classificador.erroRpc(codigo, texto) } };
  }

  if (m.result && typeof m.result === "object") {
    if ((m.result as { isError?: unknown }).isError === true) {
      return { id, desfecho: { erro: true, classe: classificador.erroDeFerramenta(m.result) } };
    }
    return { id, desfecho: { erro: false, classe: "" } };
  }
  // `result` primitivo ainda é sucesso; o que não é resposta é o objeto sem os dois.
  if (m.result !== undefined) return { id, desfecho: { erro: false, classe: "" } };
  return null;
}

/**
 * O desfecho de UMA mensagem do pedido, com o CRITÉRIO DE RESERVA: vale o que o envelope disse;
 * quando ele não disse nada (`id` ausente, stream cortado ou vencido, evento grande demais, resposta
 * que não parseou), vale o HTTP. Nunca se inventa classe: sem leitura, a classe é "".
 */
export function resolveDesfecho<C extends string>(
  id: string,
  desfechos: ReadonlyMap<string, Desfecho<C>>,
  falhouHttp: boolean,
): Desfecho<C> {
  const lido = id === "" ? undefined : desfechos.get(id);
  return lido ?? { erro: falhouHttp, classe: "" };
}

/**
 * Lê o corpo aos pedaços e colhe desfechos por `id`. Aceita os dois formatos do transporte
 * Streamable HTTP: SSE (`data:` por evento, evento fechado por linha em branco, várias linhas `data:`
 * juntadas por `\n`) e JSON cru. Linhas `event:`, `id:`, `retry:` e comentários são ignoradas.
 */
export class LeitorDeEnvelope<C extends string = string> {
  private resto = "";
  private descartandoLinha = false;
  private evento: string[] = [];
  private bytesDoEvento = 0;
  private eventoEstourado = false;
  private viuSse = false;
  private cru = "";
  /** Desfechos colhidos, por `id` de mensagem JSON-RPC. */
  readonly desfechos = new Map<string, Desfecho<C>>();

  constructor(private readonly classificador: ClassificadorDeErro<C>) {}

  /** Entrega mais um pedaço de TEXTO já decodificado. Nunca lança. */
  push(texto: string): void {
    if (!this.viuSse && this.cru.length < MAX_EVENTO_BYTES) this.cru += texto;
    this.resto += texto;
    for (;;) {
      const quebra = this.resto.indexOf("\n");
      if (quebra < 0) break;
      const linha = this.resto.slice(0, quebra);
      this.resto = this.resto.slice(quebra + 1);
      if (this.descartandoLinha) {
        // Fim da linha gigante descartada: o evento inteiro cai junto (JSON incompleto).
        this.descartandoLinha = false;
        this.eventoEstourado = true;
        continue;
      }
      this.linha(linha.endsWith("\r") ? linha.slice(0, -1) : linha);
    }
    // Linha sem fim à vista e já maior que o teto: para de acumular em vez de crescer com o corpo.
    if (this.resto.length > MAX_EVENTO_BYTES) {
      this.resto = "";
      this.descartandoLinha = true;
    }
  }

  /** Fecha o que ficou pendente. Chamar uma vez, ao fim do stream. */
  end(): void {
    if (this.resto !== "" && !this.descartandoLinha) {
      const linha = this.resto.endsWith("\r") ? this.resto.slice(0, -1) : this.resto;
      this.resto = "";
      this.linha(linha);
    }
    this.fechaEvento();
    // Corpo que nunca teve uma linha `data:` é JSON cru.
    if (!this.viuSse) this.registra(this.cru);
  }

  private linha(linha: string): void {
    if (linha === "") {
      this.fechaEvento();
      return;
    }
    if (!linha.startsWith("data:")) return;
    this.viuSse = true;
    const pedaco = linha.slice(5).replace(/^ /, "");
    this.bytesDoEvento += pedaco.length;
    if (this.bytesDoEvento > MAX_EVENTO_BYTES) {
      this.eventoEstourado = true;
      this.evento = [];
      return;
    }
    this.evento.push(pedaco);
  }

  private fechaEvento(): void {
    const partes = this.evento;
    const estourou = this.eventoEstourado;
    this.evento = [];
    this.bytesDoEvento = 0;
    this.eventoEstourado = false;
    if (estourou || partes.length === 0) return;
    this.registra(partes.join("\n"));
  }

  private registra(json: string): void {
    if (json === "" || this.desfechos.size >= MAX_DESFECHOS) return;
    let obj: unknown;
    try {
      obj = JSON.parse(json);
    } catch {
      return; // pedaço cortado ao meio, ou não era JSON: fica sem desfecho
    }
    for (const item of Array.isArray(obj) ? obj : [obj]) {
      if (this.desfechos.size >= MAX_DESFECHOS) return;
      const d = desfechoDaResposta(item, this.classificador);
      if (d) this.desfechos.set(d.id, d.desfecho);
    }
  }
}

export interface OpcoesDaLeitura {
  /** Prazo da leitura, em ms. Padrão: `PRAZO_LEITURA_ENVELOPE_MS`. */
  prazoMs?: number;
}

/**
 * Consome um stream e devolve os desfechos por `id`. Nunca lança: se o stream for cortado no meio
 * (cliente desconectou) ou passar do prazo sem terminar (stream longo, como o `subscriptions/listen`),
 * vale o que deu para ler até ali e o resto fica sem desfecho. No prazo, cancela este stream — sendo
 * ele o ramo de leitura de um `tee`, o ramo do cliente não é afetado.
 */
export async function desfechosDoCorpo<C extends string>(
  corpo: ReadableStream<Uint8Array>,
  classificador: ClassificadorDeErro<C>,
  opcoes: OpcoesDaLeitura = {},
): Promise<Map<string, Desfecho<C>>> {
  const leitor = new LeitorDeEnvelope(classificador);
  const decoder = new TextDecoder();
  const reader = corpo.getReader();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const venceu = new Promise<"prazo">((resolve) => {
    timer = setTimeout(() => resolve("prazo"), opcoes.prazoMs ?? PRAZO_LEITURA_ENVELOPE_MS);
  });
  let cortadoPeloPrazo = false;
  try {
    for (;;) {
      const r = await Promise.race([reader.read(), venceu]);
      if (r === "prazo") {
        cortadoPeloPrazo = true;
        break;
      }
      if (r.done) break;
      if (r.value) leitor.push(decoder.decode(r.value, { stream: true }));
    }
    if (!cortadoPeloPrazo) leitor.push(decoder.decode());
  } catch {
    // Stream interrompido: o que já foi lido continua valendo.
  } finally {
    clearTimeout(timer);
    if (cortadoPeloPrazo) {
      // Solta o ramo de leitura: sem isto ele seguiria acumulando o que o cliente recebe.
      reader.cancel().catch(() => {});
    }
    try {
      reader.releaseLock();
    } catch {
      // ignorado
    }
  }
  leitor.end();
  return leitor.desfechos;
}

/**
 * Parte o corpo da resposta em dois: o que vai para o cliente e o que a telemetria lê. A Response
 * devolvida tem o mesmo status, statusText e cabeçalhos da original. Resposta sem corpo devolve
 * `paraLeitura: null` e a própria Response intacta.
 */
export function teeResposta(resposta: Response): {
  paraCliente: Response;
  paraLeitura: ReadableStream<Uint8Array> | null;
} {
  if (!resposta.body) return { paraCliente: resposta, paraLeitura: null };
  const [cliente, leitura] = resposta.body.tee();
  return { paraCliente: new Response(cliente, resposta), paraLeitura: leitura };
}

/**
 * O DIAGNÓSTICO DE OBTENÇÃO, desde 0.2.0. Até o contrato de proveniência 1.x ele ia na
 * resposta (`provenance.retrieval`); o contrato 2.0 (`@sbissoli/mcp-provenance` 0.5.0) o
 * tirou de lá por decisão do dono (04/12/2026): o dado que chega depois de uma repetição é o
 * mesmo, e quem precisa saber que a origem oscilou é quem mantém o servidor. Vem para cá.
 *
 * POSIÇÕES FIXAS na linha da chamada de tool, iguais em todo servidor do portfólio:
 * `blob11` = anomalias superadas (`"http_5xx:2,timeout:1"`, na ordem do vocabulário; `""`
 * quando nenhuma), `double4` = idas à origem, `double5` = tentativas somadas. Servidor que
 * não usa `double2`/`double3` (cache, só o senado hoje) grava 0 nelas. Chamada que não foi à
 * origem (cache, dado empacotado) grava `""`, 0, 0 — "não mediu", nunca 1/1 inventado.
 *
 * O tipo de entrada é estrutural (o `RetrievalInput` do mcp-upstream ou o bloco da
 * proveniência servem), para este pacote não depender de nenhum irmão.
 */
export interface ObtencaoMedida {
  requests: number;
  attempts: number;
  // `| undefined` explícito: com `exactOptionalPropertyTypes`, o `RetrievalInput` do
  // mcp-provenance (que admite `anomalies: undefined`) não era atribuível (ilo, 04/12).
  anomalies?: ReadonlyArray<{ kind: string; count: number }> | undefined;
}

/** O que vai nas posições fixas da linha: `blob11`, `double4`, `double5`. */
export interface ColunasDeObtencao {
  /** `blob11`: `"classe:n,classe:n"` na ordem do vocabulário; `""` sem anomalia ou sem medição. */
  anomalias: string;
  /** `double4`: idas distintas à origem; 0 quando a chamada não foi à origem. */
  idas: number;
  /** `double5`: tentativas somadas, repetições incluídas; 0 quando a chamada não foi à origem. */
  tentativas: number;
}

/**
 * Ordem do vocabulário fechado de anomalias do contrato de proveniência (cópia; o teste
 * deste pacote a compara com a do `@sbissoli/mcp-provenance`). Classe fora dela vai ao fim,
 * em ordem alfabética — nunca se perde.
 */
export const ORDEM_DAS_ANOMALIAS = [
  "timeout",
  "network",
  "http_4xx",
  "http_5xx",
  "rate_limited",
  "malformed_body",
] as const;

/** Converte a medição da chamada nas colunas fixas da telemetria. Nunca lança. */
export function colunasDeObtencao(r: ObtencaoMedida | null | undefined): ColunasDeObtencao {
  if (!r || !(r.requests > 0)) return { anomalias: "", idas: 0, tentativas: 0 };
  const soma = new Map<string, number>();
  for (const a of r.anomalies ?? []) {
    if (a && typeof a.kind === "string" && a.count > 0) soma.set(a.kind, (soma.get(a.kind) ?? 0) + a.count);
  }
  const conhecidas: readonly string[] = ORDEM_DAS_ANOMALIAS;
  const ordem = [
    ...conhecidas.filter((k) => soma.has(k)),
    ...[...soma.keys()].filter((k) => !conhecidas.includes(k)).sort(),
  ];
  return {
    anomalias: ordem.map((k) => `${k}:${soma.get(k)}`).join(","),
    idas: r.requests,
    tentativas: Math.max(r.attempts, r.requests),
  };
}
