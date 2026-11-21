// 爆款雷达: what to watch (keywords, creators, platforms) and how often, plus a costed manual run.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui";
import { IconClose, IconPlus, IconRefresh, IconSparkles } from "../../components/icons";
import { cloud, type RadarConfig, type RadarRunPlan, type RadarSuggestion } from "./cloud";
import { jobState } from "./contentModel";
import { ErrorNote } from "./FactoryParts";
import { DEFAULT_TIME, parseSchedule, serializeSchedule, type RadarSchedule } from "./radarSchedule";
import { usePolled } from "./shared";
import type { FactoryText } from "./text";

/** Wire values the backend validates (COLLECTION_PLATFORMS_INVALID otherwise); labels come from text.ts. */
export const RADAR_PLATFORMS = ["小红书", "抖音", "视频号"] as const;
const SCHEDULE_MODES: RadarSchedule["mode"][] = ["manual", "daily", "weekly"];
const RUN_POLL_MS = 3000;

interface RadarForm {
  keywords: string[];
  creators: string[];
  platforms: string[];
  schedule: RadarSchedule;
}

const EMPTY_FORM: RadarForm = { keywords: [], creators: [], platforms: [...RADAR_PLATFORMS], schedule: { mode: "manual" } };

function toForm(config: RadarConfig): RadarForm {
  return {
    keywords: config.keywords ?? [],
    creators: (config.creators ?? []).map((item) => item.name).filter(Boolean),
    platforms: config.platforms ?? [],
    schedule: parseSchedule(config.schedule),
  };
}

function toConfig(form: RadarForm, previous: RadarConfig | null): RadarConfig {
  const known = new Map((previous?.creators ?? []).map((item) => [item.name, item]));
  return {
    keywords: form.keywords,
    creators: form.creators.map((name) => known.get(name) ?? { name }),
    platforms: form.platforms,
    schedule: serializeSchedule(form.schedule),
  };
}

const addUnique = (list: string[], value: string) => {
  const item = value.trim();
  return item && !list.includes(item) ? [...list, item] : list;
};

