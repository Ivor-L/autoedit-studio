/** Immutable Host-owned capability ceiling; never inferred from conversation text. */
export type SessionPurpose = "nexcut-work-discussion";
export const WORK_ACTION_REQUIRED = "WORK_ACTION_REQUIRED";
export const WORK_DISCUSSION_PURPOSE: SessionPurpose = "nexcut-work-discussion";
export function parseSessionPurpose(value: unknown): SessionPurpose | undefined {
  if (value === undefined || value === null) return undefined;
  if (value === WORK_DISCUSSION_PURPOSE) return value;
  throw new Error("SESSION_POLICY_INVALID: invalid Host session purpose");
}
const SAFE_DISCUSSION_TOOLS = new Set([
  "Read", "Glob", "Grep", "Skill", "ToolSearch", "asktool", "new_context",
  "TodoWrite", "Task", "TaskWait", "TaskList", "TaskStop", "plugin_nexcut_creator_nexcut_script_check",
]);
export function workToolAllowed(name: string): boolean { return SAFE_DISCUSSION_TOOLS.has(name); }
export function sessionToolDenial(purpose: SessionPurpose | undefined, name: string): string | undefined {
  return purpose && !workToolAllowed(name)
    ? `${WORK_ACTION_REQUIRED}: No action was performed. Use the Work action card and its explicit priced confirmation.`
    : undefined;
}
