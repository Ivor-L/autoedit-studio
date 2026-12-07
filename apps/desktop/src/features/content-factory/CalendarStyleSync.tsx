import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui";
import { useProfileScope } from "./profileStore";
import { previewStyleCloudSync, confirmStyleCloudSync, type StyleCloudSnapshot } from "./styleCloudSync";

export function StyleCloudSync({ name }: { name: string }) {
  const scope = useProfileScope();
  return <StyleCloudSyncForm key={`${name}:${scope.accountId}:${scope.profileId}:${scope.epoch}`} name={name} />;
}
function StyleCloudSyncForm({ name }: { name: string }) {
  const { i18n } = useTranslation(), zh = i18n.language.startsWith("zh");
  const [snapshot, setSnapshot] = useState<StyleCloudSnapshot | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(false);
  const lock = useRef(false);
  const run = async (confirm: boolean) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError(""); setDone(false);
    try {
      if (confirm && snapshot) { await confirmStyleCloudSync(snapshot); setSnapshot(null); setDone(true); }
      else setSnapshot(await previewStyleCloudSync(name));
    } catch (value) { setError(value instanceof Error ? value.message : String(value)); }
    finally { lock.current = false; setBusy(false); }
  };
  return <section data-style-cloud-sync>
    <h4>{zh ? "日历写稿同步" : "Calendar writing snapshot"}</h4>
    <p>{zh ? "仅在确认后上传四段写作 DNA、最多五篇本人样本和已采用规则，供关机后的日历写稿使用。不会上传本地路径或视觉字段；以后修改需要重新同步。" : "Only after confirmation, upload four writing DNA fields, up to five owned samples and adopted rules for server calendar writing. No local paths or visual fields. Later changes require a new sync."}</p>
    <Button disabled={busy} onClick={() => void run(false)}>{zh ? "预览同步内容" : "Preview snapshot"}</Button>
    {snapshot && <div data-style-sync-preview><p>{snapshot.profileName} · {snapshot.body.samples.length} {zh ? "篇样本" : "samples"} · {snapshot.body.adjustments.length} {zh ? "条规则" : "rules"}</p>
      <details><summary>{zh ? "核对将上传的文本" : "Review text to upload"}</summary><pre>{JSON.stringify(snapshot.body, null, 2)}</pre></details>
      <Button variant="primary" disabled={busy} onClick={() => void run(true)}>{zh ? "确认上传快照" : "Confirm snapshot upload"}</Button>
      <Button disabled={busy} variant="ghost" onClick={() => setSnapshot(null)}>{zh ? "取消" : "Cancel"}</Button>
    </div>}
    {done && <p role="status">{zh ? "已同步；本地风格未被修改。" : "Synced; local style is unchanged."}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
