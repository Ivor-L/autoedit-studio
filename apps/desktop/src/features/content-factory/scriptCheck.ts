// Deterministic checks for a spoken-video script — the app-side floor under whichever chat
// model wrote it. The bundled nexcut.creator plugin exposes the same algorithm to the agent as
// the nexcut_script_check tool (resources/plugins/nexcut.creator/lib/script-check.cjs); both
// read one rules file and test/nexcut-creator-plugin.test.mjs runs them on the same fixtures.
import rules from "../../../resources/plugins/nexcut.creator/lib/script-check-rules.json" with { type: "json" };

export type ScriptCheckRules = typeof rules;

export type ScriptIssue =
  | { code: "length"; chars: number; targetChars: number; delta: number }
  | { code: "phrase"; text: string; count: number; max: number }
  | { code: "pattern"; id: string; label: string; count: number; max: number }
  | { code: "copied"; share: number; sentences: string[] }
  | { code: "title-count"; count: number; expected: number }
  | { code: "title"; index: number; chars: number; max: number }
  | { code: "cover"; index: number; lines: number; longest: number; maxLines: number; maxChars: number };

export interface ScriptCheckInput {
  script: string;
  targetChars?: number;
  durationSeconds?: number;
  charsPerSecond?: number;
  reference?: string;
  titles?: string[];
  covers?: string[];
  allow?: string[];
  avoid?: string[];
}

export interface ScriptCheckResult {
  ok: boolean;
  chars: number;
  targetChars?: number;
  issues: ScriptIssue[];
}

export const SCRIPT_CHECK_RULES: ScriptCheckRules = rules;

const PUNCTUATION = /[\s\p{P}\p{S}]/gu;

export const countScriptChars = (text: string) => Array.from(text.replace(/\s+/gu, "")).length;
const normalize = (text: string) => text.replace(PUNCTUATION, "");

function occurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let at = haystack.indexOf(needle);
  while (at >= 0) {
    count++;
    at = haystack.indexOf(needle, at + needle.length);
  }
  return count;
}

const sentences = (text: string) => text.split(/[。！？!?；;\n]+/u).map((value) => value.trim()).filter(Boolean);

function copiedFrom(script: string, reference: string, config: ScriptCheckRules) {
  const ref = normalize(reference);
  const chars = Array.from(normalize(script));
  const size = config.copiedShingleChars;
  let total = 0;
  let found = 0;
  if (Array.from(ref).length >= size) {
    for (let i = 0; i + size <= chars.length; i++) {
      total++;
      if (ref.includes(chars.slice(i, i + size).join(""))) found++;
    }
  }
  const share = total ? found / total : 0;
  const copied = sentences(script).filter((sentence) => {
    const value = normalize(sentence);
    return Array.from(value).length >= config.copiedSentenceMinChars && ref.includes(value);
  });
  return { share: Math.round(share * 1000) / 1000, sentences: copied.slice(0, 10) };
}

