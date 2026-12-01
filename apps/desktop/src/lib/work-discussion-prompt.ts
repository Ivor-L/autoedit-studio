// A Work discussion sends the agent its rules and the Work data in front of what the user asked.
// The model needs all of it; the transcript should show only the user's own request.

export const WORK_DISCUSSION_PREAMBLE = "You are discussing a NexCut content project.";
/** Real newlines: JSON-encoded Work data can never contain this sequence. */
export const WORK_DISCUSSION_REQUEST_MARKER = "\n\nEND_PROJECT_DATA\n\nUSER_REQUEST:\n\n";

/** What a user bubble shows: the request part of a Work-discussion prompt, else the text as is. */
export function workDiscussionDisplayText(content: string): string {
  if (!content.startsWith(WORK_DISCUSSION_PREAMBLE)) return content;
  const at = content.indexOf(WORK_DISCUSSION_REQUEST_MARKER);
  return at < 0 ? content : content.slice(at + WORK_DISCUSSION_REQUEST_MARKER.length);
}
