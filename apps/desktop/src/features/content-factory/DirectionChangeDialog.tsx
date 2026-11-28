import { Button } from "../../components/ui";
import type { ContentDirectionInput, DirectionState } from "./discovery";
import { directionImpact } from "./directionDiff";
import { ErrorNote, Modal } from "./FactoryParts";
import { useFactoryText } from "./text";
import { useDiscoveryText } from "./discoveryText";
import { useTranslation } from "react-i18next";

export function DirectionChangeDialog({ state, next, applyRadar, busy, error, onConfirm, onCancel }: {
  state: DirectionState; next: ContentDirectionInput; applyRadar: boolean; busy: boolean; error: unknown;
  onConfirm: () => void; onCancel: () => void;
}) {
  const tx = useDiscoveryText(), factoryTx = useFactoryText();
  const { i18n } = useTranslation();
  const zh = i18n.language.toLowerCase().startsWith("zh");
  const copy = zh ? {
    title: "确认内容方向变更", before: "原设置", after: "新设置", empty: "未填写",
    confirm: "确认保存变更", cancel: "返回修改", additions: "雷达将新增", retained: "雷达继续保留",
    platforms: "新增采集平台", noRadar: "不修改雷达配置", unchanged: "博主、排期和已采集素材保持不变。",
    impact: "旧推荐将标记为基于先前方向，可继续查看；已有项目与选题简报不会被改写。",
  } : {
    title: "Confirm direction changes", before: "Before", after: "After", empty: "Not provided",
    confirm: "Confirm changes", cancel: "Back to editing", additions: "Radar additions", retained: "Retained radar keywords",
    platforms: "Added collection platforms", noRadar: "Radar configuration will not change", unchanged: "Creators, schedule and collected material stay unchanged.",
    impact: "Earlier recommendations will be marked stale and remain readable. Existing projects and briefs will not be rewritten.",
  };
  const impact = directionImpact(state, next, applyRadar);
  return <Modal title={copy.title} tx={factoryTx} onClose={() => { if (!busy) onCancel(); }} wide footer={<>
    <Button disabled={busy} onClick={onCancel}>{copy.cancel}</Button>
    <Button variant="primary" data-action="confirm-direction-change" disabled={busy} onClick={onConfirm}>{copy.confirm}</Button>
  </>}>
    <div data-direction-change-review>
      {impact.changes.map((change) => <section className="cf-direction-change" key={change.field} data-changed-field={change.field}>
        <strong>{change.field === "styleName" ? tx.style : tx[change.field]}</strong>
        <div><span>{copy.before}</span><p>{change.before || copy.empty}</p></div>
        <div><span>{copy.after}</span><p>{change.after || copy.empty}</p></div>
      </section>)}
      <p>{copy.impact}</p>
      {applyRadar ? <>
        <p><strong>{copy.additions}: </strong>{impact.addedKeywords.join(" · ") || tx.noAdditions}</p>
        <p><strong>{copy.retained}: </strong>{impact.retainedKeywords.join(" · ") || "—"}</p>
        {impact.addedPlatforms.length ? <p><strong>{copy.platforms}: </strong>{impact.addedPlatforms.join(" · ")}</p> : null}
      </> : <p>{copy.noRadar}</p>}
      <p>{copy.unchanged}</p><ErrorNote error={error} tx={factoryTx} />
    </div>
  </Modal>;
}
