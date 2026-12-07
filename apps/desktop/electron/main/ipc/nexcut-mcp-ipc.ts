import { IPC } from "@pi-desktop/shared";
import type { NexcutMcpConfigureInput, NexcutMcpCreateGrantInput } from "@pi-desktop/shared";
import type { IpcMainInvokeEvent } from "electron";
import type { NexcutMcpService } from "../nexcut-mcp/service";
import type { IpcRegistrar } from "./types";
import { disableNexcutMcpForLogout } from "../nexcut-mcp/lifecycle";

function invalid(): never {
  throw Object.assign(new Error("Invalid editing MCP settings"), { errorCode: "INVALID_ARGUMENT" });
}

function grantInput(value: unknown, configure = false): NexcutMcpCreateGrantInput & { enabled?: boolean } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  const input = value as Record<string, unknown>;
  const keys = configure ? ["enabled", "allowEdits", "name"] : ["allowEdits", "name"];
  if (Object.keys(input).some(key => !keys.includes(key))
    || typeof input.allowEdits !== "boolean" || typeof input.name !== "string"
    || !input.name.trim() || [...input.name.trim()].length > 80
    || /[\u0000-\u001f\u007f]/.test(input.name)
    || (configure && typeof input.enabled !== "boolean")) return invalid();
  return { name: input.name.trim(), allowEdits: input.allowEdits,
    ...(configure ? { enabled: input.enabled as boolean } : {}) };
}

/** Never register these with generic handle: the desktop-control invoker cannot reach them. */
export function registerNexcutMcpIpc({ registrar, service, logout }: {
  registrar: Pick<IpcRegistrar, "handleWithEvent" | "assertMainWindowSender">;
  service: Pick<NexcutMcpService, "status" | "configure" | "grants" | "createGrant" | "revokeGrant" | "dispose">;
  logout: () => Promise<{ loggedIn: false }>;
}): void {
  const assertSender = (event: IpcMainInvokeEvent) => {
    registrar.assertMainWindowSender(event);
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame
      || event.senderFrame.url !== event.sender.getURL()) {
      throw Object.assign(new Error("Editing MCP requires the trusted Main top frame"), { errorCode: "PERMISSION_DENIED" });
    }
  };
  registrar.handleWithEvent(IPC.invoke.nexcutLogout, async event => {
    assertSender(event);
    await disableNexcutMcpForLogout(service);
    return logout();
  });
  registrar.handleWithEvent(IPC.invoke.nexcutMcpStatus, async event => {
    assertSender(event);
    return service.status();
  });
  registrar.handleWithEvent(IPC.invoke.nexcutMcpConfigure, async (event, value: unknown) => {
    assertSender(event);
    return service.configure(grantInput(value, true) as NexcutMcpConfigureInput);
  });
  registrar.handleWithEvent(IPC.invoke.nexcutMcpGrants, async event => {
    assertSender(event);
    return service.grants();
  });
  registrar.handleWithEvent(IPC.invoke.nexcutMcpCreateGrant, async (event, value: unknown) => {
    assertSender(event);
    return service.createGrant(grantInput(value));
  });
  registrar.handleWithEvent(IPC.invoke.nexcutMcpRevokeGrant, async (event, grantId: unknown) => {
    assertSender(event);
    if (typeof grantId !== "string" || !/^[a-zA-Z0-9_-]{1,128}$/.test(grantId)) return invalid();
    return service.revokeGrant(grantId);
  });
}
