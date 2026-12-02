import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { UiMessage } from "@pi-desktop/shared";
import { Button, Panel, Select } from "../../components/ui";
import { useCreatorAccount as useArtifactAccount } from "./useCreatorAccount";
import { useObserveCreatorJob, useCreatorJobStatus } from "./jobStatus";
import { engineUrl } from "../autoedit/engine";
import { jobState } from "../content-factory/contentModel";
import { useAppStore } from "../../stores/app-store";
import { ACCOUNT_EVENT } from "../autoedit/accountEvents";
import { openProject } from "../content-factory/flows";
import { factoryAcknowledged, useFactory } from "../content-factory/store";
import { CREATOR_SHELL } from "./shell";
import { CREATOR_MODULES_HIDDEN } from "../autoedit/moduleVisibility";
import { CreatorError } from "./CreatorError";
import { artifactWork, artifactSourceKey, messageWorkArtifacts, saveWorkArtifact, type ArtifactScope, type WorkArtifact } from "./workArtifacts";

const copy = {
  en: { save: "Save to Work", saved: "Open Work", add: "Add to Work", copy: "Copy", copied: "Copied", new: "New Work", target: "Save destination", saving: "Saving…", script: "Script", presenter: "Presenter", edit: "Final cut", continue: "Continue editing", pending: "Task linked — progress updates in the app" },
  zh: { save: "存为作品", saved: "打开作品", add: "加入作品", copy: "复制", copied: "已复制", new: "新作品", target: "保存到", saving: "正在保存…", script: "文案", presenter: "口播", edit: "成片", continue: "继续剪辑", pending: "已关联任务，进度由应用更新" },
};

export { useCreatorAccount as useArtifactAccount } from "./useCreatorAccount";

export function WorkArtifactCards({ message, sessionId }: { message: UiMessage; sessionId: string | null | undefined }) {
  const artifacts = messageWorkArtifacts(message);
  if (!CREATOR_SHELL || !sessionId || !artifacts.length) return null;
  return <ScopedArtifacts artifacts={artifacts} sessionId={sessionId} />;
}
function ScopedArtifacts({ artifacts, sessionId }: { artifacts: WorkArtifact[]; sessionId: string }) {
  const accountId = useArtifactAccount();
  const remote = useAppStore(state => state.sessions.find(item => item.id === sessionId)?.source);
  if (!CREATOR_SHELL || !sessionId || !accountId || remote === "remote" || remote === "pi-native" || !artifacts.length) return null;
  return <div className="work-artifact-cards">{artifacts.map(artifact => <WorkArtifactCard key={`${artifact.sourceMessageId}:${artifact.index}`}
    artifact={artifact} scope={{ accountId, sessionId }} />)}</div>;
}

export function WorkArtifactCard({ artifact, scope }: { artifact: WorkArtifact; scope: { accountId: string; sessionId: string } }) {
  const { i18n } = useTranslation(); const tx = copy[i18n.language.startsWith("zh") ? "zh" : "en"];
  const { state } = useFactory();
  const [pending, setPending] = useState(false), [copied, setCopied] = useState(false), [error, setError] = useState<unknown>(null);
  const [target, setTarget] = useState("");
  const [, redraw] = useState(0);
  const lifetime = useRef(0), locked = useRef(false);
  useEffect(() => {
    const invalidate = () => { lifetime.current++; };
    window.addEventListener(ACCOUNT_EVENT, invalidate);
    return () => { invalidate(); window.removeEventListener(ACCOUNT_EVENT, invalidate); };
  }, [scope.accountId, scope.sessionId]);
  const linked = artifactWork(scope, artifact);
  const saved = linked && factoryAcknowledged(linked.id, artifactSourceKey(scope, artifact)) ? linked : null;
  useObserveCreatorJob(scope.accountId, artifact.kind === "script" ? null : {
    kind: artifact.kind, id: artifact.jobId, title: artifact.title,
    target: saved ? { kind: "work", projectId: saved.id } : artifact.kind === "presenter" ? { kind: "conversation", sessionId: scope.sessionId } : { kind: "edit", jobId: artifact.jobId },
  });
  const presenter = useCreatorJobStatus(scope.accountId, "presenter", artifact.kind === "presenter" ? artifact.jobId : null);
  const edit = useCreatorJobStatus(scope.accountId, "edit", artifact.kind === "edit" ? artifact.jobId : null);
  const status = presenter?.status ?? edit?.status ?? (artifact.kind === "presenter" ? saved?.presenterStatus : saved?.editStatus);
  const video = artifact.kind === "presenter" ? presenter?.data.videoUrl ?? saved?.presenterVideo : engineUrl(edit?.data.video ?? saved?.editVideo);
  const statusText = status ? (i18n.language.startsWith("zh") ? { done: "已完成", failed: "失败", running: "生成中", draft: "草稿", idle: "等待中", queued: "排队中" } : { done: "Completed", failed: "Failed", running: "Generating", draft: "Draft", idle: "Waiting", queued: "Queued" })[jobState(status)] : tx.pending;
  const save = async (open: boolean) => {
    if (locked.current) return;
    locked.current = true; setPending(true); setError(null);
    const at = lifetime.current, current = () => at === lifetime.current;
    try {
      const id = await saveWorkArtifact(scope, artifact, current, target || undefined);
      if (!current()) return;
      redraw(value => value + 1); if (open) openProject(id);
    } catch (failure) { if (current()) setError(failure); }
    finally { locked.current = false; if (current()) setPending(false); }
  };
  return <div data-work-artifact={artifact.kind}><Panel className="work-artifact-card">
    <header><strong>{artifact.title}</strong><span>{tx[artifact.kind]}</span></header>
    {artifact.kind === "script" ? <p className="work-artifact-body">{artifact.body}</p> : <>
      <p className="cf-note" role="status">{statusText}</p>
      {video && status && jobState(status) === "done" ? <video className="work-artifact-video" src={video} controls playsInline preload="metadata" /> : null}
    </>}
    <footer className="work-artifact-footer">
    {!CREATOR_MODULES_HIDDEN && !saved ? <Select className="work-artifact-target" aria-label={tx.target} value={target} disabled={pending} onChange={event => setTarget(event.currentTarget.value)}>
      <option value="">{tx.new}</option>
      {state.projects.filter(project => (!project.artifactAccountId || project.artifactAccountId === scope.accountId) && (!project.calendarAccountId || project.calendarAccountId === scope.accountId)).map(project => <option key={project.id} value={project.id}>{project.title}</option>)}
    </Select> : null}
    <div className="work-artifact-actions">
      {!CREATOR_MODULES_HIDDEN ? <Button size="sm" variant={saved ? "ghost" : "primary"} disabled={pending} data-action="save-work" onClick={() => void save(!!saved)}>{pending ? tx.saving : saved ? tx.saved : target ? tx.add : tx.save}</Button> : null}
      {artifact.kind === "script" ? <Button size="sm" variant="ghost" onClick={() => void navigator.clipboard.writeText(artifact.body).then(() => setCopied(true), setError)}>{copied ? tx.copied : tx.copy}</Button>
        : !CREATOR_MODULES_HIDDEN ? <Button size="sm" disabled={pending} data-action="continue-work-edit" onClick={() => void save(true)}>{tx.continue}</Button> : null}
    </div>
    </footer>
    <CreatorError error={error} />
  </Panel></div>;
}
