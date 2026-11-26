// Persist exact admission before dispatch. Recovery observes or replays the same identity.
import { useEffect, useRef, useState } from "react";
import { calendar, type CalendarItem, type CalendarPlanInput, type CalendarPlanJob } from "./calendar";
import { CloudError } from "./cloud";
import type { DiscoveryQuote } from "./discovery";
import { calendarError, type CalendarText } from "./calendarText";

interface Pending { quote: DiscoveryQuote; key: string; attempted: boolean }
interface PlanState { pending: Pending | null; jobId: string | null; confirmKey: string }
const empty = (): PlanState => ({ pending: null, jobId: null, confirmKey: crypto.randomUUID() });
function recover(key: string): PlanState {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null") as Partial<PlanState> | null;
    if (!value) return empty();
    const jobId = typeof value.jobId === "string" ? value.jobId : null;
    const p = value.pending;
    const pending = p && typeof p.key === "string" && typeof p.attempted === "boolean" && typeof p.quote?.quoteId === "string"
      && typeof p.quote.expiresAt === "string" && Number.isFinite(p.quote.totalCredits) && Number.isFinite(p.quote.balance) ? p : null;
    return { pending, jobId, confirmKey: typeof value.confirmKey === "string" ? value.confirmKey : crypto.randomUUID() };
  } catch { return empty(); }
}
export function useCalendarPlan(accountId: string, tx: CalendarText, onApplied: (items: CalendarItem[]) => void) {
  const storageKey = `nexcut.calendar.plan.${encodeURIComponent(accountId)}`;
  const [state, setState] = useState(() => recover(storageKey)), [job, setJob] = useState<CalendarPlanJob | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [observing, setObserving] = useState(Boolean(state.jobId));
  const alive = useRef(true), locked = useRef(false), current = useRef(state), labels = useRef(tx), applied = useRef(onApplied);
  labels.current = tx; applied.current = onApplied;
  const persist = (next: PlanState) => {
    if (!alive.current) return;
    // Failure to store a dispatch identity blocks paid work before it starts.
    localStorage.setItem(storageKey, JSON.stringify(next)); current.current = next;
    if (alive.current) setState(next);
  };
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!state.jobId || !observing) return;
    let stopped = false, timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    const deadline = setTimeout(() => { stopped = true; controller.abort(); if (timer) clearTimeout(timer); setObserving(false); setError(labels.current.incomplete); }, 300000);
    const read = async () => {
      try {
        const result = await calendar.plan(state.jobId!, controller.signal);
        if (stopped) return;
        setJob(result);
        if (result.status === "completed" || result.status === "failed" || result.status === "cancelled") {
          setObserving(false); if (result.status !== "completed") setError(result.error || labels.current.failed); return;
        }
        timer = setTimeout(() => void read(), 1500);
      } catch (err) { if (!stopped) { setObserving(false); setError(calendarError(err, labels.current)); } }
    };
    void read();
    return () => { stopped = true; controller.abort(); clearTimeout(deadline); if (timer) clearTimeout(timer); };
  }, [state.jobId, observing]);
  const perform = async (operation: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null);
    try { await operation(); }
    catch (err) { if (alive.current) setError(calendarError(err, tx)); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const quote = (input: CalendarPlanInput) => perform(async () => {
    if (current.current.pending || current.current.jobId) return;
    const value = await calendar.quotePlan(input);
    if (alive.current) persist({ ...current.current, pending: { quote: value, key: crypto.randomUUID(), attempted: false } });
  });
  const confirm = () => perform(async () => {
    const pending = current.current.pending;
    if (!pending) return;
    if (!pending.attempted && Date.parse(pending.quote.expiresAt) <= Date.now()) { setError(tx.expired); return; }
    persist({ ...current.current, pending: { ...pending, attempted: true } });
    try {
      const value = await calendar.runPlan(pending.quote.quoteId, pending.key);
      if (!alive.current) return;
      persist({ ...current.current, pending: null, jobId: value.jobId });
      if (alive.current) { setJob(value); setObserving(true); }
    } catch (err) {
      if (!pending.attempted && err instanceof CloudError && [400, 401, 402, 403, 404, 409, 422, 429, 503].includes(err.status)) {
        persist({ ...current.current, pending: { ...pending, attempted: false } }); throw err;
      }
      if (alive.current) setError(tx.interrupted);
    }
  });
  const apply = () => perform(async () => {
    if (!job?.result || job.status !== "completed") return;
    // A lost confirm response reuses this persisted key and immutable draft.
    const value = await calendar.confirmPlan(job.result.draftId, current.current.confirmKey);
    if (!alive.current) return;
    persist(empty());
    if (alive.current) { setJob(null); applied.current(value.items); }
  });
  return { state, job, busy, error, observing, quote, confirm, apply,
    clear: () => { if (!locked.current && !current.current.pending?.attempted && !observing) { persist(empty()); setJob(null); setError(null); } },
    resume: () => { setError(null); setObserving(true); },
  };
}
