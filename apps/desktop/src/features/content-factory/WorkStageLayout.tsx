import type { ReactNode } from "react";
import { Panel } from "../../components/ui";
import { useWorkEditorText } from "./workEditorText";
export function WorkStageLayout({ form, output, actions }: { form: ReactNode; output: ReactNode; actions?: ReactNode }) {
  const tx = useWorkEditorText();
  return <div className="work-stage-layout" data-work-stage-layout>
    <Panel className="work-input-panel"><h3>{tx.form}</h3><div className="work-form-content">{form}</div>
      {actions && <div className="work-stage-actions" data-stage-actions>{actions}</div>}
    </Panel>
    <Panel className="work-output-panel"><h3>{tx.output}</h3>{output}</Panel>
  </div>;
}
