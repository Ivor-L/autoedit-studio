import { useEffect, useRef, useState } from "react";
import { Badge, Button, Checkbox, Field, Input, Select, SettingsToggle, Textarea } from "../../components/ui";
import { calendar, calendarInput, type CalendarGeneration, type CalendarInput, type CalendarItem, type CalendarPreview } from "./calendar";
import { calendarError, type CalendarText } from "./calendarText";
import { canMoveCalendarItem, validCalendarInput } from "./calendarModel";
import { cloud, type Avatar } from "./cloud";
import { clearCalendarMutation, persistCalendarMutation, replayCalendarMutation, uncertainCalendarResponse, type CalendarMutation } from "./calendarRecovery";
import { Modal } from "./FactoryParts";
import { useFactoryText } from "./text";

type Props = { accountId: string; recovery?: CalendarMutation; initial: CalendarInput; item?: CalendarItem; workerAvailable: boolean; productionAvailable: boolean; tx: CalendarText; onClose: () => void; onSaved: (item: CalendarItem) => void; onDeleted: (id: string) => void; onProject: (item: CalendarItem, signal: AbortSignal) => Promise<void> };
const defaults = (): CalendarGeneration => ({ avatarId: "", language: "zh-CN", durationSeconds: 60, requirement: "", maxCredits: 20, dailyCredits: 100, monthlyCredits: 1000 });
export function CalendarEditor({ accountId, recovery, initial, item, workerAvailable, productionAvailable, tx, onClose, onSaved, onDeleted, onProject }: Props) {
  const factoryTx = useFactoryText();
  const [input, setInput] = useState<CalendarInput>(() => calendarInput(initial));
  const [avatars, setAvatars] = useState<Avatar[]>([]), [avatarError, setAvatarError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(recovery ? tx.interrupted : null), [busy, setBusy] = useState(false), [armed, setArmed] = useState(false);
  const [preview, setPreview] = useState<CalendarPreview | null>(recovery?.preview ?? null), [intent, setIntent] = useState<"save" | "produce">(recovery?.kind === "produce" ? "produce" : "save");
  const [uncertain, setUncertain] = useState(Boolean(recovery));
  const pending = useRef<CalendarMutation | null>(recovery ?? null);
  const key = useRef(recovery?.key ?? crypto.randomUUID()), locked = useRef(false), alive = useRef(true);
  const lifetime = useRef(new AbortController());
  const hasProduction = Boolean(input.generation);
  const canAuthorize = preview?.consentAvailable === true && preview.productionAvailable === true && preview.durationIsHardMaximum === true && !preview.estimateOnly;
  const selectedAvatar = avatars.find((avatar) => avatar.id === input.generation?.avatarId);
  const supportedAvatar = !selectedAvatar || (selectedAvatar.sourceType === "IMAGE" && Boolean(selectedAvatar.imageUrl && selectedAvatar.voiceUrl));
  const changed = JSON.stringify(calendarInput(initial)) !== JSON.stringify(input);
  const mutable = !item || canMoveCalendarItem(item);
  useEffect(() => { alive.current = true; if (lifetime.current.signal.aborted) lifetime.current = new AbortController(); return () => { alive.current = false; lifetime.current.abort(); }; }, []);
  useEffect(() => {
    if (!hasProduction) return;
    let cancelled = false;
    void cloud.listAvatars().then((value) => { if (!cancelled) setAvatars(value); })
      .catch((err) => { if (!cancelled) setAvatarError(calendarError(err, tx)); });
    return () => { cancelled = true; };
    // Read once when production configuration is opened. Do not replace draft inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasProduction]);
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
    await dispatch({ version: 1, kind: item ? "update" : "create", key: key.current, input,
      ...(item ? { entry: { id: item.id, revision: item.revision } } : {}), ...(preview ? { preview } : {}) });
  });
  const quote = (nextIntent: "save" | "produce") => perform(async () => {
    if (!valid || !input.generation) { setError(tx.invalid); return; }
    if (!supportedAvatar) { setError(tx.supportedPreset); return; }
    if (nextIntent === "produce" && (!item || changed)) { setError(tx.saveFirst); return; }
    const result = await calendar.preview(input, item);
    if (alive.current) { setPreview(result); setIntent(nextIntent); }
  });
  const confirm = () => {
    if (pending.current) { void perform(() => dispatch(pending.current!)); return; }
    if (!preview || !canAuthorize) return;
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
    if (!item) return;
    if (!armed) { setArmed(true); return; }
    void perform(async () => { await calendar.remove(item.id, item.revision); if (alive.current) onDeleted(item.id); });
  };
  const footer = <>
    <Button disabled={busy || uncertain} onClick={close}>{tx.cancel}</Button>
    {preview ? <Button variant="primary" data-action="confirm-calendar-production" disabled={busy || (!uncertain && (!canAuthorize || preview.totalCredits > preview.balance || preview.totalCredits > (input.generation?.maxCredits ?? 0) || (intent === "save" && input.autoGenerate && !preview.workerAvailable)))} onClick={confirm}>{busy ? tx.saving : !canAuthorize && !uncertain ? tx.productionBlocked : intent === "save" ? tx.confirmAuto : tx.confirmProduce}</Button>
      : <Button variant="primary" data-action="save-calendar-entry" disabled={busy || !valid || !mutable} onClick={() => { if (pending.current) void save(); else if (input.autoGenerate) void quote("save"); else void save(); }}>{busy ? tx.saving : input.autoGenerate ? tx.preview : tx.save}</Button>}
  </>;
  return <Modal title={item ? tx.edit : tx.create} tx={factoryTx} onClose={close} footer={footer} wide>
    <div data-calendar-editor className="cf-calendar-editor">
      {item ? <div className="cf-calendar-row"><Badge>{tx.statuses[item.status]}</Badge><span>{item.timezone}</span></div> : null}
      <fieldset disabled={busy || uncertain || !mutable}>
        <Field label={tx.entryTitle}><Input maxLength={200} value={input.title} data-field="calendar-title" onChange={(event) => change({ title: event.currentTarget.value })} /></Field>
        <div className="cf-calendar-form-grid"><Field label={tx.targetDate}><Input type="date" value={input.date} onChange={(event) => change({ date: event.currentTarget.value })} /></Field>
          <Field label={tx.targetTime}><Input type="time" value={input.time} onChange={(event) => change({ time: event.currentTarget.value })} /></Field>
          <Field label={tx.timezone}><Input value={input.timezone} onChange={(event) => change({ timezone: event.currentTarget.value })} /></Field>
          <Field label={tx.platform}><Select value={input.platform} onChange={(event) => change({ platform: event.currentTarget.value })}>{["抖音", "小红书", "视频号"].map((name) => <option key={name} value={name}>{name}</option>)}</Select></Field>
        </div>
        <Field label={tx.notes}><Textarea rows={2} maxLength={1000} value={input.notes} onChange={(event) => change({ notes: event.currentTarget.value })} /></Field>
        <Checkbox label={tx.locked} checked={input.locked} onChange={() => change({ locked: !input.locked })} /><p className="cf-calendar-muted">{tx.lockedHint}</p>
        <div className="cf-calendar-row"><strong>{tx.auto}</strong><SettingsToggle label={tx.auto} checked={input.autoGenerate} disabled={!input.autoGenerate && (!workerAvailable || !productionAvailable)} onChange={() => change({ autoGenerate: !input.autoGenerate, generation: input.generation ?? defaults() })} /></div>
        <p className="cf-calendar-muted">{tx.autoHint}</p>{!workerAvailable ? <p role="status">{tx.workerOff}</p> : null}
        {!hasProduction ? <Button data-action="configure-calendar-production" onClick={() => change({ generation: defaults() })}>{tx.configure}</Button> : null}
        {input.generation ? <section aria-label={tx.production} className="cf-calendar-production"><h3>{tx.production}</h3>
          <Field label={tx.avatar}><Select value={input.generation.avatarId} onChange={(event) => generation({ avatarId: event.currentTarget.value })}><option value="">{tx.chooseAvatar}</option>{avatars.map((avatar) => <option key={avatar.id} value={avatar.id} disabled={avatar.sourceType !== "IMAGE" || !avatar.voiceUrl || !avatar.imageUrl}>{avatar.name}{avatar.sourceType === "VIDEO" ? ` — ${tx.unsupportedAvatar}` : ""}</option>)}</Select></Field>
          <p className="cf-calendar-muted">{tx.supportedPreset}</p>
          {avatarError ? <p role="alert">{avatarError}</p> : null}
          <div className="cf-calendar-form-grid"><Field label={tx.language}><Select value={input.generation.language} onChange={(event) => generation({ language: event.currentTarget.value === "yue" ? "yue" : "zh-CN" })}>{["zh-CN", "yue"].map((value, index) => <option key={value} value={value}>{tx.languages[index]}</option>)}</Select></Field>
            <Field label={tx.duration}><Input type="number" min={15} max={180} value={Number.isFinite(input.generation.durationSeconds) ? input.generation.durationSeconds : ""} onChange={(event) => generation({ durationSeconds: event.currentTarget.valueAsNumber })} /></Field>
            <Field label={tx.lead}><Input type="number" min={0} max={168} value={Number.isFinite(input.leadHours) ? input.leadHours : ""} onChange={(event) => change({ leadHours: event.currentTarget.valueAsNumber })} /></Field>
            {(["maxCredits", "dailyCredits", "monthlyCredits"] as const).map((field) => <Field label={tx[field]} key={field}><Input type="number" min={1} step={1} value={Number.isFinite(input.generation![field]) ? input.generation![field] : ""} onChange={(event) => generation({ [field]: event.currentTarget.valueAsNumber })} /></Field>)}
          </div><p className="cf-calendar-muted">{tx.durationHint}</p><p className="cf-calendar-muted">{tx.budgetHint}</p>
          <Field label={tx.requirement}><Textarea rows={2} maxLength={1000} value={input.generation.requirement} onChange={(event) => generation({ requirement: event.currentTarget.value })} /></Field>
        </section> : null}
      </fieldset>
      {preview ? <section className="cf-calendar-quote" data-calendar-preview><h3>{canAuthorize ? tx.previewTitle : tx.estimateTitle}</h3><dl><dt>{canAuthorize ? tx.total : tx.estimatedTotal}</dt><dd>{preview.totalCredits}</dd><dt>{tx.scriptCredits}</dt><dd>{preview.scriptCredits}</dd><dt>{tx.videoCredits}</dt><dd>{preview.videoCredits}</dd><dt>{tx.balance}</dt><dd>{preview.balance}</dd><dt>{tx.expires}</dt><dd>{preview.expiresAt}</dd></dl><p>{canAuthorize ? intent === "save" ? tx.reserveLater : tx.reserveNow : tx.productionUnavailable}</p></section> : <p className="cf-calendar-muted">{tx.savingOnly}</p>}
      {!productionAvailable ? <p role="status">{tx.productionUnavailable}</p> : null}
      {item?.productionAt ? <p>{tx.productionAt}: <time>{item.productionAt}</time></p> : null}
      {item?.reason ? <p role="status">{tx.reason}: {item.reason}</p> : null}
      {item?.videoUrl ? <><video className="cf-calendar-video" src={item.videoUrl} controls preload="metadata" aria-label={tx.video} /><p>{tx.reviewOnly}</p></> : null}
      {error ? <p role="alert">{error}</p> : null}
      {item ? <div className="cf-calendar-row">
        <Button disabled={busy || uncertain} data-action="calendar-open-project" onClick={() => void perform(() => onProject(item, lifetime.current.signal))}>{tx.openProject}</Button>
        {item.generation && !item.videoUrl && mutable ? <Button data-action="produce-calendar-entry" disabled={busy || uncertain || changed || !valid || !supportedAvatar} onClick={() => void quote("produce")}>{productionAvailable ? tx.produce : tx.estimate}</Button> : null}
        <Button disabled={busy || uncertain} data-action="remove-calendar-entry" onClick={remove}>{armed ? tx.removeConfirm : tx.remove}</Button>
        {armed ? <p>{tx.removeHint}</p> : null}
      </div> : null}
    </div>
  </Modal>;
}
