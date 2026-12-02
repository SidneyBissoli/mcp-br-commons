/**
 * Guarda estática de `total` — lida no CÓDIGO-FONTE das tools, cobre todos os modos.
 *
 * A guarda da reprodução só vê o modo do caso gravado de cada tool; medido no senado em 01/12/2026, 79
 * valores de modo/tipo/seção/status das tools paginadas não tinham caso. Esta guarda reprova todo objeto
 * com `count` e SEM `total` (nem espalhamento do paginador comum) dentro do handler de uma tool que
 * anuncia `limite`: sem `total`, o modelo lê o tamanho da página como a contagem. Objetos fora de
 * handler (funções auxiliares) seguem a mesma regra, salvo exceções que cada servidor lista com motivo.
 *
 * O recorte do objeto é feito aqui: pula strings, templates e comentários e casa chaves. (O TypeScript
 * 7.0.2 tem parser para JS só como API instável, `typescript/unstable/sync`; na 7.1 vira
 * `typescript/sync` — trocar este scanner pelo parser quando a 7.1 sair estável.)
 */

/** `...pagina`, `...pag`, `...paginar(`, `...cabecalhoDePagina(`, `...resumoDePagina(`. */
export const ESPALHAMENTO_DO_PAGINADOR = /\.\.\.\s*(pag[A-Za-z]*|cabecalho[A-Za-z]*|resumoDePagina[A-Za-z]*)\b/;
/** Registro de tool no fonte: `.tool(` seguido do nome entre aspas. */
export const REGISTRO_DE_TOOL = /\.tool\(\s*\n?\s*"([a-z_]+)"/;
/** Nome da função que registra as tools de um módulo. */
export const FUNCAO_DE_REGISTRO = /^register/;

export interface OpcoesDaGuardaDeTotal {
  espalhamentoDoPaginador?: RegExp;
  /** A chave da contagem da página. Padrão: `count`. */
  chaveDaContagem?: string;
  /** As chaves que valem como total da lista inteira. Padrão: `["total"]`. */
  chavesDoTotal?: readonly string[];
  registroDeTool?: RegExp;
  funcaoDeRegistro?: RegExp;
}

/** Troca strings, templates e comentários por espaços (mesmo comprimento): sobra só o código. */
export function soCodigo(src: string): string {
  const out = src.split("");
  let i = 0;
  const apaga = (a: number, b: number) => {
    for (let k = a; k < b; k++) if (out[k] !== "\n") out[k] = " ";
  };
  const pilhaTemplate: number[] = []; // profundidade de chaves quando entrou num `${`
  let chaves = 0;
  const lerTemplate = (inicio: number): number => {
    // a partir do caractere após a crase; devolve o índice após a crase de fechamento, ou o de `${`
    let k = inicio;
    while (k < src.length) {
      if (src[k] === "\\") { k += 2; continue; }
      if (src[k] === "`") return k + 1;
      if (src[k] === "$" && src[k + 1] === "{") return -(k + 2); // entra em expressão
      k++;
    }
    return src.length;
  };
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "/" && d === "/") {
      const fim = src.indexOf("\n", i);
      const f = fim < 0 ? src.length : fim;
      apaga(i, f);
      i = f;
    } else if (c === "/" && d === "*") {
      const fim = src.indexOf("*/", i + 2);
      const f = fim < 0 ? src.length : fim + 2;
      apaga(i, f);
      i = f;
    } else if (c === '"' || c === "'") {
      let k = i + 1;
      while (k < src.length && src[k] !== c && src[k] !== "\n") k += src[k] === "\\" ? 2 : 1;
      apaga(i, k + 1);
      i = k + 1;
    } else if (c === "`") {
      const r = lerTemplate(i + 1);
      if (r >= 0) { apaga(i, r); i = r; }
      else { apaga(i, -r); pilhaTemplate.push(chaves); i = -r; }
    } else if (c === "}" && pilhaTemplate.length && pilhaTemplate[pilhaTemplate.length - 1] === chaves) {
      pilhaTemplate.pop();
      const r = lerTemplate(i + 1);
      if (r >= 0) { apaga(i, r); i = r; }
      else { apaga(i, -r); pilhaTemplate.push(chaves); i = -r; }
    } else {
      if (c === "{") chaves++;
      else if (c === "}") chaves--;
      i++;
    }
  }
  return out.join("");
}

