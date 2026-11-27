// Production form primitive + modal; only account/HTTP edges are absent.
import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Select, Field, Button } from "../../apps/desktop/src/components/ui";
import { SettingsMenuSelect } from "../../apps/desktop/src/components/settings/SettingsMenuSelect";
import { Modal } from "../../apps/desktop/src/features/content-factory/FactoryParts";
import { factoryText } from "../../apps/desktop/src/features/content-factory/text";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import "../../apps/desktop/src/styles/ui-kit.css";
import "../../apps/desktop/src/features/autoedit/autoedit.css";
import "../../apps/desktop/src/features/content-factory/content-factory.css";

await i18n.use(initReactI18next).init({ lng: "zh-CN", resources: { "zh-CN": { translation: {} } }, interpolation: { escapeValue: false } });
window.fetch = (() => { throw new Error("Real network forbidden"); }) as typeof fetch;
let value = "30", changed = 0, closed = 0, serial = 0, mode = "form";
function Fixture() {
  const [duration, setDuration] = useState("30"), [disabled, setDisabled] = useState(false);
  const tx = factoryText("zh-CN");
  const content = <>
    <Field label="目标时长"><Select aria-label="目标时长" data-duration name="duration" value={duration} disabled={disabled}
      onChange={event => { changed += 1; value = event.currentTarget.value; setDuration(value); }}>
      <option value="30">30 秒</option><option value="60" disabled>60 秒</option><option value="90">90 秒</option><option value="120">120 秒</option>
    </Select></Field>
    <Field label="非受控"><Select data-uncontrolled defaultValue="b"><option value="a">Alpha</option><option value="b">Beta</option><option value="c">Charlie</option></Select></Field>
    <Field label="长列表"><Select aria-label="长列表" data-long defaultValue="15">{Array.from({ length: 25 }, (_, i) => <option key={i} value={String(i)}>第 {i + 1} 项内容</option>)}</Select></Field>
    <fieldset disabled><Field label="不可用"><Select aria-label="不可用" data-fieldset value="a"><option value="a">Alpha</option><option value="b">Beta</option></Select></Field></fieldset>
    <Button type="button" data-toggle-disabled onClick={() => setDisabled(old => !old)}>切换禁用</Button>
    <Button type="button" data-after>后续按钮</Button>
    <Select className="review-select review-round-scope" aria-label="紧凑工具栏" data-compact value="a"><option value="a">Alpha</option><option value="b">Beta</option></Select>
    <SettingsMenuSelect value="a" label="原设置菜单" options={[{ id: "a", label: "Alpha" }, { id: "b", label: "Beta" }]} onChange={() => {}} />
  </>;
  if (mode === "modal") return <Modal title="测试弹窗" tx={tx} onClose={() => { closed += 1; }} footer={<Button>完成</Button>}>{content}</Modal>;
  return <form style={{ display: "grid", gap: 16, width: "min(360px, 100%)", padding: 20 }}>{content}</form>;
}
const root = createRoot(document.getElementById("root")!);
function mount(next = "form") { mode = next; value = "30"; changed = closed = 0; flushSync(() => root.render(<Fixture key={++serial} />)); }
const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const trigger = (selector: string) => document.querySelector<HTMLSelectElement>(selector)!.closest("[data-form-select]")!.querySelector<HTMLButtonElement>("[aria-haspopup=listbox]")!;
const menu = () => document.querySelector<HTMLElement>(".form-select-menu.is-open");
function assert(condition: unknown, message: string): asserts condition { if (!condition) throw new Error(message); }
async function until(condition: () => unknown, label: string) {
  const end = Date.now() + 5000;
  while (!condition()) { if (Date.now() > end) throw new Error(`Timeout ${label}`); await new Promise(resolve => requestAnimationFrame(resolve)); }
}
function click(node: HTMLElement) { flushSync(() => node.click()); }
function key(node: HTMLElement, name: string) { flushSync(() => node.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }))); }
async function open(selector: string) {
  const button = trigger(selector); button.scrollIntoView({ block: "center" }); click(button);
  await until(() => menu() && menu()!.getClientRects().length, "menu opens");
  await until(() => menu()!.contains(document.activeElement), "focus enters menu");
  const a = button.getBoundingClientRect(), m = menu()!.getBoundingClientRect(), arrow = button.querySelector("svg")!.getBoundingClientRect();
  assert(m.top >= a.bottom + 4 && Math.abs(m.left - a.left) <= 1 && Math.abs(m.width - a.width) <= 1, `bottom/matching anchor: ${JSON.stringify({ a, m })}`);
  assert(Math.abs(a.right - arrow.right - 14) <= 1, "chevron is inset 14px");
  return button;
}
(window as unknown as { formSelectProbe: () => Promise<unknown> }).formSelectProbe = async () => {
  mount();
  const fieldButton = trigger("select[data-uncontrolled]");
  assert(fieldButton.getAttribute("aria-label") === "非受控", "Field label names visible button");
  const compact = trigger("select[data-compact]").getBoundingClientRect();
  assert(compact.height <= 24, "compact toolbar height retained");
  let button = await open("select[data-duration]");
  assert(document.activeElement?.getAttribute("data-menu-value") === "30", "current option focused");
  key(document.activeElement as HTMLElement, "ArrowDown"); assert(document.activeElement?.getAttribute("data-menu-value") === "90", "arrows skip disabled");
  key(document.activeElement as HTMLElement, "End"); assert(document.activeElement?.getAttribute("data-menu-value") === "120", "End reaches last");
  key(document.activeElement as HTMLElement, "Home"); assert(document.activeElement?.getAttribute("data-menu-value") === "30", "Home reaches first");
  click(menu()!.querySelector<HTMLButtonElement>('[data-menu-value="90"]')!);
  await until(() => !menu() && value === "90", "mouse selection updates native event");
  assert(changed === 1 && button.innerText === "90 秒", "one controlled onChange and current display");
  await open("select[data-duration]"); click(find("[data-toggle-disabled]")!); await until(() => !menu(), "disable closes open menu");
  click(find("[data-toggle-disabled]")!); assert(!menu(), "re-enable does not reopen stale menu");
  assert(new FormData(document.querySelector("form")!).get("duration") === "90", "form serialization preserved");
  await open("select[data-duration]"); key(document.activeElement as HTMLElement, "Escape");
  await until(() => !menu() && document.activeElement === button, "Escape restores trigger");
  click(find("[data-toggle-disabled]")!); click(button); assert(!menu(), "disabled control does not open");
  click(find("[data-toggle-disabled]")!); click(trigger("select[data-fieldset]")); assert(!menu(), "disabled fieldset does not open");
  await open("select[data-uncontrolled]"); key(document.activeElement as HTMLElement, "c");
  assert(document.activeElement?.getAttribute("data-menu-value") === "c", "typeahead"); click(document.activeElement as HTMLElement);
  await until(() => trigger("select[data-uncontrolled]").innerText === "Charlie", "uncontrolled state updates");
  document.querySelector("form")!.reset(); await until(() => trigger("select[data-uncontrolled]").innerText === "Beta", "form reset restores default label");
  await open("select[data-long]");
  const scroller = menu()!.querySelector<HTMLElement>(".settings-menu-select-results")!;
  assert(scroller.scrollHeight > scroller.clientHeight && menu()!.getBoundingClientRect().bottom <= innerHeight - 7, "long options scroll within viewport");
  find("[data-after]")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })); await until(() => !menu(), "outside dismisses");
  mount("modal"); button = await open("select[data-duration]");
  assert(menu()!.closest("[data-modal-layer-host]"), "modal menu uses modal layer host");
  const option = menu()!.querySelector<HTMLButtonElement>('[data-menu-value="120"]')!, point = option.getBoundingClientRect();
  const hit = document.elementFromPoint(point.x + 20, point.y + point.height / 2);
  assert(hit && (option === hit || option.contains(hit)), "menu paints above modal and is pointer accessible");
  key(document.activeElement as HTMLElement, "Escape"); await until(() => !menu(), "modal dropdown Escape");
  assert(closed === 0 && document.querySelector('[role=dialog]'), "menu Escape does not close parent dialog");
  await open("select[data-duration]"); click(menu()!.querySelector<HTMLButtonElement>('[data-menu-value="90"]')!);
  assert(value === "90" && closed === 0, "modal selection updates without closing dialog");
  mount();
  button = trigger("select[data-duration]"); button.focus(); key(button, "ArrowDown");
  await until(() => menu() && menu()!.contains(document.activeElement), "keyboard trigger opens and focuses option"); key(document.activeElement as HTMLElement, "Tab"); await until(() => !menu() && document.activeElement === trigger("select[data-uncontrolled]"), "Tab moves to next form control");
  return { cases: 12, noRealNetwork: true, mutations: 0 };
};
(window as unknown as { formSelectScreenshot: (name: string) => Promise<void> }).formSelectScreenshot = async name => {
  mount(name === "modal" ? "modal" : "form");
  if (name === "long") await open("select[data-long]"); else await open("select[data-duration]");
};
