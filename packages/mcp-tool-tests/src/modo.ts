/**
 * Guarda de PARÂMETRO DE MODO (padrão (c) da varredura de lacunas do senado, 30/11/2026): uma tool com
 * modos (`tipo`, `modo`, `estatisticas`) aceita parâmetros que só um dos modos lê; passado no modo errado,
 * o parâmetro sumia em silêncio e a resposta parecia atendê-lo. O remédio de cada servidor é uma tabela
 * (tool → parâmetro → onde vale) que põe um aviso no resultado. Esta guarda, derivada de `tools/list`,
 * exige uma regra na tabela (ou uma exceção com motivo) para todo parâmetro cuja DESCRIÇÃO diz que ele
 * depende do modo.
 *
 * Limite conhecido: a guarda só alcança o que a descrição declara; parâmetro de modo sem essa menção
 * escapa.
 */

/** Frases com que uma descrição diz que o parâmetro só vale em parte das chamadas. */
export const MARCADOR_DE_MODO =
  /ignorad[oa]s? (em|quando|no|na|se)\b|só atua|só vale|só em \w+=|só para tipo|só tem efeito|efetivo apenas|quando estatisticas=true|^tipo=\w+|^modo=\w+|\(tipo=\w+\)/i;

export interface ResultadoDaGuardaDeModo {
  /** `tool.parametro` cuja descrição diz depender do modo e que não tem regra nem exceção. */
  semRegra: string[];
  /** Exceções (`tool.parametro`) cuja descrição já não casa o marcador — saem da lista. */
  excecoesMortas: string[];
  /** Regras ou exceções que apontam para parâmetro que a tool não anuncia. */
  orfas: string[];
}

/**
 * @param esquemas tool → propriedades do `inputSchema` (como `tools/list` anuncia)
 * @param regras   tool → parâmetros com regra na tabela do servidor
 * @param excecoes `tool.parametro` → motivo
 */
export function guardaDeModo(
  esquemas: ReadonlyMap<string, Readonly<Record<string, { description?: string }>>>,
  regras: Readonly<Record<string, readonly string[]>>,
  excecoes: Readonly<Record<string, string>> = {},
  marcador: RegExp = MARCADOR_DE_MODO,
): ResultadoDaGuardaDeModo {
  const semRegra: string[] = [];
  for (const [tool, props] of esquemas) {
    for (const [param, p] of Object.entries(props)) {
      if (!marcador.test(p.description ?? "")) continue;
      const chave = `${tool}.${param}`;
      if (!(regras[tool] ?? []).includes(param) && !(chave in excecoes)) semRegra.push(chave);
    }
  }
  const excecoesMortas = Object.keys(excecoes).filter((k) => {
    const [tool, param] = k.split(".") as [string, string];
    return !marcador.test(esquemas.get(tool)?.[param]?.description ?? "");
  });
  const orfas = [
    ...Object.keys(excecoes),
    ...Object.entries(regras).flatMap(([tool, ps]) => ps.map((p) => `${tool}.${p}`)),
  ].filter((k) => {
    const [tool, param] = k.split(".") as [string, string];
    return !(param in (esquemas.get(tool) ?? {}));
  });
  return { semRegra: semRegra.sort(), excecoesMortas: excecoesMortas.sort(), orfas: [...new Set(orfas)].sort() };
}
