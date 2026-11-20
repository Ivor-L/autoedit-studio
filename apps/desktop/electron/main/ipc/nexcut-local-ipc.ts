import { IPC } from "@pi-desktop/shared";
import type { IpcMainInvokeEvent } from "electron";
import {
  addLocalStyleText,
  createLocalStyle,
  listLocalStyles,
  loadFactoryDocument,
  readLocalStyle,
  saveFactoryDocument,
  styleFolderToReveal,
  stylesRoot,
} from "../nexcut-local";
import type { IpcRegistrar } from "./types";

export function registerNexcutLocalIpc({ registrar, dataDir, documentsDir, openPath }: {
  registrar: Pick<IpcRegistrar, "handleWithEvent" | "assertMainWindowSender">;
  dataDir: string;
  /** Lazily resolved so tests and early boot do not need Electron's app paths. */
  documentsDir: () => string;
  /** Opens a folder in the OS file manager; resolves to an error message, or "" on success. */
  openPath: (path: string) => Promise<string>;
}): void {
  const assertSender = (event: IpcMainInvokeEvent) => {
    registrar.assertMainWindowSender(event);
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame
      || event.senderFrame.url !== event.sender.getURL()) {
      throw Object.assign(new Error("NexCut local data requires the trusted Main top frame"), { errorCode: "PERMISSION_DENIED" });
    }
  };
  const root = () => stylesRoot(documentsDir());
  registrar.handleWithEvent(IPC.invoke.nexcutStylesList, async event => {
    assertSender(event);
    return listLocalStyles(root());
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesRead, async (event, name: unknown) => {
    assertSender(event);
    return readLocalStyle(root(), name);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesReveal, async (event, name: unknown) => {
    assertSender(event);
    const failure = await openPath(styleFolderToReveal(root(), name));
    if (failure) throw Object.assign(new Error(failure), { errorCode: "INTERNAL" });
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesCreate, async (event, name: unknown) => {
    assertSender(event);
    return createLocalStyle(root(), name);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesAddText, async (event, name: unknown, title: unknown, text: unknown) => {
    assertSender(event);
    return addLocalStyleText(root(), name, title, text);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutFactoryLoad, async event => {
    assertSender(event);
    return loadFactoryDocument(dataDir);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutFactorySave, async (event, value: unknown) => {
    assertSender(event);
    saveFactoryDocument(dataDir, value);
  });
}
