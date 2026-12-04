/**
 * Identidade e tunáveis do Worker de borda — o ÚNICO arquivo que muda de um servidor para outro
 * (com `icon.ts`, `wrangler.jsonc` e o texto da landing aqui embaixo). Os demais módulos leem daqui.
 *
 * Modelo `cloudflare-worker-container` do mcp-br-commons: a borda na Cloudflare na frente de um
 * Cloudflare Container que roda o servidor MCP de verdade. Extraído do sih-br-mcp (dez/2026),
 * quando o geosgb-br-mcp (Python) virou o segundo servidor em contêiner. Os valores abaixo são de
 * EXEMPLO: trocar todos ao instanciar (README).
 */

export const SERVER_CONFIG = {
  /** Nome curto do servidor (/status, landing, server card). Igual ao `serverInfo.name` do contêiner. */
  name: "exemplo-br-mcp",
  /**
   * Versão do servidor. O servidor de verdade mora no contêiner; a borda só precisa dela para o
   * /status e a landing. Num servidor TypeScript, importar do package.json da raiz (como o sih);
   * noutra linguagem, manter aqui com teste contra o arquivo de versão do pacote (como o geosgb).
   */
  version: "0.0.0",
  /** Título de exibição. Mesmo texto do `title` do server.json. */
  title: "Exemplo MCP",
  /** Uma frase: o que o servidor serve e de qual fonte. */
  description: "Servidor MCP de exemplo.",
  /** Contato exibido na landing page (a URL raiz é o que sysadmins da fonte veem no User-Agent). */
  contactEmail: "contato@example.com",
  /** Site do servidor: o DOMÍNIO PRÓPRIO, não o repositório (é o que o server.json declara). */
  websiteUrl: "https://exemplo.sidneybissoli.com",
  /** Repositório do código-fonte (server card, landing, JSON-LD). */
  repositoryUrl: "https://github.com/SidneyBissoli/exemplo-br-mcp",
  /** Chave do IndexNow. PÚBLICA por desenho (servida em `/<chave>.txt`): gerar uma por domínio. */
  indexNowKey: "00000000000000000000000000000000",
  /** Rota do endpoint MCP — a mesma que o contêiner serve. */
  mcpRoute: "/mcp",
  /**
   * Hostnames aceitos no header Host do /mcp (spec MCP 2025-11-25: validar Host e Origin contra
   * DNS rebinding; 403 se inválido). O contêiner NÃO valida — este é o único lugar.
   */
  allowedHostnames: [
    "exemplo.sidneybissoli.com",
    "exemplo-br-mcp-edge.sidneybissoli.workers.dev",
    "localhost",
    "127.0.0.1",
  ] as readonly string[],
  /**
   * O /mcp exige credencial? `false` = aberto (nenhum `wrangler secret put API_KEY`). Vai para o
   * `authentication.required` do server card; tests/card.test.ts confere contra a borda.
   */
  authRequired: false,
  /**
   * Chave do `_meta` em que o contêiner pode mandar a classe do erro de uma tool (`contrato`,
   * `nao_encontrado`, `fonte`, `defeito`, `outro`); quando ausente, a borda classifica pela frase
   * (src/call-shape.ts). Namespace do servidor, para não colidir com outro.
   */
  errorClassMetaKey: "com.sidneybissoli.exemplo/classe-do-erro",
} as const;

/** Instância do contêiner. UMA por desenho (`max_instances: 1` no wrangler.jsonc). */
export const CONTAINER_INSTANCE = "exemplo-1";

/** Tempo sem requisições até o contêiner dormir (formato do @cloudflare/containers: "10m", "1h"). */
export const CONTAINER_SLEEP_AFTER = "15m";

/** Tempo máximo da sonda do /healthz do contêiner em GET /health (ms). */
export const HEALTH_PROBE_TIMEOUT_MS = 3_000;

/**
 * As ferramentas do servidor — nome e título. Alimentam a landing e o server card quando o
 * contêiner não responde. Manter em dia com o servidor por teste no repositório da instância
 * (o sih compara com ../src/tools.ts; o geosgb, com o `tools/list` do Python).
 */
export const TOOLS = [
  { name: "exemplo_tool", title: "Ferramenta de exemplo" },
] as const satisfies readonly { name: string; title: string }[];

/**
 * Páginas de conteúdo próprias servidas na raiz do domínio além da landing (ex.: a comparação do
 * sih com microdatasus e PySUS). Entram no sitemap. `html` é a página inteira.
 */
export const EXTRA_PAGES: readonly { route: string; lastmod: string; html: () => string }[] = [];

/**
 * Rate limit de entrada por cliente (IP). Token bucket em memória por isolate: proteção contra
 * burst, não limite global. 20/5 por segundo: abaixo disso o mcpscore (~60 requisições de protocolo
 * em segundos) leva 429 (medido no sih em 25/09/2026).
 */
export const RATE_LIMIT = {
  clientBurst: 20,
  clientRefillPerSec: 5,
  maxClientBuckets: 1000,
} as const;

/** Texto da LANDING PAGE — a única superfície própria do produto. `lang` segue o PÚBLICO. */
export const LANDING = {
  lang: "pt-BR" as "pt-BR" | "en",
  resumo: "Servidor MCP de exemplo, com a fonte citada em cada resposta.",
  exemplos: ["“Uma pergunta que o servidor responde.”"] as readonly string[],
  destaques: ["Toda resposta traz bloco de procedência."] as readonly string[],
  repoUrl: SERVER_CONFIG.repositoryUrl,
  /** Pacote instalável localmente (npm, PyPI), ou "" se não houver. */
  packageUrl: "",
  /** Onde o pacote mora, para o rótulo do link ("npm", "PyPI"). */
  packageRegistry: "npm" as "npm" | "PyPI",
  docsUrl: "",
  emOutroIdioma: {
    lang: "en" as "pt-BR" | "en",
    resumo: "Example MCP server, every figure with its source.",
    exemplos: ["“A question the server answers.”"] as readonly string[],
  },
} as const;
