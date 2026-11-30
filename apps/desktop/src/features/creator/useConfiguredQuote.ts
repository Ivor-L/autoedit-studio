import { useEffect, useRef, useState } from "react";
import { ENGINE } from "../autoedit/engine";
import { engineFetch } from "../autoedit/engine-client";
import { ACCOUNT_EVENT } from "../autoedit/AutoeditAccount";

export interface ConfiguredQuote {
  totalCredits: number;
  requiredCredits?: number;
  sufficient?: boolean;
  estimateOnly: boolean;
  excludes?: string[];
  rechargeUrl?: string;
  available?: boolean;
  durationSeconds?: number;
}
export function validQuote(value: unknown): value is ConfiguredQuote {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.totalCredits === "number" && Number.isFinite(item.totalCredits) && item.totalCredits >= 0
    && item.estimateOnly === true && item.available !== false
    && (item.sufficient === undefined || typeof item.sufficient === "boolean")
    && (item.excludes === undefined || Array.isArray(item.excludes) && item.excludes.every(value => typeof value === "string"))
    && (item.requiredCredits === undefined || typeof item.requiredCredits === "number" && Number.isFinite(item.requiredCredits) && item.requiredCredits >= 0);
}

/** Read-only estimate. Input/account changes hide the previous price immediately. */
export function useConfiguredQuote(path: string, input: unknown | null) {
  const body = input === null ? "" : JSON.stringify(input);
  const key = body ? `${path}:${body}` : "";
  const [result, setResult] = useState<{ key: string; quote: ConfiguredQuote | null; error: unknown; expires: number } | null>(null);
  const [epoch, setEpoch] = useState(0);
  const generation = useRef(0), active = useRef<AbortController | null>(null);
  useEffect(() => {
    const changed = () => { generation.current++; active.current?.abort(); setResult(null); setEpoch(value => value + 1); };
    window.addEventListener(ACCOUNT_EVENT, changed);
    return () => window.removeEventListener(ACCOUNT_EVENT, changed);
  }, []);
  useEffect(() => {
    if (!key) { setResult(null); return; }
    const controller = new AbortController(); active.current = controller; const at = generation.current; let alive = true;
    const timer = setTimeout(() => {
      void engineFetch(`${ENGINE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body, signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error(`Quote unavailable (${response.status})`);
          const raw: unknown = await response.json();
          const envelope = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
          if (envelope.ok === false) throw new Error("Quote unavailable");
          const quote = envelope.data ?? raw;
          if (!validQuote(quote)) throw new Error("Quote unavailable");
          if (alive && at === generation.current) setResult({ key, quote, error: null, expires: Date.now() + 30_000 });
        }).catch(error => { if (alive && at === generation.current && !controller.signal.aborted) setResult({ key, quote: null, error, expires: 0 }); });
    }, 350);
    const expiry = setTimeout(() => { if (alive) setEpoch(value => value + 1); }, 30_000);
    return () => { alive = false; clearTimeout(timer); clearTimeout(expiry); controller.abort(); };
  }, [path, key, body, epoch]);
  const quote = result?.key === key && result.expires > Date.now() ? result.quote : null;
  return { quote, error: result?.key === key ? result.error : null, loading: !!key && result?.key !== key, refresh: () => { setResult(null); setEpoch(value => value + 1); } };
}

export const quoteCopy = (language: string) => language.startsWith("zh") ? {
  waiting: "正在获取费用…", unavailable: "预估暂不可用；提交仍按后台配置计费", credits: "积分", service: "剪辑服务费", separate: "模型用量与 AI 生图另计；不是总价上限。", estimate: "预估费用，以实际结算为准。", minimum: "启动所需余额", noVideo: "先添加口播视频",
} : { waiting: "Getting estimate…", unavailable: "Estimate unavailable; submission still uses configured billing", credits: "credits", service: "Editing service fee", separate: "Model usage and AI images are additional; this is not a total cap.", estimate: "Estimated cost; actual settlement may differ.", minimum: "Required starting balance", noVideo: "Add a presenter video first" };
export const quotedLabel = (label: string, quote: ConfiguredQuote | null, language: string) => quote
  ? `${label} · ≈ ${quote.totalCredits.toLocaleString()} ${quoteCopy(language).credits}` : label;

/** Metadata only: no upload, decoding fallback or remote fetch. */
export function localVideoDuration(file: File, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video"), url = URL.createObjectURL(file);
    const cleanup = () => { clearTimeout(timer); signal.removeEventListener("abort", abort); video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); };
    const fail = () => { cleanup(); reject(new Error("Video duration unavailable")); };
    const abort = () => { cleanup(); reject(new DOMException("Aborted", "AbortError")); };
    const timer = setTimeout(fail, 10_000);
    video.onloadedmetadata = () => { const seconds = video.duration; cleanup(); if (Number.isFinite(seconds) && seconds > 0 && seconds <= 86400) resolve(seconds); else reject(new Error("Video duration unavailable")); };
    video.onerror = fail; signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) { abort(); return; }
    video.preload = "metadata"; video.src = url;
  });
}
