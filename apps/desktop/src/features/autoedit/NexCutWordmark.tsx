// Sidebar wordmark: NexCut icon + 「NexCut」 in the original NexTide wordmark face (Saira).
// Sources: build/brand/NexCut-logo-{black,white}.svg; these PNGs are 72 px tall renders for a ~20 px slot.
import { useEffect, useState } from "react";
import wordmarkLight from "../../assets/brand/nexcut-wordmark-light.png";
import wordmarkDark from "../../assets/brand/nexcut-wordmark-dark.png";

export function NexCutWordmark({ height = 20 }: { height?: number }) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== "light");
  useEffect(() => {
    const el = document.documentElement;
    const observer = new MutationObserver(() => setDark(el.dataset.theme !== "light"));
    observer.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return (
    <img
      className="nexcut-wordmark"
      src={dark ? wordmarkDark : wordmarkLight}
      alt="NexCut"
      height={height}
      draggable={false}
    />
  );
}
