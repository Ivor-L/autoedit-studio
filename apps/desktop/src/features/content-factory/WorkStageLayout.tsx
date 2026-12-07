import type { ReactNode } from "react";
import { Panel } from "../../components/ui";
export function WorkStageLayout({ form, output, actions }: { form: ReactNode; output: ReactNode; actions?: ReactNode }) {
  return <div className="work-stage-layout" data-work-stage-layout>
    <Panel className="work-input-panel"><div className="work-form-content">{form}</div>
      {actions && <div className="work-stage-actions" data-stage-actions>{actions}</div>}
    </Panel>
    <Panel className="work-output-panel">{output}</Panel>
  </div>;
}
