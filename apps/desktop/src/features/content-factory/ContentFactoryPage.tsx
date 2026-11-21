// Router for the content-factory and asset pages (see pages.ts); loaded lazily by the app shell.
import { AvatarsPage } from "./AvatarsPage";
import { InspirationPage } from "./InspirationPage";
import type { ContentFactoryPageId } from "./pages";
import { PresenterPage } from "./PresenterPage";
import { ScriptsPage } from "./ScriptsPage";
import { StylesPage } from "./StylesPage";
import { WorksPage } from "./WorksPage";
import "../autoedit/autoedit.css";
import "./content-factory.css";

export function ContentFactoryPage({ page }: { page: ContentFactoryPageId }) {
  switch (page) {
    case "inspiration":
      return <InspirationPage />;
    case "scripts":
      return <ScriptsPage />;
    case "presenter":
      return <PresenterPage />;
    case "works":
      return <WorksPage />;
    case "avatars":
      return <AvatarsPage />;
    case "styles":
      return <StylesPage />;
  }
}
