// The presenter (口播) card's settings: the avatar (it speaks with its own voice), shown as the
// current choice with 更换 once picked, and one wide button. With 自动剪辑 on (the 成片 card's
// switch) it records the edit options too, so the edit starts by itself once the video is ready.
import { useTranslation } from "react-i18next";
import { useConfiguredQuote, quotedLabel, quoteCopy } from "../creator/useConfiguredQuote";
import { scriptStats } from "./contentModel";
import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconPerson, IconPlus, IconSparkles } from "../../components/icons";
import type { useEditChoices } from "../autoedit/EditOptions";
import { cloud, type Avatar } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
import { recordPresenterJob } from "./flows";
import { NewAvatarModal } from "./NewAvatarModal";
import { idempotencyKey, usePolled } from "./shared";
import { setLastAvatar } from "./store";
import type { FactoryText } from "./text";

/** At most this many avatars are shown in the column; the rest are picked from 更多. */
export const AVATARS_SHOWN = 6;

export function avatarThumb(avatar: Avatar): { image?: string; video?: string } {
  if (avatar.imageUrl) return { image: avatar.imageUrl };
  if (avatar.avatar) return { image: avatar.avatar };
  return avatar.videoUrl ? { video: avatar.videoUrl } : {};
}

/** The avatars shown in the column: all of up to six, else five (the chosen one among them) and 更多. */
export function shownAvatars<T extends { id: string }>(list: readonly T[], chosen: string): { shown: T[]; more: boolean } {
  if (list.length <= AVATARS_SHOWN) return { shown: [...list], more: false };
  const head = list.slice(0, AVATARS_SHOWN - 1);
  const picked = list.find((item) => item.id === chosen);
  if (picked && !head.includes(picked)) head.splice(head.length - 1, 1, picked);
  return { shown: head, more: true };
}

