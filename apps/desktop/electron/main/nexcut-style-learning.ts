import { createHash, randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  WRITING_DNA_FIELDS, styleEditRatio,
  type StyleAdjustment, type StyleLearningState, type StylePickSignal, type WritingDnaProfile,
} from "@pi-desktop/shared";
import {
  assertStyleName, plainLocalDirectory as plainDirectory, queueLocalOperation,
  readLocalFile, writeLocalFileAtomic,
} from "./nexcut-local";

const MAX_BYTES = 8 * 1024 * 1024;
const FILE = "adjustments.json";
function fail(message: string, errorCode = "INVALID_ARGUMENT"): never { throw Object.assign(new Error(message), { errorCode }); }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return fail("Expected an object");
  return value as Record<string, unknown>;
}
function text(value: unknown, max = 500, empty = false): string {
  if (typeof value !== "string" || value.length > max || (!empty && !value.trim())) return fail("Invalid text field");
  return value.trim();
}
function member<T extends string>(value: unknown, choices: readonly T[]): T {
  if (typeof value !== "string" || !choices.includes(value as T)) return fail("Invalid choice");
  return value as T;
}
async function load(path: string): Promise<unknown> {
  const raw = await readLocalFile(path, MAX_BYTES);
  return raw === null ? null : JSON.parse(raw);
}
async function atomic(path: string, value: unknown): Promise<void> {
  await writeLocalFileAtomic(path, JSON.stringify(value, null, 2) + "\n", MAX_BYTES);
}
function profile(value: unknown): WritingDnaProfile {
  const record = object(value);
  return Object.fromEntries(WRITING_DNA_FIELDS.map(field => [field, text(record[field], 40_000)])) as WritingDnaProfile;
}
function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) return fail("Invalid list");
  return value;
}
function scope(value: unknown): StyleAdjustment["scope"] {
  return value === "all" ? "all" : { profileId: text(object(value).profileId, 100) };
}
function url(value: unknown): string | undefined {
  if (value === undefined || value === "") return undefined;
  const result = text(value, 2048); const parsed = new URL(result);
  if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password) fail("Invalid published URL");
  return result;
}
function pickSignal(value: unknown, at: string): StylePickSignal {
  const input = object(value), id = text(input.id, 100);
  if (!/^pick-[a-f0-9]{64}$/.test(id)) fail("Invalid pick ID");
  const pair = (value: unknown) => {
    const item = object(value); text(item.title, 300, true); text(item.text, 200_000);
    return { title: item.title as string, text: item.text as string };
  };
  return { id, projectId: text(input.projectId, 100), platform: text(input.platform, 80, true),
    source: member(input.source, ["pick"]), chosen: pair(input.chosen), rejected: pair(input.rejected), at };
}
function knownCorpusIds(state: StyleLearningState, ids: string[]): string[] {
  const known = new Set(state.corpus.map(entry => entry.id));
  return ids.filter(id => known.has(id));
}
function empty(): StyleLearningState {
  return { version: 1, adjustments: [], corpus: [], editSignals: [], acknowledgedProjects: [], lastDistilledAt: null,
    distilledCorpusIds: [], candidate: null, versions: [] };
}
export async function readStyleLearning(dir: string): Promise<StyleLearningState> {
  return queueLocalOperation(dir, async () => {
    await plainDirectory(dirname(dirname(dir))); await plainDirectory(dirname(dir)); await plainDirectory(dir);
    return loadStyleLearning(dir);
  });
}

