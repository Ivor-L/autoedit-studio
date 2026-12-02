import type { UpdateMode, UpdatePreference } from "@pi-desktop/shared";

export type WindowsDistribution = "installed" | "zip" | "portable";

/** Product delivery is independent of the legacy application/data identity. */
export type UpdateDeliveryPolicy =
  | { readonly enabled: false; readonly releasesUrl: null }
  | { readonly enabled: true; readonly releasesUrl: string };

// NexCut's own feed: electron-builder's generic provider (package.json build.publish) pointing at
// https://oss.atomx.top/nexcut/updates (latest*.yml + installers, uploaded by scripts/publish-nexcut-release.sh).
// The manual "download" link goes to the generated download page. Never falls back to upstream.
export const NEXCUT_UPDATE_FEED_URL = "https://oss.atomx.top/nexcut/updates";
export const NEXCUT_DOWNLOAD_PAGE_URL = "https://oss.atomx.top/nexcut/download.html";
/** Internal ad-hoc qualification builds never consume the public latest feed. */
export function productUpdateDelivery(internal: boolean): UpdateDeliveryPolicy {
  return Object.freeze(internal ? { enabled: false, releasesUrl: null }
    : { enabled: true, releasesUrl: NEXCUT_DOWNLOAD_PAGE_URL });
}
export const PRODUCT_UPDATE_DELIVERY: UpdateDeliveryPolicy = productUpdateDelivery(
  process.env.NEXCUT_INTERNAL_INSTALLER === "1",
);

export const PRODUCT_UPDATES_DISABLED_REASON =
  "Updates are disabled: no release feed is configured for NexCut.";

export function supportsAutomaticUpdates(
  platform: NodeJS.Platform,
  isPackaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
  delivery: UpdateDeliveryPolicy = PRODUCT_UPDATE_DELIVERY,
): boolean {
  if (!delivery.enabled || !isPackaged) return false;
  if (platform === "win32" || platform === "darwin") return true;
  return platform === "linux" && Boolean(env.APPIMAGE);
}

export function resolveDefaultUpdatePreference(
  platform: NodeJS.Platform,
  isPackaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
  distribution?: WindowsDistribution,
  delivery: UpdateDeliveryPolicy = PRODUCT_UPDATE_DELIVERY,
): UpdatePreference {
  if (!supportsAutomaticUpdates(platform, isPackaged, env, delivery)) return "manual";
  if (
    platform === "win32" &&
    (Boolean(env.PORTABLE_EXECUTABLE_FILE) || distribution === "zip" || distribution === "portable")
  ) {
    return "manual";
  }
  return "automatic";
}

export function resolveStoredUpdatePreference(
  value: unknown,
  fallback: UpdatePreference,
): UpdatePreference {
  return value === "automatic" || value === "manual" ? value : fallback;
}

export function resolveEffectiveUpdatePreference(
  preference: UpdatePreference,
  automaticSupported: boolean,
): UpdatePreference {
  return automaticSupported ? preference : "manual";
}

export function resolveUpdateMode(
  platform: NodeJS.Platform,
  isPackaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
  distribution?: WindowsDistribution,
  preference?: UpdatePreference,
  delivery: UpdateDeliveryPolicy = PRODUCT_UPDATE_DELIVERY,
): UpdateMode {
  if (!delivery.enabled || !isPackaged) return "disabled";
  if (!supportsAutomaticUpdates(platform, isPackaged, env, delivery)) return "manual";
  const selected =
    preference ??
    resolveDefaultUpdatePreference(platform, isPackaged, env, distribution, delivery);
  return selected === "automatic" ? "in-app" : "manual";
}
