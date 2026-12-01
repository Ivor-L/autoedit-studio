// Interactive writing uses the Work's local agent. Server-owned calendar writing stays separate.
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button, Field, Select, Textarea } from "../../components/ui";
import { currentFactory, upsertScript, type ScriptDraft } from "./store";
import { DURATIONS, scriptStats } from "./contentModel";
import type { ScriptMaterial, ScriptVersion } from "./cloud";
import type { TopicBrief } from "./discovery";
import type { FactoryText } from "./text";
import type { ProjectQuickAction } from "./projectAgent";
import { useTranslation } from "react-i18next";
import { useWorkText } from "./workText";
import { selectScriptVersion } from "./scriptVersionPick";
import { useWorkEditorText } from "./workEditorText";
import { WorkStageLayout } from "./WorkStageLayout";
import { confirmStyleFinal } from "./styleFinal";
import { profileScope } from "./profileScope";

export function ScriptEditor({ draft, styleNames, tx, heading, revision, reference, discussion, onAction, duration = 60, onDurationChange, busy = false, actions }: {
  draft: ScriptDraft; styleNames: readonly string[]; tx: FactoryText;
  topic?: string; topicBrief?: TopicBrief; materials?: ScriptMaterial[]; initialBrief?: string;
  heading?: ReactNode; reference?: ReactNode; discussion?: ReactNode;
  revision?: { id: string; version: ScriptVersion };
  onAction?: (action: ProjectQuickAction) => void;
  duration?: number; onDurationChange?: (value: number) => void; busy?: boolean; actions?: ReactNode;
}) {
  const wtx = useWorkText(), etx = useWorkEditorText();
  const editorId = useId();
  const [versionError, setVersionError] = useState("");
  const { i18n } = useTranslation();
  const bodyBaseline = useRef<ScriptDraft | undefined>(undefined);
  useEffect(() => { bodyBaseline.current = undefined; }, [draft.id, busy]);
  const edit = (patch: Partial<ScriptDraft>) => {
    const current = currentFactory().scripts.find(item => item.id === draft.id);
    const work = currentFactory().projects.find(item => item.scriptId === draft.id);
    if (patch.body !== undefined && (busy || work?.writeRequest && work.writeRequest.status !== "failed")) return;
    if (patch.body !== undefined && current && bodyBaseline.current?.id !== current.id) bodyBaseline.current = structuredClone(current);
    if (current) upsertScript({ ...current, ...patch }, patch.body !== undefined ? bodyBaseline.current : undefined);
  };
  useEffect(() => {
    if (!revision) return;
    const current = currentFactory().scripts.find(item => item.id === draft.id);
    if (!current) return;
    const previous = current.versions ?? [];
    if (!previous.some(item => item.script === revision.version.script && item.title === revision.version.title)) {
      upsertScript({ ...current, versions: [...previous, revision.version].slice(-12) });
    }
  }, [revision, draft.id]);
  const stats = scriptStats(draft.body);
  return <section className="work-script" data-work-script>
    {heading}
    <WorkStageLayout form={<div className="work-writing-settings" data-writing-settings>
      <div className="work-settings-content">
      <Field label={wtx.requirement}><Textarea data-script-requirement aria-label={wtx.requirement} rows={2} maxLength={1000} placeholder={wtx.requirementPh}
        value={draft.creationBrief ?? ""} onChange={event => edit({ creationBrief: event.currentTarget.value })} /></Field>
      <div className="work-fields">
      <Field label={tx.scriptStyle}><Select aria-label={tx.scriptStyle} value={draft.styleName ?? ""} onChange={event => edit({ styleName: event.currentTarget.value || undefined })}>
        <option value="">{tx.noStyle}</option>{styleNames.map(name => <option key={name} value={name}>{name}</option>)}
        {draft.styleName && !styleNames.includes(draft.styleName) ? <option value={draft.styleName}>{draft.styleName}</option> : null}
      </Select></Field>
      <Field label={tx.scriptDuration}><Select aria-label={tx.scriptDuration} value={duration} onChange={event => onDurationChange?.(Number(event.currentTarget.value))}>
        {DURATIONS.map(value => <option key={value} value={value}>{value} {tx.seconds}</option>)}
      </Select></Field>
      </div>
      </div>
    {reference}
    </div>} actions={actions} output={<>
    <div className="work-script-sheet" data-empty={!draft.body.trim()} aria-busy={busy}>
      <div className="work-sheet-heading"><label htmlFor={editorId}>{tx.scriptBody}</label><span>{etx.draft}</span></div>
      <Textarea id={editorId} rows={10} className="work-script-body" aria-label={tx.scriptBody} placeholder={etx.emptyBody} value={draft.body} readOnly={busy}
        onFocus={() => { const current = currentFactory().scripts.find(item => item.id === draft.id); bodyBaseline.current = current ? structuredClone(current) : undefined; }}
        onBlur={() => { bodyBaseline.current = undefined; }}
        onChange={event => edit({ body: event.currentTarget.value, mode: "own" })} />
      <div className="work-sheet-meta"><small>{tx.scriptStats(stats.chars, stats.seconds)}</small>{busy ? <small role="status">{etx.writing}</small> : null}</div>
    </div>
    <div className="work-actions work-script-tools">
      <Button size="sm" data-action="confirm-script-final" variant="ghost" disabled={busy || !draft.body.trim() || !draft.projectId || !profileScope().accountId} onClick={() => {
        const owner = profileScope().accountId;
        if (owner && draft.projectId) confirmStyleFinal(draft.projectId, "manual", JSON.stringify([draft.id, draft.updatedAt]), owner);
      }}>{wtx.confirmFinal}</Button>
      <Button size="sm" data-action="project-quick-review" variant="ghost" disabled={!onAction || busy || !draft.body.trim()} onClick={() => onAction?.("review")}>{wtx.check}</Button>
      <Button size="sm" data-action="project-quick-speak" variant="ghost" disabled={!onAction || busy || !draft.body.trim()} onClick={() => onAction?.("speak")}>{i18n.language.startsWith("zh") ? "说人话" : "Speak naturally"}</Button>
      <Button size="sm" data-action="project-quick-publish" variant="ghost" disabled={!onAction || busy || !draft.body.trim()} onClick={() => onAction?.("publish")}>{wtx.coverText}</Button>
    </div>
    {draft.versions?.length ? <details className="work-script-versions"><summary>{wtx.versions} · {draft.versions.length}</summary>
      {draft.versions.map((version, index) => <article className="work-version" key={`${index}-${version.title}`}>
        <strong>{version.title}</strong><p>{version.script}</p>
        <Button size="sm" disabled={busy || version.script === draft.body} onClick={() => { setVersionError(""); void selectScriptVersion(draft.id, version).catch(error => setVersionError(error instanceof Error ? error.message : String(error))); }}>{version.script === draft.body ? tx.selectedScript : wtx.select}</Button>
      </article>)}
    </details> : null}
    {versionError && <p role="alert">{versionError}</p>}
    </>} />
    {discussion}
  </section>;
}
