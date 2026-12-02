// Deterministic checks for a spoken-video script. Pure: no I/O, no clock.
// The renderer runs the same algorithm in src/features/content-factory/scriptCheck.ts;
// test/nexcut-creator-plugin.test.mjs keeps both implementations on the same fixtures.
"use strict";

const PUNCTUATION = /[\s\p{P}\p{S}]/gu;

function countChars(text) {
  return Array.from(String(text).replace(/\s+/gu, "")).length;
}

function normalize(text) {
  return String(text).replace(PUNCTUATION, "");
}

function occurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let at = haystack.indexOf(needle);
  while (at >= 0) {
    count++;
    at = haystack.indexOf(needle, at + needle.length);
  }
  return count;
}

function sentences(text) {
  return String(text).split(/[。！？!?；;\n]+/u).map((value) => value.trim()).filter(Boolean);
}

function copiedFrom(script, reference, rules) {
  const ref = normalize(reference);
  const body = normalize(script);
  const size = rules.copiedShingleChars;
  const chars = Array.from(body);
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
    return Array.from(value).length >= rules.copiedSentenceMinChars && ref.includes(value);
  });
  return { share: Math.round(share * 1000) / 1000, sentences: copied.slice(0, 10) };
}

function checkScript(input, rules) {
  const script = typeof input.script === "string" ? input.script : "";
  const allow = new Set(Array.isArray(input.allow) ? input.allow.filter((value) => typeof value === "string") : []);
  const chars = countChars(script);
  const rate = typeof input.charsPerSecond === "number" && input.charsPerSecond > 0 ? input.charsPerSecond : rules.charsPerSecond;
  const targetChars = typeof input.targetChars === "number" && input.targetChars > 0
    ? Math.round(input.targetChars)
    : typeof input.durationSeconds === "number" && input.durationSeconds > 0 ? Math.round(input.durationSeconds * rate) : undefined;
  const issues = [];

  if (targetChars !== undefined && Math.abs(chars - targetChars) > targetChars * rules.lengthTolerance) {
    issues.push({ code: "length", chars, targetChars, delta: targetChars - chars });
  }
  const explicitAvoid = new Set(Array.isArray(input.avoid) ? input.avoid.filter(value => typeof value === "string" && value.length <= 80) : []);
  for (const phrase of explicitAvoid) { const count = occurrences(script, phrase); if (phrase && count) issues.push({ code: "phrase", text: phrase, count, max: 0 }); }
  for (const rule of rules.phrases) {
    if (explicitAvoid.has(rule.text)) continue;
    if (allow.has(rule.text)) continue;
    const count = occurrences(script, rule.text);
    if (count > rule.max) issues.push({ code: "phrase", text: rule.text, count, max: rule.max });
  }
  for (const rule of rules.patterns) {
    if (allow.has(rule.label)) continue;
    const count = (script.match(new RegExp(rule.source, "gu")) || []).length;
    const max = typeof rule.max === "number" ? rule.max : 0;
    if (count > max) issues.push({ code: "pattern", id: rule.id, label: rule.label, count, max });
  }
  if (typeof input.reference === "string" && input.reference.trim()) {
    const copied = copiedFrom(script, input.reference, rules);
    if (copied.share > rules.copiedShareMax || copied.sentences.length) {
      issues.push({ code: "copied", share: copied.share, sentences: copied.sentences });
    }
  }
  (Array.isArray(input.titles) ? input.titles : []).forEach((title, index) => {
    const length = Array.from(String(title).trim()).length;
    if (length > rules.titleMaxChars) issues.push({ code: "title", index, chars: length, max: rules.titleMaxChars });
  });
  (Array.isArray(input.covers) ? input.covers : []).forEach((cover, index) => {
    const lines = String(cover).split(/\r?\n/u).map((line) => line.trim()).filter(Boolean);
    const longest = lines.reduce((max, line) => Math.max(max, Array.from(line).length), 0);
    if (lines.length > rules.coverMaxLines || longest > rules.coverMaxCharsPerLine) {
      issues.push({ code: "cover", index, lines: lines.length, longest, maxLines: rules.coverMaxLines, maxChars: rules.coverMaxCharsPerLine });
    }
  });
  return { ok: issues.length === 0, chars, ...(targetChars !== undefined ? { targetChars } : {}), issues };
}

function describeIssue(issue) {
  switch (issue.code) {
    case "length":
      return issue.delta > 0
        ? `字数 ${issue.chars}，目标约 ${issue.targetChars}，需要再加约 ${issue.delta} 字`
        : `字数 ${issue.chars}，目标约 ${issue.targetChars}，需要删掉约 ${-issue.delta} 字`;
    case "phrase":
      return issue.max === 0 ? `用了「${issue.text}」${issue.count} 次，换成具体说法或删掉` : `「${issue.text}」用了 ${issue.count} 次，最多 ${issue.max} 次`;
    case "pattern":
      return `句式「${issue.label}」出现 ${issue.count} 次${issue.max ? `，最多 ${issue.max} 次` : "，改成直接陈述"}`;
    case "copied":
      return issue.sentences.length
        ? `和参考原片重复：${issue.sentences.map((value) => `「${value}」`).join("、")}，只学结构，改成自己的话`
        : `和参考原片重合约 ${Math.round(issue.share * 100)}%，只学结构，改成自己的话`;
    case "title":
      return `第 ${issue.index + 1} 个标题 ${issue.chars} 字，超过 ${issue.max} 字`;
    case "cover":
      return `第 ${issue.index + 1} 个封面字 ${issue.lines} 行、最长一行 ${issue.longest} 字，最多 ${issue.maxLines} 行、每行 ${issue.maxChars} 字`;
    default:
      return String(issue.code);
  }
}

module.exports = { checkScript, describeIssue, countChars };
