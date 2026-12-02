import { useEffect, useRef, useState } from "react";
import type { CalendarItem } from "./calendar";
import { CALENDAR_DRAG, canMoveCalendarItem, parseCalendarDrag } from "./calendarModel";

/** Only an explicit local drop outside a calendar grid cancels; dragend/Escape never do. */
export function useCalendarEntryDrag(items: CalendarItem[], disabled: boolean, cancel: (item: CalendarItem) => void) {
  const active = useRef<CalendarItem | null>(null);
  const latest = useRef({ items, disabled, cancel }); latest.current = { items, disabled, cancel };
  const [outside, setOutside] = useState(false);
  const finish = () => { active.current = null; setOutside(false); };
  useEffect(() => {
    if (disabled) finish();
  }, [disabled]);
  useEffect(() => {
    const eligible = (event: DragEvent) => {
      const item = active.current, state = latest.current;
      const target = event.target instanceof Element ? event.target : null;
      if (!item || state.disabled || !state.items.some(value => value.id === item.id && canMoveCalendarItem(value))
        || !target || target.closest('[data-calendar-grid], [role="dialog"], input, textarea, select, [contenteditable="true"]')
        || !event.dataTransfer?.types.includes(CALENDAR_DRAG)) return false;
      return true;
    };
    const over = (event: DragEvent) => {
      const accept = eligible(event); setOutside(accept);
      if (accept) { event.preventDefault(); if (event.dataTransfer) event.dataTransfer.dropEffect = "move"; }
    };
    const drop = (event: DragEvent) => {
      if (!eligible(event)) return;
      const value = parseCalendarDrag(event.dataTransfer?.getData(CALENDAR_DRAG) ?? "");
      const item = active.current;
      finish();
      if (!item || value?.kind !== "entry" || value.id !== item.id) return;
      event.preventDefault(); event.stopPropagation(); latest.current.cancel(item);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") finish(); };
    document.addEventListener("dragover", over, true);
    document.addEventListener("drop", drop, true);
    document.addEventListener("dragend", finish, true);
    document.addEventListener("keydown", escape, true);
    return () => {
      active.current = null;
      document.removeEventListener("dragover", over, true); document.removeEventListener("drop", drop, true);
      document.removeEventListener("dragend", finish, true); document.removeEventListener("keydown", escape, true);
    };
  }, []);
  return {
    outside,
    start: (item: CalendarItem) => {
      if (!latest.current.disabled && canMoveCalendarItem(item)) { active.current = item; setOutside(false); }
    },
    finish,
  };
}
