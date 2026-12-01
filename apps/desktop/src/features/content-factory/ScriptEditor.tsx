// Manual mode edits a script; AI mode generates candidates and explicitly selects one, in two
// steps so the card stays short: 填要求 (request and settings) → 挑方案 (the generated options).
// Only a chosen candidate changes the existing persisted draft body.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button, Field, SegmentedControl, Select, Textarea } from "../../components/ui";
import { IconCheck, IconSparkles } from "../../components/icons";
import { api } from "../../lib/api";
import { cloud, generateScriptsUntilDone, stillGenerating, type ScriptVersion, type ScriptMaterial } from "./cloud";
import { boundedStyle, CREATION_BRIEF_MAX, DURATIONS, scriptMode, scriptStats, scriptSubject } from "./contentModel";
import { ErrorNote } from "./FactoryParts";
import { idempotencyKey } from "./shared";
import { useTranslation } from "react-i18next";
import { useConfiguredQuote, quotedLabel, quoteCopy } from "../creator/useConfiguredQuote";
import { beginScriptActivity } from "./scriptActivity";
import { currentFactory, upsertScript, type ScriptDraft } from "./store";
import type { FactoryText } from "./text";
import type { TopicBrief } from "./discovery";
import { scriptTitles, scriptParagraphs, isStructuredScriptVersion, validateScriptMaterials } from "./scriptVersions";

const VERSION_COUNTS = [1, 2, 3] as const;

/**
 * The key of a generation that has not come back yet, per draft. Clicking AI 生成 again with the
 * same inputs (even after leaving the page) asks for that same job, so it is never charged twice.
 */
const pendingKeys = new Map<string, { body: string; key: string }>();

