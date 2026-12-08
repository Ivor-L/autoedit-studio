import { useEffect, useState } from "react";
import { Badge, Button, Panel } from "../../components/ui";
import { IconPlus, IconUser } from "../../components/icons";
import { ErrorNote, PageHead } from "./FactoryParts";
import { FactorySkeleton } from "./FactorySkeleton";
import { ProfileGenerationPanel } from "./ProfileGenerationPanel";
import { ProfileDetail } from "./ProfileDetail";
import { ProfileMemoryPanel } from "./ProfileMemory";
import { useProfileEditorText } from "./profileEditorText";
import { ProfileEditor } from "./ProfileEditor";
import { loadProfiles, switchProfile, useProfiles } from "./profileStore";
import { PROFILE_LIMIT } from "./profiles";
import { useFactoryText } from "./text";
import { useProfilePageText } from "./profilePageText";
import "./profiles-page.css";

/** Independent asset-style destination. Inspecting a card never changes creation scope. */
export function ProfilesPage() {
  const state = useProfiles(), tx = useProfilePageText(), common = useFactoryText(), editorText = useProfileEditorText();
  const [dialog, setDialog] = useState<{ id: string | null; mode?: "detail" | "edit" } | null>(null);
  const [switched, setSwitched] = useState("");
  useEffect(() => { setDialog(null); setSwitched(""); }, [state.accountId]);
  const edited = dialog?.id ? state.profiles.find(profile => profile.id === dialog.id) : undefined;
  useEffect(() => { if (dialog?.id && !edited) setDialog(null); }, [dialog?.id, edited]);
  const use = (id: string) => { switchProfile(id); setSwitched(state.profiles.find(profile => profile.id === id)?.name ?? ""); };
  return <div className="route-scroll" data-profiles-page>
    <div className="page-frame autoedit-frame-wide cf-profiles-page">
      <PageHead title={tx.title}><Button variant="primary" data-action="new-profile" disabled={!state.ready || !state.accountId || state.profiles.length >= PROFILE_LIMIT} title={state.profiles.length >= PROFILE_LIMIT ? tx.limit : undefined} onClick={() => setDialog({ id: null })}><IconPlus size={15} aria-hidden />{tx.create}</Button></PageHead>
      {state.active && <Panel className="cf-profile-current"><span className="cf-profile-icon" aria-hidden><IconUser size={20} /></span><div><p>{tx.current} <strong>{state.active.name}</strong></p></div><Badge tone="success">{tx.selected}</Badge></Panel>}
      {state.ready && <ProfileMemoryPanel accountId={state.accountId} />}
      <ErrorNote error={state.error} tx={common} />
      {Boolean(state.error) && <Button onClick={() => void loadProfiles(true)}>{tx.retry}</Button>}
      {!state.ready && !state.error && <FactorySkeleton variant="grid" />}
      {state.ready && !state.accountId && <p className="cf-meta">{tx.signIn}</p>}
      <div className="cf-profile-list-heading"><h2>{tx.mine}</h2><span>{state.profiles.length} / {PROFILE_LIMIT}</span></div>
      <div className="cf-profile-grid">
        {state.profiles.map(profile => <article className="cf-profile-card" key={profile.id} data-profile-card={profile.id} aria-label={profile.name}>
          <Button className="cf-profile-card-open" variant="ghost" aria-label={`${editorText.view} · ${profile.name}`} data-action="open-profile-detail" onClick={() => setDialog({ id: profile.id, mode: "detail" })}><span className="sr-only">{editorText.view}</span></Button>
          <div className="cf-profile-card-heading"><span className="cf-profile-icon" aria-hidden><IconUser size={22} /></span><div className="cf-profile-card-badges">{profile.id === state.activeId && <Badge tone="success">{tx.active}</Badge>}{profile.id === state.defaultProfileId && <Badge>{tx.default}</Badge>}</div></div>
          <div className="cf-profile-card-content"><h3>{profile.name}</h3><p className="cf-profile-direction">{profile.direction?.trim() || profile.positioning.identity.text.trim() || tx.noDirection}</p>
            {profile.platforms.length > 0 && <div className="cf-profile-platforms" aria-label={tx.platforms}>{profile.platforms.map(platform => <Badge key={platform}>{editorText.platformOptions.find(option => option.value === platform)?.label ?? platform}</Badge>)}</div>}
            <dl><div><dt>{tx.audience}</dt><dd>{profile.positioning.audience.text.trim() || tx.noAudience}</dd></div><div><dt>{tx.style}</dt><dd>{profile.styleId || tx.noStyle}</dd></div></dl>
          </div>
          {profile.generation && <div className="cf-profile-card-generation"><ProfileGenerationPanel profile={profile} compact /></div>}
          <div className="cf-profile-card-actions"><Button data-action="manage-profile" onClick={() => setDialog({ id: profile.id, mode: "detail" })}>{editorText.view}</Button><Button data-action="switch-profile" variant={profile.id === state.activeId ? "ghost" : "primary"} disabled={profile.id === state.activeId} onClick={() => use(profile.id)}>{profile.id === state.activeId ? tx.selected : tx.use}</Button></div>
        </article>)}
      </div>
      {state.ready && state.accountId && !state.profiles.length && <p className="cf-meta">{tx.empty}</p>}
      {switched && <p className="cf-profile-switch-status" role="status">{tx.switched}: {switched}</p>}
    </div>
    {dialog?.id && edited && dialog.mode !== "edit" && <ProfileDetail key={`${state.accountId}:${edited.id}`} profile={edited} onClose={() => setDialog(null)} onEdit={() => setDialog({ id: edited.id, mode: "edit" })} onSwitch={() => use(edited.id)} />}
    {dialog && (!dialog.id || (edited && dialog.mode === "edit")) && <ProfileEditor key={`${state.accountId}:${dialog.id ?? "new"}`} existing={edited} onClose={() => setDialog(dialog.id ? { id: dialog.id, mode: "detail" } : null)} />}
  </div>;
}
