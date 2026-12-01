import { useState } from "react";
import { Button, Field, Input, Select, Textarea } from "../../components/ui";
import { api } from "../../lib/api";
import { assertProfileScope, profileScope } from "./profileScope";
import { styleDistillPrompt } from "./contentModel";
import { startAgentTask } from "./shared";
import { saveProfile } from "./profileStore";
import { profileInput, type CreatorProfile } from "./profiles";
import { useIterationText } from "./iterationText";
export interface ProfileStyleDraft { mode: "asset" | "samples" | "homepage"; samples: string; tones: string[] }
/** Baseline profile is saved first. Optional local distillation failure never rolls it back. */
export async function prepareProfileStyle(profile: CreatorProfile, draft: ProfileStyleDraft): Promise<void> {
  if (draft.mode !== "samples" || !draft.samples.trim()) return;
  const scope = profileScope(), styleName = `${profile.name.slice(0, 70)}-${profile.id.slice(-8)}`;
  const account = await api.nexcutAccountStatus(); assertProfileScope(scope);
  if (!account.loggedIn || account.user?.id !== scope.accountId) throw new DOMException("Account changed", "AbortError");
  await api.createNexcutStyle(styleName); assertProfileScope(scope);
  await api.addNexcutStyleText(styleName, profile.name, draft.samples.trim()); assertProfileScope(scope);
  await saveProfile({ ...profileInput(profile), styleId: styleName }, profile); assertProfileScope(scope);
  const started = await startAgentTask(styleDistillPrompt({ name: styleName, pastedText: true }));
  if (!started) throw new Error("Style samples saved; local distillation did not start");
}
export function ProfileStyleSetup({ existingAccount, value, onChange }: { existingAccount: boolean; value: ProfileStyleDraft; onChange: (value: ProfileStyleDraft) => void }) {
  const tx = useIterationText(), [error, setError] = useState<string | null>(null);
  return <section data-profile-style-setup><Field label={tx.style}><Select aria-label={tx.styleSource} value={value.mode} onChange={e => onChange({ ...value, mode: e.currentTarget.value as ProfileStyleDraft["mode"] })}>
    <option value="asset">{tx.builtin}</option><option value="samples">{tx.uploadSamples}</option>{existingAccount ? <option value="homepage">{tx.fromHomepage}</option> : null}
  </Select></Field>
  {value.mode === "samples" ? <><Textarea aria-label={tx.uploadSamples} value={value.samples} onChange={e => onChange({ ...value, samples: e.currentTarget.value })} />
    <Input type="file" accept=".txt,.md,text/plain,text/markdown" aria-label={tx.uploadSamples} onChange={e => {
      const file = e.currentTarget.files?.[0]; if (!file) return;
      if (file.size > 100000) { setError(tx.sampleTooLarge); return; }
      void file.text().then(samples => { setError(null); onChange({ ...value, samples }); }).catch(err => setError(String(err)));
    }} />{error ? <p role="alert">{error}</p> : null}</> : null}
  {value.mode === "homepage" ? <p className="iteration-status">{tx.homepageEnhance}</p> : null}
  <Field label={tx.tone}><Input aria-label={tx.tone} value={value.tones.join(", ")} onChange={e => onChange({ ...value, tones: [...new Set(e.currentTarget.value.split(/[,，、]/).map(s => s.trim()).filter(Boolean))] })} /></Field>
  </section>;
}
