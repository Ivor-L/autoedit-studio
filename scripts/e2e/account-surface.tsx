import React, { useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { AccountBadge } from "../../apps/desktop/src/features/autoedit/AutoeditAccount";
import { useAutoeditText } from "../../apps/desktop/src/features/autoedit/text";
import { Modal } from "../../apps/desktop/src/features/content-factory/FactoryParts";
import { useFactoryText } from "../../apps/desktop/src/features/content-factory/text";
import { Button } from "../../apps/desktop/src/components/ui";
import type { AccountState } from "../../apps/desktop/src/features/autoedit/engine";

const picture = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#6c807a"/><circle cx="40" cy="28" r="16" fill="#eee"/><path d="M12 80V65a28 28 0 0 1 56 0v15" fill="#eee"/></svg>')}`;
let account: AccountState = { billing: true, loggedIn: true, balance: 98138, rechargeUrl: "https://billing.invalid/topup", user: { id: "fixture", name: "Test Creator", email: "creator@fixture.invalid", avatar: picture } };
const calls: string[] = [], opened: string[] = [];
let saveFails = true;
window.piDesktop = { platform: "darwin", on() { return () => {}; }, async invoke(channel: string, input?: { name?: string }) {
  calls.push(channel);
  if (channel === "pi-desktop/nexcut/updateProfile") {
    if (saveFails) return { ok: false, error: { code: "FIXTURE", message: "Controlled save failure" } };
    account = { ...account, user: { ...account.user!, name: input?.name || account.user!.name } };
    return { ok: true, data: account.user };
  }
  if (channel === "pi-desktop/nexcut/logout") return { ok: true, data: { loggedIn: false } };
  throw new Error(`Unexpected fixture IPC ${channel}`);
} } as unknown as typeof window.piDesktop;
window.open = ((url: string) => { opened.push(url); return null; }) as typeof window.open;
window.fetch = (async () => { throw new Error("Network forbidden in account surface test"); }) as typeof fetch;
await i18n.use(initReactI18next).init({ lng: "zh-CN", fallbackLng: "en", resources: { en: { translation: {} }, "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
const root = createRoot(document.getElementById("root")!);
let version = 0;
function Fixture() {
  const tx = useAutoeditText(), ftx = useFactoryText();
  const [, update] = useState(0), [modal, setModal] = useState(false);
  return <main style={{ width: "100vw", minHeight: "100vh", padding: 16, background: "repeating-linear-gradient(0deg, transparent 0 32px, var(--ds-bg-chip) 32px 64px)" }}>
    <div style={{ position: "fixed", inset: "80px 16px", overflow: "hidden", pointerEvents: "none", color: "var(--ds-text-primary)", fontSize: 28 }} aria-hidden>Background content behind floating surfaces<br />Background content behind floating surfaces<br />Background content behind floating surfaces<br />Background content behind floating surfaces</div>
    <Button data-open-fixture-modal onClick={() => setModal(true)}>{ftx.create}</Button>
    <aside className="sidebar sidebar-surface" data-account-boundary style={{ position: "fixed", left: 16, top: 72, bottom: 16, height: "auto", "--ds-sidebar-width": "240px" } as CSSProperties}>
      <div className="sidebar-body">
        <div className="sidebar-footer no-drag">
          <div className="autoedit-account-slot autoedit-account-sidebar"><AccountBadge account={account} tx={tx} variant="sidebar" onLogin={() => {}} onChanged={() => { update(value => value + 1); }} /></div>
          <Button className="footer-settings footer-settings-icon" aria-label="Fixture settings">⚙</Button>
        </div>
      </div>
    </aside>
    {modal ? <Modal title={ftx.create} tx={ftx} onClose={() => setModal(false)} footer={<Button onClick={() => setModal(false)}>{ftx.close}</Button>}><p>{ftx.projectName}</p></Modal> : null}
  </main>;
}
const render = () => flushSync(() => root.render(<Fixture key={++version} />));
render();
function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
const click = (selector: string) => { const n = document.querySelector<HTMLElement>(selector); assert(n, selector); flushSync(() => n.click()); };
const until = async (predicate: () => unknown, message: string) => { const end = Date.now() + 5000; while (!predicate()) { if (Date.now() > end) throw new Error(message); await new Promise(resolve => requestAnimationFrame(resolve)); } };
const open = () => click(".autoedit-account-chip");
function checkPaint(selector: string) {
  const node = document.querySelector<HTMLElement>(selector)!; assert(node, `Missing ${selector}`);
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const ctx = c.getContext("2d")!; ctx.fillStyle = getComputedStyle(node).backgroundColor; ctx.fillRect(0, 0, 1, 1);
  assert(ctx.getImageData(0, 0, 1, 1).data[3] === 255, `Opaque ${selector}: ${getComputedStyle(node).backgroundColor}`);
  for (let p: HTMLElement | null = node; p; p = p.parentElement) assert(getComputedStyle(p).opacity === "1", "No translucent ancestor");
}
function checkAccount() {
  checkPaint(".autoedit-account-card");
  const card = document.querySelector<HTMLElement>(".autoedit-account-card")!, identity = card.querySelector<HTMLElement>("[data-action=edit-profile]")!, credits = card.querySelector<HTMLElement>(".autoedit-account-credit-row")!, topup = card.querySelector<HTMLElement>("[data-action=recharge-account]")!, logout = card.querySelector<HTMLElement>("[data-action=logout-account]")!;
  assert(identity?.querySelector("img") && identity.textContent?.includes(account.user!.name), "Picture/name edit entry");
  assert(credits?.contains(topup) && topup.getBoundingClientRect().left > credits.querySelector(".autoedit-account-big")!.getBoundingClientRect().left, "Topup to right of credits");
  assert(logout.getBoundingClientRect().top >= credits.getBoundingClientRect().bottom && Math.abs(logout.getBoundingClientRect().width - logout.parentElement!.clientWidth) < 1, "Full-width bottom logout");
  const r = card.getBoundingClientRect(); assert(r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, "Account stays inside viewport");
  const slot = document.querySelector<HTMLElement>(".autoedit-account-sidebar")!.getBoundingClientRect();
  const boundary = document.querySelector<HTMLElement>("[data-account-boundary]")!.getBoundingClientRect();
  assert(r.left >= slot.left - 1 && r.right <= slot.right + 1 && r.left >= boundary.left && r.right <= boundary.right, `Account stays inside actual sidebar slot: ${r.width}/${slot.width}`);
  assert(r.bottom <= slot.top && r.top >= boundary.top && r.height <= 220, "Compact card opens above footer inside clipped sidebar");
  for (const action of [identity, topup, logout]) {
    const a = action.getBoundingClientRect();
    assert(a.left >= r.left && a.right <= r.right && a.top >= r.top && a.bottom <= r.bottom, "Account action contained");
    assert(document.elementFromPoint(a.left + a.width / 2, a.top + a.height / 2)?.closest("button") === action, "Account action not clipped or occluded");
  }
  assert(topup.getBoundingClientRect().left >= credits.querySelector(".autoedit-account-big")!.getBoundingClientRect().right, "Credits do not overlap recharge");
  assert(card.scrollWidth <= card.clientWidth, "No hidden account content overflow");
}
Object.assign(window, {
  async accountSurfaceProbe() {
    const chip = document.querySelector<HTMLElement>(".autoedit-account-chip")!;
    assert(!chip.querySelector(".autoedit-account-balance") && !chip.textContent?.includes(account.balance!.toLocaleString()), "Closed sidebar shows identity only, never duplicate credits");
    open(); checkAccount();
    assert(document.querySelector(".autoedit-account-big")?.textContent?.includes(account.balance!.toLocaleString()), "Existing account card retains the current credit balance");
    click("[data-action=edit-profile] img"); assert(document.querySelector(".autoedit-profile-editor"), "Avatar opens edit");
    click(".autoedit-profile-editor .autoedit-account-actions button:first-child");
    click("[data-action=edit-profile] strong"); assert(document.querySelector(".autoedit-profile-editor"), "Name opens edit");
    const input = document.querySelector<HTMLInputElement>(".autoedit-profile-name")!;
    flushSync(() => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "Updated Creator"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    click("[data-action=save-profile]"); await until(() => document.querySelector(".autoedit-profile-editor [role=alert]"), "Save failure visible");
    assert(input.value === "Updated Creator", "Failed save retains draft"); saveFails = false;
    click("[data-action=save-profile]"); await until(() => !document.querySelector(".autoedit-profile-editor"), "Save returns account"); checkAccount();
    click("[data-action=recharge-account]"); assert(opened.length === 1 && opened[0] === account.rechargeUrl, "Configured topup URL only");
    click("[data-action=logout-account]"); await until(() => !document.querySelector(".autoedit-account-card"), "Logout closes card");
    assert(calls.filter(c => c === "pi-desktop/nexcut/logout").length === 1 && calls.filter(c => c === "pi-desktop/nexcut/updateProfile").length === 2, "Only explicit profile/logout edges");
    return { profile: true, failureRetry: true, topup: true, logout: true, noRealNetwork: true };
  },
  async accountSurfaceLayout(sidebarWidth: number) {
    render();
    document.querySelector<HTMLElement>("[data-account-boundary]")!.style.setProperty("--ds-sidebar-width", `${sidebarWidth}px`);
    open(); checkAccount();
    const previous = account;
    account = { ...account, balance: 9999999, user: { ...account.user!, name: "A long creator name that must truncate inside its own account row" } };
    render();
    document.querySelector<HTMLElement>("[data-account-boundary]")!.style.setProperty("--ds-sidebar-width", `${sidebarWidth}px`);
    open(); checkAccount(); account = previous;
    click("[data-action=edit-profile]");
    const card = document.querySelector<HTMLElement>(".autoedit-account-card")!;
    assert(card.scrollWidth <= card.clientWidth, "Profile fields stay inside sidebar card");
    return { sidebarWidth, cardWidth: card.getBoundingClientRect().width };
  },
  async accountSurfaceScreenshot(mode: string) {
    render();
    if (mode === "modal") { click("[data-open-fixture-modal]"); checkPaint(".autoedit-dialog"); }
    else { open(); checkAccount(); if (mode === "profile") { click("[data-action=edit-profile]"); checkPaint(".autoedit-account-card"); } }
  },
});
