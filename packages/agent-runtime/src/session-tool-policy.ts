import type { AgentTool } from "@earendil-works/pi-agent-core";
import { sessionToolDenial, type SessionPurpose } from "@pi-desktop/shared";
/** Wrap catalog objects, not declarations: inherited and retained tools share this guard. */
export function withSessionExecutionGuard(tool: AgentTool, purpose: SessionPurpose | undefined): AgentTool {
  if (!purpose) return tool;
  return { ...tool, execute: async (...args) => {
    const reason = sessionToolDenial(purpose, tool.name);
    if (reason) throw new Error(reason);
    return tool.execute(...args);
  } };
}


/** Provider-hosted search has no client tool callback. A text-only discussion
 * must not enable that parallel network/workflow path, including Task pins.
 */
export function discussionProvider<T extends import("./provider-binding.js").RuntimeProviderConfig>(
  provider: T, purpose: SessionPurpose | undefined,
): T {
  return purpose && provider.modelConfig?.webSearch
    ? { ...provider, modelConfig: { ...provider.modelConfig, webSearch: false } }
    : provider;
}
