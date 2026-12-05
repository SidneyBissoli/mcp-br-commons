# @sbissoli/mcp-telemetry

🇧🇷 [Leia em Português](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-telemetry/LEIA-ME.md)


Reads the **envelope** of an MCP server's response for telemetry: it turns "the server
answered HTTP 200" into "this JSON-RPC message succeeded / failed, and with which class".
It reads SSE or raw JSON from a **tee'd branch** of the body, never holds the client's
bytes, never throws, and has a **deadline** for streams that never end
(`subscriptions/listen`).

*Em português: [LEIA-ME.md](./LEIA-ME.md).* Names in the API are in Portuguese; the
glossary is at the end.

## Why

The MCP protocol writes errors **inside** the message and leaves HTTP at 200. Measured in production, in four servers: a schema rejection answers 200 with
`result.isError: true`; an unknown tool answers 200 with JSON-RPC code −32602. Telemetry
that decides by HTTP counts those failures as successes — or, when the tool hook never ran,
does not count them at all.

Copies of this reader in seven servers drift apart (232 to 296 lines each). This package is the single copy. What differed
between them — how a failure is *named* — is injected by each server through
`ClassificadorDeErro`.

## Usage (Cloudflare Worker)

```ts
import { desfechosDoCorpo, resolveDesfecho, teeResposta, type ClassificadorDeErro } from "@sbissoli/mcp-telemetry";
import { classeDoErroRpc, classifyError, errorText, type ErrorClass } from "./call-shape.js";

const classificador: ClassificadorDeErro<ErrorClass> = {
  erroRpc: (codigo, mensagem) => classeDoErroRpc(codigo, mensagem),
  erroDeFerramenta: (result) => classifyError(errorText(result)),
};

const { paraCliente, paraLeitura } = teeResposta(response);
if (paraLeitura) {
  ctx.waitUntil(
    desfechosDoCorpo(paraLeitura, classificador).then((desfechos) => {
      const d = resolveDesfecho(String(rpcId), desfechos, response.status >= 400);
      // record d.erro / d.classe
    }),
  );
}
return paraCliente;
```

## The deadline

Measured with `wrangler tail`: `subscriptions/listen` (MCP protocol
2026-07-28) is a POST whose stream stays open while the client listens (272 s in the case
seen). A reader waiting for the end of that stream is cancelled by Cloudflare 30 s after
the invocation ends ("waitUntil() tasks did not complete…", 9–22 per hour), and the call's
telemetry line is lost. `desfechosDoCorpo` stops at `PRAZO_LEITURA_ENVELOPE_MS` (20 s, or
`{ prazoMs }`), records what it read, and cancels **only its own branch** of the tee — the
client's branch is untouched (tested).

## Rules

- Never throws, never holds client bytes. Anything not understood becomes "no outcome",
  and `resolveDesfecho` falls back to HTTP.
- A "soft error" (a success whose payload says "nothing found") is a success.
- Two caps: an SSE event over `MAX_EVENTO_BYTES` (64 KiB) is dropped unparsed; at most
  `MAX_DESFECHOS` (64) responses per body.

## Retrieval diagnosis (`colunasDeObtencao`)

How hard the origin was to reach — trips, attempts, anomalies overcome — is for whoever
maintains the server, not for the end user: a value that arrives after a retry is the same
value. Contract 2.0 of `@sbissoli/mcp-provenance` keeps it out of the answer; it goes here,
in **fixed positions** of the tool-call row, the same in every portfolio server:

| Column | Content |
|---|---|
| `blob11` | anomalies overcome, `"http_5xx:2,timeout:1"` in vocabulary order; `""` when none |
| `double4` | distinct trips to the origin |
| `double5` | attempts added up, retries included |

```ts
import { colunasDeObtencao } from "@sbissoli/mcp-telemetry";

const o = colunasDeObtencao(call.retrieval()); // the mcp-upstream count of this call, or null
analytics.writeDataPoint({
  indexes: [tool],
  blobs: [/* blob1..blob10 as before */, o.anomalias],
  doubles: [isError ? 1 : 0, 0, 0, o.idas, o.tentativas], // double2/3: cache, 0 where unused
});
```

A call that did not reach the origin (cache, bundled data) writes `""`, 0, 0 — "not
measured", never an invented 1/1.

## Glossary

| Name | Meaning |
|---|---|
| `desfecho` | outcome of one JSON-RPC message (`erro`, `classe`) |
| `ClassificadorDeErro` | the server's error-class rule (`erroRpc`, `erroDeFerramenta`) |
| `desfechoDaResposta` | outcome of one JSON-RPC response object |
| `LeitorDeEnvelope` | incremental reader of SSE / raw JSON text |
| `desfechosDoCorpo` | reads a stream (with deadline) and returns outcomes by `id` |
| `resolveDesfecho` | outcome of one request message, falling back to HTTP |
| `teeResposta` | splits a Response body: client branch + reading branch |
| `prazoMs` | deadline in milliseconds |
| `colunasDeObtencao` | retrieval diagnosis → fixed telemetry columns (`anomalias`, `idas` = trips, `tentativas` = attempts) |

## License

MIT
