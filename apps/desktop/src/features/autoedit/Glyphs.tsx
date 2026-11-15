// Filled glyphs on glossy round badges — the upload / option visual language of the editing pages.
// Icons are drawn here (24×24, currentColor), not taken from any third-party asset.
import { useId, type ReactNode } from "react";

export type GlyphName = "video" | "image" | "sparkle" | "folder" | "link" | "globe" | "none" | "draft" | "film" | "both" | "face";

const PATHS: Record<GlyphName, ReactNode> = {
  video: (
    <>
      <rect x="3" y="5.4" width="13.2" height="13.2" rx="3" />
      <rect x="17.4" y="8.2" width="4" height="7.6" rx="1.8" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="3.2" opacity=".38" />
      <circle cx="9" cy="9.6" r="2" />
      <path d="M3 16.2 8.2 12a1.4 1.4 0 0 1 1.8 0l2.4 2 3.4-3.2a1.4 1.4 0 0 1 1.9 0L21 14.3V17a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" />
    </>
  ),
  sparkle: (
    <>
      <path d="M10.5 3.2c.3-.9 1.5-.9 1.8 0l1.4 4.1a2 2 0 0 0 1.3 1.3l4.1 1.4c.9.3.9 1.5 0 1.8L15 13.2a2 2 0 0 0-1.3 1.3l-1.4 4.1c-.3.9-1.5.9-1.8 0l-1.4-4.1a2 2 0 0 0-1.3-1.3L3.7 11.8c-.9-.3-.9-1.5 0-1.8l4.1-1.4a2 2 0 0 0 1.3-1.3z" />
      <path d="M18.6 15.6c.1-.4.7-.4.8 0l.4 1.2a1 1 0 0 0 .6.6l1.2.4c.4.1.4.7 0 .8l-1.2.4a1 1 0 0 0-.6.6l-.4 1.2c-.1.4-.7.4-.8 0l-.4-1.2a1 1 0 0 0-.6-.6l-1.2-.4c-.4-.1-.4-.7 0-.8l1.2-.4a1 1 0 0 0 .6-.6z" />
    </>
  ),
  folder: <path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h3.6c.6 0 1.1.2 1.5.6L11.8 7h7A2.2 2.2 0 0 1 21 9.2v8.6a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.8z" />,
  link: (
    <path
      d="M10.6 13.4a3.6 3.6 0 0 0 5.1 0l3.1-3.1a3.6 3.6 0 0 0-5.1-5.1l-1.2 1.2M13.4 10.6a3.6 3.6 0 0 0-5.1 0l-3.1 3.1a3.6 3.6 0 0 0 5.1 5.1l1.2-1.2"
      fill="none"
      stroke="inherit"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" opacity=".38" />
      <path d="M12 3c2.4 2.3 3.6 5.3 3.6 9s-1.2 6.7-3.6 9c-2.4-2.3-3.6-5.3-3.6-9S9.6 5.3 12 3zM3.4 9.5h17.2v1.8H3.4zm0 3.2h17.2v1.8H3.4z" />
    </>
  ),
  none: (
    <path
      d="M12 2.8a9.2 9.2 0 1 1 0 18.4 9.2 9.2 0 0 1 0-18.4zm0 2.6a6.6 6.6 0 0 0-5.3 10.5l9.2-9.2A6.6 6.6 0 0 0 12 5.4zm5.3 2.7-9.2 9.2a6.6 6.6 0 0 0 9.2-9.2z"
      fillRule="evenodd"
    />
  ),
  draft: (
    <>
      <rect x="3" y="3.5" width="13" height="13" rx="2.6" opacity=".38" />
      <rect x="8" y="7.5" width="13" height="13" rx="2.6" />
    </>
  ),
  film: (
    <path d="M5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4zm4.3 4.6v6.8a.6.6 0 0 0 .9.5l5.3-3.4a.6.6 0 0 0 0-1l-5.3-3.4a.6.6 0 0 0-.9.5z" fillRule="evenodd" />
  ),
  both: (
    <>
      <rect x="2.5" y="4.5" width="11" height="15" rx="2.6" opacity=".38" />
      <path d="M12.8 6.5h6.2a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-6.2zm2.4 3.7v5.6a.5.5 0 0 0 .8.4l4-2.8a.5.5 0 0 0 0-.8l-4-2.8a.5.5 0 0 0-.8.4z" fillRule="evenodd" />
    </>
  ),
  face: <path d="M12 2.8a6.3 6.3 0 0 1 6.3 6.3c0 1.7-.6 2.9-1.4 4l1.4 3.4a.7.7 0 0 1-.6 1h-1.6l-.2 2.4a1.6 1.6 0 0 1-1.6 1.4H9.6a1.6 1.6 0 0 1-1.6-1.5l-.3-3.3A6.3 6.3 0 0 1 12 2.8z" />,
};

/** shaded = the badge look: a white→grey vertical gradient instead of a flat colour. */
export function Glyph({ name, size = 22, shaded = false }: { name: GlyphName; size?: number; shaded?: boolean }) {
  const id = useId().replace(/:/g, "");
  const paint = shaded ? `url(#ae-g-${id})` : "currentColor";
  return (
    <svg className="ae-glyph" width={size} height={size} viewBox="0 0 24 24" fill={paint} stroke={paint} strokeWidth={0} aria-hidden>
      {shaded ? (
        <defs>
          <linearGradient id={`ae-g-${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--ae-glyph-top)" />
            <stop offset="1" stopColor="var(--ae-glyph-bottom)" />
          </linearGradient>
        </defs>
      ) : null}
      {PATHS[name]}
    </svg>
  );
}

/** One glossy round badge, or several overlapping (like “characters, products, clothes”). */
export function GlyphBadges({ names, size = "md" }: { names: GlyphName[]; size?: "sm" | "md" }) {
  return (
    <span className={`ae-badges ae-badges-${size}`} aria-hidden>
      {names.map((n) => (
        <span key={n} className="ae-badge">
          <Glyph name={n} size={size === "sm" ? 13 : 19} shaded />
        </span>
      ))}
    </span>
  );
}
