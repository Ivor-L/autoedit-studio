// Idea covers and videos, preferring the local copy. The remote links expire, so the first time
// an idea is shown its cover is saved under ~/Documents/NexCut/灵感素材 (its video too when the idea
// is opened); until then, or when saving fails, the remote URL is shown.
import { useEffect, useState } from "react";
import type { NexcutIdeaMedia } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import type { Inspiration } from "./cloud";

const saved = new Map<string, NexcutIdeaMedia>();
const MAX_PARALLEL = 3;
let running = 0;
const waiting: (() => void)[] = [];

async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL) await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await task();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

/** Save what the idea still lacks locally; resolves to what is stored (empty when saving is unavailable). */
export async function saveIdeaMedia(item: Pick<Inspiration, "id" | "coverUrl" | "videoUrl">, withVideo: boolean): Promise<NexcutIdeaMedia> {
  const known = saved.get(item.id) ?? {};
  const sources = {
    ...(!known.cover && item.coverUrl ? { cover: item.coverUrl } : {}),
    ...(withVideo && !known.video && item.videoUrl ? { video: item.videoUrl } : {}),
  };
  if (!sources.cover && !sources.video && (known.cover || !item.coverUrl)) return known;
  try {
    const result = await limited(() => api.saveNexcutIdeaMedia(item.id, sources));
    saved.set(item.id, result);
    return result;
  } catch {
    return known;
  }
}

export function forgetIdeaMedia(id: string): void {
  saved.delete(id);
  void api.removeNexcutIdeaMedia(id).catch(() => undefined);
}

/** The idea's cover and video URLs: the local copies once saved, the remote ones until then. */
export function useIdeaMedia(item: Pick<Inspiration, "id" | "coverUrl" | "videoUrl">, withVideo = false): { cover: string | null; video: string | null } {
  const [local, setLocal] = useState<NexcutIdeaMedia>(() => saved.get(item.id) ?? {});
  const { id, coverUrl, videoUrl } = item;
  useEffect(() => {
    let alive = true;
    void saveIdeaMedia({ id, coverUrl, videoUrl }, withVideo).then((result) => { if (alive) setLocal(result); });
    return () => { alive = false; };
  }, [id, coverUrl, videoUrl, withVideo]);
  return { cover: local.cover ?? coverUrl ?? null, video: local.video ?? videoUrl ?? null };
}
