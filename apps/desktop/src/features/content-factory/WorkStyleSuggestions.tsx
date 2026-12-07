import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UiMessage } from "@pi-desktop/shared";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { parseStyleProposals, type StyleProposal } from "./styleDiscussion";
import { profileScope, scopeIsCurrent } from "./profileScope";

/** A completed assistant proposal is data. Only this deliberate click may activate a rule. */
export function WorkStyleSuggestions({ name, projectId, messages, accountId }: { name: string; projectId: string; messages: UiMessage[]; accountId: string }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  const [saved, setSaved] = useState<string[]>([]), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const locked = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, [name, projectId, accountId]);
  const rules = messages.flatMap(parseStyleProposals).filter((value): value is Extract<StyleProposal, { rule: string }> => "rule" in value).slice(-5);
  const adopt = async (proposal: Extract<StyleProposal, { rule: string }>) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError("");
    const scope = profileScope(), current = () => alive.current && scopeIsCurrent(scope);
    try {
      const account = await api.nexcutAccountStatus();
      if (!current() || !account.loggedIn || account.user?.id !== accountId) throw new Error(zh ? "账号或画像已切换" : "Account or profile changed");
      const input = { rule: proposal.rule, kind: proposal.kind, example: proposal.example, source: "edit-chat" as const, scope: "all" as const, refId: projectId, platform: "" };
      const state = await api.nexcutStyleLearning(name, { action: "propose-adjustment", input });
      if (!current()) return;
      const found = state.adjustments.find(item => item.rule.normalize("NFKC").toLowerCase() === proposal.rule.normalize("NFKC").toLowerCase() && item.kind === proposal.kind && item.scope === "all");
      if (!found) throw new Error(zh ? "规则未保存，请重试" : "Rule was not saved; retry");
      await api.nexcutStyleLearning(name, { action: "set-adjustment", id: found.id, stage: "kept", confirmed: true });
      if (current()) setSaved(previous => [...previous, proposal.id]);
    } catch (value) { if (current()) setError(value instanceof Error ? value.message : String(value)); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  return rules.length ? <section className="cf-project-agent-candidates" data-work-style-suggestions>
    {error && <p role="alert">{error}</p>}
    {rules.map(rule => <article key={rule.id}><p>{rule.rule}</p>{rule.example && <p><del>{rule.example.before}</del> → {rule.example.after}</p>}<Button size="sm" disabled={busy || saved.includes(rule.id)} onClick={() => void adopt(rule)}>{saved.includes(rule.id) ? (zh ? "已记入风格" : "Saved to style") : (zh ? "记到风格里，以后都这样" : "Save as a lasting style preference")}</Button></article>)}
  </section> : null;
}
