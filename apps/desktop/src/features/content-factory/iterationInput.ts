/** Shared text may contain a URL wrapped in a platform's copied share message. */
export function classifyIterationInput(value: string): { kind: "link" | "idea" | "script"; text: string } {
  const text = value.trim();
  const match = text.match(/https?:\/\/[^\s<>"'，。！？、（）【】]+/i);
  if (match) return { kind: "link", text: match[0].replace(/[)\].,;!?]+$/, "") };
  return { kind: text.length >= 180 || text.split(/\r?\n/).filter(line => line.trim()).length >= 4 ? "script" : "idea", text };
}
