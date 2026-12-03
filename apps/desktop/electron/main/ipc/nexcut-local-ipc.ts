import { IPC } from "@pi-desktop/shared";
import type { IpcMainInvokeEvent } from "electron";
import {
  addLocalStyleText,
  createLocalStyle,
  listLocalStyles,
  prepareCreatorWorkspace,
  loadFactoryDocument,
  readBuiltinStyles,
  readLocalStyle,
  saveFactoryDocument,
  seedBuiltinStyles,
  styleFolderToReveal,
  stylesRoot,
} from "../nexcut-local";
import { runStyleLearning } from "../nexcut-style-learning";
import { ideaMediaRoot, removeIdeaMedia, saveIdeaMedia, type FetchLike } from "../nexcut-media";
import type { IpcRegistrar } from "./types";

export function registerNexcutLocalIpc({ registrar, dataDir, documentsDir, openPath, builtinStylesDir, fetchMedia }: {
  registrar: Pick<IpcRegistrar, "handleWithEvent" | "assertMainWindowSender">;
  dataDir: string;
  /** Lazily resolved so tests and early boot do not need Electron's app paths. */
  documentsDir: () => string;
  /** Opens a folder in the OS file manager; resolves to an error message, or "" on success. */
  openPath: (path: string) => Promise<string>;
  /** Folder of the styles NexCut ships (resources/nexcut-styles), or null when there is none. */
  builtinStylesDir?: () => string | null | Promise<string | null>;
  /** Downloads idea media (Electron's net.fetch, so the system proxy applies). */
  fetchMedia?: FetchLike;
}): void {
  const assertSender = (event: IpcMainInvokeEvent) => {
    registrar.assertMainWindowSender(event);
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame
      || event.senderFrame.url !== event.sender.getURL()) {
      throw Object.assign(new Error("NexCut local data requires the trusted Main top frame"), { errorCode: "PERMISSION_DENIED" });
    }
  };
  registrar.handleWithEvent(IPC.invoke.nexcutWorkspacePrepare, async event => {
    assertSender(event);
    return { path: await prepareCreatorWorkspace(documentsDir()) };
  });
  const root = () => stylesRoot(documentsDir());
  // Seed the shipped styles once per run, before the library is first listed.
  let seeding: Promise<void> | undefined;
  const seedOnce = (): Promise<void> => seeding ??= Promise.resolve().then(async () => {
    try {
      await seedBuiltinStyles(root(), dataDir, await readBuiltinStyles(await builtinStylesDir?.() ?? null));
    } catch (error) {
      console.warn("[nexcut] built-in writing styles were not seeded:", error);
      seeding = undefined; // Retry on the next request; concurrent callers share the in-flight attempt.
    }
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesList, async event => {
    assertSender(event);
    await seedOnce();
    return listLocalStyles(root());
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesRead, async (event, name: unknown) => {
    assertSender(event);
    return readLocalStyle(root(), name);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutStylesReveal, async (event, name: unknown) => {
    assertSender(event);
    const failure = await openPath(await styleFolderToReveal(root(), name));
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
  registrar.handleWithEvent(IPC.invoke.nexcutStyleLearning, async (event, name: unknown, command: unknown) => {
    assertSender(event);
    return runStyleLearning(root(), name, command);
  });
  const mediaRoot = () => ideaMediaRoot(documentsDir());
  registrar.handleWithEvent(IPC.invoke.nexcutIdeaMediaSave, async (event, id: unknown, sources: unknown) => {
    assertSender(event);
    return saveIdeaMedia(mediaRoot(), id, sources as { cover?: unknown; video?: unknown }, fetchMedia ?? (url => fetch(url)));
  });
  registrar.handleWithEvent(IPC.invoke.nexcutIdeaMediaRemove, async (event, id: unknown) => {
    assertSender(event);
    removeIdeaMedia(mediaRoot(), id);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutFactoryLoad, async event => {
    assertSender(event);
    return loadFactoryDocument(dataDir);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutFactorySave, async (event, value: unknown) => {
    assertSender(event);
    await saveFactoryDocument(dataDir, value);
  });
}
