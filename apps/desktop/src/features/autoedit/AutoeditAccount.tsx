// NexCut account: the sign-in gate shown at launch, the title-bar balance badge (top up, sign out) and the
// device-code sign-in flow. The main process holds the tokens (electron/main/nexcut-account.ts, a token file
// shared with the local editing engine); the renderer only sees the user, the balance and the code to show.
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconClose, IconCopy, IconExternal } from "../../components/icons";
import { BrandLogo } from "../../components/BrandLogo";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { useEscape, type AccountState, type LoginStart } from "./engine";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";   // 聊天页也会显示角标和登录弹窗，样式不能只靠剪辑页加载

export const ACCOUNT_EVENT = "nexcut-account-changed";

/** Tell every account view in the window to refresh (after sign-in / sign-out / a job that spent credits). */
export function notifyAccountChanged() {
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}

const startLogin = () => api.nexcutLoginStart();
const pollLogin = () => api.nexcutLoginPoll();
const logout = () => api.nexcutLogout();

/** The account state (main process), refreshed every minute and whenever notifyAccountChanged() fires. */
export function useAccount() {
  const [data, setData] = useState<AccountState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const reload = useCallback(async () => {
    try {
      const next = await api.nexcutAccountStatus();
      if (alive.current) {
        setData(next);
        setError(null);
      }
    } catch (err) {
      if (alive.current) setError(err instanceof Error ? err.message : String(err));
    }
  }, []);
  useEffect(() => {
    alive.current = true;
    void reload();
    const timer = window.setInterval(() => void reload(), 60000);
    const onChange = () => void reload();
    window.addEventListener(ACCOUNT_EVENT, onChange);
    return () => {
      alive.current = false;
      window.clearInterval(timer);
      window.removeEventListener(ACCOUNT_EVENT, onChange);
    };
  }, [reload]);
  return { data, error, reload };
}

/** Bottom-left of the sidebar once signed in: balance; hover opens the account card (top up, sign out) upward. */
export function AccountSidebarRow() {
  const tx = useAutoeditText();
  const account = useAccount();
  return (
    <div className="autoedit-account-slot autoedit-account-sidebar no-drag">
      <AccountBadge account={account.data} tx={tx} onLogin={() => undefined} onChanged={notifyAccountChanged} variant="sidebar" />
    </div>
  );
}

/**
 * Full-screen page when this app is older than the server's minimum version (pricing or API changed):
 * nothing else is usable until the user installs the new version.
 */
export function UpgradeGate({ upgrade }: { upgrade: NonNullable<AccountState["upgrade"]> }) {
  const tx = useAutoeditText();
  return (
    <div className="nexcut-login-gate" role="dialog" aria-label={tx.upgradeTitle}>
      <div className="nexcut-login-card">
        <div className="nexcut-login-brand" aria-hidden>
          <BrandLogo size={56} />
        </div>
        <h1 className="nexcut-login-title">{tx.upgradeTitle}</h1>
        <p className="nexcut-upgrade-versions">
          {tx.upgradeVersions.replace("{current}", upgrade.currentVersion).replace("{min}", upgrade.minVersion)}
        </p>
        <button type="button" className="nexcut-login-primary" onClick={() => openExternal(upgrade.downloadUrl)}>
          {tx.upgradeDownload}
        </button>
      </div>
    </div>
  );
}

/**
 * Full-screen sign-in shown at launch until the account is signed in (AppShell). NexCut's models and
 * editing are billed in credits, so nothing is usable before signing in.
 */
