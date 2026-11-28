import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { useAppStore } from "../../stores/app-store";
import { notifyAccountChanged } from "../autoedit/AutoeditAccount";
import { engineStatus } from "../autoedit/engine-client";
import { creatorError, creatorErrorCopy } from "./errors";
import "./creator.css";

/** Safe recovery only. Mutating retries must be supplied explicitly by the caller. */
export function CreatorError({ error, className = "", onRetry }: { error: unknown; className?: string; onRetry?: () => void }) {
  const { i18n } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  if (error === null || error === undefined || error === "") return null;
  const value = creatorError(error, i18n.language), tx = creatorErrorCopy(i18n.language);
  const recover = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (value.action === "login") notifyAccountChanged();
      else if (value.action === "credits") {
        const account = await api.nexcutAccountStatus();
        if (account.rechargeUrl) window.open(account.rechargeUrl, "_blank", "noopener,noreferrer");
      } else if (value.action === "connect") await engineStatus(true);
      else onRetry?.();
    } catch (failure) {
      useAppStore.getState().showToast(creatorError(failure, i18n.language).summary, { variant: "error" });
    } finally { setBusy(false); }
  };
  const action = value.action === "login" ? tx.signin : value.action === "credits" ? tx.topup
    : value.action === "connect" ? tx.reconnect : onRetry ? tx.retry : null;
  return <div className={`autoedit-error creator-error ${className}`} role="alert">
    <div className="creator-error-summary"><span>{value.summary}</span>
      {action ? <Button size="sm" disabled={busy} onClick={() => void recover()}>{action}</Button> : null}
    </div>
    {value.details && value.details !== value.summary ? <details>
      <summary>{tx.details}</summary><pre>{value.details}</pre>
      <Button size="sm" onClick={() => void navigator.clipboard.writeText(value.details).then(() => setCopied(true), () => setCopied(false))}>{copied ? tx.copied : tx.copy}</Button>
    </details> : null}
  </div>;
}
