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

## Licença

MIT
