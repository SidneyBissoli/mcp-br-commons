/**
 * `@sbissoli/mcp-surface/anotacoes`: o título de exibição de cada tool também em
 * `annotations.title`.
 *
 * Por que existe. O MCP tem dois lugares para o nome de exibição de uma tool: o
 * `title` da própria tool e o `annotations.title`, mais antigo. O Claude
 * Connectors Directory lê só o segundo (política do diretório, item 5E) e aponta
 * "Missing title annotation" em quem declara só o primeiro. Em 16/12/2026 o ibge
 * resolveu isso com uma função local, que o uis copiou no dia seguinte. Medido em
 * 17/12/2026 no `tools/list` dos endpoints: ilo, medical e sih seguiam sem
 * `annotations.title` (55 tools). A função passou a morar aqui, em vez de ser
 * copiada para mais três servidores.
 *
 * Desenho:
 * - O título vem do `title` da própria tool, num ponto só. Os dois campos nunca
 *   divergem, e não há um segundo texto a manter por tool.
 * - Embrulha `registerTool` em vez de editar cada registro: as tools registradas
 *   por terceiros (`registerDeepResearchTools` do `@sbissoli/mcp-search`, que
 *   registra `search` e `fetch` com um único objeto de anotações) entram junto.
 * - Chamar ANTES de registrar as tools. Tool registrada antes da chamada não é
 *   alcançada; `toolsSemTituloNasAnotacoes` é a guarda que pega esse esquecimento
 *   no teste do servidor.
 * - Import do SDK só de tipo: o bundle do Worker não ganha nada com este caminho.
 */

import type { McpServer } from "@modelcontextprotocol/server";

/**
 * Faz `server` publicar o `title` de cada tool também em `annotations.title`.
 *
 * Tool sem `title` fica como está (não se inventa título a partir do nome).
 * Um `annotations.title` explícito no registro é sobrescrito pelo `title`, para
 * que os dois não divirjam. Chamar de novo no mesmo servidor não embrulha duas
 * vezes.
 */
export function espelharTituloNasAnotacoes(server: McpServer): void {
  type ArgsDoRegistro = Parameters<McpServer["registerTool"]>;
  const marcado = server as McpServer & { [ESPELHADO]?: true };
  if (marcado[ESPELHADO]) return;
  const registrar = server.registerTool.bind(server) as (
    ...args: ArgsDoRegistro
  ) => ReturnType<McpServer["registerTool"]>;
  const comTitulo = (...[nome, config, handler]: ArgsDoRegistro) =>
    registrar(
      nome,
      config.title === undefined
        ? config
        : { ...config, annotations: { ...config.annotations, title: config.title } },
      handler,
    );
  server.registerTool = comTitulo as McpServer["registerTool"];
  marcado[ESPELHADO] = true;
}

const ESPELHADO = Symbol.for("@sbissoli/mcp-surface/anotacoes:espelhado");

/**
 * O que a guarda lê de cada item do `tools/list`. Os opcionais aceitam
 * `undefined` explícito para que o item do SDK (`client.listTools()`) entre
 * direto, também sob `exactOptionalPropertyTypes`.
 */
export interface ToolListada {
  name: string;
  title?: string | undefined;
  annotations?: { title?: string | undefined } | undefined;
}

/**
 * Nomes das tools de um `tools/list` que o diretório listaria sem título: sem
 * `title`, sem `annotations.title`, ou com os dois diferentes. Lista vazia =
 * superfície pronta para o diretório. Serve ao teste do servidor (lista vinda do
 * transporte em memória) e a quem confere um endpoint no ar.
 */
export function toolsSemTituloNasAnotacoes(tools: readonly ToolListada[]): string[] {
  return tools
    .filter((t) => !t.title || !t.annotations?.title || t.annotations.title !== t.title)
    .map((t) => t.name);
}
