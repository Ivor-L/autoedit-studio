import { useRef } from "react";
import { Field, Textarea } from "../../components/ui";
import type { Inspiration } from "./cloud";
import type { ContentProject, WorkTopicBrief } from "./store";
import { recordWorkStep, updateWorkTopic, workTopic } from "./WorkModel";
import { useWorkText } from "./workText";
import { useWorkTopicText } from "./workTopicText";
export const WORK_REFERENCE_INSPECT = "nexcut-inspect-inspiration";
export type WorkReferenceInspiration = Inspiration;
export function inspectWorkReference(inspirationId: string): void {
  window.dispatchEvent(new CustomEvent(WORK_REFERENCE_INSPECT, { detail: { inspirationId } }));
}
export function WorkTopicStep({ project }: { project: ContentProject; inspirations?: Inspiration[]; referenceError?: string | null; referenceLoading?: boolean; onReloadReferences?: () => void; onInspect?: (id: string) => void }) {
  const tx = useWorkText(), text = useWorkTopicText(), topic = workTopic(project);
  const baseline = useRef<WorkTopicBrief | undefined>(undefined);
  const focus = () => { baseline.current = structuredClone(workTopic(project)); };
  const change = (patch: Partial<WorkTopicBrief>) => updateWorkTopic(project.id, patch, baseline.current);
  return <div className="work-topic-step" data-work-topic>
    <Field label={text.sentence}><Textarea rows={3} aria-label={tx.topic} data-topic-field="title" data-topic-sentence maxLength={2000} placeholder={text.placeholder} value={topic.title} onFocus={focus}
      onChange={event => { change({ title: event.currentTarget.value }); recordWorkStep(project.id, "topic", event.currentTarget.value.trim() ? "done" : "idle", event.currentTarget.value.trim()); }} /></Field>
  </div>;
}
