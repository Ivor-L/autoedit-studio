// 新建口播: script, avatar, language and voice → one paid presenter job.
import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconPerson } from "../../components/icons";
import { cloud, type Avatar } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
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

export function PresenterModal({ tx, initialScript, initialAvatarId, projectId, onClose, onSubmitted }: {
  tx: FactoryText;
  initialScript: string;
  initialAvatarId?: string;
  projectId?: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [script, setScript] = useState(initialScript);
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
      if (projectId) await recordPresenterJob(projectId, job.jobId);
      onSubmitted();
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  };
  return (
    <Modal
      title={tx.newPresenter}
      tx={tx}
      wide
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!canSubmit} onClick={() => void submit()}>
            {busy ? tx.submitting : tx.submit}
          </Button>
        </>
      }
    >
      <label className="autoedit-field">
        <span>{tx.presenterScript}</span>
        <textarea
          className="autoedit-input cf-textarea"
          rows={7}
          value={script}
          onChange={(event) => { setScript(event.currentTarget.value); renew(); }}
        />
      </label>
      <div className="autoedit-field">
        <span>{tx.presenterAvatar}</span>
        <ErrorNote error={avatars.error} tx={tx} />
        {avatars.data && list.length === 0 ? (
          <button type="button" className="cf-link" onClick={() => { onClose(); goToPage("avatars"); }}>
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
                onClick={() => { setAvatarId(avatar.id); renew(); }}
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
    </Modal>
  );
}
