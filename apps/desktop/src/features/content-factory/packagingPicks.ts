import { applyProfileMemory } from "./profileStore";
import { assertProfileScope, belongsToProfile, profileScope } from "./profileScope";
import { currentFactory, upsertScript } from "./store";

async function identity(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, "0")).join("");
}
const pending = new Map<string, Promise<void>>();
/** A pick is a user-confirmed observation, never automatic permanent preference promotion. */
export async function selectPackaging(projectId: string, platform: string, field: "titles" | "openings", text: string): Promise<void> {
  const scope = profileScope(), project = currentFactory().projects.find(item => item.id === projectId);
  if (!project || !belongsToProfile(project, scope) || !scope.profileId || !project.publishCopy?.platforms.find(item => item.platform === platform)?.[field].includes(text)) throw new DOMException("Packaging changed", "AbortError");
  if (field === "openings" && project.writeRequest && project.writeRequest.status !== "failed") throw new Error("Writing is still running / 写稿进行中");
  const key = `${scope.accountId}:${scope.profileId}:${projectId}:${platform}:${field}:${text}`;
  const prior = pending.get(key); if (prior) return prior;
  const initial = currentFactory().scripts.find(item => item.id === project.scriptId)?.body;
  const task = (async () => {
    const id = await identity(key); assertProfileScope(scope);
    const receipt = await applyProfileMemory(scope.profileId!, { id: `pick-${id}`, kind: "packaging", text: `${platform} · ${field === "titles" ? "Title / 标题" : "Opening / 开头"}: ${text}`.slice(0, 1000), stage: "observed", refId: "user", confirmed: true });
    assertProfileScope(scope);
    {
      const latest = currentFactory().projects.find(item => item.id === projectId), script = currentFactory().scripts.find(item => item.id === latest?.scriptId);
      if (!script || !latest || !belongsToProfile(latest, scope)) throw new DOMException("Work changed", "AbortError");
      if (field === "openings" && latest.writeRequest && latest.writeRequest.status !== "failed") throw new Error("Writing is still running / 写稿进行中");
      if (script.body !== initial) throw new Error("Script changed; select again / 文稿已变化，请重新选择");
      if (field === "titles") upsertScript({ ...script, title: text });
      else {
        if (!receipt.memory || receipt.memory.id !== `pick-${id}` || receipt.memory.kind !== "packaging"
          || receipt.memory.stage !== "observed" || typeof receipt.memory.text !== "string") throw new Error("Invalid opening confirmation / 开头确认回执无效");
        // Preserve all subsequent paragraphs; the user explicitly chose only the opening.
        const parts = script.body.split(/\n\s*\n/); parts[0] = text;
        upsertScript({ ...script, body: parts.join("\n\n") });
      }
    }
  })();
  pending.set(key, task); try { await task; } finally { if (pending.get(key) === task) pending.delete(key); }
}
