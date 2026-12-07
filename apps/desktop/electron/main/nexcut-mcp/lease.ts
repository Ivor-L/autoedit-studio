import { setTimeout as delay } from "node:timers/promises";
import { EditingMcpError } from "./utils";

/** Renew only the current claim; never claim/replay another operation on retry. */
export async function withEditingLease<T>(parent: AbortSignal, renew: (signal: AbortSignal) => Promise<void>,
  execute: (signal: AbortSignal) => Promise<T>, intervalMs = 25_000, maximumMs = 20 * 60_000): Promise<T> {
  const controller = new AbortController();
  const signal = AbortSignal.any([parent, controller.signal, AbortSignal.timeout(maximumMs)]);
  let renewalError: unknown;
  const renewing = (async () => {
    while (!signal.aborted) {
      try { await delay(intervalMs, undefined, { signal }); } catch { return; }
      if (signal.aborted) return;
      try { await renew(signal); }
      catch (error) {
        if (parent.aborted || controller.signal.aborted) return;
        renewalError = error;
        controller.abort(new EditingMcpError("lease_lost"));
        return;
      }
    }
  })();
  try {
    const result = await execute(signal);
    if (renewalError) throw new EditingMcpError("lease_lost");
    signal.throwIfAborted();
    return result;
  } catch (error) {
    if (renewalError) throw new EditingMcpError("lease_lost");
    throw error;
  } finally {
    controller.abort();
    await renewing;
  }
}
