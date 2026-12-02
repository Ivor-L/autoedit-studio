import { useEffect, useRef, useState } from "react";
import { Button, Field, Input, SegmentedControl, Select, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { ErrorNote, Modal } from "./FactoryParts";
import { baselineProfile, profileInput, sourced, type CreatorProfile, type CreatorProfileInput } from "./profiles";
import { saveProfile, useProfiles } from "./profileStore";
import { profileScope, scopeIsCurrent } from "./profileScope";
import { useProfileEditorText } from "./profileEditorText";
import { useFactoryText } from "./text";
import "./profile-editor.css";

/** Keep keyboard focus in the common modal and restore the invoking control. */
export function useProfileDialogFocus() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const dialog = root.current?.closest<HTMLElement>('[role="dialog"]');
    if (!dialog) return;
    const controls = () => [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]')].filter(node => node.getClientRects().length);
    controls()[0]?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = controls(), first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    dialog.addEventListener("keydown", key);
    return () => { dialog.removeEventListener("keydown", key); if (previous?.isConnected) previous.focus(); };
  }, []);
  return root;
}
const homepageKey = (platform: string, links: Record<string, string>) => {
  if (Object.hasOwn(links, platform)) return platform;
  const domains: Record<string, string[]> = { "抖音": ["douyin.com"], "小红书": ["xiaohongshu.com", "xhslink.com", "xhslink.cn"], "B站": ["bilibili.com"], "微博": ["weibo.com"], "知乎": ["zhihu.com"] };
  return Object.keys(links).find(key => { try { const host = new URL(links[key]).hostname; return domains[platform]?.some(domain => host === domain || host.endsWith(`.${domain}`)); } catch { return false; } }) ?? platform;
};
const tokens = (value: string) => value ? value.split(" · ") : [];
const toggleText = (value: string, choice: string) => tokens(value).includes(choice) ? tokens(value).filter(v => v !== choice).join(" · ") : [value, choice].filter(Boolean).join(" · ");

