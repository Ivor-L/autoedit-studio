// The script step of a project: the body (autosaved to the local store) and AI generation
// from the project's idea or one-line topic, with an optional local writing style.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconChat, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
import { cloud, type ScriptVersion } from "./cloud";
import { boundedStyle, chatScriptPrompt, DURATIONS, scriptStats, scriptSubject } from "./contentModel";
import { ErrorNote } from "./FactoryParts";
import { idempotencyKey, startAgentTask } from "./shared";
import { upsertScript, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";

const VERSION_COUNTS = [1, 2, 3] as const;

export function ScriptEditor({ draft, topic, styleNames, tx }: {
  draft: ScriptDraft;
  /** What to write about when there is no idea: the project's one-line topic or its title. */
  topic: string;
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
  const subject = topic.trim();
  const source = scriptSubject(draft.inspirationId, subject);
  const canGenerate = Boolean(source) && !busy;
  const generate = async () => {
    // One key per click: a retried request of this click is not charged twice.
    const key = idempotencyKey();
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const style = draft.styleName ? boundedStyle((await api.readNexcutStyle(draft.styleName)).profile) : undefined;
      const result = await cloud.generateScripts({
        ...source,
        style,
        durationSeconds: duration,
        requirement: requirement.trim() || undefined,
        versions: versionCount,
        idempotencyKey: key,
      });
      if (alive.current) setVersions(result.versions ?? []);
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
    }));
  };
  return (
    <div className="cf-editor">
      <section className="cf-form-panel cf-editor-main" aria-label={tx.scriptBody}>
        <div className="cf-form-body">
          <textarea
            className="autoedit-input cf-textarea cf-body-input"
            aria-label={tx.scriptBody}
            placeholder={tx.scriptBodyPh}
            value={draft.body}
            onChange={(event) => edit({ body: event.currentTarget.value })}
          />
          <span className="dest-row-meta cf-stats">{tx.scriptStats(stats.chars, stats.seconds)}</span>
        </div>
      </section>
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
          <label className="cf-field">
            <span className="cf-label">{tx.scriptRequirement}</span>
            <textarea
              className="autoedit-input cf-textarea"
              rows={3}
              placeholder={tx.scriptRequirementPh}
              value={requirement}
              onChange={(event) => setRequirement(event.currentTarget.value)}
            />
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
          <div className="cf-side-actions">
            <Button
              variant="primary"
              disabled={!canGenerate}
              title={source ? undefined : tx.generateNeeds}
              onClick={() => void generate()}
            >
              <IconSparkles size={14} aria-hidden /> {busy ? tx.generating : tx.generate}
            </Button>
            <Button onClick={writeInChat}>
              <IconChat size={14} aria-hidden /> {tx.writeInChat}
            </Button>
          </div>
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
                  onClick={() => edit({ title: version.title || draft.title, body: version.script })}
                >
                  <strong>{version.title || `${index + 1}`}</strong>
                  <span>{version.script}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
