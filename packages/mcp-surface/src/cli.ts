#!/usr/bin/env node
/**
 * mcp-surface — a trava da superfície pela linha de comando.
 *
 *   mcp-surface travar --cmd "<comando de teste>" [--cmd ...]
 *       Roda cada comando com SURFACE_LOCK_ESCREVER=1: os testes da trava
 *       regravam o surface.lock.json — e se recusam se a superfície mudou sem
 *       subir a versão. Ex. (npm script):
 *       "surface:lock": "npm run build && mcp-surface travar --cmd \"vitest run tests/surface-lock.test.ts\""
 *
 *   mcp-surface verificar <endpoint> [--trava surface.lock.json] [--config apiKeyAusente]
 *                         [--rota "POST /mcp"] [--perfil <chave>] [--tool <nome>] [--args '<json>']
 *       Confere o endpoint no ar contra a trava (superfície declarada + quem
 *       responde sem token). Fim do deploy. Sai com 1 se divergir. `--perfil`:
 *       servidor com uma superfície por rota trava a `declarada` como mapa, e
 *       esta é a chave que o endpoint serve.
 *
 *   mcp-surface replay [--pacote <nome npm>] [--registro <nome no MCP Registry>]
 *                      [--url <endpoint>] [--saida baselines]
 *       Replay retroativo de todas as versões publicadas; escreve
 *       <saida>/replay-<data>.md e .json. Padrões lidos do package.json e do
 *       server.json do diretório atual.
 *
 *   mcp-surface registro [--server-json server.json] [--trava surface.lock.json]
 *                        [--endpoint <url>] [--config ...] [--rota ...] [--perfil ...]
 *                        [--tool <nome> --args '<json>']
 *       Grava no server.json, sob _meta → publisher-provided, a impressão
 *       digital que o MCP Registry vai publicar com a versão (SPEC.md). Roda no
 *       fim do `surface:lock`. Endpoint padrão: o remotes[] streamable-http.
 *
 *   mcp-surface conferir-registro [--nome <nome no registro>] [--versao <x.y.z>]
 *                                 [--registro <url base>]
 *       O que o registro publica para esta versão é o que está no ar — a
 *       conferência de um cliente, sem ler a trava. Fim da release. Padrões
 *       lidos do server.json do diretório atual. Sai com 1 se divergir.
 *
 *   mcp-surface esperar-npm [--pacote <nome npm>] [--versao <x.y.z>] [--prazo <segundos>]
 *                           [--intervalo <segundos>] [--registro <url base>]
 *       Espera a versão ficar visível no npm, consultando o documento DAQUELA
 *       versão, que é o que o MCP Registry valida (src/npm.ts explica por que
 *       não `npm view`). Padrões lidos do server.json (packages[] npm) ou, sem
 *       ele, do package.json. Prazo padrão 600 s; `--prazo 0` consulta uma vez
 *       (sai com 1 se a versão não está lá). Sem pacote npm, sai com 0.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { esperarVersaoNoNpm } from "./npm.js";
import { conferirRegistro, gravarMetaNoServerJson } from "./registro.js";
import { replay } from "./replay.js";
import { VAR_ESCRITA } from "./trava.js";
import { verificarNoAr } from "./verificar.js";

const [comando, ...resto] = process.argv.slice(2);

function opcao(nome: string): string | undefined {
  const i = resto.indexOf(`--${nome}`);
  return i >= 0 ? resto[i + 1] : undefined;
}

function opcoes(nome: string): string[] {
  return resto.flatMap((a, i) => (a === `--${nome}` && resto[i + 1] ? [resto[i + 1]!] : []));
}

function lerJson(caminho: string): Record<string, unknown> | undefined {
  return existsSync(caminho) ? (JSON.parse(readFileSync(caminho, "utf8")) as Record<string, unknown>) : undefined;
}

async function main(): Promise<number> {
  if (comando === "travar") {
    const cmds = opcoes("cmd");
    if (!cmds.length) {
      console.error('uso: mcp-surface travar --cmd "<comando>" [--cmd ...]');
      return 2;
    }
    for (const cmd of cmds) {
      const r = spawnSync(cmd, { shell: true, stdio: "inherit", env: { ...process.env, [VAR_ESCRITA]: "1" } });
      if (r.status !== 0) return r.status ?? 1;
    }
    console.log("surface.lock.json em dia — commite-o junto com a versão.");
    return 0;
  }

  if (comando === "verificar") {
    const url = resto[0];
    if (!url || url.startsWith("--")) {
      console.error("uso: mcp-surface verificar <endpoint> [--trava ...] [--config ...] [--rota ...] [--tool ... --args ...]");
      return 2;
    }
    const tool = opcao("tool");
    const erro = await verificarNoAr({
      url,
      caminhoDaTrava: opcao("trava") ?? "surface.lock.json",
      ...(opcao("config") ? { config: opcao("config")! } : {}),
      ...(opcao("rota") ? { rota: opcao("rota")! } : {}),
      ...(opcao("perfil") ? { perfil: opcao("perfil")! } : {}),
      ...(tool ? { chamada: { name: tool, arguments: JSON.parse(opcao("args") ?? "{}") as Record<string, unknown> } } : {}),
      log: linha => console.log(linha),
    });
    if (erro) {
      console.error(`O que está no ar NÃO é o que foi travado: ${erro}`);
      return 1;
    }
    return 0;
  }

  if (comando === "replay") {
    const pkg = lerJson("package.json");
    const server = lerJson("server.json");
    const pacote = opcao("pacote") ?? (pkg?.["name"] as string | undefined);
    if (!pacote) {
      console.error("uso: mcp-surface replay --pacote <nome npm> (ou rode na raiz do pacote)");
      return 2;
    }
    const registro = opcao("registro") ?? (server?.["name"] as string | undefined);
    const url = opcao("url");
    const { markdown, json } = await replay({
      pacote,
      ...(registro ? { nomeNoRegistro: registro } : {}),
      ...(url ? { url } : {}),
      log: linha => console.log(linha),
    });
    const base = join(opcao("saida") ?? "baselines", `replay-${new Date().toISOString().slice(0, 10)}`);
    writeFileSync(`${base}.md`, markdown);
    writeFileSync(`${base}.json`, `${JSON.stringify(json, null, 2)}\n`);
    console.log(`\n${base}.md\n${base}.json`);
    return 0;
  }

  if (comando === "registro") {
    const tool = opcao("tool");
    const caminho = opcao("server-json") ?? "server.json";
    const meta = gravarMetaNoServerJson(caminho, opcao("trava") ?? "surface.lock.json", {
      ...(opcao("endpoint") ? { endpoint: opcao("endpoint")! } : {}),
      ...(opcao("config") ? { config: opcao("config")! } : {}),
      ...(opcao("rota") ? { rota: opcao("rota")! } : {}),
      ...(opcao("perfil") ? { perfil: opcao("perfil")! } : {}),
      ...(tool ? { chamada: { name: tool, arguments: JSON.parse(opcao("args") ?? "{}") as Record<string, unknown> } } : {}),
    });
    console.log(
      `${caminho}: publica declarada ${meta.declared.sha256.slice(0, 12)} e sem token ${meta.anonymous.sha256.slice(0, 12)} ` +
        `(${Object.keys(meta.anonymous.answers).length} métodos) — commite-o junto com a trava.`,
    );
    return 0;
  }

  if (comando === "conferir-registro") {
    const server = lerJson("server.json");
    const nome = opcao("nome") ?? (server?.["name"] as string | undefined);
    const versao = opcao("versao") ?? (server?.["version"] as string | undefined);
    if (!nome || !versao) {
      console.error("uso: mcp-surface conferir-registro --nome <nome no registro> --versao <x.y.z> (ou rode na raiz, com server.json)");
      return 2;
    }
    const erro = await conferirRegistro({
      nome,
      versao,
      ...(opcao("registro") ? { registro: opcao("registro")! } : {}),
      log: linha => console.log(linha),
    });
    if (erro) {
      console.error(`O que o registro promete para ${nome}@${versao} NÃO é o que está no ar: ${erro}`);
      return 1;
    }
    return 0;
  }

  if (comando === "esperar-npm") {
    const server = lerJson("server.json");
    const pkgDoServer = (server?.["packages"] as { registryType?: string; identifier?: string; version?: string }[] | undefined)?.find(
      p => p.registryType === "npm",
    );
    const pkg = server ? undefined : lerJson("package.json");
    const pacote = opcao("pacote") ?? pkgDoServer?.identifier ?? (pkg?.["name"] as string | undefined);
    const versao = opcao("versao") ?? pkgDoServer?.version ?? (pkg?.["version"] as string | undefined);
    if (!pacote || !versao) {
      if (server && !opcao("pacote")) {
        console.log("server.json sem pacote npm em packages[] — nada a esperar.");
        return 0;
      }
      console.error("uso: mcp-surface esperar-npm --pacote <nome npm> --versao <x.y.z> (ou rode na raiz, com server.json ou package.json)");
      return 2;
    }
    const segundos = (nome: string, padrao: number) => {
      const v = opcao(nome);
      return (v === undefined ? padrao : Number(v)) * 1000;
    };
    const inicio = Date.now();
    const r = await esperarVersaoNoNpm({
      pacote,
      versao,
      prazoMs: segundos("prazo", 600),
      intervaloMs: segundos("intervalo", 5),
      ...(opcao("registro") ? { registro: opcao("registro")! } : {}),
      log: linha => console.log(linha),
    });
    if (typeof r === "string") {
      console.error(`${pacote}@${versao} não está visível no npm: ${r}`);
      return 1;
    }
    console.log(
      `npm expõe ${pacote}@${versao} (${Math.round((Date.now() - inicio) / 1000)} s); ` +
        `atestação de proveniência: ${r.atestada ? "sim" : "NÃO"}; mcpName: ${r.mcpName ?? "(ausente)"}`,
    );
    return 0;
  }

  console.error("uso: mcp-surface <travar|verificar|replay|registro|conferir-registro|esperar-npm> … (ver o cabeçalho de src/cli.ts ou o README)");
  return 2;
}

// `exitCode`, não `process.exit()`: sair à força com o socket do fetch ainda
// fechando aborta o Node no Windows (assert do libuv em async.c, exit 127).
process.exitCode = await main();