export function ScriptEditor({ draft, topic, styleNames, tx, topicBrief, heading, materials = [], discussion, revision, initialBrief, reference }: {
  initialBrief?: string;
  reference?: ReactNode;
  revision?: { id: string; version: ScriptVersion };
  materials?: ScriptMaterial[];
  discussion?: ReactNode;
  heading?: ReactNode;
  draft: ScriptDraft;
  /** What to write about when there is no idea: the project's one-line topic or its title. */
  topic: string;
  topicBrief?: TopicBrief;
  /** Names of the distilled local writing styles. */
  styleNames: readonly string[];
  tx: FactoryText;
}) {
  const { i18n } = useTranslation();
  const [duration, setDuration] = useState<number>(60);
  const requirement = draft.creationBrief ?? initialBrief ?? topic;
  const [versionCount, setVersionCount] = useState<number>(2);
  const [versions, setVersions] = useState<ScriptVersion[]>(draft.versions ?? []);
  const [titleChoices, setTitleChoices] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!revision) return;
    const current = currentFactory().scripts.find(item => item.id === draft.id);
    if (!current) return;
    const previous = current.versions ?? [];
    const next = previous.some(item => item.script === revision.version.script && item.title === revision.version.title) ? previous : [...previous, revision.version].slice(-12);
    setVersions(next);
    upsertScript({ ...current, versions: next });
  }, [revision, draft.id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // A Work that already has options opens on them; a successful generation moves there too.
  const [step, setStep] = useState<"request" | "choose">(() => draft.body.trim() || draft.versions?.length ? "choose" : "request");
  const alive = useRef(true), locked = useRef(false), generation = useRef(0);
  useEffect(() => {
    alive.current = true;
    const invalidate = () => { generation.current++; locked.current = false; setBusy(false); };
    window.addEventListener("nexcut-account-changed", invalidate);
    return () => { alive.current = false; generation.current++; window.removeEventListener("nexcut-account-changed", invalidate); };
  }, []);
  const edit = (patch: Partial<ScriptDraft>) => {
    const current = currentFactory().scripts.find(item => item.id === draft.id);
    if (current) upsertScript({ ...current, ...patch });
  };
  const stats = scriptStats(draft.body);
  // 我有文案: just the pasted text, none of the generation controls.
  const own = scriptMode(draft) === "own";
  const subject = topicBrief ? topic.trim() : requirement.trim();
  const source = scriptSubject(draft.inspirationId, subject, topicBrief);
  const briefValid = requirement.trim().length >= 2 && requirement.length <= CREATION_BRIEF_MAX;
  const quote = useConfiguredQuote("/api/cloud/content/scripts/quote", source && briefValid && !own ? { versions: versionCount } : null);
  const qtx = quoteCopy(i18n.language);
  const canGenerate = Boolean(source) && briefValid && !busy;
  const generate = async () => {
    if (!source || !briefValid || locked.current || !alive.current) return;
    locked.current = true; setBusy(true);
    const at = generation.current, current = () => alive.current && at === generation.current;
    const finishActivity = beginScriptActivity(draft.id);
    setError(null);
    try {
      const account = await api.nexcutAccountStatus();
      if (!current()) return;
      if (!account.loggedIn || !account.user?.id) throw new Error(tx.loginHint);
      const pendingId = JSON.stringify([account.user.id, draft.id]);
      const style = draft.styleName ? boundedStyle((await api.readNexcutStyle(draft.styleName)).profile) : undefined;
      if (!validateScriptMaterials(materials)) throw new Error(tx.materialsTooLarge);
      const capabilities = await cloud.scriptCapabilities();
      if (materials.length && !capabilities.materials) throw new Error(tx.materialsUnsupported);
      if (!current()) return;
      const structured = capabilities.outputFormats.includes("titles_v1");
      const input = {
        ...source,
        ...(structured ? { outputFormat: "titles_v1" as const } : {}),
        ...(materials.length ? { materials } : {}),
        style,
        durationSeconds: duration,
        requirement: requirement.trim() || undefined,
        versions: versionCount,
      };
      const body = JSON.stringify(input);
      const pending = pendingKeys.get(pendingId);
      const key = pending?.body === body ? pending.key : idempotencyKey();
      pendingKeys.set(pendingId, { body, key });
      // Writing can outlast a gateway's patience (524): keep asking with the same key, while open.
      const sleep = (ms: number) => new Promise<void>((resolve, reject) => {
        setTimeout(() => (current() ? resolve() : reject(new Error("closed"))), ms);
      });
      try {
        const result = await generateScriptsUntilDone({ ...input, idempotencyKey: key }, { sleep });
        if (structured && (!result.versions?.length || result.versions.some(value => !isStructuredScriptVersion(value)))) throw new Error(tx.structuredUnavailable);
        if (current()) pendingKeys.delete(pendingId);
        if (current()) {
          const next = result.versions ?? [];
          setVersions(next);
          edit({ versions: next });
          if (next.length) setStep("choose");
        }
      } catch (err) {
        // Keep the key while the job may still finish (still writing, or the page was left).
        if (!stillGenerating(err) && current()) pendingKeys.delete(pendingId);
        throw err;
      }
    } catch (err) {
      if (current()) setError(err);
    } finally {
      finishActivity();
      if (current()) locked.current = false;
      if (current()) setBusy(false);
    }
  };
  // A previously selected AI draft remains a visible option after reopening the project.
  const choices = draft.body.trim() && !versions.some((version) => version.script === draft.body)
    ? [{ title: draft.title, titles: draft.titles, script: draft.body }, ...versions] : versions;
  if (own) return <section className="cf-script-settings cf-form-panel cf-editor-main" aria-label={tx.scriptBody}>
    {heading}
    <div className="cf-form-body">
      <Textarea className="cf-textarea cf-body-input" aria-label={tx.scriptBody} placeholder={tx.scriptOwnPh}
        value={draft.body} onChange={(event) => edit({ body: event.currentTarget.value, mode: "own" })} />
      <span className="dest-row-meta cf-stats">{tx.scriptStats(stats.chars, stats.seconds)}</span>
      {discussion}
    </div>
  </section>;
  const optionsList = <section className="cf-script-options cf-form-panel" aria-label={tx.scriptOptions} data-script-options>
      <div className="cf-discovery-row"><strong>{tx.scriptOptions}</strong>
        {draft.body.trim() ? <Button size="sm" data-action="edit-selected-script" onClick={() => edit({ mode: "own" })}>{tx.editSelectedScript}</Button> : null}
      </div>
      <div className="cf-versions">
        {choices.map((version, index) => {
          const selected = version.script === draft.body;
          const versionStats = scriptStats(version.script);
          const titles = scriptTitles(version);
          const chosenTitle = titleChoices[version.script] ?? (selected && titles.includes(draft.title) ? draft.title : version.title);
          return <article key={`${index}-${version.title}`} className={`cf-version ${selected ? "selected" : ""}`} data-script-card={index}>
            <div className="cf-version-heading"><strong>{`${tx.scriptOption} ${index + 1}`}</strong>
              {selected ? <Badge><IconCheck size={13} aria-hidden /> {tx.selectedScript}</Badge> : null}
            </div>
            <ol className="cf-script-titles" aria-label={tx.scriptTitles}>
              {titles.map((title, titleIndex) => <li key={title}><Button variant="ghost" data-script-title={titleIndex} aria-pressed={chosenTitle === title}
                onClick={() => setTitleChoices(previous => ({ ...previous, [version.script]: title }))}>
                <span aria-hidden>{String(titleIndex + 1).padStart(2, "0")}</span>{title}
              </Button></li>)}
            </ol>
            <div className="cf-version-copy" aria-label={tx.scriptBodyHeading}>{scriptParagraphs(version.script).map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}</div>
            <div className="cf-discovery-row"><span className="cf-note">{tx.scriptStats(versionStats.chars, versionStats.seconds)}</span>
              <Button size="sm" aria-pressed={selected} aria-label={`${tx.useVersion} ${index + 1}`} data-action="select-script-version" data-script-version={index}
                onClick={() => edit({ title: chosenTitle || draft.title, titles: titles.length === 5 ? titles : undefined, body: version.script, mode: "ai" })}>{selected ? tx.selectedScript : tx.useVersion}</Button>
            </div>
          </article>;
        })}
      </div>
    </section>;
  if (step === "choose" && choices.length) return <div className="cf-editor cf-ai-editor" data-ai-script-editor data-script-step="choose">
    <section className="cf-script-settings cf-form-panel cf-script-request" aria-label={tx.scriptRequirement}>
      {heading}
      <div className="cf-script-request-row">
        <p className="cf-script-request-text">{requirement}</p>
        <Button size="sm" variant="ghost" data-action="edit-script-request" onClick={() => setStep("request")}>{tx.editScriptRequest}</Button>
      </div>
    </section>
    {optionsList}
    {discussion}
  </div>;
  return <div className="cf-editor cf-ai-editor" data-ai-script-editor data-script-step="request">
    <aside className="cf-script-settings cf-form-panel cf-editor-side" aria-label={tx.generate}>
      {heading}
      <div className="cf-form-body">
        <div className="cf-field-wide"><Field label={tx.scriptRequirement}>
          <Textarea aria-label={tx.scriptRequirement} data-script-requirement rows={3} placeholder={tx.scriptRequirementPh} value={requirement} disabled={busy}
            onChange={(event) => edit({ creationBrief: event.currentTarget.value })} />
        </Field>{requirement.length > CREATION_BRIEF_MAX ? <p className="cf-error" role="alert">{tx.creationBriefTooLong}</p> : null}</div>
        {reference}
        <Field label={tx.scriptStyle}><Select aria-label={tx.scriptStyle} data-script-style value={draft.styleName ?? ""} disabled={busy}
          onChange={(event) => edit({ styleName: event.currentTarget.value || undefined })}>
          <option value="">{tx.noStyle}</option>
          {styleNames.map((name) => <option key={name} value={name}>{name}</option>)}
          {draft.styleName && !styleNames.includes(draft.styleName) ? <option value={draft.styleName}>{draft.styleName}</option> : null}
        </Select></Field>
        <Field label={tx.scriptDuration}><Select aria-label={tx.scriptDuration} data-script-duration value={duration} disabled={busy} onChange={(event) => setDuration(Number(event.currentTarget.value))}>
          {DURATIONS.map((value) => <option key={value} value={value}>{value} {tx.seconds}</option>)}
        </Select></Field>
        <div className="cf-field"><span className="cf-label">{tx.scriptVersions}</span>
          <SegmentedControl className="settings-segment-contrast" label={tx.scriptVersions} value={String(versionCount)} disabled={busy} onChange={(value) => setVersionCount(Number(value))}
            options={VERSION_COUNTS.map((value) => ({ value: String(value), label: String(value) }))} />
        </div>
        <ErrorNote error={error} tx={tx} />
        {choices.length ? <Button size="sm" variant="ghost" className="cf-view-options" data-action="view-script-options" disabled={busy} onClick={() => setStep("choose")}>{tx.viewScriptOptions(choices.length)}</Button> : null}
        <div className="cf-side-actions">
          <small className="cf-note">{quote.quote ? qtx.estimate : quote.error ? qtx.unavailable : qtx.waiting}</small>
          <Button variant="primary" disabled={!canGenerate} title={source ? undefined : tx.generateNeeds} data-action="generate-script" onClick={() => void generate()}>
            <IconSparkles size={14} aria-hidden /> {busy ? tx.generating : quotedLabel(tx.generate, quote.quote, i18n.language)}
          </Button>
        </div>
      </div>
    </aside>
  </div>;
}

