// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import type { ComponentType } from "react";
import { IconChat, IconListChecks, IconPalette, IconSparkles } from "../../components/icons";
import { useAutoeditText, type AutoeditText } from "./text";
import "./autoedit.css";

export type AutoeditPage = "edit" | "presets" | "jobs";
type NavPage = AutoeditPage | "chat";

const ITEMS: { page: NavPage; label: keyof AutoeditText; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { page: "edit", label: "navEdit", icon: IconSparkles },
  { page: "presets", label: "navPresets", icon: IconPalette },
  { page: "jobs", label: "navJobs", icon: IconListChecks },
  { page: "chat", label: "navChat", icon: IconChat },
];

export function AutoeditNav({ page, onNavigate }: { page: string; onNavigate: (page: NavPage) => void }) {
  const tx = useAutoeditText();
  return (
    <nav className="autoedit-nav" aria-label={tx.navLabel}>
      {ITEMS.map(({ page: target, label, icon: Icon }) => (
        <button
          key={target}
          type="button"
          className={`autoedit-nav-item ${page === target ? "active" : ""}`}
          aria-current={page === target ? "page" : undefined}
          data-nav={`autoedit-${target}`}
          onClick={() => onNavigate(target)}
        >
          <Icon size={15} aria-hidden />
          <span>{tx[label]}</span>
        </button>
      ))}
    </nav>
  );
}
