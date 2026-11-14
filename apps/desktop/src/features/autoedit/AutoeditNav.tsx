// Primary navigation for the editing workspace, shown at the top of the left sidebar.
import type { ComponentType } from "react";
import { IconChat, IconFolder, IconPalette, IconSparkles } from "../../components/icons";
import { useAutoeditText } from "./text";
import "./autoedit.css";

export type AutoeditPage = "edit" | "presets" | "materials";
type NavPage = AutoeditPage | "chat";

const ITEMS: { page: NavPage; label: "navChat" | "navEdit" | "navPresets" | "navMaterials"; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }[] = [
  { page: "chat", label: "navChat", icon: IconChat },
  { page: "edit", label: "navEdit", icon: IconSparkles },
  { page: "presets", label: "navPresets", icon: IconPalette },
  { page: "materials", label: "navMaterials", icon: IconFolder },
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
