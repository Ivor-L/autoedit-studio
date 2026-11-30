import type { ScriptVersion, ScriptMaterial } from "./cloud";

/** Validate optional structured output without inventing missing headline candidates. */
export function scriptTitles(version: Pick<ScriptVersion, "title" | "titles">): string[] {
  const titles = version.titles;
  if (!Array.isArray(titles) || titles.length !== 5 || titles.some(value => typeof value !== "string" || !value.trim() || Array.from(value).length > 30)) return [version.title].filter(Boolean);
  const clean = titles.map(value => value.trim());
  return new Set(clean.map(value => value.replace(/\s+/gu, "").toLocaleLowerCase())).size === 5 ? clean : [version.title].filter(Boolean);
}

/** Preserve author paragraph breaks. Legacy unbroken text is displayed unchanged. */
export function scriptParagraphs(script: string): string[] {
  return script.replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/).map(value => value.trim()).filter(Boolean);
}

export function isStructuredScriptVersion(value: unknown): value is ScriptVersion {
  if (!value || typeof value !== "object") return false;
  const v = value as ScriptVersion;
  return typeof v.title === "string" && typeof v.script === "string" && Boolean(v.script.trim())
    && v.script.length <= 20000 && scriptTitles(v).length === 5;
}

/** Refuse unsupported/oversized context, rather than silently dropping source text. */
export function validateScriptMaterials(materials: ScriptMaterial[]): boolean {
  return materials.length <= 8 && materials.reduce((total, item) => total + (item.text?.length ?? 0), 0) <= 40000
    && materials.every(item => item.id.length <= 120 && item.title.length > 0 && item.title.length <= 160
      && (item.text?.length ?? 0) <= 20000 && (item.url?.length ?? 0) <= 2000);
}
