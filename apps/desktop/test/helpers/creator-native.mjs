import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import ts from "typescript";
function load(path, imports = {}) {
  const code = ts.transpileModule(readFileSync(new URL(path, import.meta.url), "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const module = { exports: {} };
  new Function("require", "module", "exports", code)(id => { if (id in imports) return imports[id]; throw Error(`Unexpected ${id}`); }, module, module.exports);
  return module.exports;
}
export function creatorNativeHarness() {
  const { IPC } = load("../../../../packages/shared/src/protocol.ts");
  let supported = true, focused = false;
  const objects = [];
  class Native extends EventEmitter {
    static isSupported() { return supported; }
    constructor(options) { super(); this.options = options; objects.push(this); }
    show() { this.shown = true; }
    close() { this.closed = true; this.emit("close"); }
  }
  const { registerCreatorNotificationIpc } = load("../../electron/main/ipc/notification-ipc.ts", {
    electron: { Notification: Native }, "@pi-desktop/shared": { IPC }, "../notification-policy": { shouldShowNativeNotification: () => true },
  });
  const sender = new EventEmitter(); sender.id = 1; sender.mainFrame = { url: "file:///trusted/index.html" }; sender.getURL = () => sender.mainFrame.url;
  const event = { sender, senderFrame: sender.mainFrame };
  const handlers = new Map(), activations = [];
  const main = { isDestroyed: () => false, isVisible: () => true, isFocused: () => focused, isMinimized: () => false,
    show: () => {}, focus: () => {}, restore: () => {} };
  registerCreatorNotificationIpc({ registrar: {
    handleWithEvent: (channel, fn) => handlers.set(channel, fn),
    assertMainWindowSender: e => { if (e.sender !== sender) throw Error("PERMISSION_DENIED"); },
  }, getMainWindow: () => main, sendToRenderer: (channel, payload) => activations.push({ channel, payload }) });
  const call = (channel, input, from = event) => handlers.get(channel)(from, input);
  return { IPC, sender, event, objects, activations, call,
    scope: input => call(IPC.invoke.creatorNotificationScope, input),
    show: input => call(IPC.invoke.creatorNotificationShow, input),
    dismiss: input => call(IPC.invoke.creatorNotificationDismiss, input),
    support: value => { supported = value; }, focus: value => { focused = value; },
  };
}