export function LoginGate({ error, onRetry }: { error?: string | null; onRetry: () => void }) {
  const tx = useAutoeditText();
  const [phase, setPhase] = useState<LoginPhase | null>(null);
  const [copied, setCopied] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const begin = useCallback(async () => {
    setPhase({ kind: "starting" });
    setCopied(false);
    try {
      const code = await startLogin();
      if (alive.current) setPhase({ kind: "waiting", code });
    } catch (err) {
      if (alive.current) setPhase({ kind: "ended", reason: err instanceof Error ? err.message : String(err) });
    }
  }, []);
  usePollLogin(phase, tx, (next) => alive.current && setPhase(next), notifyAccountChanged);
  return (
    <div className="nexcut-login-gate" role="dialog" aria-label={tx.loginTitle}>
      <div className="nexcut-login-card">
        <div className="nexcut-login-brand" aria-hidden>
          <BrandLogo size={56} />
        </div>
        <h1 className="nexcut-login-title">{tx.loginTitle}</h1>
        {error && !phase ? (
          <>
            <p className="autoedit-error">{error}</p>
            <button type="button" className="nexcut-login-primary" onClick={onRetry}>{tx.loginRetry}</button>
          </>
        ) : !phase ? (
          <button type="button" className="nexcut-login-primary" onClick={() => void begin()}>{tx.login}</button>
        ) : phase.kind === "waiting" ? (
          <>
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
            <button type="button" className="autoedit-act" onClick={() => openExternal(phase.code.verificationUriComplete)}>
              <IconExternal size={13} aria-hidden /> {tx.loginOpen}
            </button>
            <span className="autoedit-login-wait">{tx.loginWaiting}</span>
          </>
        ) : phase.kind === "ended" ? (
          <>
            <p className="autoedit-error">{phase.reason}</p>
            <button type="button" className="nexcut-login-primary" onClick={() => void begin()}>{tx.loginRetry}</button>
          </>
        ) : (
          <span className="autoedit-login-wait">…</span>
        )}
      </div>
    </div>
  );
}

/** Poll the device-code sign-in while a code is shown; approved → onApproved, denied / expired → ended. */
function usePollLogin(
  phase: LoginPhase | null,
  tx: AutoeditText,
  setPhase: (next: LoginPhase) => void,
  onApproved: () => void,
) {
  useEffect(() => {
    if (phase?.kind !== "waiting") return;
    const timer = window.setInterval(async () => {
      try {
        const res = await pollLogin();
        if (res.status === "approved") {
          window.clearInterval(timer);
          onApproved();
        } else if (res.status !== "pending") {
          window.clearInterval(timer);
          const reason = res.status === "denied" ? tx.loginDenied : res.status === "expired" ? tx.loginExpired : res.error ?? res.status;
          setPhase({ kind: "ended", reason });
        }
      } catch (err) {
        window.clearInterval(timer);
        setPhase({ kind: "ended", reason: err instanceof Error ? err.message : String(err) });
      }
    }, Math.max(1, phase.code.interval) * 1000);
    return () => window.clearInterval(timer);
  }, [phase, tx, setPhase, onApproved]);
}

const formatCredits = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString());

export function openExternal(url: string | null | undefined) {
  if (url) window.open(url, "_blank", "noopener");   // main window routes window.open to the system browser
}

/** Balance chip; hover shows the account card with top-up and sign-out. Hidden when billing is off. */
/** Credits mark (a coin) shown before balances instead of the word「积分」. */
function CreditIcon({ size = 14 }: { size?: number }) {
  return (
    <svg className="autoedit-credit-icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <ellipse cx="12" cy="6" rx="8" ry="3" />
      <path d="M4 6v6c0 1.66 3.58 3 8 3s8-1.34 8-3V6" />
      <path d="M4 12v6c0 1.66 3.58 3 8 3s8-1.34 8-3v-6" />
    </svg>
  );
}

