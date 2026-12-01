import type { StyleLearningState } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import type { StyleProposal } from "./styleDiscussion";

type RuleProposal = Extract<StyleProposal, { rule: string }>;
/** One explicit adoption owns both observation and confirmation; stale owners cannot confirm. */
export async function adoptStyleRule(name: string, proposal: RuleProposal, current: () => boolean): Promise<StyleLearningState> {
  const account = await api.nexcutAccountStatus();
  const owner = account.loggedIn ? account.user?.id : undefined;
  if (!current() || !owner) throw new Error("Style account changed / 风格账号已切换");
  const validate = async () => {
    if (!current()) throw new Error("Style context changed / 风格上下文已切换");
    const latest = await api.nexcutAccountStatus();
    if (!current() || !latest.loggedIn || latest.user?.id !== owner) throw new Error("Style account changed / 风格账号已切换");
  };
  const input = { rule: proposal.rule, kind: proposal.kind, example: proposal.example, source: "style-chat" as const, scope: "all" as const, refId: proposal.id, platform: "" };
  const proposed = await api.nexcutStyleLearning(name, { action: "propose-adjustment", input });
  await validate();
  const matches = (row: StyleLearningState["adjustments"][number]) => row && row.rule?.normalize("NFKC").toLowerCase() === proposal.rule.normalize("NFKC").toLowerCase() && row.kind === proposal.kind && row.scope === "all"
    && Array.isArray(row.evidence) && row.evidence.some(item => item.refId === proposal.id && item.platform === "");
  const found = Array.isArray(proposed?.adjustments) ? proposed.adjustments.find(matches) : undefined;
  if (!found || typeof found.id !== "string" || !found.id) throw new Error("Rule was not saved; retry / 规则未保存，请重试");
  const kept = await api.nexcutStyleLearning(name, { action: "set-adjustment", id: found.id, stage: "kept", confirmed: true });
  await validate();
  if (!Array.isArray(kept?.adjustments) || !kept.adjustments.some(row => row.id === found.id && row.stage === "kept" && matches(row))) throw new Error("Invalid rule confirmation; retry / 规则确认回执无效，请重试");
  return kept;
}
