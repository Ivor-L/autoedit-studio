// NexCut account: top-right badge (balance, top up, sign out) and the device-code sign-in dialog.
// The engine holds the tokens (auto-edit-lab/tools/account.py); the app only sees the user, balance and the code to show.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconClose, IconCopy, IconExternal } from "../../components/icons";
import {
  logout,
  pollLogin,
  startLogin,
  useEngine,
  useEscape,
  type AccountState,
  type LoginStart,
} from "./engine";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";   // 聊天页也会显示角标和登录弹窗，样式不能只靠剪辑页加载

const ACCOUNT_EVENT = "nexcut-account-changed";

/** Tell every account view in the window to refresh (after sign-in / sign-out / a job that spent credits). */
export function notifyAccountChanged() {
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

/** The engine's account state, refreshed every minute and whenever notifyAccountChanged() fires. */
export function useAccount() {
  const account = useEngine<AccountState>("/api/account", 60000);
  const { reload } = account;
  useEffect(() => {
    const onChange = () => void reload();
    window.addEventListener(ACCOUNT_EVENT, onChange);
    return () => window.removeEventListener(ACCOUNT_EVENT, onChange);
  }, [reload]);
  return account;
}

/** Title-bar badge on every page (chat and the other pages): sign in, balance, top up, sign out. */
export function AccountTitleBadge() {
  const tx = useAutoeditText();
  const account = useAccount();
  const [loginOpen, setLoginOpen] = useState(false);
  return (
    <div className="autoedit-account-slot no-drag">
      <AccountBadge account={account.data} tx={tx} onLogin={() => setLoginOpen(true)} onChanged={notifyAccountChanged} />
      {loginOpen ? (
        <LoginModal tx={tx} onClose={() => setLoginOpen(false)} onDone={() => { setLoginOpen(false); notifyAccountChanged(); }} />
      ) : null}
    </div>
  );
}

const formatCredits = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString());

export function openExternal(url: string | null | undefined) {
  if (url) window.open(url, "_blank", "noopener");   // main window routes window.open to the system browser
}

/** Balance chip; hover shows the account card with top-up and sign-out. Hidden when billing is off. */
export function AccountBadge({ account, tx, onLogin, onChanged }: {
  account: AccountState | null;
  tx: AutoeditText;
  onLogin: () => void;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (!account?.billing) return null;
  if (!account.loggedIn) {
    return (
      <button type="button" className="autoedit-account-login" onClick={onLogin}>
        {tx.login}
      </button>
    );
  }
  const name = account.user?.name ?? "";
  return (
    <div className="autoedit-account" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="autoedit-account-chip" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="autoedit-account-avatar" aria-hidden>
          {account.user?.avatar ? <img src={account.user.avatar} alt="" /> : (name.slice(0, 1) || "N").toUpperCase()}
        </span>
        <span className="autoedit-account-balance">
          {formatCredits(account.balance)} <small>{tx.credits}</small>
        </span>
      </button>
      {open ? (
        <div className="autoedit-account-card" role="dialog" aria-label={name}>
          <strong className="autoedit-account-name">{name}</strong>
          {account.user?.email ? <span className="autoedit-account-email">{account.user.email}</span> : null}
          <div className="autoedit-account-big">
            {formatCredits(account.balance)} <small>{tx.credits}</small>
          </div>
          {account.error ? <span className="autoedit-account-email">{tx.accountOffline}</span> : null}
          <div className="autoedit-account-actions">
            <button type="button" className="autoedit-act primary" onClick={() => openExternal(account.rechargeUrl)}>
              {tx.recharge}
            </button>
            <button
              type="button"
              className="autoedit-act"
              onClick={() => void logout().finally(() => { setOpen(false); onChanged(); })}
            >
              {tx.logout}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type LoginPhase = { kind: "starting" } | { kind: "waiting"; code: LoginStart } | { kind: "ended"; reason: string };

/** Device-code sign-in: shows the code, opens the approval page once, polls until approved / denied / expired. */
export function LoginModal({ tx, onClose, onDone }: { tx: AutoeditText; onClose: () => void; onDone: () => void }) {
  useEscape(onClose);
  const [phase, setPhase] = useState<LoginPhase>({ kind: "starting" });
  const [copied, setCopied] = useState(false);
  const alive = useRef(true);

  const begin = useCallback(async () => {
    setPhase({ kind: "starting" });
    try {
      const code = await startLogin();
      if (!alive.current) return;
      setPhase({ kind: "waiting", code });
      openExternal(code.verificationUriComplete);
    } catch (err) {
      if (alive.current) setPhase({ kind: "ended", reason: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void begin();
    return () => { alive.current = false; };
  }, [begin]);

  useEffect(() => {
    if (phase.kind !== "waiting") return;
    const timer = window.setInterval(async () => {
      try {
        const res = await pollLogin();
        if (!alive.current) return;
        if (res.status === "approved") {
          window.clearInterval(timer);
          onDone();
        } else if (res.status !== "pending") {
          window.clearInterval(timer);
          const reason = res.status === "denied" ? tx.loginDenied : res.status === "expired" ? tx.loginExpired : res.error ?? res.status;
          setPhase({ kind: "ended", reason });
        }
      } catch (err) {
        window.clearInterval(timer);
        if (alive.current) setPhase({ kind: "ended", reason: err instanceof Error ? err.message : String(err) });
      }
    }, Math.max(1, phase.code.interval) * 1000);
    return () => window.clearInterval(timer);
  }, [phase, onDone, tx]);

  return createPortal(
    <div className="autoedit-modal-backdrop no-drag" onClick={onClose} role="presentation">
      <div className="autoedit-dialog autoedit-login-dialog" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={tx.loginTitle}>
        <div className="autoedit-dialog-head">
          <strong>{tx.loginTitle}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        {phase.kind === "waiting" ? (
          <div className="autoedit-login-body">
            <button
              type="button"
              className="autoedit-login-code"
              title={tx.loginCopy}
              onClick={() => void navigator.clipboard.writeText(phase.code.userCode).then(() => setCopied(true))}
            >
              {phase.code.userCode}
              {copied ? <IconCheck size={15} aria-hidden /> : <IconCopy size={15} aria-hidden />}
            </button>
            <p className="dest-row-meta">{tx.loginHint}</p>
            <button type="button" className="autoedit-act primary" onClick={() => openExternal(phase.code.verificationUriComplete)}>
              <IconExternal size={13} aria-hidden /> {tx.loginOpen}
            </button>
            <span className="autoedit-login-wait">{tx.loginWaiting}</span>
          </div>
        ) : phase.kind === "ended" ? (
          <div className="autoedit-login-body">
            <p className="autoedit-error">{phase.reason}</p>
            <button type="button" className="autoedit-act primary" onClick={() => void begin()}>
              {tx.loginRetry}
            </button>
          </div>
        ) : (
          <div className="autoedit-login-body">
            <span className="autoedit-login-wait">…</span>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
