// Router for the two hubs (content factory, my assets); loaded lazily by the app shell.
// Every hub page sits under capsule tabs, so its own header drops the title (HubContext).
import { useProfiles, useProfileScope } from "./profileStore";
import { FactorySkeleton } from "./FactorySkeleton";
import { useEffect } from "react";
import { MaterialsPage } from "../autoedit/AutoeditMaterials";
import { PresetsPage } from "../autoedit/AutoeditPresets";
import { HUB_PAGES, HubContext, hubOf, rememberHubPage, type HubPage } from "../autoedit/hubs";
import { AvatarsPage } from "./AvatarsPage";
import { HubTabs } from "./HubTabs";
import { InspirationPage } from "./InspirationPage";
import { ProjectsPage } from "./ProjectsPage";
import type { ContentFactoryPageId } from "./pages";
import { StylesPage } from "./StylesPage";
import { ProfilesPage } from "./ProfilesPage";
import { WeeklyNoticeRoute } from "./WeeklyNoticeRoute";
import "../autoedit/autoedit.css";
import "./content-factory.css";

function HubBody({ page }: { page: ContentFactoryPageId }) {
  switch (page) {
    case "profiles":
      return <ProfilesPage />;
    case "inspiration":
      return <InspirationPage />;
    case "projects":
      return <ProjectsPage />;
    case "avatars":
      return <AvatarsPage />;
    case "styles":
      return <StylesPage />;
    case "presets":
      return <PresetsPage />;
    case "materials":
      return <MaterialsPage />;
  }
}

export function ContentFactoryPage({ page }: { page: ContentFactoryPageId }) {
  const profiles = useProfiles(), scope = useProfileScope();
  const hub = hubOf(page) ?? "factory";
  useEffect(() => rememberHubPage(page), [page]);
  return (
    // A hub with a single page shows a plain page title instead of one lonely tab.
    <HubContext.Provider value={HUB_PAGES[hub].length > 1 ? <HubTabs hub={hub} page={hubOf(page) ? (page as HubPage) : "inspiration"} /> : null}>
      <div className="nexcut-hub" data-hub={hub}>
        {page === "inspiration" && profiles.active && scope.profileId ? <WeeklyNoticeRoute /> : null}
        {hub !== "factory" || (profiles.active && scope.profileId) ? <HubBody key={hub === "factory" ? `${scope.accountId}:${scope.profileId}:${scope.epoch}` : hub} page={page} /> : <div className="page-frame"><FactorySkeleton variant="detail" /></div>}
      </div>
    </HubContext.Provider>
  );
}
