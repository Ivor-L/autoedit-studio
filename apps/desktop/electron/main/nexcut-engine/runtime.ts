import { resolveEngineConfig } from "./config";
import { NexcutEngineSupervisor } from "./supervisor";
import { EngineTransport, serveEngineMedia } from "./transport";
import { EngineUploads } from "./uploads";
import { TranscriptionSession } from "./transcription-session";

/** Composition only; executable policy, process lifecycle and transport stay separate. */
export function createEditingEngineRuntime(options: {
  dataDir: string;
  resourcesPath?: string;
  isPackaged: boolean;
  onReady: () => Promise<void>;
  log: (code: string) => void;
}) {
  let config: ReturnType<typeof resolveEngineConfig> = null;
  let configurationFailed = false;
  try { config = resolveEngineConfig(options); }
  catch { configurationFailed = true; options.log("NEXCUT_ENGINE_CONFIG_INVALID"); }
  const transcriptionSession = new TranscriptionSession({ log: options.log });
  const supervisor = new NexcutEngineSupervisor({
    config,
    onReady: async () => { transcriptionSession.setReady(true); await options.onReady(); },
    onChange: state => { if (state.state !== "ready") transcriptionSession.setReady(false); if (state.code) options.log(state.code); },
  });
  let lastProbe = 0;
  const ensure = (retry = false) => {
    if (configurationFailed) return Promise.resolve({ state: "failed", code: "NEXCUT_ENGINE_CONFIG_INVALID" });
    if (supervisor.status().state === "ready" && (retry || Date.now() - lastProbe > 5000)) {
      lastProbe = Date.now();
      return supervisor.recheck();
    }
    return supervisor.ensure(retry);
  };
  const transport = new EngineTransport({ ensure, privateFetch: (path, init) => supervisor.recordingRequest(path, init) });
  const uploads = new EngineUploads(transport);
  return {
    root: config?.root,
    ensure, transport, uploads,
    media: (request: Request) => serveEngineMedia(request, { ensure }),
    async dispose() { await transcriptionSession.dispose(); uploads.dispose(); transport.dispose(); await supervisor.dispose(); },
  };
}