function ChipEditor({ label, values, suggestions, tx, onChange }: {
  label: string;
  values: string[];
  suggestions: string[];
  tx: FactoryText;
  onChange: (values: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter" && event.key !== ",") return;
    if (event.nativeEvent.isComposing) return;
    event.preventDefault();
    onChange(addUnique(values, draft));
    setDraft("");
  };
  const fresh = suggestions.filter((item) => !values.includes(item));
  return (
    <div className="cf-field">
      <span className="cf-label">{label}</span>
      <div className="cf-chips">
        {values.map((value) => (
          <span key={value} className="cf-chip-edit">
            {value}
            <button type="button" aria-label={`${tx.delete} ${value}`} onClick={() => onChange(values.filter((item) => item !== value))}>
              <IconClose size={11} aria-hidden />
            </button>
          </span>
        ))}
        <input
          className="cf-chip-input"
          aria-label={label}
          placeholder={tx.radarAddPh}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={onKey}
          onBlur={() => {
            if (draft.trim()) onChange(addUnique(values, draft));
            setDraft("");
          }}
        />
      </div>
      {fresh.length ? (
        <div className="cf-chips cf-suggested" aria-label={tx.radarSuggested}>
          {fresh.map((item) => (
            <button key={item} type="button" className="cf-chip-add" onClick={() => onChange(addUnique(values, item))}>
              <IconPlus size={11} aria-hidden /> {item}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function RadarPanel({ tx, onRan }: { tx: FactoryText; onRan: () => void }) {
  const radar = usePolled(() => cloud.radar(), 0, "radar");
  const [form, setForm] = useState<RadarForm | null>(null);
  const [intro, setIntro] = useState("");
  const [suggestion, setSuggestion] = useState<RadarSuggestion>({ keywords: [], creators: [] });
  const [busy, setBusy] = useState<"suggest" | "save" | "plan" | "run" | null>(null);
  const [plan, setPlan] = useState<RadarRunPlan | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  // The form starts from the saved config once; a load error still leaves an editable empty form.
  useEffect(() => {
    if (form) return;
    if (radar.data) setForm(toForm(radar.data.config));
    else if (radar.error) setForm(EMPTY_FORM);
  }, [form, radar.data, radar.error]);
  const unavailable = radar.data?.serviceAvailable === false;
  const saved = radar.data?.config ?? null;
  const current = form ?? EMPTY_FORM;
  const update = (patch: Partial<RadarForm>) => {
    setForm({ ...current, ...patch });
    setPlan(null);
    setNote(null);
  };
  const act = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    setNote(null);
    try { await fn(); } catch (err) { if (alive.current) setError(err); } finally { if (alive.current) setBusy(null); }
  };
  const save = () => act("save", async () => {
    radar.setData(await cloud.saveRadar(toConfig(current, saved)));
    setNote(tx.saved);
  });
  const planRun = () => act("plan", async () => {
    radar.setData(await cloud.saveRadar(toConfig(current, saved)));
    setPlan(await cloud.planRadarRun());
  });
  // Confirmed run: follow the collection job until it finishes, then show the results.
  const run = () => act("run", async () => {
    const started = await cloud.runRadar();
    setPlan(null);
    setProgress({ done: 0, total: started.requestCount });
    try {
      while (started.jobId) {
        await new Promise((resolve) => setTimeout(resolve, RUN_POLL_MS));
        if (!alive.current) return;
        const job = await cloud.radarJob(started.jobId);
        const state = jobState(job.status);
        setProgress({ done: job.completedRequests ?? 0, total: job.requestCount ?? started.requestCount });
        if (state === "done") break;
        if (state === "failed") throw new Error(job.error || tx.radarFailed);
      }
    } finally {
      if (alive.current) setProgress(null);
    }
    if (alive.current) onRan();
  });
  const suggest = () => act("suggest", async () => {
    setSuggestion(await cloud.suggestRadar(intro.trim()));
  });
  const schedule = current.schedule;
  const time = schedule.mode === "manual" ? DEFAULT_TIME : schedule.time;
  return (
    <section className="cf-form-panel cf-radar" aria-label={tx.tabRadar}>
      <div className="cf-form-body">
        <label className="cf-field">
          <span className="cf-label">{tx.radarIntro}</span>
          <textarea
            className="autoedit-input cf-textarea"
            rows={3}
            placeholder={tx.radarIntroPh}
            value={intro}
            onChange={(event) => setIntro(event.currentTarget.value)}
          />
        </label>
        <div>
          <Button disabled={!intro.trim() || busy !== null || unavailable} onClick={() => void suggest()}>
            <IconSparkles size={14} aria-hidden /> {busy === "suggest" ? tx.radarSuggesting : tx.radarSuggest}
          </Button>
        </div>
        <ChipEditor label={tx.radarKeywords} values={current.keywords} suggestions={suggestion.keywords} tx={tx} onChange={(keywords) => update({ keywords })} />
        <ChipEditor label={tx.radarCreators} values={current.creators} suggestions={suggestion.creators} tx={tx} onChange={(creators) => update({ creators })} />
        <div className="cf-field">
          <span className="cf-label">{tx.radarPlatforms}</span>
          <div className="cf-toggles" role="group" aria-label={tx.radarPlatforms}>
            {RADAR_PLATFORMS.map((platform) => {
              const on = current.platforms.includes(platform);
              return (
                <button
                  key={platform}
                  type="button"
                  aria-pressed={on}
                  className={on ? "selected" : ""}
                  onClick={() => update({ platforms: on ? current.platforms.filter((item) => item !== platform) : [...current.platforms, platform] })}
                >
                  {tx.platforms[platform]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="cf-field">
          <span className="cf-label">{tx.radarSchedule}</span>
          <div className="cf-schedule">
            <select
              className="autoedit-input cf-select"
              aria-label={tx.radarSchedule}
              value={schedule.mode}
              onChange={(event) => {
                const mode = event.currentTarget.value as RadarSchedule["mode"];
                update({ schedule: mode === "manual" ? { mode } : mode === "daily" ? { mode, time } : { mode, weekday: 0, time } });
              }}
            >
              {SCHEDULE_MODES.map((mode) => (
                <option key={mode} value={mode}>{tx.scheduleModes[mode]}</option>
              ))}
            </select>
            {schedule.mode === "weekly" ? (
              <select
                className="autoedit-input cf-select"
                aria-label={tx.scheduleModes.weekly}
                value={schedule.weekday}
                onChange={(event) => update({ schedule: { ...schedule, weekday: Number(event.currentTarget.value) } })}
              >
                {tx.weekdays.map((day, index) => (
                  <option key={day} value={index}>{day}</option>
                ))}
              </select>
            ) : null}
            {schedule.mode !== "manual" ? (
              <input
                type="time"
                className="autoedit-input cf-time"
                aria-label={tx.radarSchedule}
                value={schedule.time}
                onChange={(event) => update({ schedule: { ...schedule, time: event.currentTarget.value || DEFAULT_TIME } })}
              />
            ) : null}
          </div>
        </div>
      </div>
      <div className="cf-form-foot">
        <ErrorNote error={radar.error && !radar.data ? radar.error : error} tx={tx} />
        {unavailable ? <span className="dest-row-meta" role="status">{tx.radarUnavailable}</span> : null}
        {note ? <span className="dest-row-meta" aria-live="polite">{note}</span> : null}
        {progress ? <span className="cf-plan" aria-live="polite">{tx.radarRunning(progress.done, progress.total)}</span> : null}
        {plan ? (
          <span className="cf-plan" aria-live="polite">{tx.radarPlan(plan.requestCount, plan.credits)}</span>
        ) : null}
        <div className="cf-foot-actions">
          <Button disabled={busy !== null} onClick={() => void save()}>{tx.save}</Button>
          {plan ? (
            <>
              <Button disabled={busy !== null} onClick={() => setPlan(null)}>{tx.cancel}</Button>
              <Button variant="primary" disabled={busy !== null} onClick={() => void run()}>
                <IconRefresh size={14} aria-hidden /> {tx.radarConfirmRun}
              </Button>
            </>
          ) : (
            <Button
              variant="primary"
              disabled={busy !== null || unavailable || current.keywords.length + current.creators.length === 0}
              onClick={() => void planRun()}
            >
              <IconRefresh size={14} aria-hidden /> {busy === "plan" ? tx.radarPlanning : tx.radarRunNow}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
