import { useRef } from "react";
import { Field, Textarea } from "../../components/ui";
import type { Inspiration } from "./cloud";
import type { ContentProject, WorkTopicBrief } from "./store";
import { recordWorkStep, updateWorkTopic, workTopic } from "./WorkModel";
import { useWorkText } from "./workText";
import { useWorkTopicText } from "./workTopicText";
import { WorkTopicSources } from "./WorkTopicSources";
import { WorkTopicReference } from "./WorkTopicReference";
export const WORK_REFERENCE_INSPECT = "nexcut-inspect-inspiration";
export type WorkReferenceInspiration = Inspiration;
export function inspectWorkReference(inspirationId: string): void {
  window.dispatchEvent(new CustomEvent(WORK_REFERENCE_INSPECT, { detail: { inspirationId } }));
}
export function WorkTopicStep({ project, inspirations, referenceError, referenceLoading, onReloadReferences, onInspect }: { project: ContentProject; inspirations?: Inspiration[]; referenceError?: string | null; referenceLoading?: boolean; onReloadReferences?: () => void; onInspect?: (id: string) => void }) {
  const tx = useWorkText(), text = useWorkTopicText(), topic = workTopic(project);
  const baseline = useRef<WorkTopicBrief | undefined>(undefined);
  const focus = () => { baseline.current = structuredClone(workTopic(project)); };
  const change = (patch: Partial<WorkTopicBrief>) => updateWorkTopic(project.id, patch, baseline.current);
  return <div className="work-topic-step" data-work-topic>
    <WorkTopicReference project={project} inspirations={inspirations} error={referenceError} loading={referenceLoading} onReload={onReloadReferences} onInspect={onInspect ?? inspectWorkReference} />
    <Field label={text.sentence}><Textarea rows={3} aria-label={tx.topic} data-topic-field="title" data-topic-sentence maxLength={2000} placeholder={text.placeholder} value={topic.title} onFocus={focus}
      onChange={event => { change({ title: event.currentTarget.value }); recordWorkStep(project.id, "topic", event.currentTarget.value.trim() ? "done" : "idle", event.currentTarget.value.trim()); }} /></Field>
    {(["angle", "audience", "reason", "anchor"] as const).map(key => <Field label={tx[key]} key={key}><Textarea data-topic-field={key} rows={key === "reason" ? 3 : 2} maxLength={3000} value={topic[key] ?? ""} onFocus={focus} onChange={event => change({ [key]: event.currentTarget.value })} /></Field>)}
    {(["outline", "missingEvidence"] as const).map(key => <Field label={tx[key]} key={key}><Textarea data-topic-field={key} rows={3} maxLength={20000} value={topic[key].join("\n")} onFocus={focus} onChange={event => change({ [key]: event.currentTarget.value.split("\n").slice(0, 20).map(line => line.slice(0, 1000)) })} /></Field>)}
    <WorkTopicSources sources={topic.sources} onFocus={focus} onChange={sources => change({ sources })} />
    {project.topicHistory?.length ? <details data-topic-history><summary>{text.history}</summary><ol>{project.topicHistory.map((old, index) => <li key={index}><strong>{old.title}</strong>{old.angle ? <p>{old.angle}</p> : null}</li>)}</ol></details> : null}
  </div>;
}