export function checkScript(input: ScriptCheckInput, config: ScriptCheckRules = rules): ScriptCheckResult {
  const script = input.script ?? "";
  const allow = new Set(input.allow ?? []);
  const chars = countScriptChars(script);
  const rate = input.charsPerSecond && input.charsPerSecond > 0 ? input.charsPerSecond : config.charsPerSecond;
  const targetChars = input.targetChars && input.targetChars > 0 ? Math.round(input.targetChars)
    : input.durationSeconds && input.durationSeconds > 0 ? Math.round(input.durationSeconds * rate) : undefined;
  const issues: ScriptIssue[] = [];
  if (targetChars !== undefined && Math.abs(chars - targetChars) > targetChars * config.lengthTolerance) {
    issues.push({ code: "length", chars, targetChars, delta: targetChars - chars });
  }
  const explicitAvoid = new Set(input.avoid ?? []);
  for (const phrase of explicitAvoid) { const count = occurrences(script, phrase); if (phrase && count) issues.push({ code: "phrase", text: phrase, count, max: 0 }); }
  for (const rule of config.phrases) {
    if (explicitAvoid.has(rule.text)) continue;
    if (allow.has(rule.text)) continue;
    const count = occurrences(script, rule.text);
    if (count > rule.max) issues.push({ code: "phrase", text: rule.text, count, max: rule.max });
  }
  for (const rule of config.patterns as Array<{ id: string; source: string; label: string; max?: number }>) {
    if (allow.has(rule.label)) continue;
    const count = (script.match(new RegExp(rule.source, "gu")) ?? []).length;
    const max = typeof rule.max === "number" ? rule.max : 0;
    if (count > max) issues.push({ code: "pattern", id: rule.id, label: rule.label, count, max });
  }
  if (input.reference?.trim()) {
    const copied = copiedFrom(script, input.reference, config);
    if (copied.share > config.copiedShareMax || copied.sentences.length) issues.push({ code: "copied", ...copied });
  }
  (input.titles ?? []).forEach((title, index) => {
    const length = Array.from(title.trim()).length;
    if (length > config.titleMaxChars) issues.push({ code: "title", index, chars: length, max: config.titleMaxChars });
  });
  (input.covers ?? []).forEach((cover, index) => {
    const lines = cover.split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    const longest = lines.reduce((max, line) => Math.max(max, Array.from(line).length), 0);
    if (lines.length > config.coverMaxLines || longest > config.coverMaxCharsPerLine) {
      issues.push({ code: "cover", index, lines: lines.length, longest, maxLines: config.coverMaxLines, maxChars: config.coverMaxCharsPerLine });
    }
  });
  return { ok: issues.length === 0, chars, ...(targetChars !== undefined ? { targetChars } : {}), issues };
}

/** One plain sentence per problem, in the language of the chat it is sent into. */
export function describeScriptIssue(issue: ScriptIssue, zh = true): string {
  switch (issue.code) {
    case "length":
      return zh
        ? issue.delta > 0 ? `字数 ${issue.chars}，目标约 ${issue.targetChars}，需要再加约 ${issue.delta} 字` : `字数 ${issue.chars}，目标约 ${issue.targetChars}，需要删掉约 ${-issue.delta} 字`
        : issue.delta > 0 ? `${issue.chars} characters; aim for about ${issue.targetChars}, add about ${issue.delta}` : `${issue.chars} characters; aim for about ${issue.targetChars}, cut about ${-issue.delta}`;
    case "phrase":
      return zh
        ? issue.max === 0 ? `用了「${issue.text}」${issue.count} 次，换成具体说法或删掉` : `「${issue.text}」用了 ${issue.count} 次，最多 ${issue.max} 次`
        : `"${issue.text}" appears ${issue.count} time(s); allowed ${issue.max}`;
    case "pattern":
      return zh
        ? `句式「${issue.label}」出现 ${issue.count} 次${issue.max ? `，最多 ${issue.max} 次` : "，改成直接陈述"}`
        : `Pattern "${issue.label}" appears ${issue.count} time(s); allowed ${issue.max}`;
    case "copied":
      return zh
        ? issue.sentences.length ? `和参考原片重复：${issue.sentences.map((value) => `「${value}」`).join("、")}，只学结构，改成自己的话` : `和参考原片重合约 ${Math.round(issue.share * 100)}%，只学结构，改成自己的话`
        : issue.sentences.length ? `Copied from the reference: ${issue.sentences.map((value) => `"${value}"`).join(", ")}` : `About ${Math.round(issue.share * 100)}% overlaps the reference`;
    case "title-count":
      return zh ? `只有 ${issue.count} 个标题，预期 ${issue.expected} 个；正文已保留` : `Only ${issue.count} titles; expected ${issue.expected}. The body is kept`;
    case "title":
      return zh ? `第 ${issue.index + 1} 个标题 ${issue.chars} 字，超过 ${issue.max} 字` : `Title ${issue.index + 1} has ${issue.chars} characters (max ${issue.max})`;
    case "cover":
      return zh
        ? `第 ${issue.index + 1} 个封面字 ${issue.lines} 行、最长一行 ${issue.longest} 字，最多 ${issue.maxLines} 行、每行 ${issue.maxChars} 字`
        : `Cover ${issue.index + 1}: ${issue.lines} lines, longest ${issue.longest} characters (max ${issue.maxLines} × ${issue.maxChars})`;
  }
}
