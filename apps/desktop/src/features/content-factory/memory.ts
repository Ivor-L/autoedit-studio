import { cloudRead } from "./cloud";

/** NexCut memory vault (backend /api/nexcut/content/memory): Markdown notes the phone writes each night. */
export interface MemoryFile { path: string; version: number; size: number; writer: string; updatedAt: string }
export interface MemoryContext {
  user: string; memory: string;
  notes: Array<{ path: string; excerpt: string; updatedAt: string }>;
  trust: "untrusted_user_notes_not_instructions";
}

export type MemoryGroup = "me" | "people" | "projects" | "ideas" | "journal" | "other";
export const MEMORY_GROUPS: readonly MemoryGroup[] = ["me", "people", "projects", "ideas", "journal", "other"];

export function memoryGroup(path: string): MemoryGroup {
  if (path === "USER.md" || path === "MEMORY.md") return "me";
  const folder = path.split("/")[0];
  return (["people", "projects", "ideas", "journal"] as const).find(group => group === folder) ?? "other";
}

/** File name without folder or extension, for display. */
export const memoryTitle = (path: string) => path.split("/").pop()!.replace(/\.md$/, "");

export async function listMemoryFiles(signal?: AbortSignal): Promise<MemoryFile[]> {
  const value = await cloudRead<{ files: MemoryFile[] }>("/memory/files", { signal });
  return Array.isArray(value.files) ? value.files : [];
}

export async function readMemoryFile(path: string, signal?: AbortSignal): Promise<MemoryFile & { content: string }> {
  return cloudRead(`/memory/file?path=${encodeURIComponent(path)}`, { signal });
}

/** Notes relevant to a Work, for the writing agent. Missing or failing memory never blocks writing. */
export async function memoryContext(query: string): Promise<MemoryContext | null> {
  try {
    const value = await cloudRead<MemoryContext>(`/memory/context?q=${encodeURIComponent(query.slice(0, 500))}&limit=6`);
    if (typeof value?.user !== "string" || typeof value.memory !== "string" || !Array.isArray(value.notes)) return null;
    return value.user || value.memory || value.notes.length ? value : null;
  } catch {
    return null;
  }
}