/** Both creation and editing use the same bounded four-step path; creation starts configured server generation. */
export function ProfileEditor({ existing, onClose }: { existing?: CreatorProfile; onClose: () => void }) {
  const tx = useProfileEditorText(), common = useFactoryText(), state = useProfiles();
  const editing = useRef(existing ? structuredClone(existing) : undefined);
  const original = useRef(existing ? profileInput(existing) : baselineProfile());
  const [input, setInput] = useState<CreatorProfileInput>(() => profileInput(original.current));
  const [boundaryText, setBoundaryText] = useState(() => original.current.boundaries.map(v => v.text).join("\n"));
  const [step, setStep] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState<unknown>(null);
  const [styles, setStyles] = useState<Array<{ name: string }>>([]), [styleError, setStyleError] = useState(false);
  const locked = useRef(false), alive = useRef(true), scope = useRef(profileScope());
  const root = useProfileDialogFocus(), heading = useRef<HTMLOListElement>(null);
  useEffect(() => {
    alive.current = true;
    void api.listNexcutStyles().then(value => { if (alive.current && scopeIsCurrent(scope.current)) setStyles(value); }).catch(() => { if (alive.current) setStyleError(true); });
    return () => { alive.current = false; };
  }, []);
  useEffect(() => { heading.current?.focus(); root.current?.closest('.autoedit-dialog-body')?.scrollTo(0, 0); }, [step, root]);
  const close = () => { if (!locked.current) onClose(); };
  const patch = (change: Partial<CreatorProfileInput>) => setInput(old => ({ ...old, ...change }));
  const position = (key: "goal" | "format" | "resources" | "tone", value: string) => setInput(old => ({ ...old, positioning: { ...old.positioning, [key]: value === original.current.positioning[key]?.text ? structuredClone(original.current.positioning[key]) : sourced(value) } }));
  const field = (label: string, value: string, change: (value: string) => void, multiline = false, required = false, placeholder?: string, maxLength = 2000) => <Field label={label + (required ? " *" : "")}>
    {multiline ? <Textarea rows={2} maxLength={maxLength} aria-label={label} value={value} onChange={e => change(e.currentTarget.value)} /> : <Input maxLength={maxLength} required={required} aria-label={label} placeholder={placeholder} value={value} onChange={e => change(e.currentTarget.value)} />}
  </Field>;
  const displayPreferences = (value: string) => tokens(value).map(part => [...tx.goalOptions, ...tx.formatOptions, ...tx.toneOptions].find(o => o.value === part)?.label ?? part).join(" · ");
  const storedPreferences = (value: string, current: string) => tokens(value).map(part => [...tx.goalOptions, ...tx.formatOptions, ...tx.toneOptions].find(o => o.label === part && tokens(current).includes(o.value))?.value ?? part).join(" · ");
  const choices = (label: string, options: Array<{ value: string; label: string }>, value: string, change: (value: string) => void) => <div className="cf-profile-choice-field"><span>{label}</span><div className="cf-profile-chips" role="group" aria-label={label}>{options.map(option => <Button key={option.value} size="sm" aria-pressed={tokens(value).includes(option.value)} onClick={() => { const next = toggleText(value, option.value); if (next.length <= 2000) change(next); else setError(tx.limits); }}>{option.label}</Button>)}</div>{field(`${label} · ${tx.custom}`, displayPreferences(value), text => change(storedPreferences(text, value)))}</div>;
  const valid = (at: number) => {
    if ((at === 0 && !input.name.trim()) || (at === 2 && !input.direction?.trim() && !(existing && input.direction === undefined && input.positioning.identity.text.trim()))) { setError(tx.required); return false; }
    if ((input.creativePreferences?.length ?? 0) > 2000) { setError(tx.limits); return false; }
    if ((input.direction?.length ?? 0) > 2000) { setError(tx.limits); return false; }
    if (input.name !== original.current.name && input.name.length > 100) { setError(tx.limits); return false; }
    for (const key of ["goal", "format", "resources", "tone"] as const) {
      if (input.positioning[key]?.text !== original.current.positioning[key]?.text && (input.positioning[key]?.text.length ?? 0) > 2000) { setError(tx.limits); return false; }
    }
    if (input.boundaries.map(v => v.text).join("\n") !== original.current.boundaries.map(v => v.text).join("\n") && input.boundaries.map(v => v.text).join("\n").length > 2000) { setError(tx.limits); return false; }
    for (const [key, url] of Object.entries(input.homepageLinks)) {
      if (url === original.current.homepageLinks[key] || !url) continue;
      try { const parsed = new URL(url); if (!/^https?:$/.test(parsed.protocol) || parsed.username || parsed.password || url.length > 2000) throw new Error(); }
      catch { setError(tx.homepageInvalid); return false; }
    }
    if (input.boundaries.map(v => v.text).join("\n") !== original.current.boundaries.map(v => v.text).join("\n") && input.boundaries.length > 30) { setError(tx.limits); return false; }
    return true;
  };
  const next = () => { if (!locked.current && valid(step)) { setError(null); setStep(step + 1); } };
  const save = async () => {
    if (locked.current) return;
    if (!scopeIsCurrent(scope.current) || (editing.current && state.ready && !state.profiles.some(p => p.id === editing.current?.id && p.revision === editing.current?.revision))) { setError(tx.stale); return; }
    if (!valid(0) || !valid(2) || !valid(3)) return;
    locked.current = true; setBusy(true); setError(null);
    try {
      await saveProfile(input, editing.current);
      // Creation deliberately selects the new profile; editing never changes scope.
      if (alive.current && (!existing || scopeIsCurrent(scope.current))) onClose();
    } catch (err) { if (alive.current) setError(scopeIsCurrent(scope.current) ? err : tx.stale); }
    finally { locked.current = false; if (alive.current) setBusy(false); }
  };
  const platformOptions = [...tx.platformOptions, ...[...new Set([...original.current.platforms, ...input.platforms])].filter(value => !tx.platformOptions.some(o => o.value === value)).map(value => ({ value, label: value }))];
  return <Modal title={existing ? `${tx.edit} · ${existing.name}` : tx.create} tx={common} onClose={close} footer={<>
    {step > 0 && <Button disabled={busy} data-action="profile-back" onClick={() => { setError(null); setStep(Math.max(0, step - 1)); }}>{tx.previous}</Button>}
    <Button disabled={busy} data-action="profile-cancel" onClick={close}>{common.cancel}</Button>
    {step === 1 && <Button disabled={busy} data-action="profile-skip" onClick={next}>{tx.skip}</Button>}
    {!existing && step === 3 && <span className="cf-profile-charge-notice">{tx.directCharge}</span>}
    {step < 3 ? <Button variant="primary" disabled={busy} data-action="profile-next" onClick={next}>{tx.next}</Button> : <Button variant="primary" disabled={busy} aria-busy={busy} data-action="save-profile" onClick={() => void save()}>{existing ? common.save : tx.finish}</Button>}
  </>}>
    <div ref={root} className="cf-profile-form" data-profile-editor data-profile-step={step}>
      <ol ref={heading} tabIndex={-1} className="cf-profile-progress" aria-label={existing ? tx.edit : tx.create}>{tx.steps.map((title, index) => <li key={title} aria-current={step === index ? "step" : undefined} data-complete={step > index}>{index + 1}. {title}</li>)}</ol>
      <ErrorNote error={error} tx={common} />
      <fieldset disabled={busy} className="cf-profile-fields">
        {step === 0 && <>
          {field(tx.name, input.name, name => patch({ name }), false, true, tx.namePlaceholder, 100)}
          <div className="cf-profile-choice-field"><span>{tx.platforms}</span><div className="cf-profile-chips cf-profile-platform-chips" role="group" aria-label={tx.platforms}>{platformOptions.map(option => <Button key={option.value} size="sm" aria-pressed={input.platforms.includes(option.value)} onClick={() => { if (input.platforms.includes(option.value)) patch({ platforms: input.platforms.filter(p => p !== option.value) }); else if (input.platforms.length < 8) patch({ platforms: [...input.platforms, option.value] }); else setError(tx.limits); }}>{option.label}</Button>)}</div></div>
          <div className="cf-profile-choice-field"><span>{tx.stage}</span><SegmentedControl className="cf-profile-stage-choice" label={tx.stage} value={input.stage} options={[{ value: "new", label: tx.newAccount }, { value: "existing", label: tx.existing }]} onChange={stage => patch({ stage })} /></div>
        </>}
        {step === 1 && <>
          {!input.platforms.length && <p className="cf-profile-hint">{tx.noPlatforms}</p>}
          {input.platforms.map(platform => <div key={platform}>{field(`${platformOptions.find(o => o.value === platform)?.label ?? platform} · ${tx.homepage}`, input.homepageLinks[homepageKey(platform, original.current.homepageLinks)] ?? "", value => patch({ homepageLinks: { ...input.homepageLinks, [homepageKey(platform, original.current.homepageLinks)]: value } }), false, false, tx.homepagePlaceholder)}</div>)}
        </>}
        {step === 2 && <>
          {field(tx.direction, input.direction ?? "", value => patch({ direction: value }), false, true, tx.directionPlaceholder)}
          {choices(tx.goal, tx.goalOptions, input.positioning.goal.text, value => position("goal", value))}
          {choices(tx.format, tx.formatOptions, input.positioning.format.text, value => position("format", value))}
          {field(tx.resources, input.positioning.resources.text, value => position("resources", value), true)}
        </>}
        {step === 3 && <>
          {field(tx.creativePreferences, input.creativePreferences ?? "", creativePreferences => patch({ creativePreferences }), true)}
          <div className="cf-profile-choice-field"><span>{tx.tone}</span><div className="cf-profile-chips" role="group" aria-label={tx.tone}>{tx.toneOptions.map(option => <Button size="sm" key={option.value} aria-pressed={tokens(input.positioning.tone?.text ?? "").includes(option.value)} onClick={() => { const value = toggleText(input.positioning.tone?.text ?? "", option.value); if (value.length <= 2000) position("tone", value); else setError(tx.limits); }}>{option.label}</Button>)}</div><p className="cf-profile-existing">{displayPreferences(input.positioning.tone?.text ?? "") || tx.notSet}</p></div>
          <Field label={tx.style}><Select aria-label={tx.style} value={input.styleId ?? ""} onChange={e => patch({ styleId: e.currentTarget.value || null })}><option value="">{tx.noStyle}</option>{input.styleId && !styles.some(s => s.name === input.styleId) && <option value={input.styleId}>{input.styleId}</option>}{styles.map(style => <option key={style.name} value={style.name}>{style.name}</option>)}</Select></Field>
          {styleError && <p role="status" className="cf-profile-hint">{tx.stylesUnavailable}</p>}
          {field(tx.boundaries, boundaryText, value => { setBoundaryText(value); if (value === original.current.boundaries.map(v => v.text).join("\n")) patch({ boundaries: structuredClone(original.current.boundaries) }); else patch({ boundaries: [...new Set(value.split(/\r?\n/).map(v => v.trim()).filter(Boolean))].map(text => structuredClone(original.current.boundaries.find(v => v.text === text) ?? sourced(text))) }); }, true)}
        </>}
      </fieldset>
    </div>
  </Modal>;
}
