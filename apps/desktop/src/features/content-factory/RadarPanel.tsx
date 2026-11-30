// Management-first radar: inspect watched sources, edit in dialogs, confirm paid runs.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconPerson, IconPlus, IconRefresh, IconSettings } from "../../components/icons";
import { FactorySkeleton } from "./FactorySkeleton";
import { useTranslation } from "react-i18next";
import { formatMetric, metricValue } from "./sourceMetrics";
import { cloud, type Inspiration, type RadarConfig, type RadarRunPlan } from "./cloud";
import { jobState } from "./contentModel";
import { ConfirmDelete, ErrorNote, Modal } from "./FactoryParts";
import { RadarAddDialog, RadarSettingsDialog } from "./RadarDialogs";
import { creatorTarget, radarConfig, radarTargetIdeas, type RadarTarget } from "./radarModel";
import { usePolled } from "./shared";
import type { FactoryText } from "./text";

export { RADAR_PLATFORMS } from "./radarModel";
const RUN_POLL_MS = 3000;

export function RadarPanel({ tx, items = [], onRan, onShow }: {
  tx: FactoryText;
  items?: Inspiration[];
  onRan: () => void;
  onShow?: (target: RadarTarget) => void;
}) {
  const { i18n } = useTranslation();
  const radar = usePolled(() => cloud.radar(), 0, "radar");
  const [editor, setEditor] = useState<"add" | "settings" | null>(null);
  const [busy, setBusy] = useState<"save" | "plan" | "run" | null>(null);
  const [plan, setPlan] = useState<RadarRunPlan | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const alive = useRef(true);
  const locked = useRef(false);
  const wait = useRef<{ timer: ReturnType<typeof setTimeout>; resolve: () => void } | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (wait.current) { clearTimeout(wait.current.timer); wait.current.resolve(); wait.current = null; }
    };
  }, []);
  const config = radar.data ? radarConfig(radar.data.config) : null;
  const unavailable = radar.data?.serviceAvailable === false;
  const act = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>): Promise<boolean> => {
    if (locked.current) return false;
    locked.current = true; setBusy(kind); setError(null); setNote(null);
    try { await fn(); return alive.current; }
    catch (err) { if (alive.current) setError(err); return false; }
    finally { locked.current = false; if (alive.current) setBusy(null); }
  };
  const save = (next: RadarConfig) => act("save", async () => {
    const saved = await cloud.saveRadar(radarConfig(next));
    if (!alive.current) return;
    radar.setData(saved); setPlan(null); setNote(tx.saved);
  });
  const planRun = () => act("plan", async () => {
    const quote = await cloud.planRadarRun();
    if (alive.current) setPlan(quote);
  });
  const run = () => act("run", async () => {
    const started = await cloud.runRadar();
    if (!alive.current) return;
    setPlan(null); setProgress({ done: 0, total: started.requestCount });
    try {
      while (started.jobId) {
        await new Promise<void>((resolve) => {
          wait.current = { timer: setTimeout(() => { wait.current = null; resolve(); }, RUN_POLL_MS), resolve };
        });
        if (!alive.current) return;
        const job = await cloud.radarJob(started.jobId);
        if (!alive.current) return;
        setProgress({ done: job.completedRequests ?? 0, total: job.requestCount ?? started.requestCount });
        const state = jobState(job.status);
        if (state === "done") break;
        if (state === "failed") throw new Error(job.error || tx.radarFailed);
      }
      if (alive.current) onRan();
    } finally { if (alive.current) setProgress(null); }
  });
  const remove = (target: RadarTarget) => {
    if (!config) return;
    void save(target.kind === "keyword"
      ? { ...config, keywords: config.keywords.filter((word) => word !== target.label) }
      : { ...config, creators: config.creators.filter((creator) => creator.id !== target.id) });
  };
  const noSources = !config || (!config.keywords.length && !config.creators.length);
  const runDisabled = !config || busy !== null || unavailable || !config.platforms.length
    || (!config.keywords.length && !config.creators.some((creator) => creator.enabled !== false && config.platforms.includes(creator.platform || "")));
  const openEditor = (value: "add" | "settings") => { setError(null); setNote(null); setPlan(null); setEditor(value); };
  return <section className="cf-radar-manager" aria-label={tx.tabRadar}>
    <div className="cf-radar-head">
      <div className="cf-radar-actions">
        <Button disabled={!config || busy !== null} data-action="radar-settings" onClick={() => openEditor("settings")}>
          <IconSettings size={14} aria-hidden /> {tx.radarSettings}
        </Button>
        <Button disabled={runDisabled} data-action="radar-plan" onClick={() => void planRun()}>
          <IconRefresh size={14} aria-hidden /> {busy === "plan" ? tx.radarPlanning : tx.radarRunNow}
        </Button>
        <Button variant="primary" disabled={!config || busy !== null} data-action="radar-add" onClick={() => openEditor("add")}>
          <IconPlus size={14} aria-hidden /> {tx.radarAdd}
        </Button>
      </div>
    </div>
    <ErrorNote error={radar.error || error} tx={tx} />
    {radar.error ? <Button disabled={busy !== null} onClick={() => void radar.reload()}>{tx.retry}</Button> : null}
    {unavailable ? <p className="dest-row-meta" role="status">{tx.radarUnavailable}</p> : null}
    {note ? <p className="dest-row-meta" role="status">{note}</p> : null}
    {progress ? <p className="cf-plan" role="status">{tx.radarRunning(progress.done, progress.total)}</p> : null}
    {radar.loading && !radar.data && !radar.error ? <FactorySkeleton variant="grid" count={3} /> : null}
    {config && noSources ? <p className="cf-radar-empty">{tx.radarEmpty}</p> : null}
    {config?.creators.length ? <section className="cf-section" aria-label={tx.radarCreators}>
      <h3>{tx.radarCreators}</h3><div className="cf-radar-grid">
        {config.creators.map((creator) => {
          const target = creatorTarget(creator);
          const matched = radarTargetIdeas(items, target);
          const avatar = creator.avatarUrl || matched.find((idea) => idea.authorAvatarUrl)?.authorAvatarUrl;
          return <RadarCard key={creator.id} target={target} avatar={avatar} count={matched.length}
            meta={`${tx.platforms[creator.platform || ""] || creator.platform || ""}${creator.enabled === false ? ` · ${tx.radarPaused}` : ""}`}
            followers={metricValue(creator.followerCount) === null ? tx.followersUnknown : `${formatMetric(creator.followerCount, i18n.language)} ${tx.followers}`}
            tx={tx} disabled={busy !== null} onOpen={() => onShow?.(target)} onDelete={() => remove(target)} />;
        })}
      </div>
    </section> : null}
    {config?.keywords.length ? <section className="cf-section" aria-label={tx.radarKeywords}>
      <h3>{tx.radarKeywords}</h3><div className="cf-radar-keywords">
        {config.keywords.map((word) => {
          const target: RadarTarget = { kind: "keyword", label: word };
          const count = radarTargetIdeas(items, target).length;
          return <article key={word} className="cf-radar-keyword" data-radar-kind="keyword" data-radar-label={word}>
            <Button className="cf-radar-keyword-open" disabled={busy !== null} title={word} aria-label={`${word} · ${tx.radarCollected(count)}`} onClick={() => onShow?.(target)}>
              <span className="cf-radar-keyword-label">{word}</span><span className="cf-radar-keyword-count" data-radar-count={count}>{count}</span>
            </Button>
            <div className="cf-radar-keyword-delete"><ConfirmDelete tx={tx} compact iconOnly disabled={busy !== null} onConfirm={() => remove(target)} /></div>
          </article>;
        })}
      </div>
    </section> : null}
    {editor && config ? editor === "add"
      ? <RadarAddDialog tx={tx} config={config} onSave={save} onClose={() => setEditor(null)} unavailable={unavailable} saveError={error} />
      : <RadarSettingsDialog tx={tx} config={config} onSave={save} onClose={() => setEditor(null)} saveError={error} /> : null}
    {plan ? <Modal title={tx.radarRunNow} tx={tx} onClose={() => { if (!locked.current) setPlan(null); }} footer={<>
      <Button disabled={busy !== null} onClick={() => setPlan(null)}>{tx.cancel}</Button>
      <Button variant="primary" disabled={busy !== null} data-action="radar-confirm" onClick={() => void run()}>{tx.radarConfirmRun}</Button>
    </>}>
      <p>{tx.radarPlan(plan.requestCount, plan.credits)}</p><ErrorNote error={error} tx={tx} />
    </Modal> : null}
  </section>;
}

function RadarCard({ target, avatar, count, meta, followers, tx, disabled, onOpen, onDelete }: {
  target: RadarTarget; avatar?: string; count: number; meta: string; followers: string; tx: FactoryText;
  disabled: boolean; onOpen: () => void; onDelete: () => void;
}) {
  const [brokenAvatar, setBrokenAvatar] = useState(false);
  return <article className="cf-card cf-radar-card" data-radar-kind={target.kind} data-radar-label={target.label}>
    <button className="cf-radar-open" type="button" disabled={disabled} onClick={onOpen}>
      <span className={`cf-radar-avatar ${target.kind}`}>
        {avatar && !brokenAvatar ? <img src={avatar} alt="" loading="lazy" onError={() => setBrokenAvatar(true)} />
          : <IconPerson size={24} aria-hidden />}
      </span>
      <strong className="cf-card-title">{target.label}</strong>
      <span className="cf-meta">{meta}</span>
      <span className="cf-radar-count" data-creator-followers>{followers}</span>
      <span className="cf-radar-count">{tx.radarCollected(count)}</span>
    </button>
    <div className="cf-card-corner"><ConfirmDelete tx={tx} compact disabled={disabled} onConfirm={onDelete} /></div>
  </article>;
}
