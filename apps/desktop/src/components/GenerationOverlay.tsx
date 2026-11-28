/*!
MIT License

Copyright (c) 2026 Motif

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
// Adapted from Motif Generation Overlay.
// Source: https://github.com/SweetRetry/motif/blob/9da298092d2fd452b48bdaf2b746a0fbcbc6de22/registry/new-york/generation-overlay.tsx
// See generation-overlay.LICENSE.txt. CSS replaces motion/react; media readiness stays real.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from "react";
import motifLicense from "./generation-overlay.LICENSE.txt?url";
import "./generation-overlay.css";

const focalPairs = [["50% 20%", "50% 80%"], ["30% 30%", "70% 70%"], ["70% 25%", "30% 75%"], ["25% 60%", "75% 40%"], ["50% 75%", "50% 25%"]] as const;
function hash(input: string, seed: number) {
  let value = seed;
  for (let i = 0; i < input.length; i++) value = (Math.imul(value, 33) + (input.codePointAt(i) ?? 0) + 4294967296) % 4294967296;
  return value;
}
export function generationFlowStyle(seed: string): CSSProperties {
  const phase = hash(seed, 5381) % 360;
  const [a, b] = focalPairs[hash(seed, 104729) % focalPairs.length];
  return {
    "--generation-phase-a": `${phase}deg`, "--generation-phase-b": `${(phase + 120 + hash(seed, 52711) % 120) % 360}deg`,
    "--generation-focal-a": a, "--generation-focal-b": b,
    "--generation-spin-a": `${4.5 + hash(seed, 32452843) % 150 / 100}s`, "--generation-spin-b": `${6.5 + hash(seed, 49979) % 200 / 100}s`,
    "--generation-direction-a": hash(seed, 15485863) % 2 ? "reverse" : "normal",
    "--generation-direction-b": hash(seed, 15485863) % 2 ? "normal" : "reverse",
  } as CSSProperties;
}
export interface GenerationOverlayProps {
  seed: string;
  pending: boolean;
  mediaSrc?: string;
  label: string;
  failureLabel: string;
  failure?: string;
  children?: ReactNode;
}

/** Source-keyed decode ownership prevents an old video's events revealing its replacement. */
export function GenerationOverlay(props: GenerationOverlayProps) {
  return <MediaReveal key={props.mediaSrc ?? "empty"} {...props} />;
}
function MediaReveal({ seed, pending, mediaSrc, label, failureLabel, failure, children }: GenerationOverlayProps) {
  const [decoded, setDecoded] = useState(false), [decodeFailed, setDecodeFailed] = useState(false);
  const style = useMemo(() => generationFlowStyle(seed), [seed]);
  const failed = Boolean(failure) || decodeFailed;
  const loading = !failed && (pending || Boolean(mediaSrc && !decoded));
  useEffect(() => {
    if (pending || !mediaSrc || decoded || decodeFailed) return;
    const timer = window.setTimeout(() => setDecodeFailed(true), 20000);
    return () => window.clearTimeout(timer);
  }, [pending, mediaSrc, decoded, decodeFailed]);
  const matches = (event: SyntheticEvent) => event.target instanceof HTMLVideoElement
    && event.target.getAttribute("src") === mediaSrc;
  return <div className="cf-generation-overlay" data-license={motifLicense} style={style} aria-busy={loading} data-generation-state={failed ? "failed" : loading ? "loading" : mediaSrc ? "ready" : "idle"}
    onLoadedDataCapture={event => { if (matches(event) && (event.target as HTMLVideoElement).readyState >= 2) setDecoded(true); }}
    onErrorCapture={event => { if (matches(event)) setDecodeFailed(true); }}>
    <div className="cf-generation-media" inert={loading || failed} aria-hidden={loading || failed ? true : undefined}>{children}</div>
    {loading ? <>
      <div className="cf-generation-base" aria-hidden="true" />
      <div className="cf-generation-flow" aria-hidden="true"><span /><span /></div>
      {label ? <div className="cf-generation-label" role="status">{label}</div> : null}
    </> : null}
    {failed ? <div className="cf-generation-failure" role="alert">{failure || failureLabel}</div> : null}
  </div>;
}
