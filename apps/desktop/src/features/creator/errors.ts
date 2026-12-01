export type CreatorErrorAction = "login" | "credits" | "connect" | "retry";
export interface CreatorErrorPresentation { summary: string; action: CreatorErrorAction | null; details: string }
const copy = {
  en: { login: "Sign in to continue.", credits: "Not enough credits.", connect: "The editing service is not connected.",
    files: "Editing files are missing. Start a new edit when ready.", failed: "This step could not finish. Check the details and try again.",
    details: "Details", copy: "Copy details", copied: "Copied", retry: "Try again", reconnect: "Retry connection", signin: "Sign in", topup: "Top up" },
  zh: { login: "请先登录后继续。", credits: "积分不够。", connect: "剪辑服务没连上。",
    files: "剪辑中间文件丢失了，可重新剪辑。", failed: "这一步未能完成，请查看详情后重试。",
    details: "详情", copy: "复制详情", copied: "已复制", retry: "重试", reconnect: "重试连接", signin: "去登录", topup: "去充值" },
};
export const creatorErrorCopy = (language: string) => copy[language.startsWith("zh") ? "zh" : "en"];

/** Shared pure classification. Preserve diagnosis, never turn an error into a retry. */
export function creatorError(error: unknown, language: string): CreatorErrorPresentation {
  const tx = creatorErrorCopy(language);
  const data = error !== null && typeof error === "object" ? error as Record<string, unknown> : {};
  const message = typeof error === "string" ? error : error instanceof Error ? error.message
    : typeof data.message === "string" ? data.message : "";
  const details = message.slice(0, 16000);
  const code = typeof data.code === "string" ? data.code : "";
  const kind = typeof data.kind === "string" ? data.kind : "";
  const has = (pattern: RegExp) => pattern.test(`${code} ${kind} ${message}`);
  if (data.status === 402 || has(/INSUFFICIENT_CREDITS|credits|积分不足|积分不够/i)) return { summary: tx.credits, action: "credits", details };
  if (data.status === 401 || has(/LOGIN_REQUIRED|UNAUTHORIZED|^ login |请先登录|登录.*过期/i)) return { summary: tx.login, action: "login", details };
  if (has(/FileNotFoundError|ENOENT|plan\.json.*(?:missing|not found)/i)) return { summary: tx.files, action: "retry", details };
  if (has(/NEXCUT_ENGINE_|ENGINE_UNAVAILABLE|ECONNREFUSED|Failed to fetch|fetch failed|NetworkError|引擎.*(?:运行|连接)|剪辑服务没连上/i)
    || kind === "engine") return { summary: tx.connect, action: "connect", details };
  const technical = !message.trim() || message.length > 240
    || /Traceback|Exception|Error:|\bat \S+\s*\(|\.tsx?:\d|(?:\/Users\/|\/private\/|\/root\/)|https?:\/\/|[{}]|\n/.test(message);
  return { summary: technical ? tx.failed : message, action: "retry", details };
}
