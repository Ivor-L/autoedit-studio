import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Field, Input, Panel, Select, SettingsToggle } from "../../components/ui";
import { api } from "../../lib/api";
import { automation, recommendationOnlyAvailable, type AutomationInput, type RecommendationPreview, type AutomationState } from "./automation";
import { automationError, useAutomationText, type AutomationText } from "./automationText";
import { CloudError } from "./cloud";
import { boundedStyle } from "./contentModel";
import type { ContentDirection } from "./discovery";

const numberFields = ["maxRequestsPerRun", "perRunCredits", "dailyCredits", "monthlyCredits", "dailyRequests", "monthlyRequests", "topicLimit"] as const;
type NumberField = typeof numberFields[number];
type Draft = Omit<AutomationInput, NumberField | "weekday"> & Record<NumberField | "weekday", string>;
export function defaultAutomationInput(): AutomationInput {
  let timezone = "UTC";
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { /* UTC is a valid fallback. */ }
  // Keep legacy authorization defaults; presentation changes never expand spending authority.
  return { enabled: false, collect: false, recommend: true, frequency: "daily", weekday: 0, time: "09:00", timezone,
    maxRequestsPerRun: 1, perRunCredits: 1, dailyCredits: 1, monthlyCredits: 1, dailyRequests: 1, monthlyRequests: 1, topicLimit: 1, notify: true };
}
function toDraft(input: AutomationInput): Draft {
  const { enabled, frequency, time, timezone, notify } = input;
  const collect = false, recommend = true;
  return { enabled, collect, recommend, frequency, time, timezone, notify, weekday: String(input.weekday), ...Object.fromEntries(numberFields.map((key) => [key, String(input[key])])) } as Draft;
}
export function parseAutomationDraft(draft: Draft, tx: AutomationText): { input: AutomationInput | null; error: string | null } {
  const numeric = Object.fromEntries(([...numberFields, "weekday"] as const).map((key) => [key, draft[key].trim() === "" ? null : Number(draft[key])])) as Record<NumberField | "weekday", number | null>;
  if (numberFields.some((key) => numeric[key] === null || !Number.isSafeInteger(numeric[key]) || numeric[key]! <= 0 || numeric[key]! > 1000000)
    || ["maxRequestsPerRun", "dailyRequests", "monthlyRequests", "topicLimit"].some((key) => !Number.isSafeInteger(numeric[key as NumberField]))
    || numeric.maxRequestsPerRun! > 20 || numeric.topicLimit! > 8 || numeric.perRunCredits! > numeric.dailyCredits! || numeric.dailyCredits! > numeric.monthlyCredits!
    || numeric.maxRequestsPerRun! > numeric.dailyRequests! || numeric.dailyRequests! > numeric.monthlyRequests!) return { input: null, error: tx.limitsInvalid };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.time) || !draft.timezone.trim() || draft.timezone.length > 100
    || numeric.weekday === null || !Number.isInteger(numeric.weekday) || numeric.weekday < 0 || numeric.weekday > 6) return { input: null, error: tx.scheduleInvalid };
  try { new Intl.DateTimeFormat("en", { timeZone: draft.timezone.trim() }).format(0); }
  catch { return { input: null, error: tx.scheduleInvalid }; }
  if (draft.enabled && !draft.collect && !draft.recommend) return { input: null, error: tx.stagesInvalid };
  return { input: { ...draft, ...numeric, timezone: draft.timezone.trim() } as AutomationInput, error: null };
}
type Props = { state: AutomationState; direction: ContentDirection | null; onSaved: (state: AutomationState) => void; onRefresh: () => void; onClose: () => void };
type Frozen = { input: AutomationInput; expectedRevision: number | null; directionKey: string; quote: RecommendationPreview };
const directionKey = (direction: ContentDirection | null) => JSON.stringify([direction?.id, direction?.revision, direction?.styleName]);
export function AutomationEditor({ state, direction, onSaved, onRefresh, onClose }: Props) {
  const tx = useAutomationText();
  const [draft, setDraft] = useState(() => toDraft(state.config ?? defaultAutomationInput()));
  const [expectedRevision, setExpectedRevision] = useState(state.config?.revision ?? null);
  const [frozen, setFrozen] = useState<Frozen | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [expired, setExpired] = useState(false);
  const alive = useRef(true), locked = useRef(false), currentDirection = useRef(directionKey(direction)), sequence = useRef(0);
  currentDirection.current = directionKey(direction);
  useEffect(() => { alive.current = true; return () => { alive.current = false; sequence.current += 1; }; }, []);
  // Refresh optimistic revision without replacing the user's unsaved form.
  useEffect(() => { setExpectedRevision(state.config?.revision ?? null); }, [state.config?.revision]);
  useEffect(() => {
    if (!frozen) { setExpired(false); return; }
    const remaining = Date.parse(frozen.quote.expiresAt) - Date.now();
    setExpired(!Number.isFinite(remaining) || remaining <= 0);
    const timer = setTimeout(() => setExpired(true), Math.max(0, Math.min(remaining, 2147483647)));
    return () => clearTimeout(timer);
  }, [frozen]);
  const parsed = parseAutomationDraft(draft, tx), gate = !recommendationOnlyAvailable(state) ? tx.workerOff : !direction ? tx.noDirection : null;
  const change = <K extends keyof Draft>(key: K, value: Draft[K]) => { if (!locked.current && !frozen) { setDraft((old) => ({ ...old, [key]: value })); setError(null); } };
  const fail = (err: unknown) => {
    setError(automationError(err, tx));
    // A consumed/stale/failed authorization must never be blindly retried.
    setFrozen(null);
    if (err instanceof CloudError && err.status === 409) onRefresh();
  };
  const prepareOrSave = async () => {
    if (locked.current || frozen || !parsed.input) return;
    if (parsed.input.enabled && gate) { setError(gate); return; }
    locked.current = true; setBusy(true); setError(null);
    const at = ++sequence.current, key = currentDirection.current;
    const input = Object.freeze({ ...parsed.input });
    try {
      if (!input.enabled) {
        const result = await automation.saveRecommendation(input, expectedRevision);
        if (alive.current && at === sequence.current) onSaved(result);
      } else {
        const style = direction?.styleName ? boundedStyle((await api.readNexcutStyle(direction.styleName)).profile) : undefined;
        if (!alive.current || at !== sequence.current) return;
        if (key !== currentDirection.current) { setError(tx.stale); return; }
        const schedule = { frequency: input.frequency, weekday: input.weekday, time: input.time, timezone: input.timezone, topicLimit: input.topicLimit, notify: input.notify };
        const quote = await automation.recommendationPreview(schedule, expectedRevision, style, direction?.styleName);
        if (!alive.current || at !== sequence.current) return;
        if (key !== currentDirection.current || quote.directionRevision !== direction?.revision) { setError(tx.stale); return; }
        const normalized = quote.input;
        const checked = normalized ? parseAutomationDraft(toDraft(normalized), tx).input : null;
        if (!checked || normalized.collect !== false || normalized.recommend !== true || normalized.enabled !== true
          || quote.collectionRequests !== 0 || quote.collectionCredits !== 0 || !Number.isSafeInteger(quote.maxCredits) || quote.maxCredits <= 0
          || quote.maxCredits !== quote.recommendationCredits || !Number.isFinite(quote.balance) || quote.balance < 0
          || typeof quote.previewId !== "string" || !quote.previewId || !Number.isFinite(Date.parse(quote.expiresAt))
          || typeof quote.workerAvailable !== "boolean" || typeof quote.limitsChanged !== "boolean"
          || Object.entries(schedule).some(([field, value]) => normalized[field as keyof AutomationInput] !== value)) {
          setError(tx.invalidPreview); return;
        }
        setFrozen({ input: Object.freeze({ ...normalized }), expectedRevision, directionKey: key, quote });
      }
    } catch (err) { if (alive.current && at === sequence.current) fail(err); }
    finally { locked.current = false; if (alive.current && at === sequence.current) setBusy(false); }
  };
  const stale = Boolean(frozen && (frozen.directionKey !== currentDirection.current || frozen.quote.directionRevision !== direction?.revision));
  const affordable = frozen ? frozen.quote.collectionRequests <= frozen.input.maxRequestsPerRun
    && frozen.quote.maxCredits <= frozen.input.perRunCredits && frozen.quote.maxCredits <= frozen.quote.balance : false;
  const confirm = async () => {
    if (locked.current || !frozen || stale || gate || !frozen.quote.workerAvailable || !affordable) return;
    if (!Number.isFinite(Date.parse(frozen.quote.expiresAt)) || Date.parse(frozen.quote.expiresAt) <= Date.now()) { setExpired(true); return; }
    locked.current = true; setBusy(true); setError(null);
    const at = ++sequence.current;
    try {
      const result = await automation.saveRecommendation(frozen.input, frozen.expectedRevision, frozen.quote.previewId);
      if (alive.current && at === sequence.current && frozen.directionKey === currentDirection.current) onSaved(result);
    } catch (err) { if (alive.current && at === sequence.current) fail(err); }
    finally { locked.current = false; if (alive.current && at === sequence.current) setBusy(false); }
  };
  return <section data-automation-editor className="cf-automation-editor" aria-label={tx.settings}>
    <Panel><div className="cf-automation-row"><h3>{tx.settings}</h3><Button data-action="close-automation" disabled={busy} onClick={onClose}>{tx.close}</Button></div>

      {gate ? <p role="status">{gate}</p> : null}
      {state.config && (state.config.collect || (state.config.enabled && state.config.recommendationOnlyAuthorized !== true)) ? <p className="cf-automation-muted" data-automation-mode-change>{tx.modeChange}</p> : null}
      <fieldset disabled={busy || Boolean(frozen)} className="cf-automation-fields">
        <div className="cf-automation-row"><span>{tx.enable}</span><SettingsToggle label={tx.enable} checked={draft.enabled} disabled={!draft.enabled && Boolean(gate)} onChange={() => change("enabled", !draft.enabled)} /></div>
        <div className="cf-automation-row"><Checkbox data-automation-field="notify" label={tx.notify} checked={draft.notify} onChange={(event) => change("notify", event.target.checked)} /></div>
        <div className="cf-automation-grid">
          <Field label={tx.frequency}><Select data-automation-field="frequency" value={draft.frequency} onChange={(event) => change("frequency", event.target.value as "daily" | "weekly")}><option value="daily">{tx.daily}</option><option value="weekly">{tx.weekly}</option></Select></Field>
          {draft.frequency === "weekly" ? <Field label={tx.weekday}><Select data-automation-field="weekday" value={draft.weekday} onChange={(event) => change("weekday", event.target.value)}>{tx.weekdays.map((label, day) => <option key={day} value={day}>{label}</option>)}</Select></Field> : null}
          <Field label={tx.time}><Input data-automation-field="time" type="time" value={draft.time} onChange={(event) => change("time", event.target.value)} /></Field>
        </div>
      </fieldset>
      {parsed.error ? <p role="alert">{parsed.error}</p> : null}{error ? <p role="alert" data-automation-error>{error}</p> : null}
      {!frozen ? <Button variant="primary" data-action={draft.enabled ? "preview-automation" : "save-disabled-automation"} disabled={busy || !parsed.input || (draft.enabled && Boolean(gate))} onClick={() => void prepareOrSave()}>{busy ? tx.saving : draft.enabled ? tx.preview : tx.saveDisabled}</Button> : null}
      {frozen ? <section data-automation-preview aria-label={tx.preview} className="cf-automation-preview"><h4>{tx.consent}</h4>
        <dl className="cf-automation-metrics">{(["maxCredits", "balance"] as const).map((key) => <div key={key}><dt>{tx[key]}</dt><dd data-automation-quote={key}>{frozen.quote[key]}</dd></div>)}<div><dt>{tx.expires}</dt><dd>{frozen.quote.expiresAt}</dd></div></dl>
        <p className="cf-automation-muted" data-automation-recommendation-only>{tx.recommendOnly}</p>
        <dl className="cf-automation-metrics" data-automation-consent-limits>{(["perRunCredits", "dailyCredits", "monthlyCredits"] as const).map((field) => <div key={field}><dt>{tx[field]}</dt><dd>{frozen.input[field]}</dd></div>)}</dl>
        <p className="cf-automation-muted">{frozen.input.frequency === "daily" ? tx.daily : `${tx.weekly} ${tx.weekdays[frozen.input.weekday]}`} {frozen.input.time} · {frozen.input.timezone}</p>
        {frozen.quote.limitsChanged && frozen.quote.previousLimits ? <div data-automation-previous-limits><p>{tx.limitsChange}</p><dl className="cf-automation-metrics">{(["perRunCredits", "dailyCredits", "monthlyCredits"] as const).map((field) => <div key={field}><dt>{tx[field]}</dt><dd>{frozen.quote.previousLimits![field]} → {frozen.input[field]}</dd></div>)}</dl></div> : null}
        {stale ? <p role="alert">{tx.stale}</p> : null}{expired ? <p role="alert">{tx.expired}</p> : null}{!affordable ? <p role="alert">{tx.overBudget}</p> : null}{!frozen.quote.workerAvailable ? <p role="alert">{tx.workerOff}</p> : null}
        <div className="cf-automation-row"><Button data-action="cancel-automation-preview" disabled={busy} onClick={() => { setFrozen(null); setError(null); }}>{tx.cancel}</Button><Button variant="primary" data-action="confirm-automation" disabled={busy || stale || expired || !affordable || Boolean(gate) || !frozen.quote.workerAvailable} onClick={() => void confirm()}>{busy ? tx.saving : tx.confirm}</Button></div>
      </section> : null}
    </Panel>
  </section>;
}
