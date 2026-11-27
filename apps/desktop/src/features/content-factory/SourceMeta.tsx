import { useTranslation } from "react-i18next";
import type { Inspiration } from "./cloud";
import { formatMetric, METRIC_KEYS, publicationDate } from "./sourceMetrics";
import type { FactoryText } from "./text";

export function SourceMeta({ item, tx }: { item: Inspiration; tx: FactoryText }) {
  const { i18n } = useTranslation();
  const date = publicationDate(item.publishedAt, i18n.language);
  return <span className="cf-source-metadata" data-source-metadata={item.id}>
    {date ? <time className="cf-source-date" dateTime={date.dateTime} data-published-at>{tx.published}: {date.text}</time>
      : <span className="cf-source-date" data-published-unknown>{tx.publicationUnknown}</span>}
    <span className="cf-source-stats">
      {METRIC_KEYS.map((key) => <span key={key} data-source-metric={key} aria-label={`${tx.ideaStats[key]} ${formatMetric(item[key], i18n.language)}`}>
        <span>{tx.ideaStats[key]}</span><strong>{formatMetric(item[key], i18n.language)}</strong>
      </span>)}
    </span>
  </span>;
}
