import { useState } from "react";
import { Badge, Button } from "../../components/ui";
import type { CalendarItem } from "./calendar";
import { CALENDAR_DRAG, canMoveCalendarItem, dateLabel, parseCalendarDrag, type CalendarDrag } from "./calendarModel";
import type { CalendarText } from "./calendarText";

type Props = {
  days: string[]; selected: string; today: string; anchor: string; items: CalendarItem[]; tx: CalendarText; locale: string; busy: boolean;
  onEntryDragStart?: (item: CalendarItem) => void; onEntryDragEnd?: () => void;
  onSelect: (date: string) => void; onOpen: (item: CalendarItem) => void; onDrop: (value: CalendarDrag, date: string) => void;
};
export function CalendarGrid({ days, selected, today, anchor, items, tx, locale, busy, onSelect, onOpen, onDrop, onEntryDragStart, onEntryDragEnd }: Props) {
  const [over, setOver] = useState<string | null>(null);
  return <div className="cf-calendar-grid" role="group" aria-label={tx.title} data-calendar-grid>
    {tx.weekdaysShort.map((label, index) => <div className="cf-calendar-weekday" key={index} aria-hidden>{label}</div>)}
    {days.map((date) => {
      const entries = items.filter((item) => item.date === date);
      return <section key={date} data-calendar-date={date} aria-label={dateLabel(date, locale)}
        className={`cf-calendar-day ${date === selected ? "is-selected" : ""} ${date === today ? "is-today" : ""} ${date.slice(0, 7) !== anchor.slice(0, 7) ? "is-outside" : ""} ${over === date ? "is-over" : ""}`}
        onDragOver={(event) => { if (!busy && event.dataTransfer.types.includes(CALENDAR_DRAG)) { event.preventDefault(); event.dataTransfer.dropEffect = event.dataTransfer.effectAllowed === "move" ? "move" : "copy"; setOver(date); } }}
        onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
        onDrop={(event) => {
          event.preventDefault(); setOver(null);
          if (busy) return;
          const value = parseCalendarDrag(event.dataTransfer.getData(CALENDAR_DRAG));
          if (value) onDrop(value, date);
          onEntryDragEnd?.();
        }}>
        <Button variant="ghost" size="sm" className="cf-calendar-day-label" aria-pressed={date === selected} aria-label={dateLabel(date, locale)}
          disabled={busy} onClick={() => onSelect(date)}><span className="cf-calendar-mobile-date">{dateLabel(date, locale)}</span><span className="cf-calendar-date-number">{Number(date.slice(-2))}</span>{date === today ? <span>{tx.today}</span> : null}</Button>
        {entries.map((item) => <Button key={item.id} variant="ghost" className={`cf-calendar-event is-${item.status}`} data-calendar-item={item.id}
          draggable={!busy && canMoveCalendarItem(item)} disabled={busy} onClick={() => onOpen(item)}
          onDragStart={(event) => {
            if (busy || !canMoveCalendarItem(item)) { event.preventDefault(); return; }
            event.dataTransfer.setData(CALENDAR_DRAG, JSON.stringify({ kind: "entry", id: item.id })); event.dataTransfer.effectAllowed = "move";
            onEntryDragStart?.(item);
          }} onDragEnd={() => { setOver(null); onEntryDragEnd?.(); }}>
          <time>{item.time}</time><strong>{item.title}</strong>{item.status !== "planned" ? <Badge tone={item.status === "ready" ? "success" : item.status === "failed" || item.status === "uncertain" ? "warning" : "neutral"}>{tx.statuses[item.status]}</Badge> : null}
          {item.autoGenerate ? <span className="cf-calendar-auto-mark">{tx.auto}</span> : null}
        </Button>)}
        {!entries.length ? <span className="cf-calendar-drop-hint">{over === date ? tx.drop : tx.emptyDay}</span> : null}
      </section>;
    })}
  </div>;
}
