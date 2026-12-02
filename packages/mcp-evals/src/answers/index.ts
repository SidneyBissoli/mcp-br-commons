/**
 * Answer eval (layer 4b of the portfolio's four-layer test plan): one question per tool, asked to a real
 * model through `claude -p` against ONE MCP server, and judged by regex facts the final answer must (and
 * must not) hold, plus whether the intended tool was called.
 *
 * Each question is one `claude -p` session that sees ONLY this server (`--strict-mcp-config`, claude.ai
 * connectors off, `--restricted`: no user/project settings, hooks or code-running tools, `--tools ""`: no
 * built-in tools). The model answers from this server or not at all.
 *
 * COST: runs on the Claude subscription of the logged-in CLI, NOT the API — but only if
 * ANTHROPIC_API_KEY / ANTHROPIC_AUTH_TOKEN are absent: with a key in the environment Claude Code bills the
 * API (portfolio lesson of 2026-09-07). The runner removes both from the child's environment. `--bare` is
 * NOT used: it only authenticates by API key.
 *
 * Extracted on 2026-12-02 from the two copies (senado-br-mcp-cloudflare and medical-terminologies-mcp),
 * which differed only in the server name, the default endpoint and the senado's fix for partial runs (a
 * `--only` run APPENDS to the day's report instead of overwriting it — measured 2026-12-01).
 */

import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export interface AnswerQuestion {
  id: string;
  /** The tool the question is meant to exercise. */
  tool: string;
  /** Other tools whose call also counts. */
  alsoOk?: string[];
  question: string;
  /** Every pattern must match the final answer. */
  mustMatch: RegExp[];
  /** No pattern may match the final answer. */
  mustNotMatch?: RegExp[];
}

export interface AnswerOutcome {
  q: AnswerQuestion;
  answer: string;
  toolsCalled: string[];
  toolOk: boolean;
  missing: string[];
  forbidden: string[];
  error?: string;
  seconds: number;
}

/** The final answer, the server's tools called and any error, read from `claude -p --output-format stream-json`. */
export function parseStreamJson(out: string, toolPrefix: string): { answer: string; toolsCalled: string[]; error?: string } {
  const toolsCalled: string[] = [];
  let answer = "";
  let error: string | undefined;
  for (const line of out.split("\n")) {
    if (!line.trim()) continue;
    let msg: { type?: string; message?: { content?: Array<{ type?: string; name?: string }> }; result?: unknown; is_error?: boolean; subtype?: string };
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.type === "assistant") {
      for (const c of msg.message?.content ?? []) {
        if (c.type === "tool_use" && String(c.name).startsWith(toolPrefix)) toolsCalled.push(String(c.name).slice(toolPrefix.length));
      }
    }
    if (msg.type === "result") {
      answer = String(msg.result ?? "");
      if (msg.is_error) error = `result error: ${msg.subtype}`;
    }
  }
  return { answer, toolsCalled, ...(error ? { error } : {}) };
}

/** Judges one answer. */
export function judge(q: AnswerQuestion, answer: string, toolsCalled: string[], seconds: number, error?: string): AnswerOutcome {
  const accepted = [q.tool, ...(q.alsoOk ?? [])];
  return {
    q,
    answer,
    toolsCalled,
    toolOk: toolsCalled.some((t) => accepted.includes(t)),
    missing: q.mustMatch.filter((r) => !r.test(answer)).map(String),
    forbidden: (q.mustNotMatch ?? []).filter((r) => r.test(answer)).map(String),
    ...(error ? { error } : {}),
    seconds,
  };
}

export const passed = (o: AnswerOutcome): boolean => !o.error && o.toolOk && o.missing.length === 0 && o.forbidden.length === 0;

/** The Markdown report (table + the full answer of every failure). */
export function reportLines(outcomes: AnswerOutcome[], meta: { date: string; url: string; model: string }): string[] {
  const failed = outcomes.filter((o) => !passed(o));
  return [
    `# Answer eval — ${meta.date}`,
    "",
    `Endpoint: ${meta.url} · model: ${meta.model} · ${outcomes.length - failed.length}/${outcomes.length} passed`,
    "",
    "| Question | Result | Tools called | Problem |",
    "|---|---|---|---|",
    ...outcomes.map((o) => {
      const problem = [
        o.error,
        !o.toolOk ? `expected ${[o.q.tool, ...(o.q.alsoOk ?? [])].join(" or ")}` : "",
        o.missing.length ? `missing ${o.missing.join(" ")}` : "",
        o.forbidden.length ? `forbidden ${o.forbidden.join(" ")}` : "",
      ].filter(Boolean).join("; ");
      // Escape the backslash first, then the pipe, so a cell cannot break the table.
      const cell = problem.replace(/\\/g, "\\\\").replace(/\|/g, "\\|");
      return `| ${o.q.id} | ${passed(o) ? "pass" : "**FAIL**"} | ${o.toolsCalled.join(", ")} | ${cell} |`;
    }),
    "",
    // Four-backtick fence: the model's answer may itself contain ``` blocks.
    ...failed.flatMap((o) => [`## ${o.q.id}`, "", `> ${o.q.question}`, "", "````", o.answer.slice(0, 3000), "````", ""]),
  ];
}

