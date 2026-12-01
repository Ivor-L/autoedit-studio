import { useEffect, useRef, useState, type ReactNode } from "react";
import { Badge, Button } from "../../components/ui";
import { ConfirmDelete, ErrorNote, Modal } from "./FactoryParts";
import { useProfileDialogFocus } from "./ProfileEditor";
import type { CreatorProfile, Sourced } from "./profiles";
import { deleteProfile, useProfiles } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileEditorText } from "./profileEditorText";
import { useFactoryText } from "./text";
import "./profiles-page.css";

/** Inspection is read-only; only the explicit Switch action changes scope. */
export function ProfileDetail({ profile, onClose, onEdit, onSwitch }: { profile: CreatorProfile; onClose: () => void; onEdit: () => void; onSwitch: () => void }) {
  const tx = useProfileEditorText(), common = useFactoryText(), state = useProfiles();
  const [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const alive = useRef(true), locked = useRef(false), scope = useRef(profileScope()), root = useProfileDialogFocus();
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const close = () => { if (!locked.current) onClose(); };
  const remove = async () => {
    if (locked.current) return;
    if (!scopeIsCurrent(scope.current)) { setError(tx.stale); return; }
    locked.current = true; setBusy(true); setError(null);
    try { await deleteProfile(profile.id); if (alive.current) onClose(); }
    catch (err) { if (alive.current) setError(err); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const value = (entry: Sourced) => <>{entry.text || tx.notSet}{entry.source === "inferred" && entry.text && <Badge>{tx.inferred}</Badge>}</>;
  const row = (label: string, text: ReactNode) => <div><dt>{label}</dt><dd>{text}</dd></div>;
  const platform = (key: string) => tx.platformOptions.find(o => o.value === key)?.label ?? key;
  const readable = (text: string) => text.split(" · ").map(part => [...tx.goalOptions, ...tx.formatOptions, ...tx.toneOptions].find(o => o.value === part)?.label ?? part).join(" · ");
  return <Modal title={`${tx.view} · ${profile.name}`} tx={common} onClose={close} footer={<>
    <Button disabled={busy} data-action="profile-detail-close" onClick={close}>{common.close}</Button>
    <Button disabled={busy} data-action="edit-profile" onClick={onEdit}>{tx.edit}</Button>
    <Button variant="primary" disabled={busy || state.activeId === profile.id} data-action="detail-switch-profile" onClick={() => { onSwitch(); scope.current = profileScope(); }}>{state.activeId === profile.id ? tx.selected : tx.switch}</Button>
  </>}>
    <div ref={root} className="cf-profile-detail selectable" data-profile-detail>
      <ErrorNote error={error} tx={common} />
      <section><h3>{tx.identity}</h3><dl>{row(tx.name, profile.name)}{row(tx.direction, value(profile.positioning.identity))}{row(tx.stage, profile.stage === "new" ? tx.newAccount : tx.existing)}</dl></section>
      <section><h3>{tx.platforms}</h3><p>{profile.platforms.map(platform).join(" · ") || tx.notSet}</p>{Object.keys(profile.homepageLinks).length > 0 && <dl>{Object.entries(profile.homepageLinks).map(([key, url]) => <div key={key}><dt>{platform(key)}</dt><dd>{url || tx.notSet}</dd></div>)}</dl>}</section>
      <section><h3>{tx.audience}</h3><p>{value(profile.positioning.audience)}</p></section>
      <section><h3>{tx.goals}</h3><dl>{row(tx.goal, readable(profile.positioning.goal.text) || tx.notSet)}{row(tx.resources, value(profile.positioning.resources))}{profile.positioning.valueProposition.text && row(tx.identity, value(profile.positioning.valueProposition))}</dl>{profile.positioning.pillars.length > 0 && <ul>{profile.positioning.pillars.map((text, i) => <li key={i}>{text}</li>)}</ul>}</section>
      <section><h3>{tx.style}</h3><p>{profile.styleId || tx.noStyle}</p></section>
      <section><h3>{tx.preferences}</h3><dl>{row(`${tx.format} / ${tx.tone}`, readable(profile.positioning.format.text) || tx.notSet)}</dl></section>
      <section><h3>{tx.boundaries}</h3>{profile.boundaries.length ? <ul>{profile.boundaries.map((entry, i) => <li key={i}>{value(entry)}</li>)}</ul> : <p>{tx.notSet}</p>}</section>
      {profile.id !== state.defaultProfileId && <section className="cf-profile-delete"><ConfirmDelete tx={common} disabled={busy} onConfirm={() => void remove()} /></section>}
    </div>
  </Modal>;
}
