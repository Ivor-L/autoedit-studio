// Radar configuration and attribution rules. No network or UI state.
import type { Inspiration, RadarConfig, RadarCreator } from "./cloud";

export const RADAR_PLATFORMS = ["小红书", "抖音", "视频号"] as const;
export type RadarPlatform = (typeof RADAR_PLATFORMS)[number];
export type RadarTarget =
  | { kind: "keyword"; label: string }
  | { kind: "creator"; label: string; id: string; platform: string };

const PLATFORM_NAMES: Record<string, RadarPlatform> = {
  xhs: "小红书", xiaohongshu: "小红书", douyin: "抖音", wechat: "视频号", channels: "视频号",
};
export const platformName = (value: string) => PLATFORM_NAMES[value.toLowerCase()] ?? value;

export function splitKeywords(text: string): string[] {
  return [...new Set(text.split(/[\r\n,，]+/).map((value) => value.trim()).filter(Boolean))];
}

/** Upgrade legacy creator rows without discarding their identity or enabled state. */
function legacyId(value: string): string {
  let hash = 2166136261;
  for (const char of value) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return `creator-${(hash >>> 0).toString(36)}`;
}

export function radarConfig(config: RadarConfig): RadarConfig {
  return {
    keywords: [...new Set(config.keywords.map((value) => value.trim()).filter(Boolean))],
    creators: config.creators.map((creator) => {
      const platform = platformName(creator.platform || config.platforms[0] || RADAR_PLATFORMS[0]);
      return {
        id: creator.id || legacyId(`${platform}:${creator.name}`),
        name: creator.name,
        platform,
        accountRef: creator.accountRef || creator.name,
        enabled: creator.enabled ?? true,
        ...(creator.avatarUrl && /^https?:\/\//i.test(creator.avatarUrl) ? { avatarUrl: creator.avatarUrl } : {}),
        ...(creator.profileUrl && /^https?:\/\//i.test(creator.profileUrl) ? { profileUrl: creator.profileUrl } : {}),
        ...(typeof creator.followerCount === "number" && Number.isFinite(creator.followerCount) && creator.followerCount >= 0 ? { followerCount: Math.floor(creator.followerCount) } : {}),
      };
    }),
    platforms: [...new Set(config.platforms.map(platformName))].filter((value) => RADAR_PLATFORMS.includes(value as RadarPlatform)),
    schedule: config.schedule,
  };
}

export function creatorTarget(creator: RadarCreator): RadarTarget {
  return { kind: "creator", label: creator.name, id: creator.id || creator.name, platform: platformName(creator.platform || "") };
}

/** The backend attributes collections by exact source type/label and platform, not title text. */
export function matchesRadarTarget(item: Inspiration, target: RadarTarget): boolean {
  if (item.sourceType.toLowerCase() !== target.kind || item.sourceLabel?.trim() !== target.label.trim()) return false;
  return target.kind !== "creator" || !target.platform || platformName(item.platform || "") === target.platform;
}

export function radarTargetIdeas(items: Inspiration[], target: RadarTarget): Inspiration[] {
  return items.filter((item) => matchesRadarTarget(item, target));
}

export function appendCreator(config: RadarConfig, creator: RadarCreator): RadarConfig {
  const normalized = radarConfig(config);
  const duplicate = normalized.creators.some((item) => item.platform === creator.platform && item.accountRef === creator.accountRef);
  return duplicate ? normalized : { ...normalized, creators: [...normalized.creators, creator] };
}
