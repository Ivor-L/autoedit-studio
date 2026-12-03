import { useState } from "react";
import { Button, Panel } from "../../components/ui";
import { BreakdownInspector } from "./BreakdownInspector";
import { type TopicReference, usableBreakdown } from "./breakdown";
import type { Inspiration } from "./cloud";
import { useIterationText } from "./iterationText";
import { belongsToProfile } from "./profileScope";
import { useProfileScope } from "./profileStore";

/** Reference evidence is visible before prose editing, never a writing instruction. */
export function WorkBreakdownSummary({ item, mode }: { item: Inspiration; mode: TopicReference["mode"] }) {
  const tx = useIterationText(), scope = useProfileScope(), [expanded, setExpanded] = useState(false);
  if (!belongsToProfile(item, scope) || !usableBreakdown(item) || item.breakdown.profileId !== scope.profileId) return null;
  const data = item.breakdown;
  return <Panel className="iteration-work-summary"><section data-work-breakdown-summary aria-label={tx.referenceSummary}>
    <h3>{tx.referenceSummary}</h3>
    <dl><dt>{tx.oneLiner}</dt><dd>{data.oneLiner}</dd><dt>{tx.hook}</dt><dd>{data.hook.quote}</dd><dt>{tx.template}</dt><dd>{data.template}</dd></dl>
    <Button size="sm" data-action="expand-work-breakdown" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? tx.collapseBreakdown : tx.expandBreakdown}</Button>
    {expanded ? <BreakdownInspector item={item} mode={mode} readOnly /> : null}
  </section></Panel>;
}
