// Primary navigation for the NexCut workspace, shown under New task in the left sidebar:
// the content factory hub, smart edit, and the asset hub. Hubs switch pages with capsule tabs.
import { useState, type ComponentType } from "react";
import { CreatorNoticeList, useCreatorUnread } from "../creator/CreatorNoticeHost";
import { useCreatorNoticeText } from "../creator/noticeText";
import { IconFolder, IconSparkles, IconUser, IconZap } from "../../components/icons";
import { openDraftHome } from "./draftHome";
import { HUB_PAGES, hubOf, lastHubPage, rememberHubPage, type HubId } from "./hubs";
import { NexCutWordmark } from "./NexCutWordmark";
import { useAutoeditText } from "./text";
import { useProfiles } from "../content-factory/profileStore";
import { CREATOR_MODULES_HIDDEN } from "./moduleVisibility";
import "./autoedit.css";

/** Pages owned by the NexCut workspace: the two hubs' tabs and smart edit. */
export type AutoeditPage =
  | "inspiration" | "projects" | "edit"
  | "avatars" | "styles" | "presets" | "materials" | "profiles";
type NavIcon = ComponentType<{ size?: number; "aria-hidden"?: boolean }>;

/** Every NexCut page; the shell uses it to hide the work panel. */
export const AUTOEDIT_PAGES: readonly AutoeditPage[] = [...HUB_PAGES.factory, "edit", ...HUB_PAGES.assets, ...HUB_PAGES.profiles];

export function isAutoeditPage(page: string): page is AutoeditPage {
  return (AUTOEDIT_PAGES as readonly string[]).includes(page);
}

type Entry = { id: HubId | "edit"; label: "navGroupFactory" | "navEdit" | "navGroupAssets" | "navProfiles"; icon: NavIcon };

const ENTRIES: Entry[] = [
  { id: "factory", label: "navGroupFactory", icon: IconZap },
  { id: "edit", label: "navEdit", icon: IconSparkles },
  { id: "assets", label: "navGroupAssets", icon: IconFolder },
  { id: "profiles", label: "navProfiles", icon: IconUser },
];

export function AutoeditBrand() {
  return (
    <button type="button" className="autoedit-brand" data-nav="autoedit-brand" aria-label="NexCut" onClick={() => openDraftHome()}>
      <NexCutWordmark height={17} />
    </button>
  );
}

export function AutoeditNav({ page, onNavigate }: { page: string; onNavigate: (page: AutoeditPage) => void }) {
  // Hidden modules do not bootstrap profile reads from ordinary navigation.
  const tx = useAutoeditText();
  const outcomes = useCreatorUnread(), noticesTx = useCreatorNoticeText();
  const [noticeGroup, setNoticeGroup] = useState<"factory" | null>(null);
  const currentHub = hubOf(page);
  return (
    <div className="autoedit-nav" role="group" aria-label={tx.navLabel}>
      {!CREATOR_MODULES_HIDDEN ? <ProfileBootstrap /> : null}
      {ENTRIES.filter(entry => !CREATOR_MODULES_HIDDEN || entry.id !== "factory" && entry.id !== "profiles").map(({ id, label, icon: Icon }) => {
        const active = id === "edit" ? page === "edit" : currentHub === id;
        const target: AutoeditPage = id === "edit" ? "edit" : lastHubPage(id);
        return (
          <button
            key={id}
            type="button"
            className={`sidebar-primary-item ${active ? "active" : ""}`}
            aria-current={active ? "page" : undefined}
            data-nav={`autoedit-${id}`}
            onClick={() => {
              rememberHubPage(target);
              onNavigate(target);
              if (id === "factory" && outcomes.factory) setNoticeGroup(id);
            }}
          >
            <Icon size={15} aria-hidden />
            <span className="sidebar-primary-label">{tx[label]}</span>
            {id === "factory" && outcomes.factory ?
              <span className="creator-nav-unread" role="img" aria-label={noticesTx.unread} /> : null}
          </button>
        );
      })}
      {!CREATOR_MODULES_HIDDEN && noticeGroup && outcomes.accountId ? <CreatorNoticeList group={noticeGroup} onClose={() => setNoticeGroup(null)} /> : null}
    </div>
  );
}

function ProfileBootstrap() { useProfiles(); return null; }
