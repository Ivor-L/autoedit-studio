import { Panel } from "../../components/ui";
import { SkeletonBlock } from "../autoedit/Skeleton";
import { useFactoryText } from "./text";
import "./factory-skeleton.css";

export type FactorySkeletonVariant = "grid" | "topics" | "calendar" | "detail" | "compact";
export type FactorySkeletonProps = {
  variant?: FactorySkeletonVariant;
  /** Card/row count for grid, topics and compact layouts; bounded to 3–6. */
  count?: number;
  className?: string;
};

/** Empty cached results are still content; pass data presence, not its length. */
export function showInitialSkeleton(loading: boolean, hasContent: boolean, error: unknown): boolean {
  return loading && !hasContent && !error;
}

function TextLines() {
  return <div className="cf-factory-skeleton-lines">
    <SkeletonBlock className="cf-factory-skeleton-line cf-factory-skeleton-title" />
    <SkeletonBlock className="cf-factory-skeleton-line" />
    <SkeletonBlock className="cf-factory-skeleton-line cf-factory-skeleton-short" />
  </div>;
}

/** Read-only first-load placeholders. Callers keep controls and warm data mounted. */
export function FactorySkeleton({ variant = "grid", count = 3, className = "" }: FactorySkeletonProps) {
  const tx = useFactoryText();
  const size = Number.isFinite(count) ? Math.min(6, Math.max(3, Math.floor(count))) : 3;
  const rows = Array.from({ length: size }, (_, index) => index);
  return <div className={`cf-factory-skeleton cf-factory-skeleton-${variant} ${className}`}
    role="status" aria-label={tx.loadingContent} data-factory-skeleton={variant}>
    <div aria-hidden="true">
      {variant === "grid" ? <div className="cf-factory-skeleton-cards">
        {rows.map((index) => <Panel key={index} className="cf-factory-skeleton-card">
          <SkeletonBlock className="cf-factory-skeleton-media" />
          <div className="cf-factory-skeleton-body"><TextLines /><SkeletonBlock className="cf-factory-skeleton-meta" /></div>
        </Panel>)}
      </div> : null}
      {variant === "topics" ? <div className="cf-factory-skeleton-topics-list">
        {rows.map((index) => <Panel key={index} className="cf-factory-skeleton-topic">
          <SkeletonBlock className="cf-factory-skeleton-meta" /><TextLines />
          <div className="cf-factory-skeleton-actions"><SkeletonBlock /><SkeletonBlock /></div>
        </Panel>)}
      </div> : null}
      {variant === "calendar" ? <div className="cf-factory-skeleton-month">
        <div className="cf-factory-skeleton-weekdays">{Array.from({ length: 7 }, (_, index) => <SkeletonBlock key={index} className="cf-factory-skeleton-line" />)}</div>
        <div className="cf-factory-skeleton-weeks">{Array.from({ length: 5 }, (_, week) => <div key={week} className="cf-factory-skeleton-week">
          {Array.from({ length: 7 }, (_, day) => <div key={day} className="cf-factory-skeleton-day">
            <SkeletonBlock className="cf-factory-skeleton-date" />
            {(week + day) % 3 === 0 ? <SkeletonBlock className="cf-factory-skeleton-line" /> : null}
          </div>)}
        </div>)}</div>
      </div> : null}
      {variant === "detail" ? <div className="cf-factory-skeleton-sections">
        <Panel className="cf-factory-skeleton-summary"><SkeletonBlock className="cf-factory-skeleton-meta" /><TextLines /></Panel>
        {[0, 1].map((index) => <Panel key={index} className="cf-factory-skeleton-section"><TextLines /><TextLines /></Panel>)}
      </div> : null}
      {variant === "compact" ? <div className="cf-factory-skeleton-records">
        {rows.map((index) => <div key={index} className="cf-factory-skeleton-record">
          <SkeletonBlock className="cf-factory-skeleton-marker" />
          <div className="cf-factory-skeleton-lines"><SkeletonBlock className="cf-factory-skeleton-line cf-factory-skeleton-title" /><SkeletonBlock className="cf-factory-skeleton-line cf-factory-skeleton-short" /></div>
        </div>)}
      </div> : null}
    </div>
  </div>;
}
