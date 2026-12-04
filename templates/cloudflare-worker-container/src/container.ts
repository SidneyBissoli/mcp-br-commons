/**
 * O Durable Object que governa o container do servidor MCP.
 *
 * `Container` (@cloudflare/containers) estende DurableObject: o DO cuida de
 * rotear, acordar e dormir o processo; a imagem (../Dockerfile, na raiz do
 * repositório) roda o servidor MCP por Streamable HTTP, que expõe /mcp e GET
 * /healthz na porta 8080 (o contrato do contêiner, no README deste modelo). API conferida em
 * https://developers.cloudflare.com/containers/reference/container-class/ (09/09/2026):
 * `defaultPort`, `sleepAfter`, hooks `onStart`/`onStop`/`onError`, `fetch()`
 * encaminha ao defaultPort e acorda o container se preciso, `getContainer()`
 * devolve o stub por nome.
 */

import { Container } from "@cloudflare/containers";

import { CONTAINER_SLEEP_AFTER } from "./config.js";
import { logger } from "./logger.js";
import type { Env } from "./types.js";

/** Forma do JSON que dist/http.js devolve em GET /healthz. */
export interface ContainerHealth {
  status: string;
  server: string;
  version: string;
  /** Campos extras que o servidor queira relatar (ex.: o sih manda os anos em cache). */
  [extra: string]: unknown;
}

/** O que GET /health do Worker relata sobre o container. */
export type ContainerProbe =
  | { container: "up"; health: ContainerHealth }
  | { container: "asleep" }
  | { container: "down"; error: string };

export class McpContainer extends Container<Env> {
  /** Porta em que dist/http.js escuta (PORT no container). */
  defaultPort = 8080;
  /**
   * Tempo sem requisições até o contêiner dormir (SERVER_CONFIG.sleepAfter). Toda
   * requisição encaminhada renova o relógio; a próxima depois do sono paga o cold start.
   */
  sleepAfter = CONTAINER_SLEEP_AFTER;

  override onStart(): void {
    logger.info("container_start", { instance: this.ctx.id.toString() });
  }

  override onStop(params: { exitCode: number; reason: string }): void {
    logger.info("container_stop", { exitCode: params.exitCode, reason: params.reason });
  }

  override onError(error: unknown): void {
    logger.error("container_error", { err: String(error) });
  }

  /**
   * Sonda para GET /health do Worker. Chamada por RPC no stub, NÃO por fetch:
   * `fetch()` acorda o container, e uma sonda que acorda o que sondava
   * manteria a instância ligada para sempre (todo monitor externo bate no
   * /health). Se o processo não está rodando, responde "asleep" sem ligá-lo;
   * se está, pergunta ao /healthz com o timeout dado.
   */
  async probe(timeoutMs: number): Promise<ContainerProbe> {
    if (!this.ctx.container?.running) return { container: "asleep" };
    // Timeout em duas camadas: o AbortSignal no request e uma corrida com o
    // relógio — a biblioteca pode reconstruir o Request e perder o signal.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const relogio = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`healthz sem resposta em ${timeoutMs} ms`)), timeoutMs);
    });
    try {
      const res = await Promise.race([
        this.containerFetch(
          new Request("http://container/healthz", { signal: AbortSignal.timeout(timeoutMs) }),
          this.defaultPort,
        ),
        relogio,
      ]);
      if (!res.ok) return { container: "down", error: `healthz HTTP ${res.status}` };
      return { container: "up", health: (await res.json()) as ContainerHealth };
    } catch (e) {
      return { container: "down", error: String(e) };
    } finally {
      clearTimeout(timer);
    }
  }
}
