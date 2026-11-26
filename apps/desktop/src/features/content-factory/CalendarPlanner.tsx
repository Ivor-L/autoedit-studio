import { useState } from "react";
import { Button, Checkbox, Field, Input, Textarea } from "../../components/ui";
import type { CalendarItem, CalendarPlanInput } from "./calendar";
import { dateLabel, localTimezone, parseDate, validTimezone } from "./calendarModel";
import type { CalendarText } from "./calendarText";
import { Modal } from "./FactoryParts";
import { useFactoryText } from "./text";
import { useCalendarPlan } from "./useCalendarPlan";

type Props = { accountId: string; directionReady: boolean; startDate: string; tx: CalendarText; locale: string; onClose: () => void; onApplied: (items: CalendarItem[]) => void };
export function CalendarPlanner({ accountId, directionReady, startDate, tx, locale, onClose, onApplied }: Props) {
  const factoryTx = useFactoryText();
  const [input, setInput] = useState<CalendarPlanInput>({ startDate, days: 14, perWeek: 3, weekdays: [0, 1, 2, 3, 4], time: "18:00", timezone: localTimezone(), instruction: "" });
  const flow = useCalendarPlan(accountId, tx, onApplied);
  const quote = flow.state.pending?.quote;
  const draft = flow.job?.status === "completed" ? flow.job.result : undefined;
  const valid = Boolean(parseDate(input.startDate)) && [input.days, input.perWeek].every(Number.isInteger)
    && input.days >= 7 && input.days <= 31 && input.perWeek >= 1 && input.perWeek <= 7
    && input.weekdays.length >= input.perWeek && validTimezone(input.timezone) && /^([01]\d|2[0-3]):[0-5]\d$/.test(input.time);
  const frozen = flow.busy || Boolean(flow.state.pending || flow.state.jobId);
  const change = (patch: Partial<CalendarPlanInput>) => setInput((old) => ({ ...old, ...patch }));
  return <Modal title={tx.plan} tx={factoryTx} onClose={() => { if (!flow.busy) onClose(); }} wide footer={<>
    <Button disabled={flow.busy} onClick={onClose}>{tx.close}</Button>
    {!flow.state.jobId && !quote ? <Button variant="primary" data-action="quote-calendar-plan" disabled={!directionReady || !valid || flow.busy} onClick={() => void flow.quote(input)}>{tx.quotePlan}</Button> : null}
    {quote ? <><Button disabled={flow.busy || flow.state.pending?.attempted} onClick={flow.clear}>{tx.cancel}</Button><Button variant="primary" data-action="confirm-calendar-plan-cost" disabled={flow.busy || quote.balance < quote.totalCredits} onClick={() => void flow.confirm()}>{tx.confirmPlanCost}</Button></> : null}
    {draft ? <Button variant="primary" data-action="apply-calendar-plan" disabled={flow.busy || !draft.items.length} onClick={() => void flow.apply()}>{tx.apply}</Button> : null}
  </>}>
    <div data-calendar-planner className="cf-calendar-editor">
      <p>{tx.planHint}</p>{!directionReady ? <p role="status">{tx.noDirection}</p> : null}
      {!draft ? <fieldset disabled={frozen}>
        <div className="cf-calendar-form-grid">
          <Field label={tx.start}><Input type="date" value={input.startDate} onChange={(event) => change({ startDate: event.currentTarget.value })} /></Field>
          <Field label={tx.days}><Input type="number" min={7} max={31} value={Number.isFinite(input.days) ? input.days : ""} onChange={(event) => change({ days: event.currentTarget.valueAsNumber })} /></Field>
          <Field label={tx.perWeek}><Input type="number" min={1} max={7} value={Number.isFinite(input.perWeek) ? input.perWeek : ""} onChange={(event) => change({ perWeek: event.currentTarget.valueAsNumber })} /></Field>
          <Field label={tx.targetTime}><Input type="time" value={input.time} onChange={(event) => change({ time: event.currentTarget.value })} /></Field>
          <Field label={tx.timezone}><Input value={input.timezone} onChange={(event) => change({ timezone: event.currentTarget.value })} /></Field>
        </div>
        <div className="cf-calendar-row" role="group" aria-label={tx.weekdays}>{tx.weekdaysShort.map((label, day) => <Checkbox key={day} label={label} checked={input.weekdays.includes(day)} onChange={() => change({ weekdays: input.weekdays.includes(day) ? input.weekdays.filter((value) => value !== day) : [...input.weekdays, day].sort() })} />)}</div>
        <Field label={tx.instruction}><Textarea rows={3} maxLength={1000} value={input.instruction} onChange={(event) => change({ instruction: event.currentTarget.value })} /></Field>
      </fieldset> : null}
      {quote ? <section className="cf-calendar-quote"><h3>{tx.confirmPlanCost}</h3><dl><dt>{tx.total}</dt><dd>{quote.totalCredits}</dd><dt>{tx.balance}</dt><dd>{quote.balance}</dd><dt>{tx.expires}</dt><dd>{quote.expiresAt}</dd></dl></section> : null}
      {flow.observing ? <p role="status">{tx.planRunning}</p> : flow.state.jobId && !draft ? <Button onClick={flow.resume}>{tx.resume}</Button> : null}
      {draft ? <section data-calendar-draft><h3>{tx.draft}</h3><p>{tx.lockedHint}</p>
        {!draft.items.length ? <p>{tx.noDraft}</p> : <ol className="cf-calendar-proposals">{draft.items.map((item, index) => <li key={index}><time>{dateLabel(item.date, locale)} · {item.time}</time><strong>{item.title}</strong><span>{item.platform}</span>{item.notes ? <p>{item.notes}</p> : null}</li>)}</ol>}
        {draft.warnings.map((warning, index) => <p key={index} role="status">{warning}</p>)}
      </section> : null}
      {flow.error ? <p role="alert">{flow.error}</p> : null}
      {flow.state.jobId && !flow.observing ? <Button disabled={flow.busy} data-action="discard-calendar-plan" onClick={flow.clear}>{tx.discard}</Button> : null}
    </div>
  </Modal>;
}
