/**
 * @sbissoli/mcp-tool-tests — as camadas de teste por ferramenta dos servidores MCP do portfólio.
 *
 * O cliente MCP de teste fica em `@sbissoli/mcp-tool-tests/cliente` (depende do SDK) e os laços das
 * camadas 2 e 3 e dos portões de tamanho em `@sbissoli/mcp-tool-tests/vitest` (dependem do vitest); o
 * resto não.
 */

export { algum, contem, todos, type CasoDeTool, type Json } from "./casos.js";
export {
  casosSemGravacao,
  citamToolInexistente,
  gravacoesOrfas,
  limiteSemPaginador,
  problemasDeCobertura,
  problemasDeGravacao,
  semCobertura,
  type OpcoesDaGuardaDeGravacao,
  type TabelaDeCobertura,
} from "./cobertura.js";
export {
  ESPALHAMENTO_DO_PAGINADOR,
  FUNCAO_DE_REGISTRO,
  REGISTRO_DE_TOOL,
  objetosSemTotal,
  soCodigo,
  type Achado,
  type OpcoesDaGuardaDeTotal,
} from "./estatico.js";
export { gravarCasos, type ChamadorDeTool, type OpcoesDoGravador, type ResultadoDoGravador } from "./gravador.js";
export {
  LIMITE_SEM_COMPRESSAO,
  escreverGravacao,
  gravarFetch,
  lerGravacao,
  reproduzirFetch,
  type Gravacao,
  type Interacao,
} from "./gravacao.js";
export {
  achatarOverrides,
  avaliarOverrides,
  resolverNoLock,
  type AvaliacaoDeOverride,
  type EntradaDoLock,
  type LockfileNpm,
  type ManifestoComOverrides,
  type Override,
  type Pedido,
  type Subset,
  type ValorDeOverride,
} from "./overrides.js";
export { MARCADOR_DE_MODO, guardaDeModo, type ResultadoDaGuardaDeModo } from "./modo.js";
export {
  LIMITE_RESPOSTA_CARACTERES,
  PAGINADORES,
  argsDoTeto,
  limitesAnunciados,
  type CasoAmplo,
  type LimiteDaTool,
  type NomesDosParametros,
} from "./tamanho.js";
