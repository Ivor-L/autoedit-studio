// NexCut content-factory local data, shared by Electron Main and the renderer.

/** One local writing style folder under ~/Documents/NexCut/写作风格/<name>/. */
export interface NexcutLocalStyle {
  name: string;
  /** Number of sample files in raw/. */
  sampleCount: number;
  /** True once profile.json with all six fields exists. */
  distilled: boolean;
  summary: string;
  /** ISO date from profile.json `updatedAt`, when present. */
  updatedAt: string | null;
}

/** The six Writing DNA fields, identical to the mini program's profile. */
export const WRITING_DNA_FIELDS = [
  "languageDna",
  "structurePatterns",
  "cognitiveFramework",
  "materialStrategy",
  "visualStyleGuide",
  "writingDna",
] as const;

export type WritingDnaField = (typeof WRITING_DNA_FIELDS)[number];

export type WritingDnaProfile = Record<WritingDnaField, string>;

export interface NexcutLocalStyleProfile {
  name: string;
  profile: WritingDnaProfile;
  summary: string;
  sampleCount: number;
}

/**
 * Renderer-owned content-factory state (scripts, projects) persisted by Main as
 * one JSON document. Main validates only the envelope and size; the renderer
 * owns the inner shape and migrates it by `version`.
 */
export interface NexcutFactoryDocument {
  version: number;
  [key: string]: unknown;
}
