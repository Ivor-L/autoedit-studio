import { useEffect } from "react";
import { useAppStore } from "../../stores/app-store";
import { CloudError } from "./cloud";
import { collectLocalTopics, latestLocalTopicJob, LOCAL_TOPICS_EVENT, startLocalTopics } from "./localTopics";
import { dueSlot, LOCAL_TOPIC_SCHEDULE_EVENT, readLocalTopicSchedule, writeLocalTopicSchedule } from "./localTopicSchedule";
import { profileScope, profileScopeManaged, subscribeProfileScope } from "./profileScope";
import { recentWorkTopics } from "./recentTopics";
import { currentFactory } from "./store";
import { boundedTopicExclusions } from "./TopicReangle";

const TICK_MS = 60_000;

/** Collects finished local topic sessions and runs the local auto-topic schedule while the app is open. */
export function LocalTopicObserver({ accountId }: { accountId: string | null }) {
  useEffect(() => {
    if (!accountId) return;
    let alive = true, pending = false, again = false;
    const run = async () => {
      if (!alive) return;
      if (pending) { again = true; return; }
      pending = true;
      try {
        await collectLocalTopics(accountId);
        if (alive) await runSchedule(accountId);
      } catch (error) { if (alive) console.warn("[nexcut] local topics paused", error instanceof Error ? error.message : "unknown failure"); }
      finally { pending = false; if (alive && again) { again = false; queueMicrotask(() => void run()); } }
    };
    let running = JSON.stringify(useAppStore.getState().runningSessions);
    const sessions = useAppStore.subscribe(state => {
      const next = JSON.stringify(state.runningSessions);
      if (next !== running) { running = next; void run(); }
    });
    const trigger = () => void run();
    window.addEventListener(LOCAL_TOPICS_EVENT, trigger);
    window.addEventListener(LOCAL_TOPIC_SCHEDULE_EVENT, trigger);
    const scope = subscribeProfileScope(trigger);
    const timer = setInterval(trigger, TICK_MS);
    void run();
    return () => {
      alive = false; sessions(); scope(); clearInterval(timer);
      window.removeEventListener(LOCAL_TOPICS_EVENT, trigger); window.removeEventListener(LOCAL_TOPIC_SCHEDULE_EVENT, trigger);
    };
  }, [accountId]);
  return null;
}

async function runSchedule(accountId: string): Promise<void> {
  const scope = profileScope();
  if (scope.accountId !== accountId || (profileScopeManaged() && !scope.profileId)) return;
  const schedule = readLocalTopicSchedule(accountId, scope.profileId);
  const slot = dueSlot(schedule);
  if (!slot || latestLocalTopicJob(accountId, "topic_recommend", "", scope.profileId)?.status === "running") return;
  // Record the slot first: a failing run waits for the next slot instead of retrying every tick.
  const now = new Date().toISOString();
  writeLocalTopicSchedule(accountId, scope.profileId, { ...schedule, lastSlot: slot.toISOString(), lastRunAt: now, lastError: undefined });
  try {
    await startLocalTopics({ kind: "topic_recommend", trigger: "auto", input: { limit: schedule.count, excludeTopics: boundedTopicExclusions(recentWorkTopics(currentFactory().projects, currentFactory().scripts)) } });
  } catch (error) {
    const message = error instanceof CloudError || error instanceof Error ? error.message : "unknown failure";
    writeLocalTopicSchedule(accountId, scope.profileId, { ...schedule, lastSlot: slot.toISOString(), lastRunAt: now, lastError: message });
  }
}
