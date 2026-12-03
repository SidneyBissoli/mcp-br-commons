/**
 * O cliente MCP de teste — chama UMA tool como um cliente de verdade chamaria (`tools/list` antes de
 * `tools/call`, JSON no fio, pelo `Client` do SDK via `@sbissoli/mcp-surface/cliente`) e devolve o
 * resultado com o texto já juntado. Comum às camadas ao vivo, de reprodução e ao gravador, para que as
 * três exercitem o MESMO caminho.
 *
 * Fica num subcaminho próprio (`@sbissoli/mcp-tool-tests/cliente`) porque depende do SDK; o resto do
 * pacote não.
 */

import type { Client } from "@modelcontextprotocol/client";
import { chamarComoCliente, conectarComoCliente } from "@sbissoli/mcp-surface/cliente";
import { limitesAnunciados, type LimiteDaTool, type NomesDosParametros } from "./tamanho.js";

export interface ResultadoDaTool {
  isError: boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  estruturado: any;
  texto: string;
}

export interface PropriedadeAnunciada {
  description?: string;
  default?: unknown;
  enum?: unknown[];
  type?: string | string[];
}

export interface OpcoesDoCliente {
  /** Cria o servidor do canal stdio (sem bindings), como o `cli.ts` de cada servidor. */
  criarServidor: () => Parameters<typeof conectarComoCliente>[0];
  /**
   * Antes de cada chamada — tipicamente zerar o cache em memória, senão o segundo caso que pede a mesma
   * URL é servido da memória, a gravação dele sai vazia e a reprodução passa sem ter ido à "fonte".
   */
  antesDeCadaChamada?: () => void;
  /**
   * Reescreve o erro de uma tool que respondeu `isError` antes de relançá-lo — ex.: pôr um
   * `UpstreamError` na `cause` quando o envelope diz que a falha é transitória, para o `aoVivo` do
   * `@sbissoli/mcp-live-source` ler queda da fonte como aviso, não como defeito.
   */
  erroDaTool?: (erro: unknown) => unknown;
  /**
   * Os nomes do tamanho da página e do paginador neste servidor, para `limitesDasTools` (padrão: os do
   * senado, `limite`/`pagina`). Sem isto, um servidor que chama o parâmetro de `limit` (ilo, uis) ou
   * `max_results` (medical) lia um mapa vazio — e o portão de teto passava sem conferir nada.
   */
  nomesDosParametros?: NomesDosParametros;
}

export interface ClienteDeTeste {
  chamarTool(nome: string, args: Record<string, unknown>): Promise<ResultadoDaTool>;
  nomesDasTools(): Promise<string[]>;
  limitesDasTools(): Promise<Map<string, LimiteDaTool>>;
  esquemasDasTools(): Promise<Map<string, Record<string, PropriedadeAnunciada>>>;
  fechar(): Promise<void>;
}

export function criarClienteDeTeste(opcoes: OpcoesDoCliente): ClienteDeTeste {
  let cliente: Client | undefined;
  const conectar = async (): Promise<Client> => {
    if (!cliente) {
      cliente = await conectarComoCliente(opcoes.criarServidor());
      // O validador do Client só confere `tools/call` contra o schema que guardou do `tools/list`.
      await cliente.listTools();
    }
    return cliente;
  };
  return {
    async chamarTool(nome, args) {
      opcoes.antesDeCadaChamada?.();
      const c = await conectar();
      let r: Awaited<ReturnType<typeof chamarComoCliente>>;
      try {
        r = await chamarComoCliente(c, nome, args);
      } catch (e) {
        throw opcoes.erroDaTool ? opcoes.erroDaTool(e) : e;
      }
      const conteudo = Array.isArray(r.content) ? r.content : [];
      const texto = conteudo.map((x: { type?: string; text?: string }) => (x.type === "text" ? (x.text ?? "") : "")).join("\n");
      return { isError: r.isError === true, estruturado: r.structuredContent, texto };
    },
    async nomesDasTools() {
      const { tools } = await (await conectar()).listTools();
      return tools.map((t) => t.name).sort();
    },
    async limitesDasTools() {
      const { tools } = await (await conectar()).listTools();
      return limitesAnunciados(tools, opcoes.nomesDosParametros);
    },
    async esquemasDasTools() {
      const { tools } = await (await conectar()).listTools();
      return new Map(tools.map((t) => [t.name, (t.inputSchema?.properties ?? {}) as Record<string, PropriedadeAnunciada>]));
    },
    async fechar() {
      await cliente?.close();
      cliente = undefined;
    },
  };
}
