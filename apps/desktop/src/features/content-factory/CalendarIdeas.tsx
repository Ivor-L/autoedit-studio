import { useState } from "react";
import { Input } from "../../components/ui";
import { CALENDAR_DRAG } from "./calendarModel";
import type { CalendarCandidate } from "./calendarCandidates";
import type { CalendarText } from "./calendarText";

type Props = { sources: CalendarCandidate[]; tx: CalendarText; busy: boolean };
export function CalendarIdeas({ sources, tx, busy }: Props) {
  const [search, setSearch] = useState("");
  const filtered = sources.filter((item) => `${item.title} ${item.platform}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className="cf-calendar-ideas" aria-label={tx.ideas}>
    <h3>{tx.ideas}</h3><p className="cf-calendar-muted">{tx.ideasHint}</p>
    <Input aria-label={tx.search} placeholder={tx.search} value={search} onChange={(event) => setSearch(event.currentTarget.value)} />
    <div className="cf-calendar-idea-list">
      {!filtered.length ? <p>{tx.emptyIdeas}</p> : null}
      {filtered.map((item) => <article className="cf-calendar-idea" key={`${item.kind}:${item.id}`} draggable={!busy}
        onDragStart={(event) => { if (busy) { event.preventDefault(); return; } event.dataTransfer.setData(CALENDAR_DRAG, JSON.stringify({ kind: item.kind, id: item.id })); event.dataTransfer.effectAllowed = "copy"; }} data-calendar-source={item.id} data-calendar-source-kind={item.kind}>
        <strong>{item.title}</strong>
      </article>)}
    </div>
  </section>;
}
