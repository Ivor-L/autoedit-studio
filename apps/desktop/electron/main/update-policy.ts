import type { UpdateMode, UpdatePreference } from "@pi-desktop/shared";

export type WindowsDistribution = "installed" | "zip" | "portable";

/** Product delivery is independent of the legacy application/data identity. */
export type UpdateDeliveryPolicy =
  | { readonly enabled: false; readonly releasesUrl: null }
  | { readonly enabled: true; readonly releasesUrl: string };

// No NexCut release feed has been confirmed. Never fall back to upstream.
export const PRODUCT_UPDATE_DELIVERY: UpdateDeliveryPolicy = Object.freeze({
  enabled: false,
  releasesUrl: null,
});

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
