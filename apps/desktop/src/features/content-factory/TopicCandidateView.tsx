// Shared card and frozen-evidence rendering for regular, library and alternative topics.
import { Badge, Button, Panel } from "../../components/ui";
import type { ContentDirection, TopicCandidate } from "./discovery";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { feedbackReasonText } from "./TopicFeedbackDialog";
import { Modal, openExternal } from "./FactoryParts";
import { useFactoryText } from "./text";

export type TopicActions = {
  working: string | null; existingTopics: { title: string; angle: string }[];
  onCreate: (item: TopicCandidate) => void; onDetail: (item: TopicCandidate) => void;
  onSave: (item: TopicCandidate) => void; onDismiss: (item: TopicCandidate) => void; onReangle: (item: TopicCandidate) => void;
};
export const topicIsStale = (item: TopicCandidate, direction: ContentDirection | null) => !direction || item.brief.directionId !== direction.id || item.brief.directionRevision !== direction.revision;
export function TopicCards({ items, actions, direction }: { items: TopicCandidate[]; actions: TopicActions; direction: ContentDirection | null }) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text();
  return <div className="cf-discovery-grid">{items.map((item) => {
    const existing = actions.existingTopics.some((topic) => topic.title.trim() === item.brief.title.trim() && topic.angle.trim() === item.brief.angle.trim());
    return <Panel key={item.id} className="cf-discovery-topic"><article data-topic={item.id}>
      <div className="cf-discovery-row">
        {item.feedback !== "none" ? <Badge>{item.feedback === "saved" ? tx.savedTopic : item.feedback === "dismissed" ? tx.dismissed : tx.selected}</Badge> : null}
        {existing ? <Badge tone="success">{tx.existing}</Badge> : null}
        {topicIsStale(item, direction) ? <Badge tone="warning">{tx.stale}</Badge> : null}
      </div>
      <h3>{item.brief.title}</h3><p>{item.brief.angle}</p>
      <dl><dt>{tx.reason}</dt><dd>{item.brief.reason}</dd>
        <dt>{tx.effort}</dt><dd>{item.brief.format}<ul>{item.brief.missingEvidence.map((value, index) => <li key={index}>{value}</li>)}</ul>{!item.brief.missingEvidence.length ? tx.readyEvidence : null}</dd>
        <dt>{tx.sources}</dt><dd>{item.brief.sources.length} · {[...new Set(item.brief.sources.map((source) => source.platform))].join(" / ")}</dd>
        <dt>{tx.createdAt}</dt><dd>{item.brief.createdAt}</dd>
        {item.feedbackReason ? <><dt>{phase.feedbackReason}</dt><dd data-feedback-label>{feedbackReasonText(item.feedbackReason, phase)}</dd></> : null}
      </dl>
      <div className="cf-discovery-row">
        <Button variant="primary" data-action="create-topic" disabled={Boolean(actions.working)} onClick={() => actions.onCreate(item)}>{existing ? tx.existing : item.feedback === "selected" ? tx.selected : tx.create}</Button>
        <Button data-action="topic-details" onClick={() => actions.onDetail(item)}>{tx.details}</Button>
        <Button data-action="save-topic" disabled={Boolean(actions.working)} onClick={() => actions.onSave(item)}>{item.feedback === "saved" ? tx.undo : tx.saveTopic}</Button>
        <Button data-action="dismiss-topic" disabled={Boolean(actions.working)} onClick={() => actions.onDismiss(item)}>{item.feedback === "dismissed" ? tx.undo : tx.dismiss}</Button>
        <Button data-action="reangle-topic" onClick={() => actions.onReangle(item)}>{phase.reangle}</Button>
      </div>
    </article></Panel>;
  })}</div>;
}
export function TopicEvidence({ item }: { item: TopicCandidate }) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text();
  return <div className="cf-topic-evidence">
    <h3>{item.brief.title}</h3><p><strong>{tx.angle}: </strong>{item.brief.angle}</p><p>{item.brief.reason}</p>
    {item.feedbackReason ? <p data-feedback-label><strong>{phase.feedbackReason}: </strong>{feedbackReasonText(item.feedbackReason, phase)}</p> : null}
    <dl><dt>{tx.audience}</dt><dd>{item.brief.audience}</dd><dt>{tx.goal}</dt><dd>{item.brief.goal}</dd>
      <dt>{tx.platform}</dt><dd>{item.brief.platform} · {item.brief.format}</dd></dl>
    <strong>{tx.outline}</strong><ol>{item.brief.outline.map((value, index) => <li key={index}>{value}</li>)}</ol>
    <strong>{tx.effort}</strong><ul>{item.brief.missingEvidence.map((value, index) => <li key={index}>{value}</li>)}</ul>
    <h3>{tx.sources}</h3><p className="cf-discovery-muted">{tx.sourceHint}</p>
    {item.brief.sources.map((source) => <div key={source.id} className="cf-discovery-source" data-topic-source={source.id}>
      <strong>{source.title}</strong><p>{source.platform} · {source.author || tx.unknown} · {source.publishedAt || tx.unknown}</p>
      <Badge tone={source.evidence === "title_only" ? "warning" : "neutral"}>{source.evidence === "title_only" ? tx.titleOnly : tx.textEvidence}</Badge>
      <p>{source.summary}</p>{source.sourceUrl && /^https?:\/\//i.test(source.sourceUrl) ? <Button onClick={() => openExternal(source.sourceUrl)}>{tx.sourceLink}</Button> : null}
    </div>)}
  </div>;
}
export function TopicDetail({ item, onClose, onReangle }: { item: TopicCandidate; onClose: () => void; onReangle: (item: TopicCandidate) => void }) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text(), factoryTx = useFactoryText();
  return <Modal title={tx.details} tx={factoryTx} onClose={onClose} wide footer={<>
    <Button data-action="reangle-topic" onClick={() => onReangle(item)}>{phase.reangle}</Button><Button onClick={onClose}>{tx.close}</Button>
  </>}><TopicEvidence item={item} /></Modal>;
}
