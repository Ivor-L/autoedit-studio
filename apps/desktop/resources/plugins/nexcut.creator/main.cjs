// NexCut Creator: NexCut's own writing orchestration. The skill is declared in
// manifest.json; this entry registers the local, free script check tool that the
// skill calls before it returns a draft. The renderer re-runs the same checks.
"use strict";

const { checkScript, describeIssue } = require("./lib/script-check.cjs");
const rules = require("./lib/script-check-rules.json");

const TOOL = "nexcut_script_check";
const MAX_TEXT = 50_000;

function text(value, max) {
  return typeof value === "string" && value.length <= max ? value : undefined;
}

function strings(value, maxItems, maxLength) {
  return Array.isArray(value) ? value.filter((item) => typeof item === "string" && item.length <= maxLength).slice(0, maxItems) : [];
}

function runCheck(args) {
  const input = args && typeof args === "object" ? args : {};
  const script = text(input.script, MAX_TEXT);
  if (!script || !script.trim()) return { ok: false, error: "script is required" };
  const number = (value) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : undefined);
  const result = checkScript({
    script,
    targetChars: number(input.targetChars),
    durationSeconds: number(input.durationSeconds),
    charsPerSecond: number(input.charsPerSecond),
    reference: text(input.reference, MAX_TEXT),
    titles: strings(input.titles, 20, 300),
    covers: strings(input.covers, 20, 300),
    allow: strings(input.allow, 50, 40),
    avoid: strings(input.avoid, 50, 80),
  }, rules);
  return { ...result, problems: result.issues.map(describeIssue) };
}

async function onLoad() {
  await globalThis.pi.agent.registerTool({
    name: TOOL,
    description: [
      "Check a NexCut spoken-video script before returning it: length against the target duration,",
      "AI-tone phrases, copying from a reference video's transcript, title length and cover-text line widths.",
      "Local and free. Call it at step 6 of nexcut-write-script, fix only the reported problems, and call it again once.",
    ].join(" "),
    risk: "low",
    schema: {
      type: "object",
      properties: {
        script: { type: "string", description: "Full spoken body, without titles." },
        durationSeconds: { type: "number", description: "Target video length in seconds." },
        targetChars: { type: "number", description: "Target character count; overrides durationSeconds." },
        charsPerSecond: { type: "number", description: "Speaking rate when known (the creator's own or the avatar's)." },
        reference: { type: "string", description: "Reference video transcript when the work borrows a viral reference." },
        titles: { type: "array", items: { type: "string" } },
        covers: { type: "array", items: { type: "string" }, description: "Cover text, one entry per cover, lines separated by \\n." },
        avoid: { type: "array", items: { type: "string" }, description: "Literal confirmed profile avoidance phrases. These override style exceptions." },
        allow: { type: "array", items: { type: "string" }, description: "Phrases that belong to the creator's own style and must not be flagged." },
      },
      required: ["script"],
    },
    execute: async (args) => runCheck(args),
  });
}

async function onUnload() {
  await globalThis.pi.agent.unregisterTool(TOOL);
}

module.exports = { onLoad, onUnload, runCheck };
