// The smart-edit options (rough cut, preset, materials, opening, output, music), shared by the
// smart edit page and a content-factory project, which edits its presenter video with them.
import { useEffect, useRef, useState } from "react";
import { IconClose } from "../../components/icons";
import { Select, SegmentedControl } from "../../components/ui";
import {
  engineUrl,
  useEngine,
  useEscape,
  type BgmMode,
  type EffectItem,
  type HookChoice,
  type MaterialFolder,
  type MaterialSource,
  type OutputMode,
  type PresetSummary,
  type TrimMode,
} from "./engine";
import { Glyph, type GlyphName } from "./Glyphs";
import { SkeletonBlock } from "./Skeleton";
import type { AutoeditText } from "./text";

const MATERIAL_SOURCES: MaterialSource[] = ["none", "stock", "ai", "mine"];
const OUTPUT_MODES: OutputMode[] = ["draft", "video", "both"];
const TRIM_MODES: TrimMode[] = ["full", "pauses", "none"];
const BGM_MODES: BgmMode[] = ["auto", "none"];
const BGM_GLYPH: Record<BgmMode, GlyphName> = { auto: "sparkle", none: "none" };
const OUTPUT_GLYPH: Record<OutputMode, GlyphName> = { draft: "draft", video: "film", both: "both" };
const hookGlyph = (value: HookChoice): GlyphName => (value === "none" ? "none" : value === "auto" ? "sparkle" : "face");
const CIRCLED = "①②③④⑤⑥⑦⑧⑨";

export const LAST_PRESET_KEY = "autoedit.lastPreset";

export interface EditChoices {
  preset: string | null;
  trim: TrimMode;
  materials: MaterialSource;
  /** Folder of the user's own materials ("" = all of them); only used with materials "mine". */
  materialsFolder: string;
  hook: HookChoice;
  output: OutputMode;
  bgm: BgmMode;
}

/** Defaults: web stock footage, cut pauses and slips, music by content, no opening. */
export const DEFAULT_EDIT_CHOICES: Omit<EditChoices, "preset"> = {
  trim: "full",
  materials: "stock",
  materialsFolder: "",
  hook: "none",
  output: "draft",
  bgm: "auto",
};

/** One request mapping for every interactive editing entry point. */
export function editRequest(choices: EditChoices) {
  if (!choices.preset) throw new Error("Choose an editing preset");
  return { preset: choices.preset, materials: choices.materials,
    ...(choices.materials === "mine" && choices.materialsFolder ? { materialsFolder: choices.materialsFolder } : {}),
    output: choices.output, trim: choices.trim, bgm: choices.bgm, hook: choices.hook, review: false };
}

function readLastPreset(): string | null {
  try { return globalThis.localStorage?.getItem(LAST_PRESET_KEY) ?? null; } catch { return null; }
}

/**
 * The edit options with their rules: the preset starts at the one used last (else the first),
 * a picked preset is remembered, and an opening the new preset does not offer falls back to none.
 */
export function useEditChoices(initial: Partial<EditChoices> = {}) {
  const presets = useEngine<PresetSummary[]>("/api/presets");
  const [choices, setChoices] = useState<EditChoices>(() => ({
    ...DEFAULT_EDIT_CHOICES,
    ...initial,
    preset: initial.preset ?? readLastPreset(),
  }));
  const change = (patch: Partial<EditChoices>) => {
    if (patch.preset) {
      try { globalThis.localStorage?.setItem(LAST_PRESET_KEY, patch.preset); } catch { /* not remembered */ }
    }
    setChoices((current) => ({ ...current, ...patch }));
  };
  const list = presets.data;
  useEffect(() => {
    if (list?.length && !list.some((p) => p.id === choices.preset)) setChoices((current) => ({ ...current, preset: list[0].id }));
  }, [list, choices.preset]);
  const current = list?.find((p) => p.id === choices.preset);
  useEffect(() => {
    const { hook } = choices;
    if (hook !== "none" && hook !== "auto" && !(current?.hooks ?? []).includes(hook)) setChoices((value) => ({ ...value, hook: "none" }));
  }, [current, choices]);
  return { presets, choices, change, current };
}

