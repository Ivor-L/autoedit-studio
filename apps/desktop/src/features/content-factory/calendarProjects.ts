// Calendar-to-local-project association. Server production remains authoritative.
import { calendar, type CalendarItem } from "./calendar";
import { createProject, openProject } from "./flows";
import { currentFactory, ensureFactoryLoaded, patchProject, upsertScript } from "./store";

export async function openCalendarProject(item: CalendarItem, accountId: string, signal: AbortSignal): Promise<void> {
  await ensureFactoryLoaded();
  signal.throwIfAborted();
  let project = currentFactory().projects.find((entry) => entry.calendarEntryId === item.id && entry.calendarAccountId === accountId);
  if (!project && item.projectId) project = currentFactory().projects.find((entry) => entry.id === item.projectId && (!entry.calendarAccountId || entry.calendarAccountId === accountId));
  if (!project) {
    const id = await createProject({
      ...(item.topicBrief ? { topicBrief: item.topicBrief } : item.inspirationId ? { inspirationId: item.inspirationId, inspirationTitle: item.title } : { topic: item.title }),
      body: item.script, avatarId: item.generation?.avatarId,
    }, signal);
    signal.throwIfAborted();
    patchProject(id, { calendarEntryId: item.id, calendarAccountId: accountId });
    project = currentFactory().projects.find((entry) => entry.id === id);
  }
  if (!project) throw new Error("Calendar project was not created");
  // Server association must succeed before opening production: local id is not proof of completion.
  const linked = await calendar.link(item.id, item.revision, project.id, project.presenterJobId ?? item.presenterJobId, signal);
  signal.throwIfAborted();
  patchProject(project.id, {
    calendarEntryId: item.id, calendarAccountId: accountId,
    ...(linked.item.presenterJobId ? { presenterJobId: linked.item.presenterJobId, presenterStatus: linked.item.status === "ready" ? "completed" : "processing", presenterVideo: linked.item.videoUrl } : {}),
  });
  const script = currentFactory().scripts.find((draft) => draft.id === project!.scriptId);
  if (script && !script.body && linked.item.script) upsertScript({ ...script, body: linked.item.script });
  openProject(project.id, "inspiration");
}
