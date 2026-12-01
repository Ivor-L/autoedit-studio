import { IconCheck } from "../../components/icons";
import { Button } from "../../components/ui";
import { WORK_STAGES, type ContentProject, type ScriptDraft, type WorkStage } from "./store";
import { workStageStatus } from "./WorkModel";
import { useWorkText } from "./workText";

export function WorkStepper({ project, script, active, onChange }: { project: ContentProject; script?: ScriptDraft; active: WorkStage; onChange: (stage: WorkStage) => void }) {
  const tx = useWorkText(), states = workStageStatus(project, script);
  return <nav className="work-stepper" aria-label={tx.summary}><ol>{WORK_STAGES.map((stage, index) => <li key={stage} data-status={states[stage]} data-active={active === stage}>
    <Button variant="ghost" data-work-stage={stage} aria-current={active === stage ? "step" : undefined} onClick={() => onChange(stage)}>
      <span className="work-step-number" aria-hidden="true">{states[stage] === "done" ? <IconCheck size={12} /> : index + 1}</span><span className="work-step-label">{tx.stages[stage]}<small>{tx.states[states[stage]]}</small></span>
    </Button>
  </li>)}</ol></nav>;
}
