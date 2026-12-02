/**
 * Portões de TAMANHO e de TETO (varredura de lacunas do senado, 30/11/2026). Uma resposta acima de ~80 mil
 * caracteres não chega inteira ao cliente (o Claude Code corta saída de MCP em ~25 mil tokens), e o modelo
 * nem consegue dizer quantos itens havia. Cada servidor guarda o pior caso PLAUSÍVEL de cada tool (um mês
 * ou um ano inteiro, padrões sem filtro, `limite` padrão) e o mede ao vivo; o portão de teto repete cada
 * caso amplo com o `limite` MÁXIMO que a tool anuncia — um máximo de 500 num item de 2 KB é 1 MB.
 */

/** O que uma resposta de tool pode ter, em caracteres, para chegar inteira ao cliente. */
export const LIMITE_RESPOSTA_CARACTERES = 80_000;

export interface CasoAmplo {
  tool: string;
  args: Record<string, unknown>;
  /** Caracteres medidos antes de paginar (só nas medidas), para o histórico. */
  antes?: number;
  /**
   * Args do portão de TETO quando o caso amplo não exercita o `limite` (ex.: um modo de estatísticas);
   * sem isto, o portão usa `args`. O portão acrescenta `limite` = o máximo anunciado.
   */
  teto?: Record<string, unknown>;
}

/** Parâmetros que levam ao resto de uma lista cortada por `limite`. */
export const PAGINADORES = ["pagina", "offset", "sequenciaInicio"] as const;

export interface LimiteDaTool {
  maximo: number;
  padrao?: number;
  /** O parâmetro que alcança os itens além do `limite`, se a tool tiver um. */
  paginador?: string;
}

/**
 * Os nomes de parâmetro de cada servidor (o portfólio mistura pt e en: o senado usa `limite`/`pagina`, o
 * medical `max_results`). Padrão: os do senado.
 */
export interface NomesDosParametros {
  /** O parâmetro do tamanho da página. Padrão: `limite`. */
  limite?: string;
  /** Os parâmetros que alcançam o resto de uma lista cortada. Padrão: `PAGINADORES`. */
  paginadores?: readonly string[];
}

interface ToolAnunciada {
  name: string;
  inputSchema?: unknown;
}

/** O `limite` que cada tool anuncia (máximo e padrão do JSON Schema) e o parâmetro de página, se houver. */
export function limitesAnunciados(tools: readonly ToolAnunciada[], nomes: NomesDosParametros = {}): Map<string, LimiteDaTool> {
  const nomeDoLimite = nomes.limite ?? "limite";
  const paginadores = nomes.paginadores ?? PAGINADORES;
  const out = new Map<string, LimiteDaTool>();
  for (const t of tools) {
    const props = ((t.inputSchema as { properties?: unknown } | undefined)?.properties ?? {}) as Record<
      string,
      { maximum?: number; default?: number }
    >;
    const lim = props[nomeDoLimite];
    if (typeof lim?.maximum !== "number") continue;
    const paginador = paginadores.find((p) => p in props);
    out.set(t.name, {
      maximo: lim.maximum,
      ...(typeof lim.default === "number" ? { padrao: lim.default } : {}),
      ...(paginador ? { paginador } : {}),
    });
  }
  return out;
}

/** Os args do portão de teto de um caso amplo: `teto` (ou `args`) com o limite = o máximo anunciado. */
export function argsDoTeto(caso: CasoAmplo, limite: LimiteDaTool, nomeDoLimite = "limite"): Record<string, unknown> {
  return { ...(caso.teto ?? caso.args), [nomeDoLimite]: limite.maximo };
}
