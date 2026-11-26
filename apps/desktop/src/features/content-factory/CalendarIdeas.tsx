import { useEffect, useRef, useState } from "react";
import { Badge, Button, Input, Textarea } from "../../components/ui";
import { cloud, type Inspiration } from "./cloud";
import { CALENDAR_DRAG } from "./calendarModel";
import type { CalendarInput, CalendarItem } from "./calendar";
import { discovery, type TopicCandidate } from "./discovery";
import { calendarError, type CalendarText } from "./calendarText";

type Props = { ideas: Inspiration[]; topics: TopicCandidate[]; entries: CalendarItem[]; tx: CalendarText; busy: boolean; onAdd: (source: Pick<CalendarInput, "title" | "platform" | "inspirationId" | "recommendationId">) => void; onIdea: (idea: Inspiration) => void };
export function CalendarIdeas({ ideas, topics, entries, tx, busy, onAdd, onIdea }: Props) {
  const [search, setSearch] = useState(""), [text, setText] = useState(""), [saving, setSaving] = useState(false), [error, setError] = useState<string | null>(null);
  const alive = useRef(true), lock = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const sources = [
    ...topics.filter((item) => item.feedback !== "dismissed").map((item) => ({ kind: "topic" as const, id: item.id, title: item.brief.title, platform: item.brief.platform, recommendationId: item.id, inspirationId: undefined })),
    ...ideas.map((item) => ({ kind: "idea" as const, id: item.id, title: item.title || item.body.slice(0, 100), platform: item.platform || "抖音", inspirationId: item.id, recommendationId: undefined })),
  ].filter((item) => `${item.title} ${item.platform}`.toLowerCase().includes(search.trim().toLowerCase()));
  const save = async () => {
    if (!text.trim() || lock.current) return;
    lock.current = true; setSaving(true); setError(null);
    try { const idea = await cloud.createTextInspiration(text.trim()); if (alive.current) { onIdea(idea); setText(""); } }
    catch (err) { if (alive.current) setError(calendarError(err, tx)); }
    finally { lock.current = false; if (alive.current) setSaving(false); }
  };
  return <section className="cf-calendar-ideas" aria-label={tx.ideas}>
    <h3>{tx.ideas}</h3><p className="cf-calendar-muted">{tx.ideasHint}</p>
    <Input aria-label={tx.search} placeholder={tx.search} value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
    <div className="cf-calendar-idea-list">
      {!sources.length ? <p>{tx.emptyIdeas}</p> : null}
      {sources.map((item) => <article className="cf-calendar-idea" key={`${item.kind}:${item.id}`} draggable={!busy}
        onDragStart={(event) => { event.dataTransfer.setData(CALENDAR_DRAG, JSON.stringify({ kind: item.kind, id: item.id })); event.dataTransfer.effectAllowed = "copy"; }} data-calendar-source={item.id}>
        <span className="cf-calendar-muted">{item.kind === "topic" ? tx.savedTopic : tx.idea} · {item.platform}</span><strong>{item.title}</strong>
        {entries.some((entry) => item.kind === "topic" ? entry.recommendationId === item.id : entry.inspirationId === item.id) ? <Badge>{tx.scheduled}</Badge> : null}
        <Button size="sm" disabled={busy} aria-label={`${tx.schedule}: ${item.title}`} onClick={() => onAdd(item)}>{tx.schedule}</Button>
      </article>)}
    </div>
    <div className="cf-calendar-new-idea"><h4>{tx.newIdea}</h4><Textarea rows={3} maxLength={6000} value={text} aria-label={tx.newIdea} placeholder={tx.ideaPlaceholder} disabled={saving} onChange={(event) => setText(event.currentTarget.value)} />
      {error ? <p role="alert">{error}</p> : null}<Button disabled={saving || !text.trim()} onClick={() => void save()}>{saving ? tx.saving : tx.saveIdea}</Button>
    </div>
  </section>;
}

/** Read saved recommendations and saved candidates; never runs AI or collection. */
export async function calendarTopics(): Promise<TopicCandidate[]> {
  const [latest, saved] = await Promise.allSettled([discovery.latestBatch(), discovery.topicLibrary("saved")]);
  const items = [...(latest.status === "fulfilled" ? latest.value.batch?.items ?? [] : []), ...(saved.status === "fulfilled" ? saved.value.items : [])];
  return [...new Map(items.map((item) => [item.id, item])).values()];
}
