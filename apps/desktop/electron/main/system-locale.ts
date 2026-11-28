/** Electron's application locale can differ from the OS preferred languages. */
export type SystemLocaleSource = {
  getPreferredSystemLanguages?: () => readonly string[];
  getLocale?: () => string;
};

function normalizeLocale(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    return Intl.getCanonicalLocales(value.trim().replaceAll("_", "-"))[0] ?? null;
  } catch {
    return null;
  }
}

/** Read at the point of use, after app readiness; never cache a failed lookup. */
export function getSystemLocale(source: SystemLocaleSource): string {
  try {
    const languages = source.getPreferredSystemLanguages?.();
    if (Array.isArray(languages)) {
      for (const language of languages) {
        const locale = normalizeLocale(language);
        if (locale) return locale;
      }
    }
  } catch {
    // Older Electron/platform implementations may not expose OS preferences.
  }
  try {
    return normalizeLocale(source.getLocale?.()) ?? "en-US";
  } catch {
    // Native locale discovery must not prevent a window or recovery dialog.
    return "en-US";
  }
}

/** Manual app language remains authoritative; auto/absent follows the OS. */
export function resolveApplicationLocale(language: unknown, source: SystemLocaleSource): string {
  return typeof language === "string" && language && language !== "auto"
    ? language
    : getSystemLocale(source);
}
