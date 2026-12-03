// Explicit M0 handoff contract. No upload or paid work occurs until a workspace owns it.
import { uploadVideo } from "../autoedit/engine";
import { api } from "../../lib/api";
import { assertProfileScope, profileScope, type ProfileScope } from "./profileScope";
export interface IterationVideoInput { upload: string; filename: string; scope: ProfileScope }
type Handoff = (input: IterationVideoInput) => Promise<void>;
let handoff: Handoff | null = null;
export function registerIterationVideoHandoff(value: Handoff): () => void { handoff = value; return () => { if (handoff === value) handoff = null; }; }
export async function submitIterationVideo(file: File, onProgress: (ratio: number) => void): Promise<void> {
  const scope = profileScope(), next = handoff;
  if (!next) throw new Error("Local video workspace integration is not available");
  const owner = await api.nexcutAccountStatus(); assertProfileScope(scope);
  if (!scope.accountId || owner.user?.id !== scope.accountId || !owner.loggedIn) throw new DOMException("Account changed", "AbortError");
  const upload = await uploadVideo(file, onProgress); assertProfileScope(scope);
  await next({ upload, filename: file.name, scope }); assertProfileScope(scope);
}
