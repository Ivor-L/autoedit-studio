import { useEffect, useMemo, useState } from "react";
import { Button, Panel } from "../../components/ui";
import { IconBookOpen } from "../../components/icons";
import { ErrorNote, Modal } from "./FactoryParts";
import { listMemoryFiles, MEMORY_GROUPS, memoryGroup, memoryTitle, readMemoryFile, type MemoryFile } from "./memory";
import { useProfileMemoryText } from "./profileMemoryText";
import { useFactoryText } from "./text";

/** Account-level memory from recordings, shown on the Profiles page; every profile writes with it. */
export function ProfileMemoryPanel({ accountId }: { accountId: string | null }) {
  const tx = useProfileMemoryText();
  const [files, setFiles] = useState<MemoryFile[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    setFiles(null);
    if (!accountId) return;
    const controller = new AbortController();
    listMemoryFiles(controller.signal).then(setFiles, () => { if (!controller.signal.aborted) setFiles([]); });
    return () => controller.abort();
  }, [accountId]);
  if (!accountId || files === null) return null;
  const counts = MEMORY_GROUPS.filter(group => group !== "me" && group !== "other")
    .map(group => [group, files.filter(file => memoryGroup(file.path) === group).length] as const)
    .filter(([, count]) => count > 0);
  const latest = files.reduce((max, file) => file.updatedAt > max ? file.updatedAt : max, "");
  return <>
    <Panel className="cf-profile-memory" data-profile-memory>
      <span className="cf-profile-icon" aria-hidden><IconBookOpen size={20} /></span>
      <div>
        <p><strong>{tx.title}</strong></p>
        <small>{files.length ? counts.map(([group, count]) => `${tx.groups[group]} ${count}`).join(" · ") || tx.groups.me : tx.empty}</small>
        {latest && <small className="cf-profile-memory-time">{tx.updated} {new Date(latest).toLocaleDateString()}</small>}
      </div>
      {files.length > 0 && <Button data-action="open-profile-memory" onClick={() => setOpen(true)}>{tx.open}</Button>}
    </Panel>
    {open && <ProfileMemoryDialog files={files} onClose={() => setOpen(false)} />}
  </>;
}

function ProfileMemoryDialog({ files, onClose }: { files: MemoryFile[]; onClose: () => void }) {
  const tx = useProfileMemoryText(), common = useFactoryText();
  const [selected, setSelected] = useState(files.find(file => file.path === "USER.md")?.path ?? files[0]?.path ?? "");
  const [content, setContent] = useState<string | null>(null), [error, setError] = useState<unknown>(null);
  const grouped = useMemo(() => MEMORY_GROUPS.map(group => [group, files.filter(file => memoryGroup(file.path) === group)
    .sort((a, b) => group === "journal" || group === "ideas" ? b.path.localeCompare(a.path) : a.path.localeCompare(b.path))] as const)
    .filter(([, list]) => list.length > 0), [files]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    setContent(null); setError(null);
    readMemoryFile(selected, controller.signal).then(file => setContent(file.content), err => { if (!controller.signal.aborted) setError(err); });
    return () => controller.abort();
  }, [selected]);
  return <Modal title={tx.title} tx={common} wide onClose={onClose} footer={<Button onClick={onClose}>{common.close}</Button>}>
    <div className="cf-memory-browser selectable" data-memory-browser>
      <nav aria-label={tx.title}>
        {grouped.map(([group, list]) => <section key={group}>
          <h4>{tx.groups[group]}</h4>
          {list.map(file => <Button key={file.path} variant="ghost" aria-current={file.path === selected ? "true" : undefined}
            data-memory-file={file.path} onClick={() => setSelected(file.path)}>{file.path === "USER.md" ? tx.groups.me : file.path === "MEMORY.md" ? tx.recent : memoryTitle(file.path)}</Button>)}
        </section>)}
      </nav>
      <article>
        <ErrorNote error={error} tx={common} />
        {!error && (content === null ? <p className="cf-meta">{selected ? tx.loading : tx.pick}</p> : <pre>{content}</pre>)}
      </article>
    </div>
  </Modal>;
}
