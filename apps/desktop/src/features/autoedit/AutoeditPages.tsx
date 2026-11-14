// Autoedit pages: Smart edit, Presets, Jobs. UI shells for now; the local editing engine is wired next.
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Panel } from "../../components/ui";
import { IconListChecks, IconPalette, IconSparkles, IconVideo } from "../../components/icons";
import { OFFICIAL_PRESETS, useAutoeditText } from "./text";
import "./autoedit.css";

function usePresetCopy() {
  const { i18n } = useTranslation();
  const zh = (i18n.language ?? "").toLowerCase().startsWith("zh");
  return OFFICIAL_PRESETS.map((p) => ({ id: p.id, tags: p.tags, ...(zh ? p.zh : p.en) }));
}

export function EditPage() {
  const tx = useAutoeditText();
  const presets = usePresetCopy();
  const [preset, setPreset] = useState<string>(presets[0].id);
  const [file, setFile] = useState<string | null>(null);
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.editTitle}</h1>
            <p className="dest-row-meta">{tx.editDesc}</p>
          </div>
        </div>

        <h2 className="autoedit-step">{tx.stepVideo}</h2>
        <label className="autoedit-drop">
          <input
            type="file"
            accept="video/mp4,video/quicktime,video/*"
            hidden
            onChange={(event) => setFile(event.currentTarget.files?.[0]?.name ?? null)}
          />
          <IconVideo size={22} aria-hidden />
          <span>{file ?? tx.stepVideoHint}</span>
        </label>

        <h2 className="autoedit-step">{tx.stepPreset}</h2>
        <div className="autoedit-presets">
          {presets.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`autoedit-preset ${preset === p.id ? "selected" : ""}`}
              aria-pressed={preset === p.id}
              onClick={() => setPreset(p.id)}
            >
              <strong>{p.name}</strong>
              <span>{p.desc}</span>
            </button>
          ))}
        </div>

        <h2 className="autoedit-step">{tx.stepStart}</h2>
        <div className="autoedit-start">
          <Button variant="primary" disabled>
            {tx.start}
          </Button>
          <p className="dest-row-meta">{tx.engineMissing}</p>
        </div>
        <p className="dest-row-meta autoedit-outputs">{tx.outputs}</p>
      </div>
    </div>
  );
}

export function PresetsPage() {
  const tx = useAutoeditText();
  const presets = usePresetCopy();
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.presetsTitle}</h1>
            <p className="dest-row-meta">{tx.presetsDesc}</p>
          </div>
          <Button variant="primary" disabled>
            {tx.extract}
          </Button>
        </div>
        <div className="autoedit-presets">
          {presets.map((p) => (
            <Panel key={p.id} className="page-card autoedit-preset-card">
              <div className="autoedit-preset-head">
                <IconPalette size={16} aria-hidden />
                <strong>{p.name}</strong>
                <span className="autoedit-badge">{tx.official}</span>
              </div>
              <p className="dest-row-meta">{p.desc}</p>
              <div className="autoedit-tags">
                {p.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            </Panel>
          ))}
          <Panel className="page-card autoedit-preset-card autoedit-extract">
            <div className="autoedit-preset-head">
              <IconSparkles size={16} aria-hidden />
              <strong>{tx.extract}</strong>
              <span className="autoedit-badge muted">{tx.comingSoon}</span>
            </div>
            <p className="dest-row-meta">{tx.extractHint}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}

export function JobsPage() {
  const tx = useAutoeditText();
  return (
    <div className="route-scroll">
      <div className="page-frame autoedit-frame">
        <div className="page-header">
          <div>
            <h1 className="page-title">{tx.jobsTitle}</h1>
            <p className="dest-row-meta">{tx.jobsDesc}</p>
          </div>
        </div>
        <Panel className="page-card page-empty">
          <div className="page-empty-icon">
            <IconListChecks size={20} />
          </div>
          <h2>{tx.jobsEmpty}</h2>
        </Panel>
      </div>
    </div>
  );
}
