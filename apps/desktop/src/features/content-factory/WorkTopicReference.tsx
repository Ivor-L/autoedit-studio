import { useState } from "react";
import { Button, Field, Select } from "../../components/ui";
import type { Inspiration } from "./cloud";
import { usableBreakdown } from "./breakdown";
import { openExternal } from "./FactoryParts";
import type { ContentProject } from "./store";
import { availableWorkReferences, removeWorkReference, safeTopicUrl, setWorkReference, setWorkReferenceMode } from "./workTopicEditing";
import { useWorkText } from "./workText";
import { useWorkTopicText } from "./workTopicText";
export function WorkTopicReference({ project, inspirations = [], error, loading, onReload, onInspect }: { project: ContentProject; inspirations?: Inspiration[]; error?: string | null; loading?: boolean; onReload?: () => void; onInspect?: (id: string) => void }) {
  const tx = useWorkText(), text = useWorkTopicText();
  const [selecting, setSelecting] = useState(false), [selected, setSelected] = useState("");
  const available = availableWorkReferences(inspirations), reference = available.find(item => item.id === project.reference?.inspirationId);
  const data = reference && usableBreakdown(reference) ? reference.breakdown : null;
  return <section className="work-topic-reference">
    <div className="work-actions"><strong>{tx.reference}</strong><Button size="sm" data-action="add-work-reference" onClick={() => { setSelecting(true); setSelected(""); }}>{tx.addReference}</Button></div>
    {error ? <div role="alert"><p>{error}</p>{onReload ? <Button size="sm" data-action="reload-work-references" onClick={onReload}>{tx.retry}</Button> : null}</div> : null}
    {selecting ? <div className="work-reference-picker"><Field label={tx.addReference}><Select data-action="select-work-reference" value={selected} disabled={loading} onChange={event => setSelected(event.currentTarget.value)}><option value="">{text.pickReference}</option>{available.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</Select></Field>
      {!available.length ? <p>{loading ? text.loadingReferences : text.noReferences}</p> : null}
      <Button size="sm" data-action="attach-work-reference" disabled={!selected || loading} onClick={() => { if (setWorkReference(project.id, selected, inspirations)) setSelecting(false); }}>{tx.addReference}</Button>
      <Button size="sm" variant="ghost" onClick={() => setSelecting(false)}>{text.cancel}</Button>
    </div> : null}
    {project.reference ? <article className="work-reference" data-work-reference>
      {reference?.coverUrl && safeTopicUrl(reference.coverUrl) ? <img src={reference.coverUrl} alt={reference.title} loading="lazy" /> : null}
      <div><strong>{reference?.title ?? text.referenceUnavailable}</strong>{data ? <p>{data.oneLiner}</p> : null}
        {reference ? <small>{[[text.likes, reference.likes], [text.comments, reference.comments], [text.shares, reference.shares]].filter((entry): entry is [string, number] => typeof entry[1] === "number").map(([label, count]) => `${label} ${count}`).join(" · ")}</small> : null}
        <div className="work-actions">{reference?.sourceUrl && safeTopicUrl(reference.sourceUrl) ? <Button size="sm" data-action="open-work-reference" onClick={() => openExternal(reference.sourceUrl)}>{text.original}</Button> : null}
          {reference && data && onInspect ? <Button size="sm" data-action="inspect-work-reference" onClick={() => onInspect(reference.id)}>{tx.inspect}</Button> : null}
          <Button size="sm" variant="ghost" data-action="remove-work-reference" onClick={() => removeWorkReference(project.id)}>{tx.removeReference}</Button></div>
      </div>
      {data ? <div className="work-reference-timeline" data-reference-timeline>{data.segments.map((segment, index) => <span key={index}>{typeof segment.start === "number" ? `${segment.start}${typeof segment.end === "number" ? `–${segment.end}` : ""}s · ` : ""}{segment.role}: {segment.summary}</span>)}</div> : null}
      <Field label={text.borrowMode}><Select data-action="work-reference-mode" value={project.reference.mode} onChange={event => setWorkReferenceMode(project.id, event.currentTarget.value)}>{(["topic", "structure", "close"] as const).map(mode => <option key={mode} value={mode}>{tx.referenceModes[mode]}</option>)}</Select></Field>
      <small>{tx.referenceHint}</small>
    </article> : null}
  </section>;
}
