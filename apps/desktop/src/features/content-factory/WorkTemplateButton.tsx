import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { quotedLabel, useConfiguredQuote } from "../creator/useConfiguredQuote";
import { saveWorkTemplate } from "./workTemplate";
import type { ContentReview } from "./publishAnalytics";
import type { Inspiration } from "./cloud";
import { BreakdownInspector } from "./BreakdownInspector";
import { profileScope, scopeIsCurrent } from "./profileScope";

export function WorkTemplateButton({ projectId, review }: { projectId: string; review: ContentReview }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  const quote = useConfiguredQuote(`/api/cloud/content/inspirations/breakdown/quote?profileId=${encodeURIComponent(review.profileId)}`, { mediaType: "text" });
  const [busy, setBusy] = useState(false), [source, setSource] = useState<Inspiration | null>(null), [error, setError] = useState("");
  const lock = useRef(false);
  if (review.conclusion !== "scale") return null;
  const save = async () => {
    if (lock.current || !quote.quote || quote.quote.sufficient === false) return;
    lock.current = true; setBusy(true); setError(""); const scope = profileScope();
    try { const result = await saveWorkTemplate(projectId, review); if (scopeIsCurrent(scope)) setSource(result.inspiration); }
    catch (value) { if (scopeIsCurrent(scope)) setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; if (scopeIsCurrent(scope)) setBusy(false); }
  };
  return <section data-work-template><p>{zh ? "把本人定稿交给同一套拆解，保存复盘来源。拆好后可从灵感库选作参考。" : "Analyze your final script with the same breakdown pipeline and retain its review evidence. Once ready, select it as a library reference."}</p>
    {!source && <Button disabled={busy || !quote.quote || quote.quote.sufficient === false} onClick={() => void save()}>{quotedLabel(zh ? "存为我的模板" : "Save as my template", quote.quote, i18n.language)}</Button>}
    {Boolean(quote.error) && <p role="alert">{zh ? "报价不可用，请重试" : "Quote unavailable; retry"}<Button onClick={quote.refresh}>{zh ? "刷新报价" : "Refresh quote"}</Button></p>}
    {error && <p role="alert">{error}</p>}
    {source && <BreakdownInspector item={source} onChanged={setSource} />}
  </section>;
}
