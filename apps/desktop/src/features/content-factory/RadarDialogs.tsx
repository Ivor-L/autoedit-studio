// Bounded radar editors. Creator identity is resolved from a homepage, never typed by hand.
import { useEffect, useRef, useState } from "react";
import { Button, CheckboxGroup, Field, Input, SegmentedControl, Select, Textarea } from "../../components/ui";
import { IconCheck } from "../../components/icons";
import { api } from "../../lib/api";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { cloud, CloudError, type RadarConfig, type RadarSuggestion } from "./cloud";
import { creatorProfileUrl, lookupRadarCreator } from "./creatorLookup";
import { ErrorNote, Modal } from "./FactoryParts";
import { appendCreator, RADAR_PLATFORMS, splitKeywords } from "./radarModel";
import { DEFAULT_TIME, parseSchedule, serializeSchedule, type RadarSchedule } from "./radarSchedule";
import type { FactoryText } from "./text";

type Save = (config: RadarConfig) => Promise<boolean>;
type AddKind = "keyword" | "creator";

export function RadarAddDialog({ tx, config, onSave, onClose, unavailable, saveError }: {
  tx: FactoryText; config: RadarConfig; onSave: Save; onClose: () => void; unavailable: boolean; saveError: unknown;
}) {
  const [kind, setKind] = useState<AddKind>("keyword");
  const [keywords, setKeywords] = useState("");
  const [profile, setProfile] = useState("");
  const [intro, setIntro] = useState("");
  const [suggestions, setSuggestions] = useState<RadarSuggestion>({ keywords: [], creators: [] });
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<"resolve" | "save" | null>(null);
  const [error, setError] = useState<unknown>(null);
  const locked = useRef(false), alive = useRef(true), accountEpoch = useRef(0);
  const currentConfig = useRef(config); currentConfig.current = config;
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    alive.current = true;
    const changed = () => { accountEpoch.current += 1; close.current(); };
    window.addEventListener(ACCOUNT_EVENT, changed);
    return () => { alive.current = false; window.removeEventListener(ACCOUNT_EVENT, changed); };
  }, []);
  const picked = splitKeywords(keywords), url = creatorProfileUrl(profile);
  const nextKeywords = [...new Set([...config.keywords, ...picked])];
  const canSave = kind === "keyword"
    ? picked.some((word) => !config.keywords.includes(word)) && nextKeywords.length <= 20
    : Boolean(url) && config.creators.length < 30;
  const save = async () => {
    if (locked.current || !canSave) return;
    locked.current = true; setBusy(true); setError(null);
    const epoch = accountEpoch.current;
    try {
      let next: RadarConfig;
      if (kind === "keyword") {
        setStage("save"); next = { ...config, keywords: nextKeywords };
      } else {
        if (!url) return;
        setStage("resolve");
        const account = await api.nexcutAccountStatus();
        if (!alive.current || epoch !== accountEpoch.current) return;
        const owner = account.loggedIn ? account.user?.id : null;
        if (!owner) throw new CloudError("login", tx.loginHint, 401);
        const creator = await lookupRadarCreator(owner, url);
        if (!alive.current || epoch !== accountEpoch.current) return;
        const latestAccount = await api.nexcutAccountStatus();
        if (!alive.current || epoch !== accountEpoch.current || !latestAccount.loggedIn || latestAccount.user?.id !== owner) return;
        next = appendCreator(currentConfig.current, creator);
        if (!next.platforms.includes(creator.platform || "")) next = { ...next, platforms: [...next.platforms, creator.platform!] };
        setStage("save");
      }
      if (alive.current && epoch === accountEpoch.current && await onSave(next)) onClose();
    } catch (err) {
      if (alive.current && epoch === accountEpoch.current) {
        setError(err instanceof CloudError && err.code === "CREATOR_LOOKUP_RUNNING" ? tx.radarCreatorPending
          : err instanceof CloudError && err.code === "CREATOR_LOOKUP_INVALID" ? tx.radarCreatorInvalid : err);
      }
    } finally { locked.current = false; if (alive.current) { setBusy(false); setStage(null); } }
  };
  const suggest = async () => {
    if (locked.current || intro.trim().length < 20) return;
    locked.current = true; setBusy(true); setError(null);
    const epoch = accountEpoch.current;
    try { const value = await cloud.suggestRadar(intro.trim()); if (alive.current && epoch === accountEpoch.current) setSuggestions(value); }
    catch (err) { if (alive.current) setError(err); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return <Modal title={tx.radarAdd} tx={tx} onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button disabled={busy} onClick={onClose}>{tx.cancel}</Button>
    <Button variant="primary" disabled={busy || !canSave} data-action="save-radar-add" onClick={() => void save()}>{stage === "resolve" ? tx.radarCreatorResolving : stage === "save" ? tx.radarCreatorSaving : tx.save}</Button>
  </>}>
    <SegmentedControl className="cf-radar-add-kind settings-segment-contrast" value={kind} onChange={setKind} label={tx.radarAdd} disabled={busy} options={[
      { value: "keyword", label: tx.radarKeywords }, { value: "creator", label: tx.radarCreators },
    ]} />
    {kind === "keyword" ? <>
      <Field label={tx.radarKeywords}>
        <Textarea aria-label={tx.radarKeywords} rows={4} autoFocus value={keywords} disabled={busy}
          placeholder={tx.radarKeywordsPh} onChange={(event) => setKeywords(event.currentTarget.value)} />
      </Field>
      <details className="cf-radar-assist"><summary>{tx.radarSuggest}</summary>
      <Field label={tx.radarIntro}>
        <Textarea aria-label={tx.radarIntro} rows={3} maxLength={2000} value={intro} disabled={busy}
          placeholder={tx.radarIntroPh} onChange={(event) => setIntro(event.currentTarget.value)} />
      </Field>
      <p className="dest-row-meta">{tx.radarSuggestHint}</p>
      <Button disabled={busy || unavailable || intro.trim().length < 20} onClick={() => void suggest()}>
        {busy ? tx.radarSuggesting : tx.radarSuggest}
      </Button>
      {suggestions.keywords.length ? <>
        <p className="dest-row-meta" role="status">{tx.radarSelectKeywords}</p>
        <Button size="sm" disabled={busy || nextKeywords.length >= 20} data-action="select-radar-keywords"
          onClick={() => setKeywords([...picked, ...suggestions.keywords.filter(word => !config.keywords.includes(word) && !picked.includes(word)).slice(0, Math.max(0, 20 - nextKeywords.length))].join("\n"))}>{tx.radarSelectAll}</Button>
        <div className="cf-radar-suggestions" aria-label={tx.radarSuggested}>
          {suggestions.keywords.map((word) => <Button key={word} aria-pressed={picked.includes(word) || config.keywords.includes(word)}
            disabled={busy || config.keywords.includes(word) || (!picked.includes(word) && nextKeywords.length >= 20)}
            onClick={() => setKeywords((picked.includes(word) ? picked.filter(item => item !== word) : [...picked, word]).join("\n"))}>{word}</Button>)}
        </div>
      </> : null}
      {suggestions.creators.length ? <div data-radar-creator-suggestions>
        <p className="dest-row-meta">{tx.radarCreatorSuggestions}</p>
        {suggestions.creators.map(creator => <p className="dest-row-meta" key={creator.name}>
          <strong>{creator.name}</strong>{creator.platform ? ` · ${tx.platforms[creator.platform] ?? creator.platform}` : ""}
          {creator.reason ? ` · ${creator.reason}` : ""}
        </p>)}
      </div> : null}
      </details>
    </> : <div data-creator-homepage-only>
      <Field label={tx.radarCreatorLink}>
        <Input aria-label={tx.radarCreatorLink} data-creator-homepage maxLength={2000} value={profile} autoFocus disabled={busy}
          placeholder={tx.radarCreatorLinkPh} onChange={(event) => { setProfile(event.currentTarget.value); setError(null); }} />
      </Field>
      <p className="dest-row-meta">{tx.radarCreatorAuto}</p>
      {profile.trim() && !url ? <p className="cf-error" role="alert">{tx.radarCreatorLinkInvalid}</p> : null}
    </div>}
    {kind === "keyword" && !canSave && picked.length ? <p className="dest-row-meta" role="status">{nextKeywords.length > 20 ? tx.radarKeywordLimit : tx.radarKeywordsExisting}</p> : null}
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
    <CheckboxGroup className="cf-radar-platforms settings-segment-contrast" label={tx.radarPlatforms} values={platforms} onChange={setPlatforms} disabled={busy}
      options={RADAR_PLATFORMS.map((value) => ({ value, label: <span className="cf-radar-platform-label"><IconCheck size={15} className="cf-radar-platform-check" aria-hidden />{tx.platforms[value]}</span> }))} />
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