// Call only while holding this style's queue; public reads use the same queue as mutations.
async function loadStyleLearning(dir: string): Promise<StyleLearningState> {
  const value = await load(join(dir, FILE));
  if (!value) {
    const initial = empty(); const existing = await load(join(dir, "profile.json"));
    if (existing && typeof object(existing).updatedAt === "string") initial.lastDistilledAt = String(object(existing).updatedAt);
    return initial;
  }
  const state = object(value);
  if (state.version !== 1) fail("Unsupported style learning version", "FAILED_PRECONDITION");
  for (const field of ["adjustments", "corpus", "editSignals", "acknowledgedProjects", "distilledCorpusIds", "versions"]) list(state[field], 10_000);
  // Recover only individual adjustment validation failures, never file/JSON or other state errors.
  state.adjustments = (state.adjustments as unknown[]).filter(raw => {
    try {
      const item = object(raw); text(item.id, 100); text(item.rule, 1000);
      member(item.kind, ["word", "sentence", "structure", "tone", "avoid"]);
      member(item.stage, ["observed", "kept", "stopped"]); member(item.source, ["style-chat", "edit-chat", "edit-diff", "pick", "redistill"]); scope(item.scope);
      text(item.createdAt, 100); text(item.updatedAt, 100);
      for (const rawEvidence of list(item.evidence, 10000)) { const evidence = object(rawEvidence); text(evidence.refId, 100); text(evidence.platform, 80, true); text(evidence.at, 100); }
      if (item.example) { const example = object(item.example); text(example.before, 2000, true); text(example.after, 2000, true); }
      return true;
    } catch (error) {
      if (error instanceof Error && "errorCode" in error && error.errorCode === "INVALID_ARGUMENT") return false;
      throw error;
    }
  });
  for (const raw of state.corpus as unknown[]) {
    const item = object(raw); text(item.id, 100); text(item.projectId, 100); text(item.createdAt, 100);
    if (!/^nexcut-[a-f0-9]{24}\.md$/.test(text(item.file, 100))) fail("Invalid corpus file", "FAILED_PRECONDITION");
    member(item.source, ["own-script", "own-recording", "homepage", "edited-ai"]);
    if (typeof item.weight !== "number" || !Number.isFinite(item.weight) || item.weight < 1 || item.weight > 4) fail("Invalid corpus weight");
    if (item.editRatio !== null && (typeof item.editRatio !== "number" || !Number.isFinite(item.editRatio) || item.editRatio < 0 || item.editRatio > 1)) fail("Invalid edit ratio");
    url(item.publishedUrl);
  }
  if (state.pickSignals !== undefined) for (const raw of list(state.pickSignals, 10)) {
    const item = object(raw); pickSignal(item, text(item.at, 100));
  }
  for (const raw of state.editSignals as unknown[]) {
    const item = object(raw); text(item.projectId, 100); text(item.platform, 80, true); text(item.at, 100);
    if (typeof item.ratio !== "number" || !Number.isFinite(item.ratio) || item.ratio < 0 || item.ratio > 1 || typeof item.exact !== "boolean") fail("Invalid edit signal");
  }
  for (const field of ["acknowledgedProjects", "distilledCorpusIds"]) for (const item of state[field] as unknown[]) text(item, 100);
  for (const raw of state.versions as unknown[]) { const item = object(raw); if (!/^[a-f0-9-]{36}$/.test(text(item.id, 100))) fail("Invalid version ID"); text(item.summary, 2000, true); text(item.createdAt, 100); }
  if (state.candidate) { const item = object(state.candidate); text(item.id, 100); profile(item.profile); text(item.summary, 2000, true); list(item.corpusIds, 10000).forEach(id => text(id, 100)); list(item.conflicts, 100).forEach(x => text(x, 1000)); }
  if (state.lastDistilledAt !== null) text(state.lastDistilledAt, 100);
  if (state.sessionId !== undefined) {
    text(state.sessionId, 100); text(state.sessionAccountId, 100); text(state.sessionWorkspacePath, 4096);
  }
  const validateJob = (raw: unknown) => {
    const item = object(raw); text(item.sessionId, 100); text(item.accountId, 100); text(item.workspacePath, 4096);
    text(item.startedAt, 100); member(item.status, ["submitted", "completed", "failed"]); return item;
  };
  if (state.redistillation !== undefined) text(validateJob(state.redistillation).corpusSignature, 300_000);
  if (state.editAnalyses !== undefined) for (const raw of list(state.editAnalyses, 1000)) {
    const item = validateJob(raw); text(item.projectId, 100); text(item.platform, 80, true);
  }
  return state as unknown as StyleLearningState;
}
async function recordFinal(dir: string, state: StyleLearningState, value: unknown, at: string): Promise<void> {
  const input = object(value);
  const source = member(input.source, ["own-script", "own-recording", "homepage", "ai"]);
  const projectId = text(input.projectId, 100); const platform = text(input.platform, 80, true);
  const body = text(input.text, 200_000); const title = text(input.title, 200, true);
  const aiDraft = input.aiDraft === undefined ? undefined : text(input.aiDraft, 200_000, true);
  const publishedUrl = url(input.publishedUrl);
  if (source === "ai" && !aiDraft) fail("AI draft required for corpus provenance");
  const diff = aiDraft ? styleEditRatio(aiDraft, body) : null;
  if (diff) {
    const signal = { projectId, platform, ...diff, at, adoptedVersionId: input.adoptedVersionId === undefined ? undefined : text(input.adoptedVersionId, 100) };
    state.editSignals = [...state.editSignals.filter(item => item.projectId !== projectId), signal].slice(-1000);
  }
  if (source === "ai" && (!diff?.exact || diff.ratio < 0.3)) {
    state.acknowledgedProjects = [...new Set([...state.acknowledgedProjects, projectId])].slice(-1000);
    return;
  }
  if (Array.from(body).length < 80) return;
  await plainDirectory(join(dir, "raw"), true); await plainDirectory(join(dir, "_meta"), true);
  const id = createHash("sha256").update(projectId).digest("hex").slice(0, 24);
  const file = `nexcut-${id}.md`; const path = join(dir, "raw", file);
  await writeLocalFileAtomic(path, body + "\n", MAX_BYTES);
  const entry = { id, projectId, source: source === "ai" ? "edited-ai" as const : source, file,
    weight: (source === "ai" ? 2 : 3) + Number(Boolean(publishedUrl)), editRatio: diff?.ratio ?? null, publishedUrl, createdAt: at };
  state.corpus = [...state.corpus.filter(item => item.projectId !== projectId), entry];
  await atomic(join(dir, "_meta", `nexcut-${id}.json`), { ...entry, title });
}
function proposeAdjustment(state: StyleLearningState, value: unknown, at: string): void {
  const input = object(value);
  const rule = text(input.rule, 1000); const kind = member(input.kind, ["word", "sentence", "structure", "tone", "avoid"]);
  const source = member(input.source, ["style-chat", "edit-chat", "edit-diff", "pick", "redistill"]);
  const appliedScope = scope(input.scope);
  const evidence = { refId: text(input.refId, 100), platform: text(input.platform, 80, true), at };
  const example = input.example === undefined ? undefined : { before: text(object(input.example).before, 2000, true), after: text(object(input.example).after, 2000, true) };
  const existing = state.adjustments.find(item => item.rule.normalize("NFKC").toLowerCase() === rule.normalize("NFKC").toLowerCase()
    && item.kind === kind && JSON.stringify(item.scope) === JSON.stringify(appliedScope));
  if (existing) {
    if (!existing.evidence.some(item => item.refId === evidence.refId && item.platform === evidence.platform)) existing.evidence.push(evidence);
    existing.updatedAt = at; if (example) existing.example = example;
  } else state.adjustments.push({ id: randomUUID(), rule, kind, source, scope: appliedScope, example,
    evidence: [evidence], stage: "observed", createdAt: at, updatedAt: at });
}
async function archiveProfile(dir: string, state: StyleLearningState, at: string): Promise<void> {
  const current = await load(join(dir, "profile.json"));
  if (!current) return;
  const record = object(current); profile(record.profile);
  await plainDirectory(join(dir, "versions"), true);
  const id = randomUUID(); await atomic(join(dir, "versions", `${id}.json`), current);
  state.versions.push({ id, summary: typeof record.summary === "string" ? record.summary : "", createdAt: at });
}
/** One trusted-frame operation, fully validated before mutation. No provider calls or arbitrary paths. */
export async function runStyleLearning(root: string, name: unknown, rawCommand: unknown, now = new Date()): Promise<StyleLearningState> {
  const dir = join(root, assertStyleName(name));
  return queueLocalOperation(dir, async () => {
    await plainDirectory(dirname(root)); await plainDirectory(root); await plainDirectory(dir);
    const command = object(rawCommand); const action = text(command.action, 40);
    const state = await loadStyleLearning(dir); const at = now.toISOString();
    switch (action) {
      case "read": return state;
      case "read-samples": {
        // Renderer supplies no path. Read only provenance-indexed files in this style.
        const entries = state.corpus.slice().sort((a, b) => b.weight - a.weight || b.createdAt.localeCompare(a.createdAt)).slice(0, 5);
        if (!entries.length) {
          try { await plainDirectory(join(dir, "raw")); }
          catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ...state, sampleTexts: [] }; throw error; }
        } else await plainDirectory(join(dir, "raw"));
        const sampleTexts = await Promise.all(entries.map(async entry => {
          const body = await readLocalFile(join(dir, "raw", entry.file), MAX_BYTES);
          if (body === null) fail("Corpus file not found", "NOT_FOUND");
          return { id: entry.id, text: body.trim().slice(0, 8000), source: entry.source };
        }));
        // Historical raw files remain samples only. Do not fabricate learning admission/provenance.
        const files = await readdir(join(dir, "raw"));
        if (files.length > 10000) fail("Too many style samples", "FAILED_PRECONDITION");
        const legacy = files.filter(file => !file.startsWith(".") && file.endsWith(".md") && !file.includes("/") && !file.includes("\\") && !state.corpus.some(entry => entry.file === file)).sort().reverse();
        const historic = await Promise.all(legacy.slice(0, Math.max(0, 5 - sampleTexts.length)).map(async file => {
          const body = await readLocalFile(join(dir, "raw", file), MAX_BYTES);
          if (body === null) fail("Sample file not found", "NOT_FOUND");
          return { id: createHash("sha256").update(file).digest("hex").slice(0, 24), text: body.trim().slice(0, 8000), source: "legacy-style-sample" as const };
        }));
        return { ...state, sampleTexts: [...sampleTexts, ...historic] };
      }
      case "record-final": await recordFinal(dir, state, command.input, at); break;
      case "record-pick": {
        const item = pickSignal(command.input, at), existing = state.pickSignals?.find(value => value.id === item.id);
        if (existing) {
          if (JSON.stringify({ ...existing, at: "" }) !== JSON.stringify({ ...item, at: "" })) fail("Pick ID payload mismatch", "FAILED_PRECONDITION");
          return state;
        }
        state.pickSignals = [...(state.pickSignals ?? []), item].slice(-10); break;
      }
      case "propose-adjustment": proposeAdjustment(state, command.input, at); break;
      case "set-adjustment": {
        if (command.confirmed !== true) fail("Confirmation required");
        const id = text(command.id, 100); const stage = member(command.stage, ["kept", "stopped"]);
        const found = state.adjustments.find(item => item.id === id); if (!found) fail("Adjustment not found", "NOT_FOUND");
        found.stage = stage; found.updatedAt = at; break;
      }
      case "propose-dna": {
        const input = object(command.input); const corpusIds = knownCorpusIds(state, list(input.corpusIds, 10_000).map(id => text(id, 100)));
        state.candidate = { id: randomUUID(), profile: profile(input.profile), summary: text(input.summary, 2000, true), corpusIds,
          conflicts: list(input.conflicts, 100).map(item => text(item, 1000)), createdAt: at }; break;
      }
      case "adopt-dna": {
        if (command.confirmed !== true) fail("Confirmation required");
        if (!state.candidate || state.candidate.id !== text(command.id, 100)) fail("Candidate not found", "NOT_FOUND");
        await archiveProfile(dir, state, at);
        await atomic(join(dir, "profile.json"), { profile: state.candidate.profile, summary: state.candidate.summary, updatedAt: at });
        state.lastDistilledAt = at; state.distilledCorpusIds = [...new Set([...state.distilledCorpusIds, ...knownCorpusIds(state, state.candidate.corpusIds)])];
        state.candidate = null; break;
      }
      case "rollback-dna": {
        if (command.confirmed !== true) fail("Confirmation required");
        const id = text(command.id, 100); if (!state.versions.some(item => item.id === id)) fail("Version not found", "NOT_FOUND");
        await plainDirectory(join(dir, "versions")); const saved = object(await load(join(dir, "versions", `${id}.json`))); profile(saved.profile);
        await archiveProfile(dir, state, at); await atomic(join(dir, "profile.json"), saved); break;
      }
      case "edit-analysis-state": {
        const input = object(command.input);
        const item = { projectId: text(input.projectId, 100), platform: text(input.platform, 80, true), sessionId: text(input.sessionId, 100), accountId: text(input.accountId, 100), workspacePath: text(input.workspacePath, 4096), startedAt: text(input.startedAt, 100), status: member(input.status, ["submitted", "completed", "failed"]) };
        state.editAnalyses = [...(state.editAnalyses ?? []).filter(value => value.projectId !== item.projectId), item].slice(-1000); break;
      }
      case "redistillation-state": {
        const input = object(command.input);
        state.redistillation = { sessionId: text(input.sessionId, 100), accountId: text(input.accountId, 100), workspacePath: text(input.workspacePath, 4096),
          corpusSignature: text(input.corpusSignature, 300_000), startedAt: text(input.startedAt, 100), status: member(input.status, ["submitted", "completed", "failed"]) }; break;
      }
      case "bind-session": {
        const sessionId = text(command.sessionId, 100), accountId = text(command.accountId, 100), workspacePath = text(command.workspacePath, 4096);
        state.sessionId = sessionId; state.sessionAccountId = accountId; state.sessionWorkspacePath = workspacePath; break;
      }
      default: fail("Unknown style learning operation");
    }
    await atomic(join(dir, FILE), state);
    return state;
  });
}
