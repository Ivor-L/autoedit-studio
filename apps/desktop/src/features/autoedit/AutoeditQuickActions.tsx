// Quick actions on the empty chat home: each card sends a plain request; the plugin skill
// (resources/plugins/autoedit.studio/skills/autoedit.md) carries the guided flow for each one.
import { useState, type ComponentType } from "react";
import { IconActivity, IconFolder, IconPalette, IconSparkles, IconTarget, IconVideo } from "../../components/icons";
import { useAppStore } from "../../stores/app-store";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";

type QuickKey = keyof AutoeditText["quick"];

const ACTIONS: { key: QuickKey; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { key: "preset", icon: IconPalette },
  { key: "edit", icon: IconVideo },
  { key: "extract", icon: IconSparkles },
  { key: "improve", icon: IconTarget },
  { key: "materials", icon: IconFolder },
  { key: "progress", icon: IconActivity },
];

export function AutoeditQuickActions() {
  const tx = useAutoeditText();
  const sendPrompt = useAppStore((s) => s.sendPrompt);
  const [busy, setBusy] = useState<QuickKey | null>(null);
  return (
    <div className="autoedit-quick" aria-label={tx.quickLabel}>
      {ACTIONS.map(({ key, icon: Icon }) => (
        <button
          key={key}
          type="button"
          className="autoedit-quick-card"
          disabled={busy !== null}
          data-quick={key}
          onClick={() => {
            setBusy(key);
            void sendPrompt(tx.quick[key].prompt).finally(() => setBusy(null));
          }}
        >
          <span className="autoedit-quick-icon">
            <Icon size={16} aria-hidden />
          </span>
          <strong>{tx.quick[key].title}</strong>
          <span>{tx.quick[key].desc}</span>
        </button>
      ))}
    </div>
  );
}

/** Chat home title: about editing, not the project folder. */
export function AutoeditHomeTitle() {
  return <>{useAutoeditText().homeTitle}</>;
}