export function PresenterForm({ tx, script, initialAvatarId, projectId, edit, autoEdit = true, running, hasJob, onAvatarChange }: {
  tx: FactoryText;
  /** The project's script; edited in the column beside it. */
  script: string;
  initialAvatarId?: string;
  projectId: string;
  /** The 成片 card's options; recorded with the job only when `autoEdit` is on. */
  edit: ReturnType<typeof useEditChoices>;
  /** Hand the ready presenter video to smart edit by itself (the 成片 card's switch). */
  autoEdit?: boolean;
  /** A presenter or edit job of this project is still running. */
  running: boolean;
  /** The project already made (or tried) a video: the button makes a new one. */
  hasJob: boolean;
  onAvatarChange?: (avatarId: string) => void;
}) {
  const { i18n } = useTranslation();
  const qtx = quoteCopy(i18n.language);
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [avatarId, setAvatarId] = useState(initialAvatarId ?? "");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  // A picked avatar collapses to one summary row; 更换 reopens the grid.
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // The key belongs to this form's inputs: resubmitting after a failure reuses it, any edit renews it.
  const key = useRef(idempotencyKey());
  const renew = () => { key.current = idempotencyKey(); };
  const sentScript = useRef(script);
  if (sentScript.current !== script) { sentScript.current = script; renew(); }
  const list = avatars.data ?? [];
  const avatar = list.find((item) => item.id === avatarId);
  const chosen = avatar ? avatarId : "";
  const pick = (id: string) => {
    setAvatarId(id);
    setLastAvatar(id);
    onAvatarChange?.(id);
    renew();
  };
  const { shown, more } = shownAvatars(list, chosen);
  const voiceMissing = Boolean(avatar && !avatar.voiceUrl);
  const quote = useConfiguredQuote("/api/cloud/content/presenter/quote", script.trim() && chosen && !voiceMissing ? { avatarId: chosen, script: script.trim(), language: "zh-CN" } : null);
  const editingQuote = useConfiguredQuote("/api/jobs/quote", autoEdit && script.trim() && edit.choices.preset ? { durationSeconds: quote.quote?.durationSeconds ?? Math.max(1, scriptStats(script).seconds), trim: edit.choices.trim, output: edit.choices.output } : null);
  const canSubmit = Boolean(script.trim() && chosen && !voiceMissing && (!autoEdit || edit.choices.preset) && !busy && !running);
  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const job = await cloud.submitPresenterJob({ avatarId: chosen, script: script.trim(), language: "zh-CN", idempotencyKey: key.current });
      await recordPresenterJob(projectId, job.jobId, autoEdit ? { ...edit.choices } : undefined);
      renew();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const label = busy ? tx.submitting : running ? tx.states.running : hasJob ? tx.remakeFinal : autoEdit ? tx.makeFinal : tx.makePresenter;
  const summary = Boolean(avatar) && !changing;
  return (
    <div className="cf-presenter-form">
      <div className="cf-presenter-scroll">
        <div className="autoedit-field">
          <div className="cf-field-head">
            <span>{tx.presenterAvatar}</span>
            <button
              type="button"
              className="autoedit-icon-btn"
              aria-label={tx.newAvatar}
              title={tx.newAvatar}
              data-action="new-avatar"
              onClick={() => setCreating(true)}
            >
              <IconPlus size={14} aria-hidden />
            </button>
          </div>
          <ErrorNote error={avatars.error} tx={tx} />
          {summary && avatar ? <div className="cf-avatar-summary" data-avatar-summary>
            <AvatarThumb avatar={avatar} />
            <span className="cf-avatar-summary-name">{avatar.name}</span>
            <Button size="sm" variant="ghost" data-action="change-avatar" onClick={() => setChanging(true)}>{tx.changeAvatar}</Button>
          </div> : <div className="cf-avatar-pick" role="radiogroup" aria-label={tx.presenterAvatar}>
            {shown.map((item) => (
              <AvatarOption key={item.id} avatar={item} selected={chosen === item.id} onPick={() => { pick(item.id); setChanging(false); }} />
            ))}
            {more ? (
              <button type="button" className="cf-avatar-more" data-action="more-avatars" onClick={() => setBrowsing(true)}>
                <span className="cf-avatar-thumb">+{list.length - shown.length}</span>
                <span className="cf-avatar-name">{tx.moreAvatars}</span>
              </button>
            ) : null}
          </div>}
          {voiceMissing ? <p className="dest-row-meta" role="status">{tx.voiceMissing}</p> : null}
        </div>
      </div>
      <div className="cf-presenter-foot">
        <ErrorNote error={error} tx={tx} />
        <small className="cf-note">{quote.quote ? qtx.estimate : quote.error ? qtx.unavailable : qtx.waiting}</small>
        {autoEdit ? <small className="cf-note">{tx.editCloudDisclosure}</small> : null}
        {autoEdit && editingQuote.quote ? <small className="cf-note">{qtx.service} ≈ {editingQuote.quote.totalCredits} {qtx.credits} · {qtx.separate}</small> : null}
        <Button
          variant="primary"
          className="cf-make-btn"
          disabled={!canSubmit}
          title={script.trim() ? undefined : tx.needsScript}
          data-action="submit-presenter"
          onClick={() => void submit()}
        >
          <IconSparkles size={14} aria-hidden /> {quotedLabel(label, quote.quote, i18n.language)}
        </Button>
      </div>
      {creating ? (
        <NewAvatarModal
          tx={tx}
          onClose={() => setCreating(false)}
          onCreated={(created) => {
            setCreating(false);
            avatars.setData((current) => [created, ...(current ?? []).filter((item) => item.id !== created.id)]);
            pick(created.id);
          }}
        />
      ) : null}
      {browsing ? (
        <Modal title={tx.chooseAvatar} tx={tx} wide onClose={() => setBrowsing(false)} footer={<Button onClick={() => setBrowsing(false)}>{tx.cancel}</Button>}>
          <div className="cf-avatar-pick cf-avatar-pick-all" role="radiogroup" aria-label={tx.chooseAvatar}>
            {list.map((item) => (
              <AvatarOption key={item.id} avatar={item} selected={chosen === item.id} onPick={() => { pick(item.id); setBrowsing(false); setChanging(false); }} />
            ))}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

function AvatarThumb({ avatar }: { avatar: Avatar }) {
  const thumb = avatarThumb(avatar);
  return <span className="cf-avatar-thumb">
    {thumb.image ? <img src={thumb.image} alt="" loading="lazy" /> : null}
    {thumb.video ? <video src={thumb.video} muted playsInline preload="metadata" /> : null}
    {!thumb.image && !thumb.video ? <IconPerson size={18} aria-hidden /> : null}
  </span>;
}

function AvatarOption({ avatar, selected, onPick }: { avatar: Avatar; selected: boolean; onPick: () => void }) {
  const thumb = avatarThumb(avatar);
  return (
    <button type="button" role="radio" aria-checked={selected} className={selected ? "selected" : ""} onClick={onPick}>
      <span className="cf-avatar-thumb">
        {thumb.image ? <img src={thumb.image} alt="" loading="lazy" /> : null}
        {thumb.video ? <video src={thumb.video} muted playsInline preload="metadata" /> : null}
        {!thumb.image && !thumb.video ? <IconPerson size={18} aria-hidden /> : null}
      </span>
      <span className="cf-avatar-name">{avatar.name}</span>
    </button>
  );
}
