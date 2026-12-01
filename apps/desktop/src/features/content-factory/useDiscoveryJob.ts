// A paid request is only dispatched by confirm(). Stored ids are observation handles, not retry instructions.
import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { CloudError } from "./cloud";
import { discovery, type DiscoveryJob, type DiscoveryQuote } from "./discovery";
import type { DiscoveryText } from "./discoveryText";

export function discoveryError(error: unknown, tx: DiscoveryText): unknown {
  if (error instanceof CloudError) {
    if (error.status === 402) return tx.creditsError;
    if (error.status === 503) return tx.serviceError;
    if (error.status === 409) return tx.conflict;
    if (error.status === 422 && /source|素材|eligible/i.test(`${error.code} ${error.message}`)) return tx.noSources;
  }
  return error;
}

export function useDiscoveryAccount() {
  const [account, setAccount] = useState<{ ready: boolean; id: string | null }>({ ready: false, id: null });
  useEffect(() => {
    let alive = true, request = 0;
    const read = async () => {
      const current = ++request;
      try {
        const value = await api.nexcutAccountStatus();
        if (alive && current === request) setAccount({ ready: true, id: value.loggedIn ? value.user?.id ?? null : null });
      } catch { if (alive && current === request) setAccount((old) => ({ ...old, ready: true })); }
    };
    void read();
    window.addEventListener(ACCOUNT_EVENT, read);
    return () => { alive = false; window.removeEventListener(ACCOUNT_EVENT, read); };
  }, []);
  return account;
}

export const discoveryJobKey = (accountId: string, kind: DiscoveryJob["kind"], scope?: string) => `nexcut.discovery.job.${encodeURIComponent(accountId)}.${kind}${profileScope().profileId ? `.profile.${encodeURIComponent(profileScope().profileId!)}` : ""}${scope ? `.${encodeURIComponent(scope)}` : ""}`;
const readId = (key: string | null) => { try { return key ? localStorage.getItem(key) : null; } catch { return null; } };
const storeId = (key: string | null, id: string | null) => { try { if (key) { if (id) localStorage.setItem(key, id); else localStorage.removeItem(key); } } catch { /* Observation still works for this mount. */ } };

type PendingSubmission = { quote: DiscoveryQuote; id: string; attempted: boolean };
function readSubmission(key: string | null): PendingSubmission | null {
  try {
    const value = key ? JSON.parse(localStorage.getItem(`${key}.submission`) || "null") : null;
    return value && typeof value.id === "string" && value.attempted === true
      && typeof value.quote?.quoteId === "string" && typeof value.quote?.expiresAt === "string"
      && Number.isFinite(value.quote?.totalCredits) && Number.isFinite(value.quote?.balance) ? value : null;
  } catch { return null; }
}
function storeSubmission(key: string | null, value: PendingSubmission | null): void {
  if (!key) return;
  if (value) localStorage.setItem(`${key}.submission`, JSON.stringify(value));
  else localStorage.removeItem(`${key}.submission`);
}

