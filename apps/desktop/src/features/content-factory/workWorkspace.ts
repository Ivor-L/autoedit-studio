import { api } from "../../lib/api";
import { normalizeProjectPath } from "../../lib/sidebar-session-groups";
import { useAppStore } from "../../stores/app-store";

/** Prepare only when Work has no local workspace. No prompt or model admission. */
export async function prepareWorkWorkspace(current: () => boolean): Promise<void> {
  const initial = useAppStore.getState();
  if (initial.workspace?.remote) throw new Error("A remote workspace cannot own local authoring");
  if (initial.workspace?.path) return;
  const valid = () => current() && useAppStore.getState().page === initial.page
    && !useAppStore.getState().workspace?.remote && !useAppStore.getState().workspace?.path;
  let { workspace } = await api.getProject();
  if (!valid()) return;
  if (!workspace) {
    const { path } = await api.prepareNexcutWorkspace();
    if (!valid()) return;
    workspace = (await api.setProject(path)).workspace;
  }
  if (!valid()) return;
  if (!workspace?.path || workspace.remote || !normalizeProjectPath(workspace.path)) throw new Error("Local authoring workspace unavailable");
  useAppStore.setState({ workspace, activeProjectPath: workspace.path });
}
