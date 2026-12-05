# @sbissoli/mcp-telemetry

🇺🇸 [Read in English](https://github.com/SidneyBissoli/mcp-br-commons/blob/main/packages/mcp-telemetry/README.md)


Lê o **envelope** da resposta de um servidor MCP para a telemetria: transforma "o servidor
devolveu HTTP 200" em "esta mensagem JSON-RPC deu certo / falhou, e com que classe". Lê SSE
ou JSON cru num **ramo teado** do corpo, nunca segura bytes do cliente, nunca lança e tem
**prazo** para streams que não terminam (`subscriptions/listen`).

*In English: [README.md](./README.md).*

## Por quê

O protocolo MCP escreve o erro **dentro** da mensagem e deixa o HTTP em 200. Medido em produção, em quatro servidores: recusa de esquema responde 200 com
`result.isError: true`; ferramenta inexistente responde 200 com o código JSON-RPC −32602.
Telemetria que decide pelo HTTP conta essas falhas como acerto — ou, quando o hook da
ferramenta nem rodou, não as conta.

Cópias deste leitor em sete servidores divergem (232 a 296 linhas cada). Este pacote é a cópia única. O que variava entre elas — o
NOME da falha — cada servidor injeta pelo `ClassificadorDeErro`.

## Uso (Worker da Cloudflare)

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
      const d = resolveDesfecho(String(idRpc), desfechos, response.status >= 400);
      // gravar d.erro / d.classe
    }),
  );
}
return paraCliente;
```

## O prazo

Medido com `wrangler tail`: o `subscriptions/listen` (protocolo MCP
2026-07-28) é um POST cujo stream fica aberto enquanto o cliente ouve (272 s no caso
visto). Uma leitura que espera o fim desse stream é cancelada pela Cloudflare 30 s depois
do fim da invocação ("waitUntil() tasks did not complete…", 9 a 22 por hora), e a linha de
telemetria da chamada se perde. `desfechosDoCorpo` para em `PRAZO_LEITURA_ENVELOPE_MS`
(20 s, ou `{ prazoMs }`), grava o que leu e cancela **só o seu ramo** do tee — o ramo do
cliente fica intacto (testado).

## Regras

- Nunca lança, nunca segura bytes do cliente. O que não for entendido vira "sem desfecho",
  e `resolveDesfecho` cai no HTTP.
- Erro-mole (sucesso cujo payload diz "não há") é sucesso.
- Dois tetos: evento SSE acima de `MAX_EVENTO_BYTES` (64 KiB) é descartado sem parsear; no
  máximo `MAX_DESFECHOS` (64) respostas por corpo.

## Diagnóstico de obtenção (`colunasDeObtencao`)

Com que dificuldade a origem foi alcançada — idas, tentativas, anomalias superadas — é
informação de quem mantém o servidor, não do usuário: o dado que chega depois de uma
repetição é o mesmo. O contrato 2.0 do `@sbissoli/mcp-provenance` a deixa fora da resposta;
ela vem para cá, em **posições fixas** da linha da chamada de tool, iguais em todo servidor
do portfólio:

| Coluna | Conteúdo |
|---|---|
| `blob11` | anomalias superadas, `"http_5xx:2,timeout:1"` na ordem do vocabulário; `""` quando nenhuma |
| `double4` | idas distintas à origem |
| `double5` | tentativas somadas, repetições incluídas |

```ts
import { colunasDeObtencao } from "@sbissoli/mcp-telemetry";

const o = colunasDeObtencao(call.retrieval()); // a contagem do mcp-upstream nesta chamada, ou null
analytics.writeDataPoint({
  indexes: [tool],
  blobs: [/* blob1..blob10 como antes */, o.anomalias],
  doubles: [isError ? 1 : 0, 0, 0, o.idas, o.tentativas], // double2/3: cache, 0 onde não se usa
});
```

Chamada que não foi à origem (cache, dado empacotado) grava `""`, 0, 0 — "não mediu",
nunca 1/1 inventado.

## Licença

MIT
