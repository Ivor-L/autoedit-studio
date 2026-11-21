// 数字人形象: the account's avatars. Image avatars show the picture, video avatars play on hover.
import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconMic, IconPerson, IconPlus } from "../../components/icons";
import { SkeletonGrid } from "../autoedit/Skeleton";
import { cloud, type Avatar } from "./cloud";
import { ConfirmDelete, ErrorNote, Modal, PageHead, useHoverVideo } from "./FactoryParts";
import { avatarThumb } from "./PresenterModal";
import { goToPage, usePolled } from "./shared";
import { setFactoryFocus } from "./store";
import { useFactoryText, type FactoryText } from "./text";

type AvatarType = Avatar["sourceType"];
const TYPES: AvatarType[] = ["IMAGE", "VIDEO"];

export function AvatarsPage() {
  const tx = useFactoryText();
  const avatars = usePolled(() => cloud.listAvatars(), 0, "avatars");
  const [creating, setCreating] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const remove = async (id: string) => {
    setActionError(null);
    try {
      await cloud.deleteAvatar(id);
      avatars.setData((current) => (current ?? []).filter((item) => item.id !== id));
    } catch (error) {
      setActionError(error);
    }
  };
  const list = avatars.data ?? [];
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame-wide">
        <PageHead title={tx.avatarsTitle}>
          <Button variant="primary" onClick={() => setCreating(true)}>
            <IconPlus size={14} aria-hidden /> {tx.newAvatar}
          </Button>
        </PageHead>
        <ErrorNote error={avatars.error ?? actionError} tx={tx} />
        {avatars.loading ? <SkeletonGrid count={8} gridClass="cf-video-grid" cardClass="cf-skel-video" /> : null}
        {avatars.data && list.length === 0 ? <p className="dest-row-meta cf-empty">{tx.avatarsEmpty}</p> : null}
        <div className="cf-video-grid">
          {list.map((avatar) => (
            <AvatarCard key={avatar.id} avatar={avatar} tx={tx} onDelete={() => void remove(avatar.id)} />
          ))}
        </div>
      </div>
      {creating ? (
        <NewAvatarModal
          tx={tx}
          onClose={() => setCreating(false)}
          onCreated={(avatar) => {
            setCreating(false);
            avatars.setData((current) => [avatar, ...(current ?? []).filter((item) => item.id !== avatar.id)]);
          }}
        />
      ) : null}
    </div>
  );
}

function AvatarCard({ avatar, tx, onDelete }: { avatar: Avatar; tx: FactoryText; onDelete: () => void }) {
  const hover = useHoverVideo();
  const video = avatar.sourceType === "VIDEO" ? avatar.videoUrl : undefined;
  const image = video ? undefined : avatarThumb(avatar).image;
  return (
    <article className="autoedit-job cf-video-card done" onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave}>
      <div className="autoedit-job-thumb">
        {image ? <img src={image} alt="" loading="lazy" /> : null}
        {video ? <video ref={hover.ref} src={video} poster={avatarThumb(avatar).image} muted loop playsInline preload="metadata" /> : null}
        {!image && !video ? <IconPerson size={22} aria-hidden /> : null}
        <span className="autoedit-chip cf-chip">{tx.avatarTypes[avatar.sourceType] ?? avatar.sourceType}</span>
        <div className="autoedit-job-actions">
          <button
            type="button"
            className="autoedit-act primary"
            onClick={() => {
              setFactoryFocus({ avatarId: avatar.id });
              goToPage("presenter");
            }}
          >
            <IconMic size={14} aria-hidden /> {tx.toPresenter}
          </button>
          <ConfirmDelete tx={tx} onConfirm={onDelete} />
        </div>
      </div>
      <div className="autoedit-job-body">
        <strong className="autoedit-job-title">{avatar.name}</strong>
      </div>
    </article>
  );
}

function FilePick({ label, accept, file, tx, onPick }: {
  label: string;
  accept: string;
  file: File | null;
  tx: FactoryText;
  onPick: (file: File | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="autoedit-field">
      <span>{label}</span>
      <div className="cf-file">
        <Button onClick={() => input.current?.click()}>{tx.chooseFile}</Button>
        <span className="cf-file-name">{file?.name ?? ""}</span>
        <input
          ref={input}
          type="file"
          accept={accept}
          hidden
          aria-label={label}
          onChange={(event) => {
            onPick(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = "";
          }}
        />
      </div>
    </div>
  );
}

/** New avatar: an image avatar needs its image and a voice; a video avatar needs a cover image and the video. */
function NewAvatarModal({ tx, onClose, onCreated }: { tx: FactoryText; onClose: () => void; onCreated: (avatar: Avatar) => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState<AvatarType>("IMAGE");
  const [image, setImage] = useState<File | null>(null);
  const [video, setVideo] = useState<File | null>(null);
  const [voice, setVoice] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const isVideo = type === "VIDEO";
  const ready = Boolean(name.trim() && image && (isVideo ? video : voice));
  const submit = async () => {
    if (!ready || !image) return;
    setError(null);
    try {
      setBusy(tx.uploading);
      const imageUrl = (await cloud.upload("image", image)).url;
      const videoUrl = isVideo && video ? (await cloud.upload("video", video)).url : undefined;
      const voiceUrl = voice ? (await cloud.upload("audio", voice)).url : undefined;
      setBusy(tx.creating);
      const avatar = await cloud.createAvatar({
        name: name.trim(),
        sourceType: type,
        imageUrl,
        ...(videoUrl ? { videoUrl } : {}),
        ...(voiceUrl ? { voiceUrl } : {}),
      });
      onCreated(avatar);
    } catch (err) {
      setError(err);
      setBusy(null);
    }
  };
  return (
    <Modal
      title={tx.newAvatar}
      tx={tx}
      onClose={onClose}
      footer={
        <>
          {busy ? <span className="dest-row-meta autoedit-dialog-note" aria-live="polite">{busy}</span> : null}
          <Button onClick={onClose}>{tx.cancel}</Button>
          <Button variant="primary" disabled={!ready || busy !== null} onClick={() => void submit()}>
            {tx.create}
          </Button>
        </>
      }
    >
      <label className="autoedit-field">
        <span>{tx.avatarName}</span>
        <input className="autoedit-input" autoFocus value={name} onChange={(event) => setName(event.currentTarget.value)} />
      </label>
      <div className="autoedit-field">
        <span>{tx.avatarType}</span>
        <div className="cf-toggles" role="radiogroup" aria-label={tx.avatarType}>
          {TYPES.map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={type === value}
              className={type === value ? "selected" : ""}
              onClick={() => setType(value)}
            >
              {tx.avatarTypes[value]}
            </button>
          ))}
        </div>
      </div>
      <FilePick label={isVideo ? tx.avatarCover : tx.avatarImage} accept="image/*" file={image} tx={tx} onPick={setImage} />
      {isVideo ? <FilePick label={tx.avatarVideo} accept="video/*" file={video} tx={tx} onPick={setVideo} /> : null}
      <FilePick label={isVideo ? tx.avatarVoiceOptional : tx.avatarVoice} accept="audio/*" file={voice} tx={tx} onPick={setVoice} />
      <ErrorNote error={error} tx={tx} />
    </Modal>
  );
}
