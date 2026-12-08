/**
 * A versão recém-publicada no npm já está visível para quem vai validá-la?
 *
 * Por que existe. O MCP Registry, antes de aceitar uma versão, confere no npm
 * o documento DAQUELA versão: `GET <registro>/<pacote>/<versão>` (validador
 * `internal/validators/registries/npm.go` do modelcontextprotocol/registry).
 * Os publish dos MCPs esperavam por outra coisa: `npm view nome@versão`, que lê
 * o documento do PACOTE inteiro (`GET <registro>/<pacote>`). Esse documento é
 * servido pela borda do npm com `Cache-Control: max-age=300` (medido em
 * 07/12/2026: `cf-cache-status: HIT`), e a cópia em cache não tem a versão
 * nova até expirar; o documento da versão não é guardado na borda
 * (`cf-cache-status: DYNAMIC`) e responde assim que o npm termina de
 * processar. Resultado: cada release ficava 2 a 4 min esperando o cache
 * expirar, por um documento que o validador nem lê; pacote NOVO, cujo 404 o
 * cache também guarda, ficava mais (mcp-telemetry 0.1.0, 02/12/2026: > 5 min).
 *
 * Esperar pelo mesmo recurso que o validador lê é o critério certo: quando ele
 * responde 200 com a versão, o registro também a enxerga.
 */

export const REGISTRO_NPM = "https://registry.npmjs.org";

export interface OpcoesEsperarNpm {
  pacote: string;
  versao: string;
  /** Base do registro npm. Padrão: o público. */
  registro?: string;
  /** Quanto esperar ao todo, em ms. 0 = uma consulta só. Padrão: 10 min. */
  prazoMs?: number;
  /** Intervalo entre consultas, em ms. Padrão: 5 s. */
  intervaloMs?: number;
  log?: (linha: string) => void;
}

export interface VersaoNoNpm {
  /** `dist.attestations` presente no documento da versão (publicação por OIDC com proveniência). */
  atestada: boolean;
  /** `mcpName` do package.json publicado, que o MCP Registry confere com o `name` do server.json. */
  mcpName?: string;
}

/**
 * A URL do documento de UMA versão, escapada como o validador do registro a
 * escapa (`url.PathEscape` do Go): `/` do escopo vira `%2F`, `@` fica.
 */
export function urlDaVersao(pacote: string, versao: string, registro = REGISTRO_NPM): string {
  const escapar = (s: string) => encodeURIComponent(s).replace(/%40/g, "@");
  return `${registro.replace(/\/$/, "")}/${escapar(pacote)}/${escapar(versao)}`;
}

/** Uma consulta. `string` = ainda não visível (ou erro), com o motivo. */
export async function lerVersaoNoNpm(o: Pick<OpcoesEsperarNpm, "pacote" | "versao" | "registro">): Promise<VersaoNoNpm | string> {
  const url = urlDaVersao(o.pacote, o.versao, o.registro);
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: "application/json" } });
  } catch (e) {
    return `falha de rede em ${url}: ${(e as Error).message}`;
  }
  if (!res.ok) return `${url} respondeu ${res.status}`;
  const doc = (await res.json()) as { version?: string; mcpName?: string; dist?: { attestations?: unknown } };
  if (doc.version !== o.versao) return `${url} respondeu a versão ${String(doc.version)}`;
  return { atestada: doc.dist?.attestations !== undefined, ...(doc.mcpName ? { mcpName: doc.mcpName } : {}) };
}

/** Consulta até a versão aparecer ou o prazo acabar. Devolve a versão ou o último motivo. */
export async function esperarVersaoNoNpm(o: OpcoesEsperarNpm): Promise<VersaoNoNpm | string> {
  const log = o.log ?? (() => {});
  const prazo = o.prazoMs ?? 600_000;
  const intervalo = o.intervaloMs ?? 5_000;
  const inicio = Date.now();
  for (let t = 1; ; t++) {
    const r = await lerVersaoNoNpm(o);
    if (typeof r !== "string") return r;
    const decorrido = Date.now() - inicio;
    if (decorrido + intervalo > prazo) return r;
    log(`tentativa ${t} (${Math.round(decorrido / 1000)} s): ${r}`);
    await new Promise(res => setTimeout(res, intervalo));
  }
}
