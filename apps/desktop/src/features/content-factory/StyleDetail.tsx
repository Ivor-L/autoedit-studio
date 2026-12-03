// One writing style, readable at a glance: its one-line summary, the key points and the pre-writing
// checklist first, then the five Writing DNA dimensions as cards. The profile text is laid out
// from its own line shapes (numbered steps, ☐ checks, "示例" lines, "人称：…" leads).
import type { ReactNode } from "react";
import { StyleLearningPanel } from "./StyleLearningPanel";
import type { NexcutLocalStyle, WritingDnaField } from "@pi-desktop/shared";
import {
  IconChat,
  IconChevronLeft,
  IconFolderOpen,
  IconImage,
  IconListChecks,
  IconPencil,
  IconSparkles,
  IconTarget,
  IconVideo,
} from "../../components/icons";
import { Button } from "../../components/ui";
import { api } from "../../lib/api";
import { ErrorNote } from "./FactoryParts";
import { FactorySkeleton, showInitialSkeleton } from "./FactorySkeleton";
import { usePolled } from "./shared";
import type { FactoryText } from "./text";

type Line =
  | { kind: "heading"; text: string }
  | { kind: "item"; marker: string; text: string }
  | { kind: "check"; text: string }
  | { kind: "example"; text: string }
  | { kind: "lead"; lead: string; text: string }
  | { kind: "text"; text: string };

/** How one line of a profile field reads: a heading, a numbered item, a check, an example, a lead, or text. */
export function classifyDnaLine(raw: string): Line | null {
  const line = raw.trim();
  if (!line) return null;
  const check = /^[□☐☑✓✔]\s*(.+)$/.exec(line);
  if (check) return { kind: "check", text: check[1] };
  const item = /^(\d{1,2}|[A-Z一二三四五六七八九十])[.、．)）]\s*(.+)$/.exec(line);
  if (item) return { kind: "item", marker: item[1], text: item[2] };
  const bullet = /^[-•·*]\s+(.+)$/.exec(line);
  if (bullet) return { kind: "item", marker: "•", text: bullet[1] };
  if (/^(示例|例如|比如)/.test(line)) return { kind: "example", text: line };
  if (line.length <= 24 && /[：:]$/.test(line)) return { kind: "heading", text: line.replace(/[：:]$/, "") };
  const lead = /^([^：:，。！？“”"]{2,12})[：:](.+)$/.exec(line);
  if (lead) return { kind: "lead", lead: lead[1], text: lead[2].trim() };
  return { kind: "text", text: line };
}

export function DnaText({ text }: { text: string }) {
  const lines = text.split(/\n+/).map(classifyDnaLine).filter((line): line is Line => line !== null);
  return (
    <div className="cf-dna-text">
      {lines.map((line, index) => {
        const key = `${index}-${line.kind}`;
        switch (line.kind) {
          case "heading": return <h4 key={key} className="cf-dna-heading">{line.text}</h4>;
          case "item": return (
            <p key={key} className="cf-dna-item"><span className="cf-dna-marker">{line.marker}</span><span>{line.text}</span></p>
          );
          case "check": return (
            <p key={key} className="cf-dna-check"><span className="cf-dna-box" aria-hidden /><span>{line.text}</span></p>
          );
          case "example": return <p key={key} className="cf-dna-example">{line.text}</p>;
          case "lead": return <p key={key} className="cf-dna-lead"><strong>{line.lead}</strong>{line.text}</p>;
          default: return <p key={key}>{line.text}</p>;
        }
      })}
    </div>
  );
}

const DIMENSIONS: { field: Exclude<WritingDnaField, "writingDna">; icon: ReactNode }[] = [
  { field: "languageDna", icon: <IconChat size={15} aria-hidden /> },
  { field: "structurePatterns", icon: <IconListChecks size={15} aria-hidden /> },
  { field: "cognitiveFramework", icon: <IconTarget size={15} aria-hidden /> },
  { field: "materialStrategy", icon: <IconImage size={15} aria-hidden /> },
  { field: "visualStyleGuide", icon: <IconVideo size={15} aria-hidden /> },
];

export function StyleDetail({ style, tx, onBack, onUse, onDistill, onReveal }: {
  style: NexcutLocalStyle;
  tx: FactoryText;
  onBack: () => void;
  onUse: () => void;
  onDistill: () => void;
  onReveal: () => void;
}) {
  const detail = usePolled(style.distilled ? () => api.readNexcutStyle(style.name) : null, 0, `style:${style.name}`);
  const profile = detail.data?.profile;
  return (
    <div className="cf-style-detail" data-style-detail={style.name}>
      <div className="cf-project-head">
        <button type="button" className="autoedit-icon-btn" aria-label={tx.back} data-action="style-back" onClick={onBack}>
          <IconChevronLeft size={16} aria-hidden />
        </button>
        <h2 className="cf-style-detail-name">{style.name}</h2>
        {style.builtin ? (
          <span className="cf-meta">{tx.builtinStyle}</span>
        ) : (
          <span className="cf-meta">{tx.samples(style.sampleCount)}</span>
        )}
        <div className="cf-style-detail-actions">
          {style.builtin ? null : (
            <>
              <Button data-action="style-folder" onClick={onReveal}>
                <IconFolderOpen size={14} aria-hidden /> {tx.openFolder}
              </Button>
              <Button data-action="distill-style" onClick={onDistill}>
                <IconSparkles size={14} aria-hidden /> {style.distilled ? tx.redistill : tx.distill}
              </Button>
            </>
          )}
          <Button variant="primary" disabled={!style.distilled} data-action="use-style" onClick={onUse}>
            <IconPencil size={14} aria-hidden /> {tx.useStyle}
          </Button>
        </div>
      </div>
      {style.summary ? <p className="cf-style-detail-summary">{style.summary}</p> : null}
      <ErrorNote error={detail.error} tx={tx} />
      {style.distilled && showInitialSkeleton(detail.loading, Boolean(detail.data), detail.error) ? <FactorySkeleton variant="detail" /> : null}
      {!style.distilled ? <p className="dest-row-meta cf-empty">{tx.styleNotDistilled}</p> : null}
      <StyleLearningPanel key={style.name} name={style.name} profile={profile} onProfileChanged={() => void detail.reload()} />
      {profile ? (
        <>
          <section className="cf-dna-card cf-dna-key" aria-label={tx.dnaFields.writingDna}>
            <h3><IconSparkles size={15} aria-hidden /> {tx.dnaFields.writingDna}</h3>
            <DnaText text={profile.writingDna} />
          </section>
          <div className="cf-dna-grid">
            {DIMENSIONS.map(({ field, icon }) => (
              <section key={field} className="cf-dna-card" aria-label={tx.dnaFields[field]} data-dna={field}>
                <h3>{icon} {tx.dnaFields[field]}</h3>
                <DnaText text={profile[field]} />
              </section>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
