// Inspect the owned collected note without creating a project or changing its evidence.
import { useEffect, useState } from "react";
import { Button } from "../../components/ui";
import type { TopicSource } from "./discovery";
import { cloud } from "./cloud";
import { ErrorNote, Modal, openExternal } from "./FactoryParts";
import { FactorySkeleton } from "./FactorySkeleton";
import { InspirationDetail } from "./InspirationDetail";
import { usePolled } from "./shared";
import { useFactoryText } from "./text";
import { useDiscoveryText } from "./discoveryText";
import { LOCAL_TRANSCRIPT_EVENT } from "./localTranscription";
import { useProfileScope } from "./profileStore";

export function TopicSourceLink({ source, index }: { source: TopicSource; index?: number }) {
  const [open, setOpen] = useState(false), scope = useProfileScope();
  useEffect(() => setOpen(false), [scope.epoch]);
  return <>
    <Button size="sm" variant="ghost" className="cf-topic-source-link" data-topic-source-link={source.id}
      aria-haspopup="dialog" onClick={() => setOpen(true)}>{index !== undefined ? `${index + 1}. ` : ""}{source.title}</Button>
    {open ? <TopicSourceNote key={source.id} source={source} onClose={() => setOpen(false)} /> : null}
  </>;
}

function TopicSourceNote({ source, onClose }: { source: TopicSource; onClose: () => void }) {
  const tx = useFactoryText(), common = useDiscoveryText();
  const list = usePolled((signal) => cloud.getInspiration(source.id, signal));
  const note = list.data;
  useEffect(() => { const refresh = () => { void list.reload(); }; window.addEventListener(LOCAL_TRANSCRIPT_EVENT, refresh); return () => window.removeEventListener(LOCAL_TRANSCRIPT_EVENT, refresh); }, [list.reload]);
  useEffect(() => {
    // Source inspection may be nested in the alternative-angle dialog. Escape owns
    // only the top source view, not the underlying recommendation workflow.
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation(); event.preventDefault(); onClose();
    };
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [onClose]);
  return <Modal title={common.sources} tx={tx} onClose={onClose} wide footer={<Button onClick={onClose}>{tx.close}</Button>}>
    <div data-topic-source={source.id} className="cf-topic-source-note">
      {!list.data && list.loading ? <FactorySkeleton variant="compact" /> : null}
      <ErrorNote error={list.error} tx={tx} />
      {list.error ? <Button data-action="retry-topic-source" onClick={() => void list.reload()}>{tx.retry}</Button> : null}
      {note ? <InspirationDetail item={note} tx={tx} hasProject={false} onBack={onClose} readOnly /> : null}
      {!note && !list.loading && !list.error ? <>
        <h3>{source.title}</h3><p className="cf-meta">{tx.sourceGone}</p>
        <p>{source.summary}</p>
        {source.evidence === "title_only" ? <p>{common.titleOnly}</p> : null}
        {source.sourceUrl && /^https?:\/\//i.test(source.sourceUrl) ? <Button onClick={() => openExternal(source.sourceUrl)}>{tx.openSource}</Button> : null}
      </> : null}
    </div>
  </Modal>;
}
