import { useSyncExternalStore } from "react";

const active = new Map<string, symbol>();
const listeners = new Set<() => void>();
const emit = () => { for (const listener of listeners) listener(); };
/** Transient activity, not a durable job or permission to resubmit. */
export function beginScriptActivity(id: string): () => void {
  const token = Symbol(id); active.set(id, token); emit();
  return () => { if (active.get(id) === token) { active.delete(id); emit(); } };
}
export function useScriptActivity(id?: string): boolean {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => !!id && active.has(id), () => false);
}
