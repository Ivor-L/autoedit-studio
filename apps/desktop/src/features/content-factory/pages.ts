// Page ids served by the lazy ContentFactoryPage router. Kept in a tiny module so the
// app shell can test a route without loading the content factory bundle.
export const CONTENT_FACTORY_PAGES = ["inspiration", "scripts", "presenter", "works", "avatars", "styles", "presets", "materials"] as const;

export type ContentFactoryPageId = (typeof CONTENT_FACTORY_PAGES)[number];

export function isContentFactoryPage(page: string): page is ContentFactoryPageId {
  return (CONTENT_FACTORY_PAGES as readonly string[]).includes(page);
}