function Choices<T extends string>({ label, values, value, glyph, text, className, onPick }: {
  label: string;
  values: readonly T[];
  value: T;
  glyph: (value: T) => GlyphName;
  text: (value: T) => string;
  className: string;
  onPick: (value: T) => void;
}) {
  return (
    <SegmentedControl
      className={`autoedit-source-pick settings-segment-contrast ${className}`}
      label={label} value={value} onChange={onPick}
      options={values.map((item) => ({ value: item, label: <><Glyph name={glyph(item)} size={15} />{text(item)}</> }))}
    />
  );
}

/**
 * Sections ② rough cut … ⑦ music of the smart edit setup. `first` numbers the titles from that
 * number (the edit page starts at ②, after the video); `compact` drops the numbers and the hints.
 */
export function EditOptions({ state, tx, first = 1, compact = false }: {
  state: ReturnType<typeof useEditChoices>;
  tx: AutoeditText;
  first?: number;
  compact?: boolean;
}) {
  const { presets, choices, change, current } = state;
  const [picking, setPicking] = useState(false);
  const effects = useEngine<EffectItem[]>("/api/effects");
  const folders = useEngine<MaterialFolder[]>(choices.materials === "mine" ? "/api/materials/folders" : null);
  const hookChoices: HookChoice[] = ["none", "auto", ...(current?.hooks ?? [])];
  let index = first;
  const title = (label: string, gap = true) => {
    const mark = compact ? "" : `${CIRCLED[index - 1] ?? index} `;
    index += 1;
    return <h2 className={`autoedit-col-title ${gap ? "autoedit-col-gap" : ""}`}>{mark}{label}</h2>;
  };
  return (
    <>
      {title(tx.colTrim, compact || first > 1)}
      <SegmentedControl
        label={tx.colTrim}
        className="autoedit-text-pick autoedit-trim-pick settings-segment-contrast"
        options={TRIM_MODES.map((value) => ({ value, label: tx.trims[value] }))}
        value={choices.trim}
        onChange={(trim) => change({ trim })}
      />
      {title(tx.colPreset)}
      {current ? (
        <button type="button" className="autoedit-pick selected autoedit-pick-current" onClick={() => setPicking(true)}>
          {current.cover ? <img src={engineUrl(current.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
          <div>
            <strong>{current.title}</strong>
            <span>{current.tags.join(" · ")}</span>
          </div>
          <em className="autoedit-pick-switch">{tx.switchPreset}</em>
        </button>
      ) : presets.error ? null : (
        <SkeletonBlock className="autoedit-skel-pick" />
      )}
      {title(tx.colMaterials)}
      <SegmentedControl
        label={tx.colMaterials}
        className="autoedit-text-pick settings-segment-contrast"
        options={MATERIAL_SOURCES.map((value) => ({ value, label: tx.sources[value] }))}
        value={choices.materials}
        onChange={(materials) => change({ materials })}
      />
      {choices.materials === "mine" ? (
        <Select aria-label={tx.colMaterials}
          className="autoedit-input autoedit-source-folder"
          value={choices.materialsFolder}
          onChange={(event) => change({ materialsFolder: event.currentTarget.value })}
        >
          <option value="">{tx.allMaterials}</option>
          {(folders.data ?? []).map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}（{f.count}）
            </option>
          ))}
        </Select>
      ) : null}
      {title(tx.colHook)}
      <div className="autoedit-hook-previews" role="radiogroup" aria-label={tx.colHook}>
        {hookChoices.map((value) => {
          const preview = value === "none" || value === "auto" ? undefined : effects.data?.find((item) => item.id === `hook-${value}`);
          return <HookTile key={JSON.stringify([value, preview?.image, preview?.video])} value={value} preview={preview}
            label={tx.hooks[value] ?? value} selected={choices.hook === value} onPick={() => change({ hook: value })} />;
        })}
      </div>
      {title(tx.colOutput)}
      <Choices
        label={tx.colOutput}
        className="autoedit-output-pick"
        values={OUTPUT_MODES}
        value={choices.output}
        glyph={(value) => OUTPUT_GLYPH[value]}
        text={(value) => tx.outputModes[value]}
        onPick={(output) => change({ output })}
      />
      {compact ? null : <p className="dest-row-meta autoedit-source-hint">{tx.outputHints[choices.output]}</p>}
      {title(tx.colBgm)}
      <Choices
        label={tx.colBgm}
        className="autoedit-bgm-pick"
        values={BGM_MODES}
        value={choices.bgm}
        glyph={(value) => BGM_GLYPH[value]}
        text={(value) => tx.bgms[value]}
        onPick={(bgm) => change({ bgm })}
      />
      {picking && presets.data ? (
        <PresetPickModal
          presets={presets.data}
          current={choices.preset}
          tx={tx}
          onPick={(id) => {
            change({ preset: id });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
    </>
  );
}

/** One opening: its preview picture, playing its preview clip on hover; 不要 / 自动 show a glyph. */
function HookTile({ value, preview, label, selected, onPick }: {
  value: HookChoice; preview?: EffectItem; label: string; selected: boolean; onPick: () => void;
}) {
  const video = useRef<HTMLVideoElement | null>(null);
  const hovering = useRef(false);
  const [videoError, setVideoError] = useState(false);
  const [imageError, setImageError] = useState(false);
  const imageSrc = preview?.image && !imageError ? engineUrl(preview.image) : undefined;
  const videoSrc = preview?.video && !videoError ? engineUrl(preview.video) : undefined;
  useEffect(() => {
    const clip = video.current;
    return () => {
      hovering.current = false;
      if (clip) { clip.pause(); clip.currentTime = 0; }
    };
  }, [videoSrc]);
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className={selected ? "selected" : ""}
      data-hook={value}
      onClick={onPick}
      onMouseEnter={() => {
        hovering.current = true;
        const clip = video.current;
        void clip?.play().then(() => {
          // Playback may resolve after leaving the tile or replacing its catalog media.
          if (!hovering.current) { clip.pause(); clip.currentTime = 0; }
        }).catch(() => undefined);
      }}
      onMouseLeave={() => {
        hovering.current = false;
        if (!video.current) return;
        video.current.pause();
        video.current.currentTime = 0;
      }}
    >
      <span className="autoedit-hook-thumb">
        {videoSrc ? (
          <video ref={video} src={videoSrc} poster={imageSrc} onError={() => setVideoError(true)} muted loop playsInline preload="none" />
        ) : imageSrc ? (
          <img src={imageSrc} alt="" onError={() => setImageError(true)} />
        ) : (
          <Glyph name={hookGlyph(value)} size={18} />
        )}
      </span>
      <span className="autoedit-hook-name">{label}</span>
    </button>
  );
}

function PresetPickModal({ presets, current, tx, onPick, onClose }: {
  presets: PresetSummary[];
  current: string | null;
  tx: AutoeditText;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  useEscape(onClose);
  return (
    <div className="autoedit-modal-backdrop" onClick={onClose} role="presentation">
      <div className="autoedit-dialog autoedit-preset-dialog" onClick={(event) => event.stopPropagation()} role="dialog" aria-label={tx.choosePreset}>
        <div className="autoedit-dialog-head">
          <strong>{tx.choosePreset}</strong>
          <button type="button" className="autoedit-icon-btn" onClick={onClose} aria-label="close">
            <IconClose size={14} aria-hidden />
          </button>
        </div>
        <div className="autoedit-dialog-body">
          <div className="autoedit-preset-choices">
            {presets.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`autoedit-preset-choice ${current === p.id ? "selected" : ""}`}
                aria-pressed={current === p.id}
                onClick={() => onPick(p.id)}
              >
                {p.cover ? <img src={engineUrl(p.cover)} alt="" /> : <div className="autoedit-pick-ph" />}
                <span className="autoedit-preset-choice-text">
                  <strong>{p.title}</strong>
                  <span>{p.tags.join(" · ")}</span>
                  <em>
                    {p.official ? `${tx.official} · ` : ""}
                    {p.sampleCount} {tx.effects}
                  </em>
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
