// Small UI pieces shared by the content-factory pages. Markup reuses the autoedit
// classes (dialogs, hover actions, chips) so the two workspaces look the same.
import { useRef, useState, type ReactNode } from "react";
import { portalOverlay } from "../../components/ui";
import { ModalLayer } from "../../lib/portal-visibility";
import { IconClose, IconTrash } from "../../components/icons";
import { notifyAccountChanged } from "../autoedit/AutoeditAccount";
import { useEscape } from "../autoedit/engine";
import { useHubTabs } from "../autoedit/hubs";
import { CloudError, cloudErrorText } from "./cloud";
import { EditHandoffError } from "./flows";
import type { FactoryText } from "./text";

const LOGIN_TEXT = cloudErrorText(new CloudError("login", ""));

export const isLoginErrorText = (text: string | null | undefined) => text === LOGIN_TEXT;

/** Error text for an inline note; login problems get the short sign-in hint. */
export function errorText(error: unknown, tx: FactoryText): string {
  const text = typeof error === "string" ? error : cloudErrorText(error);
  return isLoginErrorText(text) ? tx.loginHint : text;
}

/** Why 送去剪辑 failed, in the user's words. */
export function handoffErrorText(error: unknown, tx: FactoryText): string {
  if (!(error instanceof EditHandoffError)) return errorText(error, tx);
  if (error.kind === "unsupported") return tx.editImportUnsupported;
  if (error.kind === "engine") return tx.engineDown;
  if (error.kind === "preset") return tx.noPreset;
  return error.message;
}

/** The stored reason an automatic 送去剪辑 failed: a failure kind, or the engine's own message. */
export function handoffNoteText(value: string, tx: FactoryText): string {
  if (value === "unsupported") return tx.editImportUnsupported;
  if (value === "engine") return tx.engineDown;
  if (value === "preset") return tx.noPreset;
  return value;
}

export function ErrorNote({ error, tx, className }: { error: unknown; tx: FactoryText; className?: string }) {
  if (error === null || error === undefined || error === "") return null;
  const text = errorText(error, tx);
  return (
    <p className={`autoedit-error cf-error ${className ?? ""}`} role="alert">
      {text}
      {text === tx.loginHint ? (
        // Login is enforced at launch; re-checking the account brings the login screen back
        // when the session expired.
        <button type="button" className="cf-link-btn" data-action="recheck-login" onClick={notifyAccountChanged}>{tx.loginAction}</button>
      ) : null}
    </p>
  );
}

/** Open a web link in the system browser (the main window routes window.open to safeOpenExternal). */
export function openExternal(url: string | null | undefined) {
  if (url) window.open(url, "_blank", "noopener,noreferrer");
}

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  const hubTabs = useHubTabs();
  return (
    <div className={`page-header autoedit-page-head cf-page-head ${hubTabs ? "in-hub" : ""}`}>
      {hubTabs ?? <h1 className="page-title">{title}</h1>}
      {children ? <div className="autoedit-head-actions">{children}</div> : null}
    </div>
  );
}

/** A modal dialog with a fixed footer, so its primary action never scrolls out of view. */
export function Modal({ title, tx, onClose, children, footer, wide }: {
  title: string;
  tx: FactoryText;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  wide?: boolean;
}) {
  useEscape(onClose);
  return portalOverlay(
    <ModalLayer><div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className={`autoedit-dialog cf-dialog ${wide ? "autoedit-dialog-wide" : ""}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <div className="autoedit-dialog-head">
          <strong>{title}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label={tx.close}>
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-dialog-body">{children}</div>
        <div className="autoedit-dialog-foot">{footer}</div>
      </div>
    </div></ModalLayer>,
  );
}

/** Two-step delete: the first click arms it, the second confirms; leaving the button disarms it. */
export function ConfirmDelete({ tx, onConfirm, disabled, compact }: {
  tx: FactoryText;
  onConfirm: () => void;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return (
    <button
      type="button"
      className={`autoedit-act danger ${armed ? "confirming" : ""}`}
      disabled={disabled}
      aria-label={armed ? tx.confirmDelete : tx.delete}
      onMouseLeave={() => setArmed(false)}
      onBlur={() => setArmed(false)}
      onClick={(event) => {
        event.stopPropagation();
        if (!armed) return setArmed(true);
        setArmed(false);
        onConfirm();
      }}
    >
      <IconTrash size={14} aria-hidden />
      {compact && !armed ? null : armed ? tx.confirmDelete : tx.delete}
    </button>
  );
}

/** Hover-to-play for a card's video: attach the handlers to the card, the ref to its video. */
export function useHoverVideo() {
  const ref = useRef<HTMLVideoElement | null>(null);
  return {
    ref,
    onMouseEnter: () => { void ref.current?.play().catch(() => undefined); },
    onMouseLeave: () => {
      const video = ref.current;
      if (!video) return;
      video.pause();
      video.currentTime = 0;
    },
  };
}

/** Status chip on a card cover. */
export function StateChip({ state, tx }: { state: string; tx: FactoryText }) {
  return <span className={`autoedit-chip cf-chip ${state}`}>{tx.states[state] ?? state}</span>;
}
