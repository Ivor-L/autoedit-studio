// The presenter step of a project: avatar, language and voice for the project's script → one paid presenter job.
import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconMic, IconPerson } from "../../components/icons";
import { cloud, type Avatar } from "./cloud";
import { ErrorNote } from "./FactoryParts";
import { goToPage, idempotencyKey, usePolled } from "./shared";
import { recordPresenterJob } from "./flows";
import type { FactoryText } from "./text";

type Language = "zh-CN" | "yue";
type VoiceMode = "avatar" | "upload";
const LANGUAGES: Language[] = ["zh-CN", "yue"];
const VOICES: VoiceMode[] = ["avatar", "upload"];

export function avatarThumb(avatar: Avatar): { image?: string; video?: string } {
  if (avatar.imageUrl) return { image: avatar.imageUrl };
  if (avatar.avatar) return { image: avatar.avatar };
  return avatar.videoUrl ? { video: avatar.videoUrl } : {};
}

export function PresenterForm({ tx, script, initialAvatarId, projectId, onAvatarChange, onSubmitted }: {
  tx: FactoryText;
  /** The project's script; edited in the script step above. */
  script: string;
  initialAvatarId?: string;
  projectId: string;
  onAvatarChange?: (avatarId: string) => void;
  onSubmitted: (jobId: string) => void;
}) {
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [avatarId, setAvatarId] = useState(initialAvatarId ?? "");
  const [language, setLanguage] = useState<Language>("zh-CN");
  const [voice, setVoice] = useState<VoiceMode>("avatar");
  const [sample, setSample] = useState<File | null>(null);
  // A retried submit reuses the already uploaded sample, so the request body stays identical.
  const uploaded = useRef<{ file: File; url: string } | null>(null);
  const sampleInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The key belongs to this form's inputs: resubmitting after a failure reuses it, any edit renews it.
  const key = useRef(idempotencyKey());
  const renew = () => { key.current = idempotencyKey(); };
  const sentScript = useRef(script);
  if (sentScript.current !== script) { sentScript.current = script; renew(); }
  const list = avatars.data ?? [];
  const avatar = list.find((item) => item.id === avatarId);
  const chosen = avatar ? avatarId : "";
  const useSample = voice === "upload";
  // The avatar's bound voice is used unless a sample is uploaded; without either there is no voice.
  const voiceMissing = Boolean(avatar && !avatar.voiceUrl && !(useSample && sample));
  const canSubmit = Boolean(script.trim() && chosen && !voiceMissing && !(useSample && !sample) && !busy);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      let voiceUrl: string | undefined;
      if (useSample && sample) {
        if (uploaded.current?.file !== sample) uploaded.current = { file: sample, url: (await cloud.upload("audio", sample)).url };
        voiceUrl = uploaded.current.url;
      }
      const job = await cloud.submitPresenterJob({
        avatarId: chosen,
        script: script.trim(),
        language,
        ...(voiceUrl ? { voiceUrl } : {}),
        idempotencyKey: key.current,
      });
      await recordPresenterJob(projectId, job.jobId);
      onSubmitted(job.jobId);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="cf-presenter-form">
      <div className="autoedit-field">
        <span>{tx.presenterAvatar}</span>
        <ErrorNote error={avatars.error} tx={tx} />
        {avatars.data && list.length === 0 ? (
          <button type="button" className="cf-link" onClick={() => goToPage("avatars")}>
            {tx.goAddAvatar}
          </button>
        ) : null}
        <div className="cf-avatar-pick" role="radiogroup" aria-label={tx.presenterAvatar}>
          {list.map((avatar) => {
            const thumb = avatarThumb(avatar);
            return (
              <button
                key={avatar.id}
                type="button"
                role="radio"
                aria-checked={chosen === avatar.id}
                className={chosen === avatar.id ? "selected" : ""}
                onClick={() => { setAvatarId(avatar.id); onAvatarChange?.(avatar.id); renew(); }}
              >
                <span className="cf-avatar-thumb">
                  {thumb.image ? <img src={thumb.image} alt="" loading="lazy" /> : null}
                  {thumb.video ? <video src={thumb.video} muted playsInline preload="metadata" /> : null}
                  {!thumb.image && !thumb.video ? <IconPerson size={18} aria-hidden /> : null}
                </span>
                <span className="cf-avatar-name">{avatar.name}</span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="cf-modal-row">
        <div className="autoedit-field">
          <span>{tx.presenterLanguage}</span>
          <div className="cf-toggles" role="radiogroup" aria-label={tx.presenterLanguage}>
            {LANGUAGES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={language === value}
                className={language === value ? "selected" : ""}
                onClick={() => { setLanguage(value); renew(); }}
              >
                {tx.languages[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="autoedit-field">
          <span>{tx.presenterVoice}</span>
          <div className="cf-toggles" role="radiogroup" aria-label={tx.presenterVoice}>
            {VOICES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={voice === value}
                className={voice === value ? "selected" : ""}
                onClick={() => { setVoice(value); renew(); }}
              >
                {tx.voices[value]}
              </button>
            ))}
          </div>
          {useSample ? (
            <div className="cf-file">
              <Button onClick={() => sampleInput.current?.click()}>{tx.chooseFile}</Button>
              <span className="cf-file-name">{sample?.name ?? ""}</span>
              <input
                ref={sampleInput}
                type="file"
                accept="audio/*"
                hidden
                aria-label={tx.voices.upload}
                onChange={(event) => {
                  setSample(event.currentTarget.files?.[0] ?? null);
                  renew();
                  event.currentTarget.value = "";
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
      {voiceMissing ? <p className="dest-row-meta" role="status">{tx.voiceMissing}</p> : null}
      <ErrorNote error={error} tx={tx} />
      <div className="cf-step-foot">
        <Button
          variant="primary"
          disabled={!canSubmit}
          title={script.trim() ? undefined : tx.needsScript}
          data-action="submit-presenter"
          onClick={() => void submit()}
        >
          <IconMic size={14} aria-hidden /> {busy ? tx.submitting : tx.toPresenter}
        </Button>
      </div>
    </div>
  );
}
