import { useEffect, useState } from "react";
import { Button, Field, Input, Textarea } from "../../components/ui";
import type { TopicSource } from "./discovery";
import { safeTopicUrl } from "./workTopicEditing";
import { useWorkTopicText } from "./workTopicText";
import { useWorkText } from "./workText";
export function WorkTopicSources({ sources, onChange, onFocus }: { sources: TopicSource[]; onChange: (value: TopicSource[]) => void; onFocus: () => void }) {
  const tx = useWorkText(), text = useWorkTopicText();
  const change = (index: number, patch: Partial<TopicSource>) => onChange(sources.map((item, n) => n === index ? { ...item, ...patch } : item));
  return <section className="work-topic-sources"><h4>{tx.sources}</h4>{sources.map((source, index) => <div className="work-topic-source" data-topic-source-index={index} key={source.id}>
    <Field label={text.sourceTitle}><Input data-topic-source-field="title" value={source.title} maxLength={1000} onFocus={onFocus} onChange={event => change(index, { title: event.currentTarget.value })} /></Field>
    <Field label={text.sourceSummary}><Textarea data-topic-source-field="summary" value={source.summary} maxLength={5000} rows={2} onFocus={onFocus} onChange={event => change(index, { summary: event.currentTarget.value })} /></Field>
    <SourceLink value={source.sourceUrl ?? ""} onFocus={onFocus} onChange={sourceUrl => change(index, { sourceUrl: sourceUrl || undefined })} />
    <Button size="sm" variant="ghost" data-action="remove-topic-source" onClick={() => { onFocus(); onChange(sources.filter((_, n) => n !== index)); }}>{text.removeSource}</Button>
  </div>)}<Button size="sm" data-action="add-topic-source" disabled={sources.length >= 8} onClick={() => { onFocus(); onChange([...sources, { id: `user:${crypto.randomUUID()}`, title: "", summary: "", platform: "", evidence: "text" }]); }}>{text.addSource}</Button></section>;
}
function SourceLink({ value, onChange, onFocus }: { value: string; onChange: (value: string) => void; onFocus: () => void }) {
  const text = useWorkTopicText(), [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const valid = safeTopicUrl(draft);
  return <Field label={text.sourceUrl}><Input type="url" data-topic-source-field="sourceUrl" value={draft} maxLength={2000} aria-invalid={!valid} onFocus={onFocus} onChange={event => { const next = event.currentTarget.value; setDraft(next); if (safeTopicUrl(next)) onChange(next); }} />{!valid ? <small role="alert">{text.invalidUrl}</small> : null}</Field>;
}