/**
 * Writes the day's report. A PARTIAL run (`only` non-empty) APPENDS to an existing report of the same day,
 * with its own heading; overwriting erased another partial run of the same day (senado, 2026-12-01). A
 * complete run overwrites — it is the whole picture.
 */
export function writeReport(file: string, lines: string[], partial: { only: string[]; time: string } | null): void {
  if (partial && partial.only.length > 0 && existsSync(file)) {
    const out = [...lines];
    out[0] = `${out[0]} ${partial.time} UTC (partial: ${partial.only.join(" ")})`;
    appendFileSync(file, `\n\n---\n\n${out.join("\n")}`);
  } else {
    writeFileSync(file, lines.join("\n"));
  }
}

export interface AnswerEvalOptions {
  /** Server name in the MCP config (the tool prefix is `mcp__<server>__`). */
  server: string;
  /** Endpoint used when `--url` is not given (normally production). */
  defaultUrl: string;
  questions: AnswerQuestion[];
  /** Where `answers-<date>.md` goes. Default: `<cwd>/evals/results`. */
  resultsDir?: string;
  /** CLI arguments: `--url`, `--model` (default sonnet), `--concurrency` (default 3), `--only <ids…>`. */
  argv?: string[];
}

/** Runs the eval and writes the report; resolves with the outcomes (the caller decides the exit code). */
export async function runAnswerEval(opts: AnswerEvalOptions): Promise<{ outcomes: AnswerOutcome[]; file: string }> {
  const argv = opts.argv ?? process.argv.slice(2);
  const flag = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const url = flag("--url") ?? opts.defaultUrl;
  const model = flag("--model") ?? "sonnet";
  const concurrency = Number(flag("--concurrency") ?? 3);
  const onlyIdx = argv.indexOf("--only");
  const only = onlyIdx >= 0 ? argv.slice(onlyIdx + 1).filter((a) => !a.startsWith("--")) : [];
  const prefix = `mcp__${opts.server}__`;

  // A neutral working directory: no CLAUDE.md, no project memory.
  const workdir = mkdtempSync(join(tmpdir(), `${opts.server}-answers-`));
  const mcpConfig = join(workdir, "mcp.json");
  writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { [opts.server]: { type: "http", url } } }));

  const ask = (q: AnswerQuestion): Promise<AnswerOutcome> => {
    const env: NodeJS.ProcessEnv = { ...process.env, ENABLE_CLAUDEAI_MCP_SERVERS: "false" };
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
    const args = [
      "-p", q.question,
      "--restricted", "--strict-mcp-config", "--mcp-config", mcpConfig,
      "--allowedTools", `${prefix}*`, "--tools", "",
      "--model", model, "--output-format", "stream-json", "--verbose",
    ];
    const t0 = Date.now();
    return new Promise((resolve) => {
      const child = spawn("claude", args, { cwd: workdir, env, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      let err = "";
      child.stdout.on("data", (d) => (out += d));
      child.stderr.on("data", (d) => (err += d));
      const timer = setTimeout(() => child.kill(), 300_000);
      child.on("close", (code) => {
        clearTimeout(timer);
        const r = parseStreamJson(out, prefix);
        const error = r.error ?? (!r.answer ? `exit ${code}: ${err.trim().slice(0, 300)}` : undefined);
        resolve(judge(q, r.answer, r.toolsCalled, Math.round((Date.now() - t0) / 1000), error));
      });
    });
  };

  const questions = only.length > 0 ? opts.questions.filter((q) => only.includes(q.id)) : opts.questions;
  const outcomes: AnswerOutcome[] = [];
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < questions.length) {
      const q = questions[next++]!;
      const o = await ask(q);
      console.log(
        `${passed(o) ? "ok  " : "FAIL"} ${q.id} (${o.seconds}s) tools=[${o.toolsCalled.join(",")}]` +
          `${o.error ? " " + o.error : ""}${o.missing.length ? " missing " + o.missing.join(" ") : ""}` +
          `${o.forbidden.length ? " forbidden " + o.forbidden.join(" ") : ""}`,
      );
      outcomes.push(o);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, questions.length) }, worker));
  outcomes.sort((a, b) => opts.questions.indexOf(a.q) - opts.questions.indexOf(b.q));

  const now = new Date().toISOString();
  const date = now.slice(0, 10);
  const dir = opts.resultsDir ?? join(process.cwd(), "evals", "results");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `answers-${date}.md`);
  writeReport(file, reportLines(outcomes, { date, url, model }), only.length > 0 ? { only, time: now.slice(11, 16) } : null);
  return { outcomes, file };
}
