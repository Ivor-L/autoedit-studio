// The window-wide "account changed" signal. It lives apart from AutoeditAccount.tsx so hooks, stores and test
// fixtures can listen or notify without importing the sign-in UI (its stylesheet, portals and brand images).
export const ACCOUNT_EVENT = "nexcut-account-changed";

/** Tell every account view in the window to refresh (after sign-in / sign-out / a job that spent credits). */
export function notifyAccountChanged() {
  window.dispatchEvent(new Event(ACCOUNT_EVENT));
}
