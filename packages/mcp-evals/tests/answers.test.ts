import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { judge, parseStreamJson, passed, reportLines, writeReport, type AnswerQuestion } from "../src/answers/index.js";

const Q: AnswerQuestion = { id: "a-x", tool: "x_lookup", alsoOk: ["x_search"], question: "Qual o código?", mustMatch: [/5A11/], mustNotMatch: [/E11/] };

describe("parseStreamJson", () => {
  it("reads the final answer and only this server's tool calls", () => {
    const out = [
      JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "mcp__med__x_lookup" }, { type: "tool_use", name: "mcp__other__y" }] } }),
      "not json",
      JSON.stringify({ type: "result", result: "É 5A11." }),
    ].join("\n");
    expect(parseStreamJson(out, "mcp__med__")).toEqual({ answer: "É 5A11.", toolsCalled: ["x_lookup"] });
  });

  it("reports a result error", () => {
    expect(parseStreamJson(JSON.stringify({ type: "result", result: "", is_error: true, subtype: "error_max_turns" }), "p").error).toBe("result error: error_max_turns");
  });
});

describe("judge", () => {
  it("passes with the facts, without the forbidden ones, and with an accepted tool", () => {
    expect(passed(judge(Q, "5A11", ["x_search"], 3))).toBe(true);
  });
  it("fails on a missing fact, a forbidden fact, the wrong tool or an error", () => {
    expect(judge(Q, "nada", ["x_lookup"], 1).missing).toEqual(["/5A11/"]);
    expect(judge(Q, "5A11 e E11", ["x_lookup"], 1).forbidden).toEqual(["/E11/"]);
    expect(judge(Q, "5A11", ["outra"], 1).toolOk).toBe(false);
    expect(passed(judge(Q, "5A11", ["x_lookup"], 1, "exit 1"))).toBe(false);
  });
});

describe("report", () => {
  it("table with escaped cells and the full answer of each failure", () => {
    const lines = reportLines([judge(Q, "5A11", ["x_lookup"], 1), judge({ ...Q, id: "a-y", mustMatch: [/a|b/] }, "```z```", [], 2)], { date: "2026-12-02", url: "u", model: "m" });
    const t = lines.join("\n");
    expect(t).toContain("1/2 passed");
    expect(t).toContain("| a-x | pass | x_lookup |  |");
    expect(t).toContain("missing /a\\|b/");
    expect(t).toContain("````\n```z```\n````");
  });

  it("a partial run APPENDS to the day's report; a complete run overwrites", () => {
    const dir = mkdtempSync(join(tmpdir(), "ans-"));
    const f = join(dir, "answers-2026-12-02.md");
    writeReport(f, ["# Answer eval — 2026-12-02", "full"], null);
    writeReport(f, ["# Answer eval — 2026-12-02", "part"], { only: ["a-x"], time: "03:10" });
    const t = readFileSync(f, "utf8");
    expect(t).toContain("full");
    expect(t).toContain("# Answer eval — 2026-12-02 03:10 UTC (partial: a-x)\npart");
    writeReport(f, ["# Answer eval — 2026-12-02", "again"], null);
    expect(readFileSync(f, "utf8")).toBe("# Answer eval — 2026-12-02\nagain");
  });
});
