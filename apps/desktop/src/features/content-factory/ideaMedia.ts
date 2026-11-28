// Idea covers and videos prefer local copies. Expired/missing local files fall back to the
// corresponding remote URL once; additional note pictures remain remote-only.
import { useEffect, useRef, useState } from "react";
import { NEXCUT_MEDIA_SCHEME, type NexcutIdeaMedia } from "@pi-desktop/shared";
import { api } from "../../lib/api";
import type { Inspiration } from "./cloud";

type Idea = Pick<Inspiration, "id" | "coverUrl" | "videoUrl">;
type Kind = keyof NexcutIdeaMedia;
const saved = new Map<string, NexcutIdeaMedia>();
// Identity tokens make both queued and in-flight results obsolete immediately on deletion.
const generations = new Map<string, object>();
const removing = new Map<string, Promise<void>>();
const MAX_PARALLEL = 3;
let running = 0;
const waiting: (() => void)[] = [];

function generation(id: string): object {
  let token = generations.get(id);
  if (!token) { token = {}; generations.set(id, token); }
  return token;
}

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

/** Always ask Main: even without source URLs (or after remount), disk media may exist. */
export async function saveIdeaMedia(item: Idea, withVideo: boolean): Promise<NexcutIdeaMedia> {
  const token = generation(item.id);
  const current = () => generations.get(item.id) === token;
  const known = saved.get(item.id) ?? {};
  const sources = {
    ...(!known.cover && item.coverUrl ? { cover: item.coverUrl } : {}),
    ...(withVideo && !known.video && item.videoUrl ? { video: item.videoUrl } : {}),
  };
  try {
    const result = await limited(async () => {
      await removing.get(item.id);
      if (!current()) return {};
      return api.saveNexcutIdeaMedia(item.id, sources);
    });
    if (!current()) return {};
    // Never accept another idea's local URL at the display boundary.
    const local: NexcutIdeaMedia = {};
    for (const kind of ["cover", "video"] as const) {
      const value = result[kind];
      if (typeof value === "string" && value.startsWith(`${NEXCUT_MEDIA_SCHEME}://ideas/${item.id}/${kind}.`)) local[kind] = value;
    }
    saved.set(item.id, local);
    return local;
  } catch {
    return current() ? known : {};
  }
}

export function forgetIdeaMedia(id: string): void {
  generations.set(id, {});
  saved.delete(id);
  const task = api.removeNexcutIdeaMedia(id).catch(() => undefined);
  removing.set(id, task);
  void task.finally(() => { if (removing.get(id) === task) removing.delete(id); });
}

/** URL-specific failure state belongs to this mounted consumer, not to another idea. */
export function useIdeaMedia(item: Idea, withVideo = false): {
  cover: string | null;
  video: string | null;
  onError: (kind: Kind, url: string | null) => void;
} {
  const { id, coverUrl, videoUrl } = item;
  const token = generation(id);
  const [local, setLocal] = useState(() => ({ id, token, media: saved.get(id) ?? {} }));
  const [failed, setFailed] = useState<{ id: string; urls: string[] }>(() => ({ id, urls: [] }));
  const alive = useRef(false);
  const current = useRef({ id, token });
  current.current = { id, token };
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    void saveIdeaMedia({ id, coverUrl, videoUrl }, withVideo).then((result) => {
      if (active && alive.current && generations.get(id) === token) setLocal({ id, token, media: result });
    });
    return () => { active = false; };
  }, [id, coverUrl, videoUrl, withVideo, token]);
  const media = local.id === id && local.token === token ? local.media : saved.get(id) ?? {};
  const failedUrls = failed.id === id ? failed.urls : [];
  return {
    cover: media.cover && !failedUrls.includes(media.cover) ? media.cover : coverUrl ?? null,
    video: media.video && !failedUrls.includes(media.video) ? media.video : videoUrl ?? null,
    onError: (kind, url) => {
      if (!alive.current || current.current.id !== id || current.current.token !== token
        || generations.get(id) !== token || !url || url !== media[kind] || failedUrls.includes(url)
        || !url.startsWith(`${NEXCUT_MEDIA_SCHEME}://ideas/${id}/`)) return;
      const known = saved.get(id);
      if (known?.[kind] === url) { const next = { ...known }; delete next[kind]; saved.set(id, next); }
      setFailed(previous => ({ id, urls: [...(previous.id === id ? previous.urls : []), url] }));
    },
  };
}
