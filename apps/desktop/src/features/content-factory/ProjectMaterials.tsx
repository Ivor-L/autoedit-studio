import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Textarea } from "../../components/ui";
import { IconClipboard, IconClose, IconFileText, IconLink } from "../../components/icons";
import { currentFactory, newId, patchProject, useFactory, type ContentProject } from "./store";
import {
  MATERIAL_LIMITS, MaterialError, addProjectMaterial, createProjectMaterial, materialText, normalizeProjectMaterials,
  readMaterialFile, validateMaterialFile, type MaterialErrorKey, type ProjectMaterial,
} from "./projectMaterials.ts";
import "./project-materials.css";

export interface ProjectMaterialsProps { project: ContentProject }
type Draft = { id?: string; kind: "text" | "file" | "link"; value: string; title?: string; createdAt?: string };

export function ProjectMaterials({ project }: ProjectMaterialsProps) {
  return <MaterialsSection key={`${project.calendarAccountId ?? "local"}:${project.id}`} project={project} />;
}
function MaterialsSection({ project }: ProjectMaterialsProps) {
  const { i18n } = useTranslation();
  const tx = materialText(i18n.language);
  const { state } = useFactory();
  const live = state.projects.find(item => item.id === project.id) ?? project;
  const materials = normalizeProjectMaterials(live.materials);
  const [dragging, setDragging] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null), [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<MaterialErrorKey | null>(null), [busy, setBusy] = useState(false), [suspended, setSuspended] = useState(false);
  const input = useRef<HTMLInputElement>(null), owner = useRef({ active: true, locked: false });
  useEffect(() => {
    const scope = owner.current; scope.active = true;
    const invalidate = () => { scope.active = false; setSuspended(true); setBusy(false); setDraft(null); setPreview(null); };
    window.addEventListener("nexcut-account-changed", invalidate);
    return () => { scope.active = false; window.removeEventListener("nexcut-account-changed", invalidate); };
  }, []);
  const disabled = busy || suspended;
  const report = (reason: unknown) => setError(reason instanceof MaterialError ? reason.key : "readFailed");
  function latest() {
    const value = owner.current.active && currentFactory().projects.find(item => item.id === project.id);
    if (!value) throw new MaterialError("missingProject");
    return value;
  }
  function append(items: ProjectMaterial[]) {
    const current = latest(); patchProject(current.id, { materials: addProjectMaterial(current.materials, items) });
  }
  function change(id: string, replacement?: ProjectMaterial) {
    const current = latest();
    patchProject(current.id, { materials: normalizeProjectMaterials(current.materials).flatMap(item => item.id !== id ? [item] : replacement ? [replacement] : []) });
  }
  function start(kind: "text" | "link") { setError(null); setPreview(null); setDraft({ kind, value: "" }); }
  function save() {
    if (!draft || disabled) return;
    setError(null);
    try {
      const value = draft.value.trim();
      // Naming and interpretation need no form: retain filenames, derive pasted-text/link labels.
      let title = draft.title ?? value.split(/\r?\n/).find(line => line.trim())?.replace(/^#+\s*/, "").slice(0, 28) ?? "";
      if (draft.kind === "link") { try { title = new URL(value).hostname; } catch { /* Validation below owns the error. */ } }
      const material = createProjectMaterial({ kind: draft.kind, title, role: draft.kind === "link" ? "reference" : "fact", ...(draft.kind === "link" ? { url: value } : { text: value }) }, draft.id ?? newId("material"), draft.createdAt ?? new Date().toISOString());
      if (draft.id) change(draft.id, material); else append([material]);
      setDraft(null); setPreview(null);
    } catch (reason) { report(reason); }
  }
  async function importFiles(files: File[]) {
    const scope = owner.current;
    if (scope.locked || !scope.active || !files.length) return;
    scope.locked = true; setBusy(true); setError(null);
    try {
      const current = latest();
      if (files.length > MATERIAL_LIMITS.count - normalizeProjectMaterials(current.materials).length) throw new MaterialError("limit");
      files.forEach(validateMaterialFile);
      const items: ProjectMaterial[] = [];
      for (const file of files) {
        const text = await readMaterialFile(file); if (!scope.active) return;
        items.push(createProjectMaterial({ kind: "file", role: "fact", title: (file.name.split(/[\\/]/).pop() ?? "").slice(0, MATERIAL_LIMITS.title), text }, newId("material"), new Date().toISOString()));
      }
      if (scope.active) append(items);
    } catch (reason) { if (scope.active) report(reason); }
    finally { scope.locked = false; if (scope.active) setBusy(false); }
  }
  const selected = materials.find(item => item.id === preview);
  return <section className={`project-materials cf-form-panel ${dragging ? "is-dragging" : ""}`} data-project-materials data-material-drop aria-busy={busy}
    onDragEnter={event => { event.preventDefault(); if (!disabled) setDragging(true); }}
    onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = disabled ? "none" : "copy"; }}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
    onDrop={event => { event.preventDefault(); setDragging(false); if (!disabled) void importFiles(Array.from(event.dataTransfer.files)); }}>
    <header className="project-materials-header"><strong>{tx.materials} <span data-material-count>{materials.length ? tx.count(materials.length) : ""}</span></strong>
    </header>
    <div>
      <div className="project-materials-actions project-materials-entry-actions">
        <Button type="button" size="sm" disabled={disabled} data-action="upload-material" onClick={() => input.current?.click()}><IconFileText size={15} aria-hidden />{tx.upload}</Button>
        <Button type="button" size="sm" disabled={disabled} data-action="paste-material" onClick={() => start("text")}><IconClipboard size={15} aria-hidden />{tx.paste}</Button>
        <Button type="button" size="sm" disabled={disabled} data-action="link-material" onClick={() => start("link")}><IconLink size={15} aria-hidden />{tx.link}</Button>
        <input ref={input} type="file" hidden multiple accept=".txt,.md,.csv" aria-label={tx.upload} disabled={disabled} onChange={event => { const files = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = ""; void importFiles(files); }} />
      </div>
      {error && <p className="project-materials-error" role="alert" data-material-error={error}>{tx[error]}</p>}
      {draft && <form className="project-materials-form" data-material-form onSubmit={event => { event.preventDefault(); save(); }}>
        {draft.kind === "link" ? <Input aria-label={tx.url} placeholder={tx.linkPlaceholder} value={draft.value} disabled={disabled} onChange={event => setDraft({ ...draft, value: event.target.value })} />
          : <Textarea aria-label={tx.body} placeholder={tx.textPlaceholder} value={draft.value} rows={4} disabled={disabled} onChange={event => setDraft({ ...draft, value: event.target.value })} />}
        <div className="project-materials-actions"><Button size="sm" type="submit" disabled={disabled} data-action="save-material">{tx.add}</Button>
          <Button type="button" size="sm" variant="ghost" data-action="cancel-material" onClick={() => { setDraft(null); setError(null); }}>{tx.cancel}</Button></div>
      </form>}
      {!draft && <div className={`project-materials-dropzone ${materials.length ? "has-materials" : ""}`} data-material-dropzone>
        {busy ? <span role="status">{tx.importing}</span> : !materials.length ? <span className="project-materials-empty">{tx.drop}</span> : null}
        <div className="project-materials-list">{materials.map(item => <article className="project-materials-item" key={item.id} data-material-id={item.id}>
          <Button type="button" variant="ghost" className="project-materials-card" data-action="preview-material" aria-label={`${tx.preview}: ${item.title || tx.untitled}`} onClick={() => { setPreview(preview === item.id ? null : item.id); setDraft(null); }}>
            <span className="project-materials-file-icon">{item.kind === "link" ? <IconLink size={23} aria-hidden /> : <IconFileText size={23} aria-hidden />}</span>
            <span className="project-materials-file-name">{item.title || tx.untitled}</span>
          </Button>
          <Button type="button" variant="ghost" size="sm" className="project-materials-remove" aria-label={`${tx.remove}: ${item.title || tx.untitled}`} disabled={disabled} data-action="remove-material" onClick={() => { try { change(item.id); if (preview === item.id) setPreview(null); } catch (reason) { report(reason); } }}><IconClose size={12} aria-hidden /></Button>
        </article>)}</div>
      </div>}
      {selected && <div className="project-materials-preview" data-material-preview><strong>{selected.title || tx.untitled}</strong><p>{selected.kind === "link" ? selected.url : selected.text}</p>
        <div className="project-materials-actions"><Button type="button" size="sm" variant="ghost" disabled={disabled} data-action="edit-material" onClick={() => { setDraft({ id: selected.id, kind: selected.kind, title: selected.kind === "file" ? selected.title : undefined, value: selected.kind === "link" ? selected.url ?? "" : selected.text, createdAt: selected.createdAt }); setPreview(null); }}>{tx.edit}</Button>
          <Button type="button" size="sm" variant="ghost" data-action="close-material" onClick={() => setPreview(null)}>{tx.close}</Button></div>
      </div>}
    </div>
  </section>;
}