/** Abre e fecha do objeto que contém a posição `p` (chave imediatamente envolvente). */
function objetoEm(cod: string, p: number): [number, number] {
  let prof = 0;
  let a = p;
  for (; a >= 0; a--) {
    if (cod[a] === "}") prof++;
    else if (cod[a] === "{") {
      if (prof === 0) break;
      prof--;
    }
  }
  prof = 0;
  let b = p;
  for (; b < cod.length; b++) {
    if (cod[b] === "{") prof++;
    else if (cod[b] === "}") {
      if (prof === 0) break;
      prof--;
    }
  }
  return [a, b];
}

/** Trechos do nível de cima do objeto (sem o conteúdo de objetos/chamadas aninhados). */
function nivelDeCima(cod: string, a: number, b: number): string {
  let prof = 0;
  let s = "";
  for (let k = a + 1; k < b; k++) {
    const c = cod[k]!;
    if ("{([".includes(c)) prof++;
    if (prof === 0) s += c;
    else if (prof === 1 && "{([".includes(c)) s += c; // marca a abertura, para ver `...ident(` / `...(`
    if (")]}".includes(c)) prof--;
  }
  return s;
}

export interface Achado {
  arquivo: string;
  linha: number;
  tool: string | null;
  funcao: string | null;
}

/** Todo objeto com `count:` sem `total` no nível de cima nem espalhamento do paginador. */
export function objetosSemTotal(arquivo: string, src: string, opcoes: OpcoesDaGuardaDeTotal = {}): Achado[] {
  const espalhamento = opcoes.espalhamentoDoPaginador ?? ESPALHAMENTO_DO_PAGINADOR;
  const registroDeTool = opcoes.registroDeTool ?? REGISTRO_DE_TOOL;
  const funcaoDeRegistro = opcoes.funcaoDeRegistro ?? FUNCAO_DE_REGISTRO;
  const contagem = opcoes.chaveDaContagem ?? "count";
  const totais = opcoes.chavesDoTotal ?? ["total"];
  const esc = (k: string) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const reContagem = new RegExp(String.raw`[{,\s]` + esc(contagem) + String.raw`\s*:`, "g");
  const reContagemNoTopo = new RegExp(String.raw`(?:^|[,{\s])` + esc(contagem) + String.raw`\s*:`);
  const reTotal = new RegExp(String.raw`(?:^|[,{\s])(?:` + totais.map(esc).join("|") + String.raw`)\s*(?:[:,}]|$)`);
  const cod = soCodigo(src);
  // Onde começa cada registro de tool: `.tool(` seguido do nome.
  const registros: Array<{ pos: number; nome: string }> = [];
  for (const m of src.matchAll(new RegExp(registroDeTool.source, "g"))) registros.push({ pos: m.index!, nome: m[1]! });
  const funcoes: Array<{ pos: number; nome: string }> = [];
  for (const m of cod.matchAll(/(?:^|\n)(?:export\s+)?(?:async\s+)?function\s+([A-Za-z0-9_]+)|(?:^|\n)(?:export\s+)?const\s+([A-Za-z0-9_]+)\s*=/g)) {
    funcoes.push({ pos: m.index!, nome: (m[1] ?? m[2])! });
  }
  const achados: Achado[] = [];
  for (const m of cod.matchAll(reContagem)) {
    const p = m.index! + m[0].indexOf(contagem);
    const [a, b] = objetoEm(cod, p);
    if (a < 0 || b >= cod.length) continue;
    const topo = nivelDeCima(cod, a, b);
    if (!reContagemNoTopo.test(topo)) continue; // a contagem é de um objeto aninhado
    if (reTotal.test(topo)) continue;
    // Espalhamento do paginador: `...pagina`, `...pag`, `...paginar(`, `...cabecalhoDePagina(` etc.
    if (espalhamento.test(topo)) continue;
    const reg = [...registros].reverse().find((r) => r.pos < p);
    // Registro "dono" só se o `count` estiver antes do próximo registro E dentro de uma função register*.
    const prox = registros.find((r) => r.pos > (reg?.pos ?? -1));
    const fun = [...funcoes].reverse().find((f) => f.pos < p);
    const dentroDeRegistro = !!reg && (!prox || p < prox.pos) && !!fun && funcaoDeRegistro.test(fun.nome) && reg.pos > fun.pos;
    achados.push({
      arquivo,
      linha: src.slice(0, p).split("\n").length,
      tool: dentroDeRegistro ? reg!.nome : null,
      funcao: dentroDeRegistro ? null : (fun?.nome ?? null),
    });
  }
  return achados;
}

