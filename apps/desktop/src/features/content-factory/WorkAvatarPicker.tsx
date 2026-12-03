import { useRef, useState } from "react";
import { Button } from "../../components/ui";
import { IconCheck, IconPerson } from "../../components/icons";
import type { Avatar } from "./cloud";
import { ErrorNote, Modal, useHoverVideo } from "./FactoryParts";
import { AVATARS_SHOWN, avatarThumb } from "./PresenterForm";
import type { FactoryText } from "./text";
import { useWorkText } from "./workText";
import { useWorkPresenterText } from "./workPresenterText";

/** Keep six actual cards, including a selection made from the full library. */
function visibleAvatars(avatars: Avatar[], selectedId?: string) {
  const shown = avatars.slice(0, AVATARS_SHOWN);
  const selected = avatars.find(item => item.id === selectedId);
  if (selected && !shown.includes(selected)) shown[shown.length - 1] = selected;
  return shown;
}

export function WorkAvatarPicker({ avatars, value, loading, error, disabled, tx, onChange, onRetry }: {
  avatars: Avatar[]; value?: string; loading: boolean; error: unknown; disabled: boolean; tx: FactoryText;
  onChange: (id: string) => void; onRetry: () => void;
}) {
  const text = useWorkPresenterText(), wtx = useWorkText();
  const [browsing, setBrowsing] = useState(false);
  const moreButton = useRef<HTMLButtonElement>(null);
  const close = () => { setBrowsing(false); moreButton.current?.focus(); };
  const pick = (id: string) => { if (!disabled) { onChange(id); if (browsing) close(); } };
  const shown = visibleAvatars(avatars, value);
  return <section className="work-avatar-picker" aria-label={wtx.pickAvatar}>
    <span className="work-presenter-label">{wtx.pickAvatar}</span>
    {loading ? <p role="status">{text.loadingAvatars}</p> : null}
    {error ? <div><ErrorNote error={error} tx={tx} /><Button size="sm" data-action="retry-work-avatars" disabled={disabled || loading} onClick={onRetry}>{wtx.retry}</Button></div> : null}
    {!loading && !error && !avatars.length ? <p>{wtx.noAvatars}</p> : null}
    {value && !loading && !avatars.some(item => item.id === value) ? <p role="status">{text.unavailableAvatar}</p> : null}
    <div className="cf-avatar-pick work-avatar-grid" role="radiogroup" aria-label={wtx.pickAvatar}>
      {shown.map(avatar => <AvatarCard key={avatar.id} avatar={avatar} selected={value === avatar.id} disabled={disabled} onPick={() => pick(avatar.id)} />)}
    </div>
    {avatars.length > AVATARS_SHOWN ? <Button ref={moreButton} size="sm" className="work-avatar-more" data-action="more-avatars" disabled={disabled} onClick={() => setBrowsing(true)}>{tx.moreAvatars} (+{avatars.length - shown.length})</Button> : null}
    {browsing ? <Modal title={tx.chooseAvatar} tx={tx} wide onClose={close} footer={<Button onClick={close}>{tx.cancel}</Button>}>
      <div className="cf-avatar-pick cf-avatar-pick-all work-avatar-grid work-avatar-grid-all" role="radiogroup" aria-label={tx.chooseAvatar}>
        {avatars.map(avatar => <AvatarCard key={avatar.id} avatar={avatar} selected={value === avatar.id} disabled={disabled} onPick={() => pick(avatar.id)} />)}
      </div>
    </Modal> : null}
  </section>;
}

function AvatarCard({ avatar, selected, disabled, onPick }: { avatar: Avatar; selected: boolean; disabled: boolean; onPick: () => void }) {
  const thumb = avatarThumb(avatar), hover = useHoverVideo(), text = useWorkPresenterText();
  const preview = avatar.videoUrl ?? thumb.video;
  return <Button variant="ghost" type="button" role="radio" aria-checked={selected} disabled={disabled}
    className={`work-avatar-option${selected ? " selected" : ""}`} onClick={onPick}
    onMouseEnter={hover.onMouseEnter} onMouseLeave={hover.onMouseLeave} onFocus={hover.onMouseEnter} onBlur={hover.onMouseLeave}>
    <span className="cf-avatar-thumb">
      {thumb.image ? <img src={thumb.image} alt="" loading="lazy" /> : null}
      {preview ? <video ref={hover.ref} src={preview} poster={thumb.image} muted playsInline loop preload="metadata" /> : null}
      {!thumb.image && !preview ? <IconPerson size={24} aria-hidden /> : null}
      {selected ? <span className="work-avatar-selected" aria-label={text.selected}><IconCheck size={14} aria-hidden /></span> : null}
    </span>
    <span className="cf-avatar-name">{avatar.name}</span>
  </Button>;
}
