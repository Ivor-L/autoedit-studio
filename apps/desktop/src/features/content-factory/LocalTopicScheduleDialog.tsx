import { useState } from "react";
import { Button, Field, Input, Select, SettingsToggle } from "../../components/ui";
import { Modal } from "./FactoryParts";
import { nextSlot, readLocalTopicSchedule, saveLocalTopicSchedule, type LocalTopicSchedule } from "./localTopicSchedule";
import { useLocalTopicsText } from "./localTopicsText";
import { profileScope } from "./profileScope";
import { useFactoryText } from "./text";

interface LocalTopicScheduleDialogProps { accountId: string; onClose: () => void }

/** Local auto topics: runs only while NexCut is open, on this machine's agent. */
export function LocalTopicScheduleDialog({ accountId, onClose }: LocalTopicScheduleDialogProps) {
  const lt = useLocalTopicsText(), factoryTx = useFactoryText();
  const profileId = profileScope().profileId;
  const [value, setValue] = useState<LocalTopicSchedule>(() => readLocalTopicSchedule(accountId, profileId));
  const patch = (next: Partial<LocalTopicSchedule>) => setValue(old => ({ ...old, ...next }));
  const save = () => { saveLocalTopicSchedule(accountId, profileId, value); onClose(); };
  const next = value.enabled ? nextSlot(value) : null;
  return <Modal title={lt.auto} tx={factoryTx} onClose={onClose}
    footer={<><Button onClick={onClose}>{lt.close}</Button><Button variant="primary" data-action="save-local-topic-schedule" onClick={save}>{lt.save}</Button></>}>
    <div data-local-topic-schedule className="cf-topic-reangle">
      <p className="cf-discovery-muted">{lt.autoHint}</p>
      <div className="cf-discovery-row" data-schedule-enabled><span>{lt.autoEnabled}</span><SettingsToggle label={lt.autoEnabled} checked={value.enabled} onChange={() => patch({ enabled: !value.enabled })} /></div>
      <Field label={lt.auto}><Select aria-label={lt.auto} value={value.frequency} disabled={!value.enabled}
        onChange={event => patch({ frequency: event.currentTarget.value === "weekly" ? "weekly" : "daily" })}>
        <option value="daily">{lt.daily}</option><option value="weekly">{lt.weekly}</option>
      </Select></Field>
      {value.frequency === "weekly" ? <Field label={lt.weekday}><Select aria-label={lt.weekday} value={value.weekday} disabled={!value.enabled}
        onChange={event => patch({ weekday: Number(event.currentTarget.value) })}>
        {lt.weekdays.map((name, index) => <option key={index} value={index}>{name}</option>)}
      </Select></Field> : null}
      <Field label={lt.time}><Input type="time" aria-label={lt.time} value={value.time} disabled={!value.enabled}
        onChange={event => { const time = event.currentTarget.value; if (/^\d{2}:\d{2}$/.test(time)) patch({ time }); }} /></Field>
      <Field label={lt.count}><Select aria-label={lt.count} value={value.count} disabled={!value.enabled}
        onChange={event => patch({ count: Number(event.currentTarget.value) })}>
        {[1, 2, 3, 4, 5, 6, 7, 8].map(count => <option key={count} value={count}>{count}</option>)}
      </Select></Field>
      <p className="cf-discovery-muted">{lt.autoNext}：{next ? next.toLocaleString() : lt.autoOff}
        {value.lastRunAt ? ` · ${lt.autoLast}：${new Date(value.lastRunAt).toLocaleString()}` : ""}</p>
      {value.lastError ? <p role="alert">{value.lastError}</p> : null}
    </div>
  </Modal>;
}
