/**
 * Sentinela dos `overrides` do npm: avisa quando o conserto do terceiro chegou e o remendo pode sair.
 *
 * Todo `overrides` do package.json é um remendo: força uma versão consertada de uma dependência
 * transitiva que o pacote do meio ainda pede na faixa vulnerável. O remendo continua CORRETO quando
 * o terceiro conserta — só fica inócuo —, e por isso ninguém o tira: na estreia (senado-br-mcp,
 * 05/12/2026), quatro dos nove já não faziam nada havia semanas.
 *
 * O lockfile v2/v3 guarda, para cada pacote instalado, a faixa que ELE declara para cada
 * dependência. Um override é REDUNDANTE quando todo pacote que puxa a dependência (no override
 * aninhado `pai: { dep }`, todo pacote da subárvore do pai, resolvida como o Node resolve) já
 * declara uma faixa contida na do override: sem ele, o npm instalaria o mesmo. É ÓRFÃO quando
 * ninguém mais a puxa. Fora da conta: a raiz e as pastas de workspace (a dependência direta é
 * escolha nossa, não remendo) e o peer OPCIONAL (não instala nada).
 *
 * Puro: recebe o package.json e o lockfile já lidos e a função `subset` do `semver`. A suíte pronta
 * para o vitest está em `@sbissoli/mcp-tool-tests/vitest` (`suiteDosOverrides`).
 */

