import { useTranslation } from "react-i18next";

export const PORTRAIT_DIMENSIONS = ["identity", "style", "audience", "platforms", "preferences", "memory"] as const;
export type PortraitDimension = typeof PORTRAIT_DIMENSIONS[number];
export type PortraitSource = "user" | "link" | "inferred" | "missing" | "review";
export interface PortraitParagraph { text: string; source: PortraitSource; evidenceRefs: string[] }
export interface PortraitBlock { title: string; paragraphs: PortraitParagraph[] }
export type ProfilePortrait = { version: 1 } & Record<PortraitDimension, PortraitBlock[]>;
const sources = new Set<PortraitSource>(["user", "link", "inferred", "missing", "review"]);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) => Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value: unknown, limit: number): value is string => typeof value === "string" && !!value.trim() && value.length <= limit;
/** Validate at the rendering boundary; malformed generated content is not a successful portrait. */
export function isProfilePortrait(value: unknown): value is ProfilePortrait {
  if (!record(value) || !exact(value, ["version", ...PORTRAIT_DIMENSIONS]) || value.version !== 1) return false;
  for (const dimension of PORTRAIT_DIMENSIONS) {
    const blocks = value[dimension];
    if (!Array.isArray(blocks) || blocks.length < 1 || blocks.length > 8) return false;
    for (const block of blocks) {
      if (!record(block) || !exact(block, ["title", "paragraphs"]) || !text(block.title, 100) || !Array.isArray(block.paragraphs) || block.paragraphs.length < 1 || block.paragraphs.length > 8) return false;
      for (const paragraph of block.paragraphs) if (!record(paragraph) || !exact(paragraph, ["text", "source", "evidenceRefs"]) || !text(paragraph.text, 2000)
        || !sources.has(paragraph.source as PortraitSource) || !Array.isArray(paragraph.evidenceRefs) || paragraph.evidenceRefs.length > 8 || paragraph.evidenceRefs.some(ref => !text(ref, 200))) return false;
    }
  }
  try { return JSON.stringify(value).length <= 30000; } catch { return false; }
}
const en = {
  dimensions: { identity: "Identity & positioning", style: "Content style", audience: "Target audience", platforms: "Platform operations", preferences: "Preferences & boundaries", memory: "Experience & open questions" },
  sources: { user: "User provided", link: "Source evidence", inferred: "To confirm", missing: "Missing information", review: "Confirmed review" },
  title: "Detailed creator portrait", inputs: "Original inputs & configuration", edit: "Edit paragraph", save: "Save", cancel: "Cancel", invalid: "The detailed portrait response is invalid. Original profile fields are preserved.",
  memoryHint: "Initial suggestions and unknowns are not verified account experience. Confirmed review memory remains separate.",
};
const zh: typeof en = {
  dimensions: { identity: "身份定位", style: "内容风格", audience: "目标受众", platforms: "平台运营", preferences: "偏好与红线", memory: "经验沉淀与待验证问题" },
  sources: { user: "用户自述", link: "来源证据", inferred: "推断待确认", missing: "待补充", review: "已确认复盘" },
  title: "完整创作者画像", inputs: "原始填写与配置", edit: "编辑这段", save: "保存", cancel: "取消", invalid: "详细画像回执格式不正确，已保留原始画像字段。",
  memoryHint: "初建建议和未知项不代表本账号已验证经验；已确认的复盘记忆独立保留。",
};
export function useProfilePortraitText() { const { i18n } = useTranslation(); return i18n.language.startsWith("zh") ? zh : en; }
