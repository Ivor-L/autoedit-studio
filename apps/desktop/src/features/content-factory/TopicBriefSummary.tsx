// Keep the chosen topic compact; the frozen brief is context, never a script draft.
import type { TopicBrief } from "./discovery";
import type { FactoryText } from "./text";
import { TopicSourceLink } from "./TopicSourceLink";
import { productionEvidence } from "./topicPresentation";
import { useDiscoveryText } from "./discoveryText";

export function TopicBriefSummary({ brief, tx }: { brief: TopicBrief; tx: FactoryText }) {
  const common = useDiscoveryText(), evidence = productionEvidence(brief.missingEvidence);
  return <section className="cf-topic-brief" data-topic-brief={brief.recommendationId} aria-label={tx.topicBriefTitle}>
    <strong className="cf-topic-brief-title">{brief.title}</strong>
    <p><b>{tx.topicAngle}</b> {brief.angle}</p>
    <p className="cf-meta">{brief.audience} · {brief.platform} · {brief.format}</p>
    <p className="cf-meta">{common.handoffHint}</p>
    <details data-topic-brief-details><summary>{common.briefDetails}</summary>
      <div className="cf-topic-brief-detail-body">
        <p><b>{tx.topicReason}</b> {brief.reason}</p>
        {brief.outline.length ? <ol>{brief.outline.map((line, index) => <li key={index}>{line}</li>)}</ol> : null}
        {evidence.needs.length ? <div role="note"><b>{tx.topicMissing}</b><ul>{evidence.needs.map((line, index) => <li key={index}>{line}</li>)}</ul></div> : null}
        {evidence.collection.length ? <div data-collection-gap><b>{common.collectionGap}</b><p>{common.collectionGapHint}</p>
          <ul>{evidence.collection.map((line, index) => <li key={index}>{line}</li>)}</ul></div> : null}
        <span className="cf-meta">{tx.topicDirectionRevision(brief.directionRevision)}</span>
      </div>
    </details>
    <div className="cf-topic-sources"><span>{common.sources}</span>{brief.sources.map((source, index) => <div key={source.id}>
      <TopicSourceLink source={source} index={index} />
    </div>)}</div>
  </section>;
}
