import { useEffect, useRef, useState, type ReactNode } from "react";
import type { NexcutLocalStyle } from "@pi-desktop/shared";
import { Badge, Button, Checkbox, Field, Input, Select, Textarea } from "../../components/ui";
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

export function DiscoveryQuoteDialog({ title, quote, tx, busy, canCancel, error, onConfirm, onCancel, disclosure }: {
  title: string; quote: DiscoveryQuote; tx: DiscoveryText; busy: boolean; canCancel: boolean; error: unknown;
  onConfirm: () => void; onCancel: () => void; disclosure?: ReactNode;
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
    {disclosure ? <details className="cf-request-details" data-request-details><summary>{tx.requestDetails}</summary>{disclosure}</details> : null}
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
  const [contextOpen, setContextOpen] = useState(false);
  const [validation, setValidation] = useState(false);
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
  useEffect(() => {
    if (!open) { setPillars(draft.pillars.join("\n")); setKeywords(draft.keywords.join("\n")); setValidation(false); }
  }, [open, draft]);
  // Return focus to the trigger, and keep keyboard navigation inside this dialog.
  useEffect(() => {
    if (!open || review || plan.quote) return;
    const previous = document.querySelector<HTMLElement>('[data-action="edit-direction"]');
    const dialog = document.querySelector<HTMLElement>("[data-direction-editor]")?.closest<HTMLElement>('[role="dialog"]');
    dialog?.querySelector<HTMLElement>('[data-direction-field="name"]')?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !dialog) return;
      const elements = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')].filter((node) => node.getClientRects().length);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", trap);
    return () => { document.removeEventListener("keydown", trap); if (previous?.isConnected) previous.focus(); };
  }, [open, review, plan.quote]);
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
  const requireContext = () => {
    setValidation(true);
    if (!input.name.trim()) document.querySelector<HTMLElement>('[data-direction-field="name"]')?.focus();
    else if (!valid) {
      setContextOpen(true);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-direction-field="${!input.identity.trim() ? "identity" : !input.audience.trim() ? "audience" : "platform"}"]`)?.focus());
    }
    return valid;
  };
  const save = () => {
    if (locked.current || busy || !requireContext()) return;
    if (state.direction) {
      setError(null); setReview({ input: structuredClone(input), revision: state.direction.revision, apply: applyRadar });
    } else void performSave(input, null, applyRadar);
  };
  const quote = () => {
    if (locked.current || busy || !requireContext()) return;
    locked.current = true;
    void plan.requestQuote(async () => {
      const style = input.styleName ? boundedStyle((await api.readNexcutStyle(input.styleName)).profile) : undefined;
      return discovery.quotePlan(input, style);
    }).finally(() => { locked.current = false; });
  };
  const contextFields = ["identity", "audience", "platform"] as const;
  const optionalFields = ["valueProposition", "goal", "format", "resources", "boundaries"] as const;
  const close = () => { if (!saving && !plan.submitting && !plan.quote) onClose(); };
  return <>
    {open && !review && !plan.quote ? <Modal title={tx.edit} tx={factoryTx} onClose={close} footer={<>
      <Button data-action="close-direction" disabled={saving || plan.submitting} onClick={close}>{tx.cancel}</Button>
      <Button data-action="quote-direction-plan" disabled={busy} onClick={quote}>{plan.preparing ? tx.quoting : tx.generatePlan}</Button>
      <Button variant="primary" data-action="save-direction" disabled={busy} onClick={save}>{saving ? tx.saving : tx.save}</Button>
    </>}>
      <div className="cf-discovery-editor" data-direction-editor>
        {generated ? <Badge tone="warning">{tx.draft}</Badge> : null}
        {plan.job?.stale ? <Badge tone="warning">{tx.staleJob}</Badge> : null}
        <Field label={tx.name}><Input autoFocus aria-label={tx.name} data-direction-field="name" maxLength={100}
          placeholder={tx.namePlaceholder} value={draft.name} disabled={busy} aria-invalid={validation && !input.name.trim() || undefined}
          onChange={(event) => set("name", event.currentTarget.value)} /></Field>
        <div role="group" aria-label={tx.category} className="cf-discovery-categories">
          {tx.categories.slice(0, 5).map((label) => <Button size="sm" key={label} disabled={busy} onClick={() => set("name", label)}>{label}</Button>)}
        </div>
        <details open={contextOpen} onToggle={(event) => setContextOpen(event.currentTarget.open)} data-direction-context>
          <summary>{tx.context}</summary><div className="cf-discovery-fields">
            {contextFields.map((key) => <Field key={key} label={tx[key]}><Input aria-label={tx[key]} data-direction-field={key} maxLength={300}
              value={draft[key]} disabled={busy} placeholder={tx.contextPlaceholders[key]}
              aria-invalid={validation && !input[key].trim() || undefined} onChange={(event) => set(key, event.currentTarget.value)} /></Field>)}
          </div>
          <p className="cf-discovery-muted">{tx.contextHint}</p>
        </details>
        <details data-direction-advanced><summary>{tx.optional}</summary>
          <div className="cf-discovery-fields">
            {optionalFields.map((key) => <Field key={key} label={tx[key]}><Textarea aria-label={tx[key]} rows={2} maxLength={1000}
              value={draft[key]} disabled={busy} onChange={(event) => set(key, event.currentTarget.value)} /></Field>)}
            <Field label={tx.pillars}><Textarea aria-label={tx.pillars} data-direction-field="pillars" rows={2} maxLength={2000} value={pillars} disabled={busy}
              placeholder={tx.listPlaceholder} onChange={(event) => { const value = event.currentTarget.value; setPillars(value); onChange({ ...draft, pillars: splitDirectionList(value) }); }} /></Field>
            <Field label={tx.keywords}><Textarea aria-label={tx.keywords} data-direction-field="keywords" rows={2} maxLength={2000} value={keywords} disabled={busy}
              placeholder={tx.listPlaceholder} onChange={(event) => { const value = event.currentTarget.value; setKeywords(value); onChange({ ...draft, keywords: splitDirectionList(value) }); }} /></Field>
          </div>
          <Field label={tx.style} hint={tx.styleDisclosure}><Select aria-label={tx.style} value={draft.styleName ?? ""} disabled={busy} onChange={(event) => set("styleName", event.currentTarget.value)}>
            <option value="">{tx.noStyle}</option>
            {draft.styleName && !styles.some((style) => style.name === draft.styleName) ? <option value={draft.styleName} disabled>{draft.styleName}</option> : null}
            {styles.map((style) => <option key={style.name} value={style.name}>{style.name}</option>)}
          </Select></Field>
          <ErrorNote error={styleError} tx={factoryTx} />
          {additions.length ? <div className="cf-direction-radar-option">
            <Checkbox label={tx.applyRadar} checked={applyRadar} disabled={busy} data-action="apply-direction-radar" onChange={(event) => setApplyRadar(event.currentTarget.checked)} />
            <p className="cf-discovery-muted">{tx.additions}: {additions.join(" · ")}</p>
            {applyRadar ? <p className="cf-discovery-muted">{tx.radarHint}</p> : null}
          </div> : null}
        </details>
        {validation && !valid ? <p role="alert" className="cf-discovery-muted">{tx.required}</p> : null}
        {plan.observing ? <p role="status">{tx.running}</p> : null}
        {plan.jobId && !plan.observing && plan.job?.status !== "completed" ? <Button onClick={plan.resume}>{tx.resume}</Button> : null}
        <ErrorNote error={error || plan.error} tx={factoryTx} />
      </div>
    </Modal> : null}
    {open && review ? <DirectionChangeDialog state={state} next={review.input} applyRadar={review.apply} busy={saving} error={error}
      onCancel={() => { if (!saving) setReview(null); }}
      onConfirm={() => void performSave(review.input, review.revision, review.apply)} /> : null}
    {open && plan.quote ? <DiscoveryQuoteDialog title={tx.quotePlan} quote={plan.quote} tx={tx} busy={plan.submitting} canCancel={plan.canCancel}
      error={plan.error} onConfirm={() => void plan.confirm()} onCancel={plan.cancel} /> : null}
  </>;
}
