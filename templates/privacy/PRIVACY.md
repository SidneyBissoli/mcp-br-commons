# Privacy Policy — {{REPO}}

**Effective date:** {{DATA_DE_VIGENCIA}} · **Service:** `{{URL_DO_SERVICO}}` (remote MCP server)

This service provides read-only access to {{O_QUE_O_SERVICO_DA}}. It requires no
account, no login, and no API key.

## What we collect

- **Nothing that identifies you.** The server does not log query content, the
  values of tool parameters, request bodies, or any user data.
- **Aggregate usage metrics:** event type (request, tool call, tool error,
  auth failure, rate-limited), tool or route name, and daily counts. These
  aggregates contain no IP addresses and no query content, and are publicly
  visible at `/metrics`.
- **Per-call telemetry:** for each call we record the tool name, the outcome
  (and error class), {{PARAMETROS}}the country and the network organisation of
  the request as reported by Cloudflare{{IDAS}}. No IP address and no query
  content are recorded.
- **MCP session id and client name:** on each `initialize` the server issues a
  random session id (UUID v4) and the client echoes it on later requests. It is
  kept only in the usage telemetry, to link the messages of one handshake; it is
  not stored anywhere else and identifies neither a person nor a device. The
  name of the client software declared in the handshake (`clientInfo.name`,
  normalised) is recorded on the handshake line only.
- **Request logs** (Cloudflare Workers Logs) carry only the HTTP method, path,
  response status, {{NOMES_DAS_TOOLS_NO_LOG}}and latency, never the request
  body, tool arguments or client IP.
- **Rate limiting** uses the client IP (`CF-Connecting-IP`) in ephemeral
  in-process memory only (token bucket). It is never persisted or logged by the
  application.
<!-- OPCIONAL: contadores públicos além do /metrics (o medical tem /stats). Apagar se não houver. -->

## Infrastructure

The service runs on Cloudflare Workers{{CONTEINER}}. Cloudflare, as hosting
provider, may process connection metadata (including IP addresses) per its own
[privacy policy](https://www.cloudflare.com/privacypolicy/).

## Upstream requests

Your queries are translated into requests to {{FONTES}}. Only the codes, dates,
filters and search terms being looked up are forwarded, never your identity, IP
address or any client metadata.

## Data license

Data returned by this service comes from {{ORIGEM_DO_DADO}} and is {{LICENCA}}.
Every response carries a provenance block (source URL, data vintage, retrieval
date, license). This service is not endorsed by {{ORGAO}}.

## Contact

Sidney da Silva Pereira Bissoli — sbissoli76@gmail.com