export function AccountBadge({ account, tx, onLogin, onChanged, variant = "title" }: {
  account: AccountState | null;
  tx: AutoeditText;
  onLogin: () => void;
  onChanged: () => void;
  /** "sidebar": avatar + name, credits inside the card; "title": avatar + credits. */
  variant?: "sidebar" | "title";
}) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  if (!account?.billing || !account.loggedIn) return null;   // 没登录时整屏是登录页（LoginGate），标题栏不放登录按钮
  const name = account.user?.name ?? "";
  const shown = open || editing;   // 编辑资料时选文件会离开悬停区域，卡片不能跟着收起
  return (
    <div className="autoedit-account" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className={`autoedit-account-chip ${variant === "sidebar" ? "is-sidebar" : ""}`}
        onClick={() => setOpen((v) => !v)}
        aria-expanded={shown}
        aria-haspopup="dialog"
        aria-label={variant === "sidebar" ? `${name} · ${formatCredits(account.balance)} ${tx.credits}` : `${formatCredits(account.balance)} ${tx.credits}`}
      >
        <span className="autoedit-account-avatar" aria-hidden>
          {account.user?.avatar ? <img src={account.user.avatar} alt="" /> : (name.slice(0, 1) || "N").toUpperCase()}
        </span>
        {variant === "sidebar" ? (
          <><span className="autoedit-account-chip-name">{name}</span><span className="autoedit-account-balance" aria-label={tx.credits}><CreditIcon />{formatCredits(account.balance)}</span></>
        ) : (
          <span className="autoedit-account-balance">
            <CreditIcon />
            {formatCredits(account.balance)}
          </span>
        )}
      </button>
      {shown && editing ? (
        <div className="autoedit-account-card" role="dialog" aria-label={tx.profileEdit}>
          <ProfileEditor
            name={name}
            avatar={account.user?.avatar ?? null}
            tx={tx}
            onCancel={() => setEditing(false)}
            onSaved={() => { setEditing(false); onChanged(); }}
          />
        </div>
      ) : shown ? (
        <div className="autoedit-account-card" role="dialog" aria-label={name}>
          <Button variant="ghost" className="autoedit-account-identity" data-action="edit-profile" aria-label={tx.profileEdit} onClick={() => setEditing(true)}>
            <span className="autoedit-account-avatar is-profile" aria-hidden>
              {account.user?.avatar ? <img src={account.user.avatar} alt="" /> : (name.slice(0, 1) || "N").toUpperCase()}
            </span>
            <span className="autoedit-account-identity-text"><strong className="autoedit-account-name">{name}</strong>
              {account.user?.email ? <span className="autoedit-account-email">{account.user.email}</span> : null}
            </span>
          </Button>
          <div className="autoedit-account-credit-row">
            <div className="autoedit-account-big" aria-label={tx.credits}><CreditIcon size={18} />{formatCredits(account.balance)}</div>
            <Button variant="primary" size="sm" data-action="recharge-account" onClick={() => openExternal(account.rechargeUrl)}>{tx.recharge}</Button>
          </div>
          {account.error ? <span className="autoedit-account-email">{tx.accountOffline}</span> : null}
          <div className="autoedit-account-signout-row">
            <Button variant="ghost" data-action="logout-account" onClick={() => void logout().finally(() => { setOpen(false); onChanged(); })}>{tx.logout}</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Edit the display name and avatar; the avatar uploads first, then both are saved together. */
function ProfileEditor({ name, avatar, tx, onCancel, onSaved }: {
  name: string;
  avatar: string | null;
  tx: AutoeditText;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(name);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const pick = (next: File | null) => {
    setError("");
    if (!next) return;
    if (!AVATAR_TYPES.includes(next.type)) { setError(tx.profileAvatarType); return; }
    if (next.size > 5 * 1024 * 1024) { setError(tx.profileAvatarSize); return; }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  };
  const trimmed = draft.trim();
  const changed = Boolean(file) || (trimmed !== name && trimmed.length > 0);
  const save = async () => {
    if (!changed || busy) return;
    if (trimmed.length < 1 || trimmed.length > 24) { setError(tx.profileNameLength); return; }
    setBusy(true);
    setError("");
    try {
      const avatarUrl = file
        ? await api.nexcutUploadAvatar(new Uint8Array(await file.arrayBuffer()), file.name, file.type)
        : undefined;
      await api.nexcutUpdateProfile({ ...(trimmed !== name ? { name: trimmed } : {}), ...(avatarUrl ? { avatarUrl } : {}) });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const shown = preview ?? avatar;
  return (
    <div className="autoedit-profile-editor">
      <label className="autoedit-profile-avatar" title={tx.profileAvatar}>
        <span className="autoedit-account-avatar is-large" aria-hidden>
          {shown ? <img src={shown} alt="" /> : (trimmed.slice(0, 1) || "N").toUpperCase()}
        </span>
        <span className="autoedit-profile-avatar-label">{tx.profileAvatar}</span>
        <input type="file" accept={AVATAR_TYPES.join(",")} hidden onChange={(event) => pick(event.target.files?.[0] ?? null)} />
      </label>
      <input
        className="autoedit-profile-name"
        value={draft}
        maxLength={24}
        aria-label={tx.profileName}
        placeholder={tx.profileName}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") void save(); }}
      />
      {error ? <p className="autoedit-error" role="alert">{error}</p> : null}
      <div className="autoedit-account-actions">
        <button type="button" className="autoedit-act" disabled={busy} onClick={onCancel}>{tx.cancel}</button>
        <button type="button" className="autoedit-act primary" disabled={!changed || busy} data-action="save-profile" onClick={() => void save()}>
          {busy ? tx.profileSaving : tx.save}
        </button>
      </div>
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
