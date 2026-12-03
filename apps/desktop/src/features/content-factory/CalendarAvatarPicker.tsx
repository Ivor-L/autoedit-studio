import { useState } from "react";
import { Button, SegmentedControl } from "../../components/ui";
import { IconCheck, IconPerson } from "../../components/icons";
import type { Avatar } from "./cloud";
import type { CalendarText } from "./calendarText";

export function supportsCalendarAvatar(avatar: Avatar): boolean {
  return avatar.sourceType === "IMAGE" && Boolean(avatar.imageUrl && avatar.voiceUrl);
}

function AvatarPicture({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : <IconPerson size={24} aria-hidden />;
}

export function CalendarAvatarPicker({ avatars, value, disabled, loading, error, tx, onChange, onRetry }: {
  avatars: Avatar[]; value: string; disabled: boolean; loading: boolean; error: string | null; tx: CalendarText;
  onChange: (id: string) => void; onRetry: () => void;
}) {
  const unavailable = Boolean(value && !avatars.some((avatar) => avatar.id === value));
  return <div className="cf-calendar-avatar-field" data-calendar-avatar-picker>
    <span>{tx.avatar}</span>
    {loading ? <p role="status" className="cf-calendar-muted">{tx.loadingAvatars}</p> : null}
    {error ? <div role="alert"><span>{error}</span> <Button size="sm" disabled={disabled} onClick={onRetry}>{tx.retry}</Button></div> : null}
    {!loading && !error && !avatars.length ? <p className="cf-calendar-muted">{tx.noAvatars}</p> : null}
    {unavailable && !loading ? <p role="status" className="cf-calendar-muted">{tx.avatarUnavailable}</p> : null}
    {avatars.length ? <SegmentedControl className="cf-calendar-avatar-picker" label={tx.avatar} value={value} onChange={onChange} disabled={disabled}
      options={avatars.map((avatar) => {
        const supported = supportsCalendarAvatar(avatar);
        return { value: avatar.id, id: `calendar-avatar-${avatar.id}`, disabled: !supported, label: <>
          <span className="cf-calendar-avatar-thumb"><AvatarPicture key={avatar.imageUrl || avatar.avatar || avatar.id} src={avatar.imageUrl || avatar.avatar} />
            {value === avatar.id ? <span className="cf-calendar-avatar-check"><IconCheck size={14} aria-hidden /></span> : null}
          </span>
          <span className="cf-calendar-avatar-name">{avatar.name}</span>
          {!supported ? <span className="cf-calendar-avatar-reason">{avatar.sourceType !== "IMAGE" ? tx.unsupportedAvatar : !avatar.voiceUrl ? tx.avatarNeedsVoice : tx.avatarNeedsPhoto}</span> : null}
        </> };
      })} /> : null}
  </div>;
}
