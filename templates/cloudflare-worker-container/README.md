# Modelo de hosting Cloudflare para servidor MCP em contêiner

Esqueleto instanciável do portfólio para o servidor MCP que **não roda no isolate**
do Worker: DuckDB nativo (sih-br-mcp), Python (geosgb-br-mcp). O servidor de verdade
roda num **Cloudflare Container**. Na frente dele, um Worker de borda cuida de tudo o
que é público e de tudo o que protege. Esta pasta **se copia, não se importa**.

Foi extraído do `sih-br-mcp/worker` em dezembro de 2026, quando o geosgb-br-mcp virou o
segundo servidor em contêiner. Para servidor que roda no isolate, o modelo é o
[`cloudflare-worker`](../cloudflare-worker).

## O que vem pronto

| Rota | O quê | Arquivo |
|---|---|---|
| `/` | Landing page (identificação, contato, exemplos, ferramentas, JSON-LD) | `src/landing.ts` |
| `/icon.png` | Ícone público, antes da auth | `src/icon.ts` |
| `/robots.txt`, `/sitemap.xml`, `/<chave>.txt` | Descoberta e IndexNow | `src/discovery.ts` |
| `/health` | Worker de pé + sonda do contêiner **sem acordá-lo** (`asleep` não é falha) | `src/container.ts` |
| `/status` | Versão e o deploy (`version_metadata`) | `src/status.ts` |
| `/metrics` | Uso agregado (Durable Object `UsageTracker`) | `src/usage.ts` |
| `/.well-known/mcp/server-card.json` | Card do contêiner; lista estática quando ele não responde | `src/card.ts` |
| `/.well-known/glama.json` | Mantenedor, para o Glama | `src/index.ts` |
| `/mcp` | Host/Origin (403), bearer opcional, rate limit, proxy em stream ao contêiner | `src/index.ts`, `src/mcp-proxy.ts` |

Transversais: telemetria por chamada no Analytics Engine, com o desfecho lido do
**envelope** da resposta e não do HTTP (`src/envelope.ts`, `@sbissoli/mcp-telemetry`), e a
classe do erro (`src/call-shape.ts`). Sessão sorteada na borda, porque o contêiner não
guarda sessão. Rota privada do dono (`SELF_ROUTE`) marcada como uso próprio. `DELETE /mcp`
responde 405 na borda.

## Contrato do contêiner

O que o servidor dentro da imagem tem de cumprir:

- Escutar em `0.0.0.0:8080` (`defaultPort` em `src/container.ts`).
- `POST /mcp`: Streamable HTTP **sem sessão**. Cada pedido é independente, porque o
  contêiner dorme e acorda entre duas chamadas. Pode responder em JSON ou SSE: a borda
  repassa em stream.
- `GET /healthz`: 200 com `{status, server, version}`, sem tocar a fonte de dados. É o
  que a borda sonda.
- **Não** validar Host nem Origin (o SDK Python valida por padrão: desligar). A borda é
  o único cliente, e ela encaminha com o Host público.
- Opcional: mandar a classe do erro de uma tool em `_meta[SERVER_CONFIG.errorClassMetaKey]`.

## Instanciar

1. Copiar esta pasta para `worker/` no repositório do servidor (sem `node_modules`).
   O `Dockerfile` fica na raiz do repositório (`image: "../Dockerfile"`).
2. `src/config.ts`: identidade, hostnames, `CONTAINER_INSTANCE`, `TOOLS`, texto da landing,
   uma `indexNowKey` nova e a `errorClassMetaKey` do servidor.
3. `wrangler.jsonc`: `name`, `routes` (domínio próprio), `dataset` do Analytics Engine.
   Os nomes de classe (`McpContainer`) e de binding (`MCP`) podem ficar como estão.
4. `src/icon.ts`: o ícone do servidor (`base64 -w0 icon.png`).
5. No repositório da instância, acrescentar os testes que dependem do servidor: `TOOLS` contra
   o `tools/list` real, a versão do config contra a do pacote, `server.json` × ícone × site,
   e a chave do `_meta` igual dos dois lados.
6. Deploy por CI na tag (`wrangler deploy` constrói a imagem e exige Docker), com segredo
   `CLOUDFLARE_API_TOKEN`; ao fim, conferir a versão hospedada e uma chamada real.

`npm test` e `npm run typecheck` rodam dentro da pasta. No commons, rodam também pela raiz,
no CI.
