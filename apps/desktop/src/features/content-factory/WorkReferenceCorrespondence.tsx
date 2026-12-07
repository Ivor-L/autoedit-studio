import { useState } from "react";
import { Button } from "../../components/ui";
import { parseScriptSegmentMappings, referenceSegmentsKey, proportionalScriptMappings, scriptMappingParagraphs, type WorkCorrespondenceOutput } from "./WorkSegmentMappings";
import { useWorkText } from "./workText";

export interface WorkReferenceCorrespondenceProps {
  script: string;
  referenceId: string;
  segments: Array<{ role: string; summary: string; start?: number; end?: number }>;
  /** Store along with the exact generated body and reference identity; never carry across manual edits. */
  output?: WorkCorrespondenceOutput;
}
export function WorkReferenceCorrespondence({ script, referenceId, segments, output }: WorkReferenceCorrespondenceProps) {
  const tx = useWorkText(), [guide, setGuide] = useState(false);
  const context = { script, segments }, paragraphs = scriptMappingParagraphs(script);
  const matching = output?.script === script && output.referenceId === referenceId && output.referenceSegmentsKey === referenceSegmentsKey(segments);
  const exact = matching ? parseScriptSegmentMappings(output.segmentMappings, context) : null;
  const mappings = exact?.length ? exact : guide ? proportionalScriptMappings(context) : [];
  if (!script.trim() || !segments.length) return null;
  return <details className="work-reference-correspondence" data-reference-correspondence>
    <summary>{tx.correspondence}</summary>
    <p>{exact?.length ? tx.reportedCorrespondence : output ? tx.staleCorrespondence : tx.noCorrespondence}</p>
    {!exact?.length ? <Button size="sm" data-action="show-structure-guide" aria-pressed={guide} onClick={() => setGuide(!guide)}>{tx.structureGuide}</Button> : null}
    {guide && !exact?.length ? <p role="status">{tx.structureGuideDisclaimer}</p> : null}
    <ol>{paragraphs.map((paragraph, index) => {
      const mapping = mappings.find(item => item.paragraphIndex === index), segment = mapping ? segments[mapping.referenceSegmentIndex] : undefined;
      return <li key={index}><p>{paragraph}</p>{segment ? <blockquote><strong>{tx.referenceSegment} {mapping!.referenceSegmentIndex + 1}: {segment.role}</strong>
        <p>{segment.summary}</p><small>{exact?.length ? mapping!.reason : tx.structureGuide}</small></blockquote> : <small>{tx.unmappedParagraph}</small>}</li>;
    })}</ol>
  </details>;
}
