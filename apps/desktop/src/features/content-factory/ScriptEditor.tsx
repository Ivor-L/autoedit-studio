// The script step of a project: the body (autosaved to the local store) and AI generation
// from the project's idea or one-line topic, with an optional local writing style.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconChat, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
import { generateScriptsUntilDone, stillGenerating, type ScriptVersion } from "./cloud";
import { boundedStyle, chatScriptPrompt, DURATIONS, scriptMode, scriptStats, scriptSubject } from "./contentModel";
import { ErrorNote } from "./FactoryParts";
import { idempotencyKey, startAgentTask } from "./shared";
import { upsertScript, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";
import type { TopicBrief } from "./discovery";

const VERSION_COUNTS = [1, 2, 3] as const;

/**
 * The key of a generation that has not come back yet, per draft. Clicking AI 生成 again with the
 * same inputs (even after leaving the page) asks for that same job, so it is never charged twice.
 */
const pendingKeys = new Map<string, { body: string; key: string }>();

export function ScriptEditor({ draft, topic, styleNames, tx, topicBrief }: {
  draft: ScriptDraft;
  /** What to write about when there is no idea: the project's one-line topic or its title. */
  topic: string;
  topicBrief?: TopicBrief;
  /** Names of the distilled local writing styles. */
  styleNames: readonly string[];
  tx: FactoryText;
}) {
  const [duration, setDuration] = useState<number>(60);
  const [requirement, setRequirement] = useState("");
  const [versionCount, setVersionCount] = useState<number>(2);
  const [versions, setVersions] = useState<ScriptVersion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const edit = (patch: Partial<ScriptDraft>) => upsertScript({ ...draft, ...patch });
  const stats = scriptStats(draft.body);
  // 我有文案: just the pasted text, none of the generation controls.
  const own = scriptMode(draft) === "own";
  const subject = topic.trim();
  const source = scriptSubject(draft.inspirationId, subject, topicBrief);
  const canGenerate = Boolean(source) && !busy;
  const generate = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const style = draft.styleName ? boundedStyle((await api.readNexcutStyle(draft.styleName)).profile) : undefined;
      const input = {
        ...source,
        style,
        durationSeconds: duration,
        requirement: requirement.trim() || undefined,
        versions: versionCount,
      };
      const body = JSON.stringify(input);
      const pending = pendingKeys.get(draft.id);
      const key = pending?.body === body ? pending.key : idempotencyKey();
      pendingKeys.set(draft.id, { body, key });
      // Writing can outlast a gateway's patience (524): keep asking with the same key, while open.
      const sleep = (ms: number) => new Promise<void>((resolve, reject) => {
        setTimeout(() => (alive.current ? resolve() : reject(new Error("closed"))), ms);
      });
      try {
        const result = await generateScriptsUntilDone({ ...input, idempotencyKey: key }, { sleep });
        pendingKeys.delete(draft.id);
        if (alive.current) setVersions(result.versions ?? []);
      } catch (err) {
        // Keep the key while the job may still finish (still writing, or the page was left).
        if (!stillGenerating(err) && alive.current) pendingKeys.delete(draft.id);
        throw err;
      }
    } catch (err) {
      if (alive.current) setError(err);
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const writeInChat = () => {
    void startAgentTask(chatScriptPrompt({
      title: subject || draft.title,
      inspirationTitle: draft.inspirationTitle,
      body: draft.body,
      styleName: draft.styleName,
      durationSeconds: duration,
      requirement,
      topicBrief,
    }));
  };
  return (
    <div className="cf-editor">
      <section className="cf-form-panel cf-editor-main" aria-label={tx.scriptBody}>
        <div className="cf-form-body">
          <textarea
            className="autoedit-input cf-textarea cf-body-input"
            aria-label={tx.scriptBody}
            placeholder={own ? tx.scriptOwnPh : tx.scriptBodyPh}
            value={draft.body}
            // Typing keeps the mode it started in (an empty AI draft stays AI 生成 once text appears).
            onChange={(event) => edit({ body: event.currentTarget.value, mode: draft.mode ?? scriptMode(draft) })}
          />
          <span className="dest-row-meta cf-stats">{tx.scriptStats(stats.chars, stats.seconds)}</span>
        </div>
      </section>
      {own ? null : (
      <aside className="cf-form-panel cf-editor-side" aria-label={tx.generate}>
        <div className="cf-form-body">
          <label className="cf-field">
            <span className="cf-label">{tx.scriptStyle}</span>
            <select
              className="autoedit-input cf-select"
              value={draft.styleName ?? ""}
              onChange={(event) => edit({ styleName: event.currentTarget.value || undefined })}
            >
              <option value="">{tx.noStyle}</option>
              {styleNames.map((name) => (
                <option key={name} value={name}>{name}</option>
              ))}
              {draft.styleName && !styleNames.includes(draft.styleName) ? (
                <option value={draft.styleName}>{draft.styleName}</option>
              ) : null}
            </select>
          </label>
          <label className="cf-field">
            <span className="cf-label">{tx.scriptDuration}</span>
            <select className="autoedit-input cf-select" value={duration} onChange={(event) => setDuration(Number(event.currentTarget.value))}>
              {DURATIONS.map((value) => (
                <option key={value} value={value}>{value} {tx.seconds}</option>
              ))}
            </select>
          </label>
          <div className="cf-field">
            <span className="cf-label">{tx.scriptVersions}</span>
            <div className="cf-toggles" role="radiogroup" aria-label={tx.scriptVersions}>
              {VERSION_COUNTS.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={versionCount === value}
                  className={versionCount === value ? "selected" : ""}
                  onClick={() => setVersionCount(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>
          <label className="cf-field cf-field-wide">
            <span className="cf-label">{tx.scriptRequirement}</span>
            <textarea
              className="autoedit-input cf-textarea"
              rows={2}
              placeholder={tx.scriptRequirementPh}
              value={requirement}
              onChange={(event) => setRequirement(event.currentTarget.value)}
            />
          </label>
          <ErrorNote error={error} tx={tx} />
          {versions.length ? (
            <div className="cf-versions">
              {versions.map((version, index) => (
                <button
                  key={`${index}-${version.title}`}
                  type="button"
                  className={`cf-version ${version.script === draft.body ? "selected" : ""}`}
                  aria-pressed={version.script === draft.body}
                  aria-label={`${tx.useVersion} ${index + 1}`}
                  onClick={() => edit({ title: version.title || draft.title, body: version.script, mode: "ai" })}
                >
                  <strong>{version.title || `${index + 1}`}</strong>
                  <span>{version.script}</span>
                </button>
              ))}
            </div>
          ) : null}
          <div className="cf-side-actions">
            <Button
              variant="primary"
              disabled={!canGenerate}
              title={source ? undefined : tx.generateNeeds}
              data-action="generate-script"
              onClick={() => void generate()}
            >
              <IconSparkles size={14} aria-hidden /> {busy ? tx.generating : tx.generate}
            </Button>
            <Button onClick={writeInChat}>
              <IconChat size={14} aria-hidden /> {tx.writeInChat}
            </Button>
          </div>
        </div>
      </aside>
      )}
    </div>
  );
}
