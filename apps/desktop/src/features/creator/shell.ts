import { APP_NAME } from "@pi-desktop/shared";

/** Presentation only; never changes workspace ownership or permission policy. */
export const CREATOR_SHELL = APP_NAME === "NexCut";
export const creatorCopy = (language: string) => language.startsWith("zh")
  ? { recent: "最近对话", unnamed: "新对话", new: "新建", schedule: "管理定时任务" }
  : { recent: "Recent conversations", unnamed: "New conversation", new: "New", schedule: "Manage scheduled tasks" };

/** Ignore attachment paths when deriving a readable offline title. No file I/O. */
export function creatorDisplayTitle(prompt: string, fallback: string): string {
  const text = prompt
    .replace(/@?"(?:[A-Za-z]:[\\/]|\/|~\/)[^"\r\n]*"/g, " ")
    .replace(/(?:^|\s)@?(?:[A-Za-z]:[\\/]|\/|~\/)[^\s]+/g, " ")
    .replace(/\s+/g, " ").trim();
  return text || fallback;
}

export function creatorPromptTitle(prompt: string, fallback: string): string {
  return Array.from(creatorDisplayTitle(prompt, fallback)).slice(0, 48).join("");
}
