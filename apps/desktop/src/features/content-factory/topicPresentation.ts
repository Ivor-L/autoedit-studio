// View-only transformations: never mutate the server-owned recommendation snapshot.
export function topicDateTime(value: string): string {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.getTime())) return "—";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Legacy briefs mixed collection gaps into the creator's production requirements. */
export function productionEvidence(values: readonly string[]): { needs: string[]; collection: string[] } {
  const needs: string[] = [], collection: string[] = [];
  for (const value of values) {
    const acquisition = /未获取|未获得|未拿到|未采集|缺少|缺失|没有获取|没拿到|not (?:obtained|available|collected)|no transcript|missing/i.test(value);
    const sourceMedia = /逐字稿|转录|原视频|画面证据|视频内容|transcript|source (?:video|footage)/i.test(value);
    (acquisition && sourceMedia ? collection : needs).push(value);
  }
  return { needs, collection };
}
