import { useEffect, useRef, useState } from "react";
import { Badge, Button, Field, Input, Select, SettingsToggle } from "../../components/ui";
import { calendar, calendarInput, type CalendarGeneration, type CalendarInput, type CalendarItem, type CalendarPreview } from "./calendar";
import { calendarError, type CalendarText } from "./calendarText";
import { canMoveCalendarItem, dateLabel, validCalendarInput, validTimezone } from "./calendarModel";
import { cloud, type Avatar } from "./cloud";
import { clearCalendarMutation, persistCalendarMutation, replayCalendarMutation, uncertainCalendarResponse, type CalendarMutation } from "./calendarRecovery";
import { Modal } from "./FactoryParts";
import { useFactoryText } from "./text";
import { useCalendarText } from "./calendarText";
import { CalendarAvatarPicker, supportsCalendarAvatar } from "./CalendarAvatarPicker";

type Props = { accountId: string; recovery?: CalendarMutation; initial: CalendarInput; item?: CalendarItem; workerAvailable: boolean; productionAvailable: boolean; tx: CalendarText; onClose: () => void; onSaved: (item: CalendarItem) => void; onDeleted: (id: string) => void; onProject: (item: CalendarItem, signal: AbortSignal) => Promise<void> };
const defaults = (): CalendarGeneration => ({ avatarId: "", language: "zh-CN", durationSeconds: 60, requirement: "", maxCredits: 20, dailyCredits: 100, monthlyCredits: 1000 });
export function CalendarEditor({ accountId, recovery, initial, item, workerAvailable, productionAvailable, tx, onClose, onSaved, onDeleted, onProject }: Props) {
  const factoryTx = useFactoryText();
  const { locale } = useCalendarText();
  const [input, setInput] = useState<CalendarInput>(() => calendarInput(initial));
  const [avatars, setAvatars] = useState<Avatar[]>([]), [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarsLoading, setAvatarsLoading] = useState(false), [avatarAttempt, setAvatarAttempt] = useState(0);
  const [error, setError] = useState<string | null>(recovery ? tx.interrupted : null), [busy, setBusy] = useState(false), [armed, setArmed] = useState(false);
  const [preview, setPreview] = useState<CalendarPreview | null>(recovery?.preview ?? null), [intent, setIntent] = useState<"save" | "produce">(recovery?.kind === "produce" ? "produce" : "save");
  const [uncertain, setUncertain] = useState(Boolean(recovery));
  const pending = useRef<CalendarMutation | null>(recovery ?? null);
  const key = useRef(recovery?.key ?? crypto.randomUUID()), locked = useRef(false), alive = useRef(true);
  const lifetime = useRef(new AbortController());
  const hasProduction = Boolean(input.generation);
  const canAuthorize = preview?.consentAvailable === true && preview.productionAvailable === true && preview.durationIsHardMaximum === true && !preview.estimateOnly;
  const selectedAvatar = avatars.find((avatar) => avatar.id === input.generation?.avatarId);
  const supportedAvatar = Boolean(selectedAvatar && supportsCalendarAvatar(selectedAvatar));
  const changed = JSON.stringify(calendarInput(initial)) !== JSON.stringify(input);
  const mutable = !item || canMoveCalendarItem(item);
  useEffect(() => { alive.current = true; if (lifetime.current.signal.aborted) lifetime.current = new AbortController(); return () => { alive.current = false; lifetime.current.abort(); }; }, []);
  useEffect(() => {
    if (!hasProduction) return;
    let cancelled = false;
    setAvatarsLoading(true); setAvatarError(null);
    void cloud.listAvatars().then((value) => { if (!cancelled) setAvatars(value); })
      .catch((err) => { if (!cancelled) setAvatarError(calendarError(err, tx)); })
      .finally(() => { if (!cancelled) setAvatarsLoading(false); });
    return () => { cancelled = true; };
    // Read once when production configuration is opened. Do not replace draft inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProduction, avatarAttempt]);
  const change = (patch: Partial<CalendarInput>) => {
    if (busy || uncertain) return;
    setInput((old) => ({ ...old, ...patch })); setPreview(null); setError(null); key.current = crypto.randomUUID();
  };
  const generation = (patch: Partial<CalendarGeneration>) => change({ generation: { ...(input.generation ?? defaults()), ...patch } });
  const valid = validCalendarInput(input);
  const perform = async (operation: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    try { await operation(); }
    catch (err) { if (alive.current) setError(calendarError(err, tx)); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const dispatch = async (request: CalendarMutation) => {
    try { persistCalendarMutation(accountId, request); }
    catch { setError(tx.recoveryUnavailable); return; }
    const retrying = Boolean(pending.current);
    pending.current = request; setUncertain(true);
    try {
      const result = request.kind === "update" && !retrying
        ? await calendar.update(request.entry!.id, request.input, request.entry!.revision, request.preview?.previewId)
        : await replayCalendarMutation(request);
      clearCalendarMutation(accountId, request.key); pending.current = null;
      if (alive.current) { setUncertain(false); onSaved(result.item); }
    } catch (err) {
      if (retrying || uncertainCalendarResponse(err)) { if (alive.current) setError(retrying ? `${calendarError(err, tx)} ${tx.interrupted}` : tx.interrupted); return; }
      clearCalendarMutation(accountId, request.key); pending.current = null;
      if (alive.current) { setUncertain(false); setPreview(null); }
      throw err;
    }
  };
  const save = () => perform(async () => {
    if (pending.current) { await dispatch(pending.current); return; }
    if (!valid) { setError(tx.invalid); return; }
    if (input.autoGenerate && !supportedAvatar) { setError(tx.avatarUnavailable); return; }
    await dispatch({ version: 1, kind: item ? "update" : "create", key: key.current, input,
      ...(item ? { entry: { id: item.id, revision: item.revision } } : {}), ...(preview ? { preview } : {}) });
  });
  const quote = (nextIntent: "save" | "produce") => perform(async () => {
    if (!valid || !input.generation) { setError(tx.invalid); return; }
    if (!supportedAvatar || avatarsLoading || avatarError) { setError(tx.avatarUnavailable); return; }
    if (nextIntent === "produce" && (!item || changed)) { setError(tx.saveFirst); return; }
    const result = await calendar.preview(input, item);
    if (alive.current) { setPreview(result); setIntent(nextIntent); }
  });
  const confirm = () => {
    if (pending.current) { void perform(() => dispatch(pending.current!)); return; }
    if (!preview || !canAuthorize || !supportedAvatar || avatarsLoading || avatarError) return;
    if (Date.parse(preview.expiresAt) <= Date.now()) { setError(tx.expired); return; }
    if (preview.balance < preview.totalCredits || preview.totalCredits > (input.generation?.maxCredits ?? 0)) { setError(tx.insufficient); return; }
    if (intent === "save") { void save(); return; }
    void perform(async () => {
      if (!item) return;
      await dispatch({ version: 1, kind: "produce", key: key.current, input,
        entry: { id: item.id, revision: item.revision }, preview });
    });
  };
  const close = () => { if (!busy && !uncertain) onClose(); };
  const remove = () => {
    if (!item || busy || uncertain || !mutable || locked.current) return;
    if (!armed) { setArmed(true); return; }
    void perform(async () => { await calendar.remove(item.id, item.revision); if (alive.current) onDeleted(item.id); });
  };
  const productionDate = item?.productionAt ? new Date(item.productionAt) : null;
  const productionTime = productionDate && Number.isFinite(productionDate.getTime())
    ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: validTimezone(input.timezone) ? input.timezone : "UTC" }).format(productionDate) : null;
  const footer = <div className="cf-calendar-editor-footer" data-calendar-editor-footer>
    {item ? <div className="cf-calendar-destructive"><Button variant="ghost" className="cf-calendar-remove" disabled={busy || uncertain || !mutable} data-action="remove-calendar-entry" onClick={remove}>{armed ? tx.removeConfirm : tx.remove}</Button>
      {armed ? <small role="status">{tx.removeHint}</small> : null}</div> : null}
    <div className="cf-calendar-footer-primary">
    <Button disabled={busy || uncertain} data-action="close-calendar-editor" onClick={close}>{tx.cancel}</Button>
    {preview ? <Button variant="primary" data-action="confirm-calendar-production" disabled={busy || (!uncertain && (!canAuthorize || !supportedAvatar || avatarsLoading || Boolean(avatarError) || preview.totalCredits > preview.balance || preview.totalCredits > (input.generation?.maxCredits ?? 0) || (intent === "save" && input.autoGenerate && !preview.workerAvailable)))} onClick={confirm}>{busy ? tx.saving : !canAuthorize && !uncertain ? tx.productionBlocked : intent === "save" ? tx.confirmAuto : tx.confirmProduce}</Button>
      : <Button variant="primary" data-action="save-calendar-entry" disabled={busy || !valid || !mutable} onClick={() => { if (pending.current) void save(); else if (input.autoGenerate) void quote("save"); else void save(); }}>{busy ? tx.saving : input.autoGenerate ? tx.preview : tx.save}</Button>}
  </div></div>;
  return <Modal title={item ? tx.edit : tx.create} tx={factoryTx} onClose={close} footer={footer}>
    <div data-calendar-editor className="cf-calendar-editor">
      <div className="cf-calendar-row cf-calendar-date-context"><time dateTime={input.date}>{dateLabel(input.date, locale)}</time>{item && item.status !== "planned" ? <Badge>{tx.statuses[item.status]}</Badge> : null}</div>
      <fieldset disabled={busy || uncertain || !mutable}>
        <Field label={tx.entryTitle}><Input maxLength={200} value={input.title} data-field="calendar-title" onChange={(event) => change({ title: event.currentTarget.value })} /></Field>
        <div className="cf-calendar-row"><strong>{tx.auto}</strong><SettingsToggle label={tx.auto} checked={input.autoGenerate} disabled={!input.autoGenerate && (!workerAvailable || !productionAvailable)} onChange={() => change({ autoGenerate: !input.autoGenerate, generation: input.generation ?? defaults() })} /></div>
        {!hasProduction ? <Button data-action="configure-calendar-production" onClick={() => change({ generation: defaults() })}>{tx.configure}</Button> : null}
        {input.generation ? <section aria-label={tx.production} className="cf-calendar-production"><h3>{tx.production}</h3>
          <CalendarAvatarPicker avatars={avatars} value={input.generation.avatarId} disabled={busy || uncertain || !mutable} loading={avatarsLoading} error={avatarError} tx={tx}
            onChange={(avatarId) => generation({ avatarId })} onRetry={() => setAvatarAttempt((value) => value + 1)} />
          <div className="cf-calendar-form-grid"><Field label={tx.language}><Select aria-label={tx.language} value={input.generation.language} onChange={(event) => generation({ language: event.currentTarget.value === "yue" ? "yue" : "zh-CN" })}>{["zh-CN", "yue"].map((value, index) => <option key={value} value={value}>{tx.languages[index]}</option>)}</Select></Field>
            <Field label={tx.duration}><Input type="number" min={15} max={180} value={Number.isFinite(input.generation.durationSeconds) ? input.generation.durationSeconds : ""} onChange={(event) => generation({ durationSeconds: event.currentTarget.valueAsNumber })} /></Field>
          </div>
        </section> : null}
      </fieldset>
      {preview ? <section className="cf-calendar-quote" data-calendar-preview><h3>{canAuthorize ? tx.previewTitle : tx.estimateTitle}</h3><dl><dt>{canAuthorize ? tx.total : tx.estimatedTotal}</dt><dd>{preview.totalCredits}</dd><dt>{tx.scriptCredits}</dt><dd>{preview.scriptCredits}</dd><dt>{tx.videoCredits}</dt><dd>{preview.videoCredits}</dd><dt>{tx.balance}</dt><dd>{preview.balance}</dd><dt>{tx.expires}</dt><dd>{preview.expiresAt}</dd></dl>
        {input.generation ? <>
          <p className="cf-calendar-muted">{tx.duration}: {input.generation.durationSeconds}</p>
          <dl className="cf-calendar-consent-limits"><dt>{tx.maxCredits}</dt><dd>{input.generation.maxCredits}</dd>
            {input.autoGenerate ? <><dt>{tx.dailyCredits}</dt><dd>{input.generation.dailyCredits}</dd><dt>{tx.monthlyCredits}</dt><dd>{input.generation.monthlyCredits}</dd><dt>{tx.productionAt}</dt><dd>{input.leadHours} {tx.hoursBefore}</dd></> : null}</dl>
        </> : null}
        <details className="cf-calendar-consent-details"><summary>{tx.authorizationDetails}</summary>
          <p>{canAuthorize ? intent === "save" ? tx.reserveLater : tx.reserveNow : tx.productionUnavailable}</p><p>{tx.durationHint}</p><p>{tx.autoHint}</p>
        </details>
      </section> : null}
      {item?.productionAt && productionTime ? <details className="cf-calendar-production-details" data-calendar-production-details><summary>{tx.productionDetails}</summary>
        <dl><dt>{tx.productionAt}</dt><dd><time dateTime={item.productionAt}>{productionTime}</time><span className="cf-calendar-muted"> {input.timezone}</span></dd></dl>
      </details> : null}
      {item?.reason ? <p role="status">{tx.reason}: {item.reason}</p> : null}
      {item?.videoUrl ? <><video className="cf-calendar-video" src={item.videoUrl} controls preload="metadata" aria-label={tx.video} /><p>{tx.reviewOnly}</p></> : null}
      {error ? <p role="alert">{error}</p> : null}
      {item ? <section className="cf-calendar-project-actions" aria-label={tx.projectDetails}>
        <Button variant="ghost" disabled={busy || uncertain} data-action="calendar-open-project" onClick={() => void perform(() => onProject(item, lifetime.current.signal))}>{tx.openProject}</Button>
        {item.generation && !item.videoUrl && mutable ? <Button data-action="produce-calendar-entry" disabled={busy || uncertain || changed || !valid || !supportedAvatar} onClick={() => void quote("produce")}>{productionAvailable ? tx.produce : tx.estimate}</Button> : null}
      </section> : null}
    </div>
  </Modal>;
}
