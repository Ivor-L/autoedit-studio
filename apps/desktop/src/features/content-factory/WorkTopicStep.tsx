import { Field, Textarea } from "../../components/ui";
import type { Inspiration } from "./cloud";
import type { ContentProject } from "./store";
import { recordWorkStep, updateWorkTopic, workTopic } from "./WorkModel";
import { useWorkText } from "./workText";
import { useWorkTopicText } from "./workTopicText";
export const WORK_REFERENCE_INSPECT = "nexcut-inspect-inspiration";
export type WorkReferenceInspiration = Inspiration;
export function inspectWorkReference(inspirationId: string): void {
  window.dispatchEvent(new CustomEvent(WORK_REFERENCE_INSPECT, { detail: { inspirationId } }));
}
export function WorkTopicStep({ project }: { project: ContentProject }) {
  const tx = useWorkText(), text = useWorkTopicText(), topic = workTopic(project);
  return <div className="work-topic-step" data-work-topic>
    <Field label={text.sentence}><Textarea rows={3} aria-label={tx.topic} data-topic-sentence maxLength={2000} placeholder={text.placeholder} value={topic.title}
      onChange={event => { updateWorkTopic(project.id, { title: event.currentTarget.value }); recordWorkStep(project.id, "topic", event.currentTarget.value.trim() ? "done" : "idle", event.currentTarget.value.trim()); }} /></Field>
  </div>;
}
