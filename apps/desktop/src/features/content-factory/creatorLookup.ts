// Homepage-only input and owner-scoped replay handles; the backend owns identity and billing.
import { cloud, CloudError, type RadarCreator } from "./cloud";

const PROFILE_HOSTS = new Set(["xiaohongshu.com", "www.xiaohongshu.com", "xhslink.com", "www.xhslink.com", "xhslink.cn", "www.xhslink.cn", "douyin.com", "www.douyin.com", "v.douyin.com", "iesdouyin.com", "www.iesdouyin.com"]);
export function creatorProfileUrl(value: string): string | null {
  const matches = value.trim().match(/https?:\/\/[^\s<>"'，。！？；）)]+/gi) ?? [];
  if (matches.length !== 1) return null;
  try {
    const url = new URL(matches[0]);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port || !PROFILE_HOSTS.has(url.hostname.toLowerCase())) return null;
    if (/[\u0000-\u001f\u007f]/.test(value) || /\/(?:explore|discovery\/item|video|note|slides)(?:\/|$)/i.test(url.pathname)) return null;
    const host = url.hostname.toLowerCase();
    const short = host === "v.douyin.com" || host.includes("xhslink.");
    if (!short && !/\/(?:user\/profile|user|share\/user|profile|u)(?:\/|$)/i.test(url.pathname) && !url.searchParams.has("username")) return null;
    if (url.searchParams.has("modal_id") || url.searchParams.has("aweme_id")) return null;
    url.protocol = "https:"; url.hash = "";
    return url.href.length <= 2000 ? url.href : null;
  } catch { return null; }
}

type Lookup = { url: string; key: string; creator?: RadarCreator; pending?: Promise<RadarCreator> };
const lookups = new Map<string, Lookup>();
const storageKey = (owner: string) => `nexcut.radar.creator-lookup/${encodeURIComponent(owner)}`;
function readHandle(owner: string, url: string): Lookup | null {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(owner)) || "null");
    return value?.url === url && typeof value.key === "string" && /^[A-Za-z0-9_-]{16,80}$/.test(value.key) ? { url, key: value.key } : null;
  } catch { return null; }
}
function remember(owner: string, value: Lookup) {
  // Persist only one replay handle, not provider metadata or full account profiles.
  try { localStorage.setItem(storageKey(owner), JSON.stringify({ url: value.url, key: value.key })); } catch { /* In-memory replay remains available. */ }
}
export async function lookupRadarCreator(owner: string, url: string): Promise<RadarCreator> {
  const cacheKey = JSON.stringify([owner, url]);
  let entry = lookups.get(cacheKey);
  if (!entry) {
    entry = readHandle(owner, url) ?? { url, key: crypto.randomUUID() };
    if (lookups.size >= 30) {
      const settled = [...lookups].find(([, value]) => !value.pending);
      if (settled) lookups.delete(settled[0]);
    }
    lookups.set(cacheKey, entry);
  }
  if (entry.creator) return entry.creator;
  if (entry.pending) return entry.pending;
  remember(owner, entry);
  const current = entry;
  const pending = (async () => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new CloudError("server", "Profile lookup is still processing", 408, "CREATOR_LOOKUP_RUNNING"));
        controller.abort();
      }, 45000);
    });
    const job = await Promise.race([cloud.resolveRadarCreator(url, current.key, controller.signal), deadline])
      .finally(() => clearTimeout(timer));
    if (job.status === "failed") {
      lookups.delete(cacheKey);
      try { localStorage.removeItem(storageKey(owner)); } catch { /* No persisted handle. */ }
      throw new CloudError("invalid", job.error || "Profile lookup failed", 422, "CREATOR_LOOKUP_FAILED");
    }
    if (job.status !== "completed") throw new CloudError("server", "Profile lookup is still processing", 409, "CREATOR_LOOKUP_RUNNING");
    const creator = job.result?.creator;
    const validId = creator?.platform === "小红书" ? /^[a-f0-9]{24}$/i.test(creator.accountRef || "")
      : creator?.platform === "抖音" ? /^MS4w[A-Za-z0-9_.-]{4,496}$/.test(creator.accountRef || "")
        : creator?.platform === "视频号" && /^[A-Za-z0-9_.-]+@finder$/.test(creator.accountRef || "");
    if (!creator || !creator.id || !creator.name?.trim() || !validId) {
      throw new CloudError("server", "Invalid profile lookup response", 502, "CREATOR_LOOKUP_INVALID");
    }
    current.creator = creator;
    return creator;
  })();
  current.pending = pending;
  try { return await pending; }
  finally { if (current.pending === pending) current.pending = undefined; }
}
