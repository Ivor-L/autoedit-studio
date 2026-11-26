// A chosen angle stays visible in the project, separate from its source material.
import { Button } from "../../components/ui";
import type { TopicBrief } from "./discovery";
import { openExternal } from "./FactoryParts";
import type { FactoryText } from "./text";

export function TopicBriefSummary({ brief, tx }: { brief: TopicBrief; tx: FactoryText }) {
  return <section className="cf-topic-brief" data-topic-brief={brief.recommendationId} aria-label={tx.topicBriefTitle}>
    <strong>{brief.title}</strong>
    <p><b>{tx.topicAngle}</b> {brief.angle}</p>
    <p className="cf-meta">{brief.audience} · {brief.platform} · {brief.format}</p>
    <p><b>{tx.topicReason}</b> {brief.reason}</p>
    {brief.outline.length ? <ol>{brief.outline.map((line, index) => <li key={index}>{line}</li>)}</ol> : null}
    {brief.missingEvidence.length ? <div role="note"><b>{tx.topicMissing}</b><ul>{brief.missingEvidence.map((line, index) => <li key={index}>{line}</li>)}</ul></div> : null}
    <div className="cf-topic-sources">{brief.sources.map((source) => <div key={source.id}>
      <span>{source.title} · {source.platform}{source.evidence === "title_only" ? ` · ${tx.topicTitleOnly}` : ""}</span>
      {source.sourceUrl ? <Button size="sm" variant="ghost" onClick={() => openExternal(source.sourceUrl)}>{tx.openSource}</Button> : null}
    </div>)}</div>
    <span className="cf-meta">{tx.topicDirectionRevision(brief.directionRevision)}</span>
  </section>;
}
