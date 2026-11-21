// The script editor: title + body (autosaved to the local store), AI generation with an
// optional local writing style, and the hand-off to the presenter page.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconChat, IconMic, IconSparkles, IconZap } from "../../components/icons";
import { api } from "../../lib/api";
import { cloud, type ScriptVersion } from "./cloud";
import { chatScriptPrompt, DURATIONS, scriptStats } from "./contentModel";
import { ErrorNote } from "./FactoryParts";
import { presenterFromScript } from "./flows";
import { idempotencyKey, startAgentTask } from "./shared";
import { upsertScript, type ContentProject, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";

const VERSION_COUNTS = [1, 2, 3] as const;

export function ScriptEditor({ draft, projects, styleNames, tx }: {
  draft: ScriptDraft;
  projects: readonly ContentProject[];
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
  const canGenerate = Boolean(draft.inspirationId || draft.title.trim()) && !busy;
  const generate = async () => {
    // One key per click: a retried request of this click is not charged twice.
    const key = idempotencyKey();
    setBusy(true);
    setError(null);
    try {
      const style = draft.styleName ? (await api.readNexcutStyle(draft.styleName)).profile : undefined;
      const result = await cloud.generateScripts({
        inspirationId: draft.inspirationId,
        topic: draft.title.trim() || undefined,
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
      title: draft.title,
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
          <input
            className="autoedit-input cf-title-input"
            aria-label={tx.scriptTitle}
            placeholder={tx.scriptTitlePh}
            value={draft.title}
            onChange={(event) => edit({ title: event.currentTarget.value })}
          />
          {draft.inspirationTitle ? (
            <div className="cf-linked" aria-label={tx.scriptInspiration}>
              <IconZap size={12} aria-hidden /> {draft.inspirationTitle}
            </div>
          ) : null}
          <textarea
            className="autoedit-input cf-textarea cf-body-input"
            aria-label={tx.scriptBody}
            placeholder={tx.scriptBodyPh}
            value={draft.body}
            onChange={(event) => edit({ body: event.currentTarget.value })}
          />
          <span className="dest-row-meta cf-stats">{tx.scriptStats(stats.chars, stats.seconds)}</span>
        </div>
        <div className="cf-form-foot">
          <div className="cf-foot-actions">
            <Button variant="primary" disabled={!draft.body.trim()} onClick={() => void presenterFromScript(draft, projects)}>
              <IconMic size={14} aria-hidden /> {tx.toPresenter}
            </Button>
          </div>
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
              title={draft.inspirationId || draft.title.trim() ? undefined : tx.generateNeeds}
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