export function useDiscoveryJob(kind: DiscoveryJob["kind"], accountId: string | null, tx: DiscoveryText, onResult: (job: DiscoveryJob) => void, scope?: string) {
  const key = accountId ? discoveryJobKey(accountId, kind, scope) : null;
  const owner = useRef(profileScope());
  const current = () => alive.current && scopeIsCurrent(owner.current);
  const [jobId, setJobId] = useState<string | null>(() => readId(key));
  const [job, setJob] = useState<DiscoveryJob | null>(null);
  const [observing, setObserving] = useState(Boolean(jobId));
  const [preparing, setPreparing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recovered] = useState(() => readSubmission(key));
  const [quote, setQuote] = useState<DiscoveryQuote | null>(recovered?.quote ?? null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const alive = useRef(true), locked = useRef(false), pending = useRef<PendingSubmission | null>(recovered);
  const result = useRef(onResult); result.current = onResult;
  const labels = useRef(tx); labels.current = tx;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!jobId || !observing) return;
    let cancelled = false, timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = Date.now() + 300000;
    const deadlineTimer = setTimeout(() => {
      cancelled = true; if (timer) clearTimeout(timer);
      setObserving(false); setError(labels.current.timeout);
    }, 300000);
    const poll = async () => {
      try {
        const next = await discovery.job(jobId);
        if (cancelled) return;
        setJob(next);
        if (next.kind !== kind) throw new Error(labels.current.jobFailed);
        if (next.status === "completed") {
          result.current(next);
          setObserving(false);
          // Keep completed plan drafts recoverable until the user explicitly saves them.
          if (kind !== "direction_plan") storeId(key, null);
          return;
        }
        if (next.status === "failed" || next.status === "cancelled") {
          storeId(key, null); setJobId(null); setObserving(false);
          setError(next.error || labels.current.jobFailed); return;
        }
        if (Date.now() >= deadline) { setObserving(false); setError(labels.current.timeout); return; }
        timer = setTimeout(() => void poll(), 1500);
      } catch (err) { if (!cancelled) { setObserving(false); setError(discoveryError(err, labels.current)); } }
    };
    void poll();
    return () => { cancelled = true; clearTimeout(deadlineTimer); if (timer) clearTimeout(timer); };
  }, [jobId, observing, attempt, kind, key]);
  const requestQuote = async (prepare: () => Promise<DiscoveryQuote>) => {
    if (locked.current || pending.current || observing || (jobId && job?.status !== "completed")) return;
    locked.current = true; setPreparing(true); setError(null);
    try {
      const value = await prepare();
      if (!current()) return;
      pending.current = { quote: value, id: crypto.randomUUID(), attempted: false }; setQuote(value);
    } catch (err) { if (current()) setError(discoveryError(err, tx)); }
    finally { locked.current = false; if (current()) setPreparing(false); }
  };
  const confirm = async () => {
    const value = pending.current;
    if (locked.current || !value || observing) return;
    if (!value.attempted && Date.parse(value.quote.expiresAt) <= Date.now()) { setError(tx.expiredQuote); return; }
    locked.current = true; value.attempted = true; setSubmitting(true); setError(null);
    try {
      // Persist the exact admission request before a paid dispatch; reload never invents a new key.
      storeSubmission(key, value);
      const run = kind === "direction_plan" ? discovery.runPlan : kind === "topic_reangle" ? discovery.runAngles : discovery.runRecommendations;
      const accepted = await run(value.quote.quoteId, value.id);
      // Persist even if the user navigated away while acceptance was in flight.
      if (!scopeIsCurrent(owner.current)) return;
      storeId(key, accepted.jobId);
      storeSubmission(key, null);
      if (!current()) return;
      pending.current = null; setQuote(null); setJob(accepted); setJobId(accepted.jobId); setObserving(true);
    } catch (err) {
      if (current()) {
        // A definitive rejection is safe to cancel; an interrupted response must reuse this key.
        if (err instanceof CloudError && [400, 401, 402, 403, 404, 409, 422, 503].includes(err.status)) {
          value.attempted = false; storeSubmission(key, null);
        }
        setError(value.attempted ? tx.interrupted : discoveryError(err, tx));
      }
    }
    finally { locked.current = false; if (current()) setSubmitting(false); }
  };
  return {
    quote, job, jobId, observing, preparing, submitting, error,
    busy: preparing || submitting || observing || Boolean(jobId && job?.status !== "completed"),
    requestQuote, confirm,
    cancel: () => { if (!locked.current && !pending.current?.attempted) { pending.current = null; storeSubmission(key, null); setQuote(null); } },
    canCancel: !submitting && !pending.current?.attempted,
    resume: () => { setError(null); setObserving(true); setAttempt((n) => n + 1); },
    clear: () => { storeId(key, null); storeSubmission(key, null); pending.current = null; setQuote(null); setJobId(null); setJob(null); },
  };
}
