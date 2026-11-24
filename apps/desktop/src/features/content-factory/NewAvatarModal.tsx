// New avatar dialog, opened from the avatars page and from a project's presenter step.
import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { cloud, type Avatar } from "./cloud";
import { ErrorNote, Modal } from "./FactoryParts";
import type { FactoryText } from "./text";

type AvatarType = Avatar["sourceType"];
const TYPES: AvatarType[] = ["IMAGE", "VIDEO"];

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
export function NewAvatarModal({ tx, onClose, onCreated }: { tx: FactoryText; onClose: () => void; onCreated: (avatar: Avatar) => void }) {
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
