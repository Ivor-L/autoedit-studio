// Bounded radar editors. Changes stay local until the save action succeeds.
import { useEffect, useRef, useState } from "react";
import { Button, CheckboxGroup, Field, Input, SegmentedControl, Select, Textarea } from "../../components/ui";
import { cloud, type RadarConfig } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
import { appendCreator, RADAR_PLATFORMS, splitKeywords, type RadarPlatform } from "./radarModel";
import { DEFAULT_TIME, parseSchedule, serializeSchedule, type RadarSchedule } from "./radarSchedule";
import type { FactoryText } from "./text";

type Save = (config: RadarConfig) => Promise<boolean>;
type AddKind = "keyword" | "creator";

export function RadarAddDialog({ tx, config, onSave, onClose, unavailable, saveError }: {
  tx: FactoryText; config: RadarConfig; onSave: Save; onClose: () => void; unavailable: boolean; saveError: unknown;
}) {
  const [kind, setKind] = useState<AddKind>("keyword");
  const [keywords, setKeywords] = useState("");
  const [name, setName] = useState("");
  const [accountRef, setAccountRef] = useState("");
  const [platform, setPlatform] = useState<RadarPlatform>(RADAR_PLATFORMS[0]);
  const [intro, setIntro] = useState("");
  const [suggestions, setSuggestions] = useState<{ keywords: string[]; creators: string[] }>({ keywords: [], creators: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const picked = splitKeywords(keywords);
  const nextKeywords = [...new Set([...config.keywords, ...picked])];
  const canSave = kind === "keyword"
    ? picked.some((word) => !config.keywords.includes(word)) && nextKeywords.length <= 20
    : Boolean(name.trim() && accountRef.trim()) && config.creators.length < 30;
  const save = async () => {
    if (locked.current || !canSave) return;
    locked.current = true; setBusy(true);
    const next = kind === "keyword" ? { ...config, keywords: nextKeywords } : appendCreator(config, {
      id: crypto.randomUUID(), name: name.trim(), platform, accountRef: accountRef.trim(), enabled: true,
    });
    const withPlatform = kind === "creator" && !next.platforms.includes(platform)
      ? { ...next, platforms: [...next.platforms, platform] } : next;
    try { if (await onSave(withPlatform)) onClose(); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const suggest = async () => {
    if (locked.current || intro.trim().length < 20) return;
    locked.current = true; setBusy(true); setError(null);
    try { const value = await cloud.suggestRadar(intro.trim()); if (alive.current) setSuggestions(value); }
    catch (err) { if (alive.current) setError(err); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return <Modal title={tx.radarAdd} tx={tx} onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button disabled={busy} onClick={onClose}>{tx.cancel}</Button>
    <Button variant="primary" disabled={busy || !canSave} data-action="save-radar-add" onClick={() => void save()}>{tx.save}</Button>
  </>}>
    <SegmentedControl value={kind} onChange={setKind} label={tx.radarAdd} disabled={busy} options={[
      { value: "keyword", label: tx.radarKeywords }, { value: "creator", label: tx.radarCreators },
    ]} />
    {kind === "keyword" ? <>
      <Field label={tx.radarKeywords}>
        <Textarea aria-label={tx.radarKeywords} rows={4} autoFocus value={keywords} disabled={busy}
          placeholder={tx.radarKeywordsPh} onChange={(event) => setKeywords(event.currentTarget.value)} />
      </Field>
      <Field label={tx.radarIntro}>
        <Textarea aria-label={tx.radarIntro} rows={3} maxLength={2000} value={intro} disabled={busy}
          placeholder={tx.radarIntroPh} onChange={(event) => setIntro(event.currentTarget.value)} />
      </Field>
      <p className="dest-row-meta">{tx.radarSuggestHint}</p>
      <Button disabled={busy || unavailable || intro.trim().length < 20} onClick={() => void suggest()}>
        {busy ? tx.radarSuggesting : tx.radarSuggest}
      </Button>
      {suggestions.keywords.length ? <div className="cf-radar-suggestions" aria-label={tx.radarSuggested}>
        {suggestions.keywords.map((word) => <Button key={word} disabled={busy || picked.includes(word) || config.keywords.includes(word)}
          onClick={() => setKeywords([...picked, word].join("\n"))}>{word}</Button>)}
      </div> : null}
      {suggestions.creators.map((creator) => <Button key={creator} disabled={busy} onClick={() => { setName(creator); setKind("creator"); }}>{creator}</Button>)}
    </> : <>
      <Field label={tx.radarCreatorName}><Input aria-label={tx.radarCreatorName} maxLength={100} value={name} autoFocus disabled={busy}
        onChange={(event) => setName(event.currentTarget.value)} /></Field>
      <Field label={tx.radarPlatforms}><Select aria-label={tx.radarPlatforms} value={platform} disabled={busy}
        onChange={(event) => setPlatform(event.currentTarget.value as RadarPlatform)}>
        {RADAR_PLATFORMS.map((value) => <option key={value} value={value}>{tx.platforms[value]}</option>)}
      </Select></Field>
      <Field label={tx.radarCreatorLink}><Input aria-label={tx.radarCreatorLink} maxLength={500} value={accountRef} disabled={busy}
        placeholder={tx.radarCreatorLinkPh} onChange={(event) => setAccountRef(event.currentTarget.value)} /></Field>
    </>}
    <ErrorNote error={error || saveError} tx={tx} />
  </Modal>;
}

export function RadarSettingsDialog({ tx, config, onSave, onClose, saveError }: {
  tx: FactoryText; config: RadarConfig; onSave: Save; onClose: () => void; saveError: unknown;
}) {
  const [platforms, setPlatforms] = useState(config.platforms);
  const [schedule, setSchedule] = useState<RadarSchedule>(() => parseSchedule(config.schedule));
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const time = schedule.mode === "manual" ? DEFAULT_TIME : schedule.time;
  const save = async () => {
    if (locked.current || !platforms.length) return;
    locked.current = true; setBusy(true);
    try { if (await onSave({ ...config, platforms, schedule: serializeSchedule(schedule) })) onClose(); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return <Modal title={tx.radarSettings} tx={tx} onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button disabled={busy} onClick={onClose}>{tx.cancel}</Button>
    <Button variant="primary" data-action="save-radar-settings" disabled={busy || !platforms.length} onClick={() => void save()}>{tx.save}</Button>
  </>}>
    <ErrorNote error={saveError} tx={tx} />
    <CheckboxGroup label={tx.radarPlatforms} values={platforms} onChange={setPlatforms} disabled={busy}
      options={RADAR_PLATFORMS.map((value) => ({ value, label: tx.platforms[value] }))} />
    <Field label={tx.radarSchedule}><Select aria-label={tx.radarSchedule} value={schedule.mode} disabled={busy}
      onChange={(event) => {
        const mode = event.currentTarget.value as RadarSchedule["mode"];
        setSchedule(mode === "manual" ? { mode } : mode === "daily" ? { mode, time } : { mode, weekday: 0, time });
      }}>
      {(["manual", "daily", "weekly"] as const).map((mode) => <option key={mode} value={mode}>{tx.scheduleModes[mode]}</option>)}
    </Select></Field>
    {schedule.mode === "weekly" ? <Field label={tx.scheduleModes.weekly}><Select aria-label={tx.scheduleModes.weekly} value={schedule.weekday} disabled={busy}
      onChange={(event) => setSchedule({ ...schedule, weekday: Number(event.currentTarget.value) })}>
      {tx.weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
    </Select></Field> : null}
    {schedule.mode !== "manual" ? <Field label={tx.radarTime}><Input type="time" aria-label={tx.radarTime} value={schedule.time} disabled={busy}
      onChange={(event) => setSchedule({ ...schedule, time: event.currentTarget.value || DEFAULT_TIME })} /></Field> : null}
  </Modal>;
}
