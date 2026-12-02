import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "../../components/ui";
import { ConfirmDelete, ErrorNote, Modal } from "./FactoryParts";
import { useProfileDialogFocus } from "./ProfileEditor";
import { profileInput, type CreatorProfile, type Sourced, type CreatorProfileInput } from "./profiles";
import { deleteProfile, saveProfile, useProfiles } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileEditorText } from "./profileEditorText";
import { useFactoryText } from "./text";
import { ProfileSourcedField } from "./ProfileSourcedField";
import { ProfileGenerationPanel } from "./ProfileGenerationPanel";
import { useProfileGenerationText } from "./profileGenerationText";
import { ProfilePortraitView } from "./ProfilePortrait";
import { isProfilePortrait, useProfilePortraitText, type PortraitDimension, type PortraitParagraph } from "./profilePortraitModel";
import "./profiles-page.css";

/** Inspection is read-only; only the explicit Switch action changes scope. */
export function ProfileDetail({ profile, onClose, onEdit, onSwitch }: { profile: CreatorProfile; onClose: () => void; onEdit: () => void; onSwitch: () => void }) {
  const tx = useProfileEditorText(), common = useFactoryText(), state = useProfiles(), generationText = useProfileGenerationText();
  const portraitText = useProfilePortraitText(), portrait = isProfilePortrait(profile.portrait) ? profile.portrait : null;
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
  const live = () => state.profiles.find(value => value.id === profile.id) ?? profile;
  const update = async (change: (value: CreatorProfileInput) => CreatorProfileInput) => {
    if (locked.current || !scopeIsCurrent(scope.current)) throw new Error(tx.stale);
    locked.current = true; setBusy(true);
    try { const current = live(); await saveProfile(change(profileInput(current)), current); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const value = (label: string, entry: Sourced, change: (input: CreatorProfileInput, next: Sourced) => CreatorProfileInput) => <ProfileSourcedField key={`${label}:${entry.text}:${entry.source}`} label={label} entry={entry} onChange={next => update(input => change(input, next))} />;
  const position = (key: keyof CreatorProfileInput["positioning"], label: string) => {
    const entry = profile.positioning[key];
    if (!entry || Array.isArray(entry)) return tx.notSet;
    return value(label, entry, (input, next) => ({ ...input, positioning: { ...input.positioning, [key]: next } }));
  };
  const sourcedList = (key: "audiencePains" | "audienceInterests" | "compliance", label: string) => <ul>{(profile[key] ?? []).map((entry, index) => <li key={`${index}:${entry.text}`}>{value(`${label} ${index + 1}`, entry, (input, next) => ({ ...input, [key]: (input[key] ?? []).map((item, at) => at === index ? next : item) }))}</li>)}</ul>;
  const styleList = (key: "openings" | "signatures", label: string) => <ul>{(profile.style?.[key] ?? []).map((entry, index) => <li key={`${index}:${entry.text}`}>{value(`${label} ${index + 1}`, entry, (input, next) => ({ ...input, style: { openings: [], rhythm: { text: "", source: "user" }, signatures: [], ...input.style, [key]: (input.style?.[key] ?? []).map((item, at) => at === index ? next : item) } }))}</li>)}</ul>;
  const legacyFields = (path: "positioning.pillars" | "sources.keywords" | "sources.creators", label: string, texts: string[]) => <ul>{texts.map((text, index) => {
    const recorded = profile.generatedFields?.[path]?.[index];
    const entry: Sourced = recorded?.text === text ? recorded : { text, source: "user" };
    return <li key={`${index}:${text}`}>{value(`${label} ${index + 1}`, entry, (input, next) => {
      if (path === "positioning.pillars") return { ...input, positioning: { ...input.positioning, pillars: input.positioning.pillars.map((item, at) => at === index ? next.text : item).filter(Boolean) } };
      if (path === "sources.keywords") return { ...input, sources: { ...input.sources, keywords: input.sources.keywords.map((item, at) => at === index ? next.text : item).filter(Boolean) } };
      return { ...input, sources: { ...input.sources, creators: input.sources.creators.flatMap((item, at) => at !== index ? [item] : next.text ? [{ ...item, name: next.text }] : []) } };
    })}</li>;
  })}</ul>;
  const changeParagraph = async (dimension: PortraitDimension, block: number, paragraph: number, next: PortraitParagraph) => {
    const expected = portrait?.[dimension][block]?.paragraphs[paragraph];
    await update(input => {
      if (!expected || !isProfilePortrait(input.portrait) || JSON.stringify(input.portrait[dimension][block]?.paragraphs[paragraph]) !== JSON.stringify(expected)) throw new Error(tx.stale);
      input.portrait[dimension][block].paragraphs[paragraph] = next;
      return input;
    });
  };
  const row = (label: string, text: ReactNode) => <div><dt>{label}</dt><dd>{text}</dd></div>;
  const platform = (key: string) => tx.platformOptions.find(o => o.value === key)?.label ?? key;
  return <Modal title={`${tx.view} · ${profile.name}`} tx={common} onClose={close} footer={<>
    <Button disabled={busy} data-action="profile-detail-close" onClick={close}>{common.close}</Button>
    <Button disabled={busy} data-action="edit-profile" onClick={onEdit}>{tx.edit}</Button>
    <Button variant="primary" disabled={busy || state.activeId === profile.id} data-action="detail-switch-profile" onClick={() => { onSwitch(); scope.current = profileScope(); }}>{state.activeId === profile.id ? tx.selected : tx.switch}</Button>
  </>}>
    <div ref={root} className="cf-profile-detail selectable" data-profile-detail>
      <ErrorNote error={error} tx={common} />
      <ProfileGenerationPanel profile={profile} />
      {profile.portrait && !portrait ? <p role="alert">{portraitText.invalid}</p> : null}
      {portrait ? <ProfilePortraitView portrait={portrait} onChange={changeParagraph} /> : null}
      <details className="cf-profile-inputs" open={!portrait} data-profile-original-inputs><summary>{portraitText.inputs}</summary><div className="cf-profile-original-body">
      {profile.creativePreferences ? <section><h3>{tx.creativePreferences}</h3><p>{profile.creativePreferences}</p></section> : null}
      <section><h3>{tx.identity}</h3><dl>{row(tx.name, profile.name)}{row(tx.direction, profile.direction || tx.notSet)}{row(tx.identity, position("identity", tx.identity))}{row(generationText.differentiation, position("differentiation", generationText.differentiation))}{row(tx.resources, position("resources", tx.resources))}{row(tx.stage, profile.stage === "new" ? tx.newAccount : tx.existing)}</dl></section>
      <section><h3>{tx.audience}</h3><dl>{row(tx.audience, position("audience", tx.audience))}</dl>{sourcedList("audiencePains", generationText.pains)}{sourcedList("audienceInterests", generationText.interests)}</section>
      <section><h3>{tx.style}</h3><dl>{row(tx.style, profile.styleId || tx.noStyle)}{row(tx.tone, position("tone", tx.tone))}{profile.style && row(generationText.rhythm, value(generationText.rhythm, profile.style.rhythm, (input, next) => ({ ...input, style: { openings: [], signatures: [], ...input.style, rhythm: next } })))}</dl>{styleList("openings", generationText.openings)}{styleList("signatures", generationText.signatures)}</section>
      <section><h3>{tx.platforms}</h3><p>{profile.platforms.map(platform).join(" · ") || tx.notSet}</p><dl>{row(tx.format, position("format", tx.format))}{Object.entries(profile.homepageLinks).map(([key, url]) => <div key={key}><dt>{platform(key)}</dt><dd>{url || tx.notSet}</dd></div>)}{Object.entries(profile.platformNotes ?? {}).map(([key, entry]) => <div key={key}><dt>{platform(key)}</dt><dd>{value(platform(key), entry, (input, next) => ({ ...input, platformNotes: { ...input.platformNotes, [key]: next } }))}</dd></div>)}</dl></section>
      <section><h3>{tx.boundaries}</h3>{profile.boundaries.length ? <ul>{profile.boundaries.map((entry, index) => <li key={index}>{value(`${tx.boundaries} ${index + 1}`, entry, (input, next) => ({ ...input, boundaries: input.boundaries.map((item, at) => at === index ? next : item) }))}</li>)}</ul> : <p>{tx.notSet}</p>}{sourcedList("compliance", generationText.compliance)}</section>
      <section><h3>{generationText.pillars}</h3>{legacyFields("positioning.pillars", generationText.pillars, profile.positioning.pillars)}</section>
      <section><h3>{generationText.sources}</h3><dl>{row(generationText.keywords, legacyFields("sources.keywords", generationText.keywords, profile.sources.keywords))}{row(generationText.creators, legacyFields("sources.creators", generationText.creators, profile.sources.creators.map(creator => creator.name)))}</dl></section>
      <section><h3>{generationText.memory}</h3>{profile.memory.length ? <ul>{profile.memory.map(item => <li key={item.id}>{item.text}</li>)}</ul> : <p>{tx.notSet}</p>}</section>
      </div></details>
      {profile.id !== state.defaultProfileId && <section className="cf-profile-delete"><ConfirmDelete tx={common} disabled={busy} onConfirm={() => void remove()} /></section>}
    </div>
  </Modal>;
}
