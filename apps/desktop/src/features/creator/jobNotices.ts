import { currentFactory, ensureFactoryLoaded, factoryReady, flushFactory, transactFactory } from "../content-factory/store";
import type { CreatorJobKind } from "./jobStatus";
import type { CreatorNotice } from "./jobNoticeModel";
export { normalizeCreatorNotices, type CreatorNotice } from "./jobNoticeModel";

export const creatorNoticeId = (accountId: string, kind: CreatorJobKind, id: string, status: CreatorNotice["status"]) =>
  `creator:${encodeURIComponent(accountId)}:${kind}:${encodeURIComponent(id)}:${status}`;
export const creatorNotices = (accountId: string) => (currentFactory().creatorNotices ?? []).filter(item => item.accountId === accountId);
let writing: Promise<unknown> = Promise.resolve();
/** No dedupe acknowledgement until Main has acknowledged the ordered document write. */
export function persistCreatorNotice(notice: CreatorNotice, current: () => boolean): Promise<boolean> {
  const run = async () => {
    await ensureFactoryLoaded();
    if (!current() || !factoryReady()) return false;
    if (creatorNotices(notice.accountId).some(item => item.id === notice.id)) return false;
    transactFactory(state => ({ ...state, creatorNotices: [...(state.creatorNotices ?? []), notice].slice(-512) }));
    try { await flushFactory(); }
    catch (error) {
      transactFactory(state => ({ ...state, creatorNotices: (state.creatorNotices ?? []).filter(item => item.id !== notice.id) }));
      throw error;
    }
    return current();
  };
  const result = writing.then(run); writing = result.catch(() => undefined); return result;
}
/** Called only after a corresponding destination has actually opened. Never marks server notices. */
export async function readCreatorNotice(accountId: string, id: string, current: () => boolean): Promise<void> {
  if (!current() || !factoryReady()) return;
  const notice = creatorNotices(accountId).find(item => item.id === id);
  if (!notice || notice.readAt) return;
  const readAt = new Date().toISOString();
  transactFactory(state => ({ ...state, creatorNotices: (state.creatorNotices ?? []).map(item =>
    item.accountId === accountId && item.id === id ? { ...item, readAt } : item) }));
  try { await flushFactory(); }
  catch (error) {
    transactFactory(state => ({ ...state, creatorNotices: (state.creatorNotices ?? []).map(item =>
      item.accountId === accountId && item.id === id && item.readAt === readAt ? notice : item) }));
    throw error;
  }
}
