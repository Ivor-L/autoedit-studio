import { useEffect, useRef, useState } from "react";
import type { NexcutLocalStyle } from "@pi-desktop/shared";
import { Badge, Button, Checkbox, Field, Input, Panel, Select, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { boundedStyle } from "./contentModel";
import { discovery, type ContentDirectionInput, type DirectionState, type DiscoveryQuote } from "./discovery";
import { useDiscoveryText, type DiscoveryText } from "./discoveryText";
import { ErrorNote, Modal } from "./FactoryParts";
import { useFactoryText } from "./text";
import { discoveryError, useDiscoveryJob } from "./useDiscoveryJob";
import { DirectionChangeDialog } from "./DirectionChangeDialog";

export const splitDirectionList = (value: string): string[] => [...new Set(value.split(/[\n,，、]+/).map((part) => part.trim()).filter(Boolean))];
export function directionDraft(seed: Partial<ContentDirectionInput> = {}): ContentDirectionInput {
  return { name: "", identity: "", audience: "", valueProposition: "", goal: "", platform: "", format: "", resources: "", boundaries: "", pillars: [], keywords: [], ...seed };
}

export function DiscoveryQuoteDialog({ title, quote, tx, busy, canCancel, error, onConfirm, onCancel }: {
  title: string; quote: DiscoveryQuote; tx: DiscoveryText; busy: boolean; canCancel: boolean; error: unknown;
  onConfirm: () => void; onCancel: () => void;
}) {
  const factoryTx = useFactoryText();
  return <Modal title={title} tx={factoryTx} onClose={() => { if (canCancel) onCancel(); }} footer={<>
    <Button disabled={!canCancel} onClick={onCancel}>{tx.cancel}</Button>
    <Button variant="primary" data-action="confirm-discovery" disabled={busy || quote.balance < quote.totalCredits} onClick={onConfirm}>{tx.confirm}</Button>
  </>}>
    <dl className="cf-discovery-quote">
      <div><dt>{tx.total}</dt><dd data-quote-total>{quote.totalCredits}</dd></div>
      <div><dt>{tx.balance}</dt><dd>{quote.balance}</dd></div>
      <div><dt>{tx.model}</dt><dd>{quote.modelKey}</dd></div>
      <div><dt>{tx.expires}</dt><dd>{quote.expiresAt}</dd></div>
    </dl>
    {quote.balance < quote.totalCredits ? <ErrorNote error={tx.creditsError} tx={factoryTx} /> : null}
    <ErrorNote error={error} tx={factoryTx} />
  </Modal>;
}

export function DirectionEditor({ open, state, draft, onChange, accountId, onSaved, onClose }: {
  open: boolean; state: DirectionState; draft: ContentDirectionInput; onChange: (draft: ContentDirectionInput) => void;
  accountId: string | null; onSaved: (state: DirectionState) => void; onClose: () => void;
}) {
  const tx = useDiscoveryText(), factoryTx = useFactoryText();
  const [styles, setStyles] = useState<NexcutLocalStyle[]>([]);
  const [styleError, setStyleError] = useState<unknown>(null);
  const [error, setError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [applyRadar, setApplyRadar] = useState(false);
  const [category, setCategory] = useState<number | null>(null);
  const [generated, setGenerated] = useState(false);
  const [review, setReview] = useState<{ input: ContentDirectionInput; revision: number; apply: boolean } | null>(null);
  const [pillars, setPillars] = useState(() => draft.pillars.join("\n"));
  const [keywords, setKeywords] = useState(() => draft.keywords.join("\n"));
  const alive = useRef(true), locked = useRef(false);
  const plan = useDiscoveryJob("direction_plan", accountId, tx, (job) => {
    if (job.result.plan) {
      onChange(directionDraft(job.result.plan)); setPillars(job.result.plan.pillars.join("\n"));
      setKeywords(job.result.plan.keywords.join("\n")); setGenerated(true); setApplyRadar(false);
    }
  });
  useEffect(() => {
    alive.current = true;
    void api.listNexcutStyles().then((value) => { if (alive.current) setStyles(value.filter((style) => style.distilled)); })
      .catch((err) => { if (alive.current) setStyleError(err); });
    return () => { alive.current = false; };
  }, []);
  const input = { ...draft, pillars: splitDirectionList(pillars), keywords: splitDirectionList(keywords) };
  const valid = [input.name, input.identity, input.audience, input.platform].every((value) => value.trim());
  const busy = saving || plan.busy || Boolean(plan.quote) || Boolean(review);
  const additions = input.keywords.filter((word) => !state.radarConfig.keywords.includes(word));
  const set = (key: keyof ContentDirectionInput, value: string) => onChange({ ...draft, [key]: value });
  const performSave = async (next: ContentDirectionInput, expectedRevision: number | null, apply: boolean) => {
    if (locked.current || saving) return;
    locked.current = true; setSaving(true); setError(null);
    try {
      const saved = await discovery.saveDirection(next, expectedRevision, apply);
      if (!alive.current) return;
      plan.clear(); setGenerated(false); setApplyRadar(false); setReview(null); onSaved(saved);
    } catch (err) { if (alive.current) setError(discoveryError(err, tx)); }
    finally { locked.current = false; if (alive.current) setSaving(false); }
  };
  const save = () => {
    if (locked.current || busy || !valid) return;
    if (state.direction) {
      setError(null); setReview({ input: structuredClone(input), revision: state.direction.revision, apply: applyRadar });
    } else void performSave(input, null, applyRadar);
  };
  const quote = () => {
    if (locked.current || busy || !valid) return;
    locked.current = true;
    void plan.requestQuote(async () => {
      const style = input.styleName ? boundedStyle((await api.readNexcutStyle(input.styleName)).profile) : undefined;
      return discovery.quotePlan(input, style);
    }).finally(() => { locked.current = false; });
  };
  const requiredFields = ["name", "identity", "audience", "platform"] as const;
  const optionalFields = ["valueProposition", "goal", "format", "resources", "boundaries"] as const;
  return <>
    <div hidden={!open} data-direction-editor>
      <Panel className="cf-discovery-editor">
        <div className="cf-discovery-row"><strong>{tx.edit}</strong><Button disabled={saving || plan.submitting || Boolean(plan.quote)} onClick={onClose}>{tx.close}</Button></div>
        <div role="group" aria-label={tx.category} className="cf-discovery-categories">
          {tx.categories.map((label, index) => <Button key={index} aria-pressed={category === index} disabled={busy}
            onClick={() => { setCategory(index); if (index !== 5) set("name", label); }}>{label}</Button>)}
        </div>
        {generated ? <Badge tone="warning">{tx.draft}</Badge> : null}
        {plan.job?.stale ? <Badge tone="warning">{tx.staleJob}</Badge> : null}
        <div className="cf-discovery-fields">
          {requiredFields.map((key) => <Field key={key} label={tx[key]}><Input aria-label={tx[key]} data-direction-field={key} maxLength={key === "name" ? 100 : 300}
            value={draft[key]} disabled={busy} onChange={(event) => set(key, event.currentTarget.value)} /></Field>)}
        </div>
        <details><summary>{tx.optional}</summary><div className="cf-discovery-fields">
          {optionalFields.map((key) => <Field key={key} label={tx[key]}><Textarea aria-label={tx[key]} rows={2} maxLength={1000}
            value={draft[key]} disabled={busy} onChange={(event) => set(key, event.currentTarget.value)} /></Field>)}
        </div></details>
        <div className="cf-discovery-fields">
          <Field label={tx.pillars}><Textarea aria-label={tx.pillars} data-direction-field="pillars" rows={3} maxLength={2000} value={pillars} disabled={busy}
            onChange={(event) => { const value = event.currentTarget.value; setPillars(value); onChange({ ...draft, pillars: splitDirectionList(value) }); }} /></Field>
          <Field label={tx.keywords}><Textarea aria-label={tx.keywords} data-direction-field="keywords" rows={3} maxLength={2000} value={keywords} disabled={busy}
            onChange={(event) => { const value = event.currentTarget.value; setKeywords(value); onChange({ ...draft, keywords: splitDirectionList(value) }); }} /></Field>
        </div>
        <p className="cf-discovery-muted">{tx.splitHint}</p>
        <Field label={tx.style}><Select aria-label={tx.style} value={draft.styleName ?? ""} disabled={busy} onChange={(event) => set("styleName", event.currentTarget.value)}>
          <option value="">{tx.noStyle}</option>
          {draft.styleName && !styles.some((style) => style.name === draft.styleName) ? <option value={draft.styleName} disabled>{draft.styleName}</option> : null}
          {styles.map((style) => <option key={style.name} value={style.name}>{style.name}</option>)}
        </Select></Field>
        <p className="cf-discovery-muted">{tx.styleDisclosure}</p>
        <ErrorNote error={styleError} tx={factoryTx} />
        <Checkbox label={tx.applyRadar} checked={applyRadar} disabled={busy} data-action="apply-direction-radar" onChange={(event) => setApplyRadar(event.currentTarget.checked)} />
        <p className="cf-discovery-muted">{tx.additions}: {additions.join(" · ") || tx.noAdditions}</p>
        <p className="cf-discovery-muted">{tx.radarHint}</p>
        {!valid ? <p className="cf-discovery-muted">{tx.required}</p> : null}
        <div className="cf-discovery-row">
          <Button data-action="quote-direction-plan" disabled={busy || !valid} onClick={quote}>{plan.preparing ? tx.quoting : tx.generatePlan}</Button>
          <Button variant="primary" data-action="save-direction" disabled={busy || !valid} onClick={() => void save()}>{tx.save}</Button>
        </div>
        {plan.observing ? <p role="status">{tx.running}</p> : null}
        {plan.jobId && !plan.observing && plan.job?.status !== "completed" ? <Button onClick={plan.resume}>{tx.resume}</Button> : null}
        <ErrorNote error={error || plan.error} tx={factoryTx} />
      </Panel>
    </div>
    {open && review ? <DirectionChangeDialog state={state} next={review.input} applyRadar={review.apply} busy={saving} error={error}
      onCancel={() => { if (!saving) setReview(null); }}
      onConfirm={() => void performSave(review.input, review.revision, review.apply)} /> : null}
    {open && plan.quote ? <DiscoveryQuoteDialog title={tx.quotePlan} quote={plan.quote} tx={tx} busy={plan.submitting} canCancel={plan.canCancel}
      error={plan.error} onConfirm={() => void plan.confirm()} onCancel={plan.cancel} /> : null}
  </>;
}
