// Shared recommendation rendering for latest, historical and alternative candidates.
import { Badge, Button, Panel } from "../../components/ui";
import type { ContentDirection, TopicCandidate } from "./discovery";
import { useDiscoveryText } from "./discoveryText";
import { useDiscoveryPhase2Text } from "./discoveryPhase2Text";
import { useLocalTopicsText } from "./localTopicsText";
import { feedbackReasonText } from "./TopicFeedbackDialog";
import { TopicSourceLink } from "./TopicSourceLink";
import { topicDateTime } from "./topicPresentation";

export type TopicActions = {
  working: string | null; existingTopics: { title: string; angle: string }[];
  onCreate: (item: TopicCandidate) => void;
  onDismiss: (item: TopicCandidate) => void; onReangle: (item: TopicCandidate) => void;
};
export const topicIsStale = (item: TopicCandidate, direction: ContentDirection | null) => !direction || item.brief.directionId !== direction.id || item.brief.directionRevision !== direction.revision;
export function TopicCards({ items, actions, direction }: { items: TopicCandidate[]; actions: TopicActions; direction: ContentDirection | null }) {
  const tx = useDiscoveryText(), phase = useDiscoveryPhase2Text(), lt = useLocalTopicsText();
  return <div className="cf-discovery-grid">{items.map((item) => {
    const brief = item.brief;
    const existing = actions.existingTopics.some((topic) => topic.title.trim() === brief.title.trim() && topic.angle.trim() === brief.angle.trim());
    return <Panel key={item.id} className="cf-discovery-topic"><article data-topic={item.id}>
      <header className="cf-topic-header">
        <div className="cf-discovery-row cf-topic-meta">
          <span>{[brief.platform, brief.format].filter(Boolean).join(" · ")}</span>
          {item.feedback !== "none" ? <Badge>{item.feedback === "saved" ? tx.savedTopic : item.feedback === "dismissed" ? tx.dismissed : tx.selected}</Badge> : null}
          {topicIsStale(item, direction) ? <Badge tone="warning">{tx.stale}</Badge> : null}
        </div>
        <h3 className="cf-topic-title">{brief.title}</h3>
        <p className="cf-topic-angle">{brief.angle}</p>
        {brief.titleExample ? <p className="cf-topic-meta" data-topic-title-example>{lt.titleExample}：{brief.titleExample}</p> : null}
      </header>
      <div className="cf-topic-content">
        {brief.anchor || brief.titleExample ? <section className="cf-topic-section" data-topic-card>
          <p><strong>{lt.audience}</strong> {brief.audience}</p>
          {brief.goal ? <p><strong>{lt.goal}</strong> {brief.goal}</p> : null}
          {brief.anchor ? <p><strong>{lt.anchor}</strong> {brief.anchor}</p> : null}
        </section> : null}
        <section className="cf-topic-section cf-topic-reason"><h4>{tx.reason}</h4><p>{brief.reason}</p></section>
        <section className="cf-topic-section cf-topic-source-list"><h4>{tx.sources}</h4>
          {brief.sources.map((source, index) => <div key={source.id}>
            <TopicSourceLink source={source} index={index} />
            <span className="cf-topic-meta">{[source.platform, source.author].filter(Boolean).join(" · ")}</span>
          </div>)}
        </section>
        {item.feedbackReason ? <p className="cf-topic-meta" data-feedback-label>{phase.feedbackReason}: {feedbackReasonText(item.feedbackReason, phase)}</p> : null}
      </div>
      <div className="cf-topic-meta cf-topic-generated">{tx.createdAt} · <time>{topicDateTime(brief.createdAt)}</time></div>
      <footer className="cf-topic-actions">
        <Button variant="primary" data-action="create-topic" disabled={Boolean(actions.working)} onClick={() => actions.onCreate(item)}>{existing ? tx.existing : item.feedback === "selected" ? tx.selected : tx.create}</Button>
        <Button data-action="reangle-topic" disabled={Boolean(actions.working)} onClick={() => actions.onReangle(item)}>{phase.reangle}</Button>
        <Button variant="ghost" data-action="dismiss-topic" disabled={Boolean(actions.working)} onClick={() => actions.onDismiss(item)}>{item.feedback === "dismissed" ? tx.undo : tx.dismiss}</Button>
      </footer>
    </article></Panel>;
  })}</div>;
}
