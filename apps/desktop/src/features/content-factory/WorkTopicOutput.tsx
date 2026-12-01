import { Button } from "../../components/ui";
import type { ContentProject } from "./store";
import { workTopic } from "./WorkModel";
import { useWorkText } from "./workText";
import { useWorkEditorText } from "./workEditorText";
export function WorkTopicOutput({ project, onInspect }: { project: ContentProject; onInspect: (id: string) => void }) {
  const topic = workTopic(project), tx = useWorkText(), text = useWorkEditorText();
  const produced = project.steps?.some(step => step.stage === "topic" && step.status === "done") || ["breakdown", "recommendation"].includes(project.origin?.kind ?? "") || Boolean(topic.angle.trim() || topic.outline.length);
  const invalidated = project.steps?.find(step => step.stage === "topic")?.status === "idle";
  if (!topic.title.trim() || !produced || invalidated) return <p className="work-output-empty">{text.noOutput}</p>;
  return <article className="work-topic-output" data-topic-output>
    <h4>{topic.title}</h4>
    {topic.angle && <p>{topic.angle}</p>}
    {topic.audience && <dl><div><dt>{tx.audience}</dt><dd>{topic.audience}</dd></div></dl>}
    {topic.reason && <dl><div><dt>{tx.reason}</dt><dd>{topic.reason}</dd></div></dl>}
    {topic.missingEvidence.length > 0 && <section><strong>{tx.missingEvidence}</strong><ul>{topic.missingEvidence.map((line, index) => <li key={index}>{line}</li>)}</ul></section>}
    {topic.outline.length > 0 && <ol>{topic.outline.map((line, index) => <li key={index}>{line}</li>)}</ol>}
    {topic.anchor && <dl><div><dt>{tx.anchor}</dt><dd>{topic.anchor}</dd></div></dl>}
    {topic.sources.length > 0 && <details><summary>{tx.sources}</summary>{topic.sources.map(source => <p key={source.id}>{source.title}</p>)}</details>}
    {project.reference && <Button size="sm" variant="ghost" onClick={() => onInspect(project.reference!.inspirationId)}>{tx.inspect}</Button>}
  </article>;
}
