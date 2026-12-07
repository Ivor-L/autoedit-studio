import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { NexcutMcpCreatedGrant, NexcutMcpGrant, NexcutMcpState } from "@pi-desktop/shared";
import { Button, Input, SettingsToggle } from "../../components/ui";
import { api } from "../../lib/api";
import { SettingsCard, SettingsRow } from "./primitives";

/** Owns only transient view state. In particular, the one-time token never enters a store. */
export function NexcutMcpSettings() {
  const { t } = useTranslation();
  const [state, setState] = useState<NexcutMcpState | null>(null);
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [grants, setGrants] = useState<NexcutMcpGrant[]>([]);
  const [created, setCreated] = useState<NexcutMcpCreatedGrant | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<"actionError" | "storageError" | "loginRequired" | null>(null);
  const [copied, setCopied] = useState(false);
  const mounted = useRef(false);
  const pending = useRef(false);
  const epoch = useRef(0);

  // A synchronous lock also excludes double-clicks before React paints disabled controls.
  const run = async (task: (live: () => boolean) => Promise<void>) => {
    if (!mounted.current || pending.current) return;
    pending.current = true;
    const id = ++epoch.current;
    const live = () => mounted.current && epoch.current === id;
    setBusy(true);
    setError(null);
    try {
      await task(live);
    } catch (cause) {
      const code = cause && typeof cause === "object" && "code" in cause ? cause.code : undefined;
      // Only known public codes choose copy. Never render a raw provider error.
      if (live()) setError(code === "SECURE_STORAGE_UNAVAILABLE" ? "storageError"
        : code === "NEXCUT_LOGIN_REQUIRED" || code === "login_required" ? "loginRequired" : "actionError");
    } finally {
      if (live()) {
        pending.current = false;
        setBusy(false);
      }
    }
  };

  const refresh = (initial = false) => run(async live => {
    const next = await api.nexcutMcpStatus();
    if (!live()) return;
    setState(next);
    if (initial) setName(next.name);
    if (!next.enabled) setCreated(null);
    const listed = next.deviceId ? await api.nexcutMcpGrants() : [];
    if (live()) setGrants(listed);
  });

  useEffect(() => {
    mounted.current = true;
    pending.current = false;
    void refresh(true);
    return () => {
      mounted.current = false;
      epoch.current += 1;
      // No token is retained outside this component; late responses are ignored.
    };
  }, []);

  const configure = (patch: Partial<Pick<NexcutMcpState, "enabled" | "allowEdits" | "name">>) => {
    if (!state) return;
    void run(async live => {
      setCreated(null);
      setCopied(false);
      const next = await api.nexcutMcpConfigure({
        enabled: state.enabled, allowEdits: state.allowEdits, name: state.name, ...patch,
      });
      if (!live()) return;
      setState(next);
      setName(next.name);
      const listed = next.deviceId ? await api.nexcutMcpGrants() : [];
      if (live()) setGrants(listed);
    });
  };

  const create = (allowEdits: boolean) => void run(async live => {
    setCreated(null);
    setCopied(false);
    const next = await api.nexcutMcpCreateGrant({ name: clientName.trim(), allowEdits });
    if (!live()) return;
    setCreated(next);
    const listed = await api.nexcutMcpGrants();
    if (live()) setGrants(listed);
  });

  const revoke = (grantId: string) => void run(async live => {
    setCreated(null);
    setCopied(false);
    await api.nexcutMcpRevokeGrant(grantId);
    if (!live()) return;
    const listed = await api.nexcutMcpGrants();
    if (live()) setGrants(listed);
  });

  const copy = (text: string) => void run(async live => {
    // Existing renderer clipboard API: writeText takes a string, not an object.
    await navigator.clipboard.writeText(text);
    if (live()) setCopied(true);
  });
  const validName = (value: string) => !!value.trim() && [...value.trim()].length <= 80 && !/[\u0000-\u001f\u007f]/.test(value);
  const status = !state ? "loading" : !state.enabled ? "disabled" : state.connected ? "connected" : "waiting";
  const statusError = state?.errorCode === "SECURE_STORAGE_UNAVAILABLE" ? "storageError"
    : ["NEXCUT_LOGIN_REQUIRED", "login_required"].includes(state?.errorCode ?? "") ? "loginRequired" : state?.errorCode === "revocation_pending" ? "revocationPending" : "connectionError";

  return (
    <SettingsCard title={t("settings.nexcutMcp.title")} caption={t("settings.nexcutMcp.caption")}
      action={<Button disabled={busy} onClick={() => void refresh(!state)}>{t("settings.nexcutMcp.refresh")}</Button>}>
      <SettingsRow title={t("settings.nexcutMcp.enabled")} description={t("settings.nexcutMcp.scope")}>
        <SettingsToggle checked={state?.enabled === true} label={t("settings.nexcutMcp.enabled")}
          disabled={!state || busy || state.errorCode === "revocation_pending" || (!state.enabled && !validName(name))}
          onChange={() => configure({ enabled: !state?.enabled, name: state?.enabled ? state.name : name.trim() })} />
      </SettingsRow>
      <SettingsRow title={t("settings.nexcutMcp.deviceName")}>
        <div className="flex flex-wrap gap-2">
          <Input value={name} maxLength={80} disabled={busy} aria-label={t("settings.nexcutMcp.deviceName")}
            onChange={event => setName(event.target.value)} />
          <Button disabled={busy || !state || !validName(name) || name.trim() === state.name}
            onClick={() => configure({ name: name.trim() })}>{t("settings.nexcutMcp.saveName")}</Button>
        </div>
      </SettingsRow>
      <SettingsRow title={t("settings.nexcutMcp.allowEdits")}>
        <SettingsToggle checked={state?.allowEdits === true} label={t("settings.nexcutMcp.allowEdits")}
          disabled={busy || !state?.enabled} onChange={() => configure({ allowEdits: !state?.allowEdits })} />
      </SettingsRow>
      <div className="p-3 space-y-2 text-sm text-text-secondary" aria-busy={busy}>
        <p>{t("settings.nexcutMcp.costWarning")}</p>
        <p>{t("settings.nexcutMcp.disableWarning")}</p>
        <p role="status">{t(`settings.nexcutMcp.${status}`)}</p>
        {state?.errorCode && <p role="alert">{t(`settings.nexcutMcp.${statusError}`)}</p>}
        {state?.errorCode === "revocation_pending" && <Button disabled={busy} onClick={() => configure({ enabled: false })}>
          {t("settings.nexcutMcp.retryDisable")}
        </Button>}
        {error && <p role="alert">{t(`settings.nexcutMcp.${error}`)}</p>}
      </div>
      <SettingsRow title={t("settings.nexcutMcp.clientName")}>
        <Input value={clientName} maxLength={80} disabled={busy || !state?.enabled}
          aria-label={t("settings.nexcutMcp.clientName")} onChange={event => setClientName(event.target.value)} />
      </SettingsRow>
      <div className="p-3 flex flex-wrap gap-2">
        <Button disabled={busy || !state?.enabled || !validName(clientName)} onClick={() => create(false)}>
          {t("settings.nexcutMcp.createRead")}
        </Button>
        <Button disabled={busy || !state?.enabled || !state.allowEdits || !validName(clientName)} onClick={() => create(true)}>
          {t("settings.nexcutMcp.createEdit")}
        </Button>
      </div>
      {created && <div className="p-3 space-y-2">
        <p>{t("settings.nexcutMcp.once")}</p>
        <Input readOnly type="password" autoComplete="off" value={created.token} aria-label={t("settings.nexcutMcp.token")} />
        <Input readOnly value={created.mcpUrl} aria-label={t("settings.nexcutMcp.url")} />
        <p>{t("settings.nexcutMcp.expires", { date: created.expiresAt })}</p>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => copy(created.token)}>{t("settings.nexcutMcp.copyToken")}</Button>
          <Button disabled={busy} onClick={() => copy(created.mcpUrl)}>{t("settings.nexcutMcp.copyUrl")}</Button>
          <Button disabled={busy} onClick={() => { setCreated(null); setCopied(false); }}>{t("settings.nexcutMcp.dismissToken")}</Button>
        </div>
        {copied && <p role="status">{t("settings.nexcutMcp.copied")}</p>}
      </div>}
      <div className="p-3 space-y-2">
        <h4>{t("settings.nexcutMcp.grants")}</h4>
        {grants.length === 0 && <p>{t("settings.nexcutMcp.noGrants")}</p>}
        {grants.map(grant => <SettingsRow key={grant.grantId} title={grant.name}
          detail={<>{t(`settings.nexcutMcp.${grant.allowEdits ? "edit" : "read"}`)} · {t("settings.nexcutMcp.expires", { date: grant.expiresAt })}
            {grant.revoked && <> · {t("settings.nexcutMcp.revoked")}</>}</>}>
          <Button disabled={busy || grant.revoked} onClick={() => revoke(grant.grantId)}
            aria-label={t("settings.nexcutMcp.revokeNamed", { name: grant.name })}>{t("settings.nexcutMcp.revoke")}</Button>
        </SettingsRow>)}
      </div>
    </SettingsCard>
  );
}