/** Uma entrada de `packages` do package-lock.json. */
export interface EntradaDoLock {
  version?: string;
  link?: boolean;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

export interface LockfileNpm {
  packages: Record<string, EntradaDoLock>;
}

export type ValorDeOverride = string | { [dep: string]: ValorDeOverride };

export interface ManifestoComOverrides {
  overrides?: Record<string, ValorDeOverride>;
}

/** Um override achatado: `pai` é o caminho de pacotes acima (vazio no de topo). */
export interface Override {
  pai: string[];
  dep: string;
  faixa: string;
  /** Como aparece no package.json: `exceljs > minimatch`. */
  rotulo: string;
}

export interface Pedido {
  /** Quem pede (nome do pacote, sem o caminho de node_modules). */
  quem: string;
  faixa: string;
}

export interface AvaliacaoDeOverride extends Override {
  estado: "necessario" | "redundante" | "orfao";
  /** Todos os pedidos da dependência no escopo do override. */
  pedidos: Pedido[];
  /** Os pedidos que caem FORA da faixa do override (os que o tornam necessário). */
  precisam: Pedido[];
  /** O que fazer, em português, quando não é necessário. */
  mensagem: string;
}

/** `subset(a, b)` do `semver`: toda versão de `a` está em `b`. */
export type Subset = (faixa: string, dentroDe: string) => boolean;

/**
 * Achata os overrides. Override aninhado em mais de um nível (`a: { b: { c } }`) vira `pai = [a, b]`.
 * A chave `"."` (o próprio pacote, forma do npm para dar faixa ao pai e aos filhos) aplica ao pai.
 */
export function achatarOverrides(manifesto: ManifestoComOverrides): Override[] {
  const fora: Override[] = [];
  const andar = (obj: Record<string, ValorDeOverride>, pai: string[]) => {
    for (const [chave, valor] of Object.entries(obj)) {
      if (typeof valor === "string") {
        const [dep, cima] = chave === "." ? [pai.at(-1) ?? "", pai.slice(0, -1)] : [chave, pai];
        if (!dep) continue;
        fora.push({ pai: cima, dep, faixa: valor, rotulo: [...cima, dep].join(" > ") });
      } else {
        andar(valor, [...pai, nomeSemFaixa(chave)]);
      }
    }
  };
  andar(manifesto.overrides ?? {}, []);
  return fora;
}

/** `pacote@^1` como chave de override aninhado: a faixa do pai não importa para o escopo. */
function nomeSemFaixa(chave: string): string {
  const i = chave.lastIndexOf("@");
  return i > 0 ? chave.slice(0, i) : chave;
}

/** Resolução do Node: procura `nome` subindo de `caminho` pelas pastas node_modules do lockfile. */
export function resolverNoLock(lock: LockfileNpm, caminho: string, nome: string): string | null {
  let base = caminho;
  for (;;) {
    const cand = base ? `${base}/node_modules/${nome}` : `node_modules/${nome}`;
    if (lock.packages[cand]) return cand;
    if (!base) return null;
    const i = base.lastIndexOf("/node_modules/");
    base = i < 0 ? "" : base.slice(0, i);
  }
}

/** Entrada `node_modules/...` que é instalação (não a raiz, não pasta de workspace nem link para ela). */
function ehInstalado(lock: LockfileNpm, caminho: string): boolean {
  return caminho.includes("node_modules/") && !lock.packages[caminho]?.link;
}

function faixasDeclaradas(e: EntradaDoLock, dep: string): string[] {
  const r = [e.dependencies?.[dep], e.optionalDependencies?.[dep]];
  if (e.peerDependencies?.[dep] && !e.peerDependenciesMeta?.[dep]?.optional) r.push(e.peerDependencies[dep]);
  return r.filter((x): x is string => !!x);
}

/** Caminhos do lockfile no escopo: todos os instalados (override de topo) ou a subárvore do pai. */
function escopo(lock: LockfileNpm, pai: string[]): string[] {
  if (!pai.length) return Object.keys(lock.packages).filter((p) => ehInstalado(lock, p));
  // A subárvore de cada cópia instalada do primeiro pai, descendo pelos pais seguintes.
  let raizes = Object.keys(lock.packages).filter((p) => p.endsWith(`node_modules/${pai[0]}`) && ehInstalado(lock, p));
  for (const proximo of pai.slice(1)) {
    raizes = raizes.map((r) => resolverNoLock(lock, r, proximo)).filter((x): x is string => !!x);
  }
  const vistos = new Set(raizes);
  const fila = [...raizes];
  while (fila.length) {
    const p = fila.shift()!;
    const e = lock.packages[p] ?? {};
    for (const nome of Object.keys({ ...e.dependencies, ...e.optionalDependencies })) {
      const alvo = resolverNoLock(lock, p, nome);
      if (alvo && !vistos.has(alvo)) {
        vistos.add(alvo);
        fila.push(alvo);
      }
    }
  }
  return [...vistos];
}

/** Avalia cada override do manifesto contra o lockfile. */
export function avaliarOverrides(
  manifesto: ManifestoComOverrides,
  lock: LockfileNpm,
  subset: Subset,
): AvaliacaoDeOverride[] {
  return achatarOverrides(manifesto).map((o) => {
    const pedidos = escopo(lock, o.pai).flatMap((p) =>
      faixasDeclaradas(lock.packages[p] ?? {}, o.dep).map((faixa) => ({
        quem: p.replace(/^.*node_modules\//, ""),
        faixa,
      })),
    );
    const precisam = pedidos.filter(({ faixa }) => {
      try {
        return !subset(faixa, o.faixa);
      } catch {
        return true; // faixa que o semver não entende (git, url, alias): na dúvida, o remendo fica
      }
    });
    const sob = o.pai.length ? ` sob ${o.pai.join(" > ")}` : "";
    const estado = pedidos.length === 0 ? "orfao" : precisam.length === 0 ? "redundante" : "necessario";
    const mensagem =
      estado === "orfao"
        ? `ninguém mais puxa ${o.dep}${sob}: o override ${o.rotulo} é órfão — remova-o do package.json, ` +
          `rode npm install e registre no CHANGELOG`
        : estado === "redundante"
          ? `o terceiro consertou: todo pacote que puxa ${o.dep}${sob} já pede dentro de ${o.faixa} ` +
            `(${pedidos.map((x) => `${x.quem} ${x.faixa}`).join(", ")}). Remova o override ${o.rotulo} do ` +
            `package.json, rode npm install e registre no CHANGELOG`
          : `ainda necessário: ${precisam.map((x) => `${x.quem} pede ${x.faixa}`).join(", ")}`;
    return { ...o, estado, pedidos, precisam, mensagem };
  });
}
