import { IPC } from "@pi-desktop/shared";
import type { IpcMainInvokeEvent } from "electron";
import type { IpcRegistrar } from "./types";
import type { EngineRequest } from "../nexcut-engine/transport";
import type { UploadInput } from "../nexcut-engine/uploads";
import type { EngineTransport } from "../nexcut-engine/transport";
import type { EngineUploads } from "../nexcut-engine/uploads";

export type EngineIpcServices = {
  ensure: (retry?: boolean) => Promise<unknown>;
  transport: EngineTransport;
  uploads: EngineUploads;
};

/** No plugin, secondary frame, window or external-agent invocation owns this bridge. */
export function registerNexcutEngineIpc(registrar: Pick<IpcRegistrar, "handleWithEvent" | "assertMainWindowSender">, engine: EngineIpcServices): void {
  const watched = new WeakSet<Electron.WebContents>();
  const sender = (event: IpcMainInvokeEvent): number => {
    registrar.assertMainWindowSender(event);
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame || event.senderFrame.url !== event.sender.getURL()) throw Object.assign(new Error("Editing requires the trusted Main top frame"), { errorCode: "PERMISSION_DENIED" });
    const contents = event.sender;
    if (!watched.has(contents)) {
      watched.add(contents);
      const cancel = () => { engine.uploads.cancelOwner(contents.id); engine.transport.cancelOwner(contents.id); };
      contents.once("destroyed", cancel);
      contents.on("did-start-navigation", (_event, _url, _inPlace, mainFrame) => { if (mainFrame) cancel(); });
    }
    return contents.id;
  };
  registrar.handleWithEvent(IPC.invoke.nexcutEngineStatus, async (event, retry: unknown) => {
    sender(event);
    if (retry !== undefined && typeof retry !== "boolean") throw Object.assign(new Error("Invalid retry flag"), { errorCode: "INVALID_ARGUMENT" });
    return engine.ensure(retry === true);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutEngineRequest, async (event, input: EngineRequest) => {
    const owner = sender(event);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Object.assign(new Error("Invalid engine request"), { errorCode: "INVALID_ARGUMENT" });
    return engine.transport.request(owner, input);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutEngineCancel, async (event, id: string) => { const owner = sender(event); engine.uploads.cancel(owner, id); });
  registrar.handleWithEvent(IPC.invoke.nexcutEngineUploadBegin, async (event, input: UploadInput) => {
    const owner = sender(event);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw Object.assign(new Error("Invalid upload"), { errorCode: "INVALID_ARGUMENT" });
    engine.uploads.begin(owner, input);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutEngineUploadChunk, async (event, id: string, offset: number, bytes: unknown) => engine.uploads.append(sender(event), id, offset, bytes));
  registrar.handleWithEvent(IPC.invoke.nexcutEngineUploadCommit, async (event, id: string) => engine.uploads.commit(sender(event), id));
}
