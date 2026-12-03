// 数字人形象: the account's avatars. Image avatars show the picture, video avatars play on hover.
import { useState } from "react";
import { Button } from "../../components/ui";
import { IconMic, IconPerson, IconPlus } from "../../components/icons";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { cloud, type Avatar } from "./cloud";
import { ConfirmDelete, ErrorNote, PageHead, useHoverVideo } from "./FactoryParts";
import { NewAvatarModal } from "./NewAvatarModal";
import { avatarThumb } from "./PresenterForm";
import { usePolled } from "./shared";
import { startProjectWithAvatar } from "./flows";
import { useFactoryText, type FactoryText } from "./text";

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
        {showInitialSkeleton(avatars.loading, Boolean(avatars.data), avatars.error ?? actionError) ? <FactorySkeleton variant="grid" count={4} className="cf-factory-skeleton-avatars" /> : null}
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
            onClick={() => void startProjectWithAvatar(avatar.id)}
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
