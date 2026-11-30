// Desktop lifetime, not a renderer tab, authorizes local background transcription.
import { ENGINE_BASE } from "./transport";

export class TranscriptionSession {
  private ready = false;
  private disposed = false;
  private timer?: ReturnType<typeof setInterval>;
  private active?: AbortController;
  private flight?: Promise<void>;
  private options: { fetchImpl?: typeof fetch; timeoutMs?: number; intervalMs?: number; log?: (code: string) => void };
  constructor(options: { fetchImpl?: typeof fetch; timeoutMs?: number; intervalMs?: number; log?: (code: string) => void } = {}) { this.options = options; }

  setReady(ready: boolean): void {
    if (this.disposed || this.ready === ready) return;
    this.ready = ready;
    if (!ready) { this.stopTimer(); this.active?.abort(); return; }
    void this.pulse();
    this.timer = setInterval(() => void this.pulse(), this.options.intervalMs ?? 20_000);
    this.timer.unref?.();
  }
  private stopTimer(): void { clearInterval(this.timer); this.timer = undefined; }
  private async send(active: boolean): Promise<void> {
    const controller = new AbortController(); this.active = controller;
    let rejectAbort: () => void = () => {};
    const interrupted = new Promise<never>((_resolve, reject) => {
      rejectAbort = () => reject(new Error("Transcription session interrupted"));
      controller.signal.addEventListener("abort", rejectAbort, { once: true });
    });
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs ?? 2000);
    try {
      await Promise.race([(this.options.fetchImpl ?? fetch)(`${ENGINE_BASE}/api/transcriptions/session`, {
        method: "POST", redirect: "error", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active }), signal: controller.signal,
      }).then(response => {
        void response.body?.cancel().catch(() => {});
        if (!response.ok && response.status !== 404) this.options.log?.("NEXCUT_TRANSCRIPTION_SESSION_UNAVAILABLE");
      }), interrupted]);
    } catch { if (!this.disposed && !controller.signal.aborted) this.options.log?.("NEXCUT_TRANSCRIPTION_SESSION_UNAVAILABLE"); }
    finally {
      clearTimeout(timer); controller.signal.removeEventListener("abort", rejectAbort); controller.abort();
      if (this.active === controller) this.active = undefined;
    }
  }
  private pulse(): Promise<void> {
    if (this.disposed || !this.ready || this.flight) return this.flight ?? Promise.resolve();
    this.flight = this.send(true).finally(() => { this.flight = undefined; });
    return this.flight;
  }
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true; this.stopTimer(); this.active?.abort();
    await this.flight;
    if (this.ready) await this.send(false);
    this.ready = false;
  }
}
