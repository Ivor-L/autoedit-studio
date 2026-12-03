// A Work discussion sends the agent its rules and the Work data in front of what the user asked.
// The model needs all of it; the transcript should show only the user's own request.

export const WORK_DISCUSSION_PREAMBLE = "You are discussing a NexCut content project.";
/** Real newlines: JSON-encoded Work data can never contain this sequence. */
export const WORK_DISCUSSION_REQUEST_MARKER = "\n\nEND_PROJECT_DATA\n\nUSER_REQUEST:\n\n";

/** What a user bubble shows: the request part of a Work-discussion prompt, else the text as is. */
export function workDiscussionDisplayText(content: string): string {
  if (!content.startsWith(WORK_DISCUSSION_PREAMBLE)) return content;
  const at = content.indexOf(WORK_DISCUSSION_REQUEST_MARKER);
  if (at < 0) return content;
  const request = content.slice(at + WORK_DISCUSSION_REQUEST_MARKER.length);
  // Historical button prompts included protocol instructions. Hide only this known UI phrase.
  if (request.startsWith("为这个作品换一个角度，给 2–3 个选择")) return "为这个作品提供几个选题角度，供我选择。";
  if (request.startsWith("Find 2-3 alternative angles for this Work")) return "Suggest a few topic angles for me to choose.";
  return request;
}

const DATA_BLOCK = /^```(nexcut-script|nexcut-publish|nexcut-action|nexcut-topic|nexcut-topics|nexcut-progress)[ \t]*\r?\n([\s\S]*?)(?:\r?\n```[ \t]*$|$(?![\s\S]))/gm;

/**
 * What an assistant bubble shows: the app-only script, publishing and action data blocks are
 * drawn as cards, so their raw JSON is dropped — including one still streaming in. A finished
 * block whose JSON does not parse stays visible, since no card will stand in for it.
 */
export function hideWorkDataBlocks(content: string): string {
  if (!content.includes("```nexcut-")) return content;
  return content.replace(DATA_BLOCK, (block: string, tag: string, json: string) => {
    const closed = /\r?\n```[ \t]*$/.test(block);
    if (!closed || ["nexcut-topic", "nexcut-topics", "nexcut-progress"].includes(tag)) return "";
    // Presentation only: malformed/parameter-bearing action proposals stay diagnosable.
    if (tag === "nexcut-action") return /^[ \t\r\n]*\{[ \t\r\n]*"action"[ \t\r\n]*:[ \t\r\n]*"(presenter|edit)"[ \t\r\n]*\}[ \t\r\n]*$/.test(json) ? "" : block;
    try { JSON.parse(json); return ""; } catch { return block; }
  }).replace(/\n{3,}/g, "\n\n").trim();
}
