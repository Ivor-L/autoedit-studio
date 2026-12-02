import { useEffect, useState, type ReactNode } from "react";
import { Button, Field, Select, Textarea } from "../../components/ui";
import { downloadCover, engineUrl, useEngine, type CoverSize, type JobSummary, type PublishDetail } from "../autoedit/engine";
import { useAutoeditText } from "../autoedit/text";
import { recordWorkStep } from "./WorkModel";
import { patchProject, type ContentProject } from "./store";
import { useWorkText } from "./workText";
import { WorkStageLayout } from "./WorkStageLayout";
import { useWorkEditorText } from "./workEditorText";

/** Draw a real candidate image with the Work's chosen cover words; no image model call. */
export async function downloadWorkCover(src: string, text: string, size: CoverSize, name: string): Promise<void> {
  const response = await fetch(src);
  if (!response.ok) throw new Error("Cover image unavailable");
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1080; canvas.height = size === "3x4" ? 1440 : 1920;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    const scale = Math.max(canvas.width / bitmap.width, canvas.height / bitmap.height);
    ctx.drawImage(bitmap, (canvas.width - bitmap.width * scale) / 2, (canvas.height - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
    const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 3);
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "bold 132px sans-serif"; ctx.lineWidth = 12; ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--ds-bg-primary").trim() || "Canvas"; ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--ds-text-primary").trim() || "CanvasText";
    lines.forEach((line, index) => { const y = canvas.height * .68 + index * 155; ctx.strokeText(line, canvas.width / 2, y, canvas.width - 100); ctx.fillText(line, canvas.width / 2, y, canvas.width - 100); });
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("Cover export failed")), "image/png"));
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url; link.download = `${name}-${size}.png`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally { bitmap.close(); }
}

export function WorkCoverStep({ project, job, actions }: { project: ContentProject; job: JobSummary | null; actions?: ReactNode }) {
  const tx = useWorkText(), text = useWorkEditorText(), atx = useAutoeditText();
  const pub = useEngine<PublishDetail>(project.editJobId ? `/api/jobs/${encodeURIComponent(project.editJobId)}/publish` : null, 0);
  const [frame, setFrame] = useState(project.coverSetup?.frame ?? 0), [size, setSize] = useState<CoverSize>(project.coverSetup?.size ?? "3x4");
  const candidates = project.publishCopy?.platforms.flatMap(item => item.covers) ?? [];
  const [words, setWords] = useState(project.coverSetup?.words ?? candidates[0] ?? "");
  const [error, setError] = useState<string>(), [busy, setBusy] = useState(false);
  useEffect(() => { if (!words && candidates[0]) setWords(candidates[0]); }, [candidates[0]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { patchProject(project.id, { coverSetup: { frame, size, words } }); }, [project.id, frame, size, words]);
  const frames = pub.data?.frames.filter((item): item is string => Boolean(item)) ?? [];
  const src = frames[frame] ?? pub.data?.covers[size] ?? project.editThumb;
  const exportCover = async () => {
    if (!src || busy) return;
    setBusy(true); setError(undefined);
    try { await downloadWorkCover(engineUrl(src) ?? src, words, size, project.title); patchProject(project.id, { coverSkipped: false }); recordWorkStep(project.id, "cover", "done", words || size, src); }
    catch (value) { setError(value instanceof Error ? value.message : tx.error); }
    finally { setBusy(false); }
  };
  return <div className="work-cover-step"><WorkStageLayout form={<>
    {job ? <Button onClick={() => void pub.reload()}>{tx.openCovers}</Button> : <p>{tx.needsEdit}</p>}
    <div className="work-cover-frames">{frames.map((image, index) => <Button key={image} variant="ghost" aria-label={`${tx.coverFrame} ${index + 1}`} aria-pressed={index === frame} onClick={() => setFrame(index)}><img src={engineUrl(image)} alt="" /></Button>)}</div>
    {pub.data?.covers ? <div className="work-actions">{(["3x4", "9x16"] as CoverSize[]).map(value => pub.data?.covers[value] ? <Button key={value} onClick={() => void downloadCover(project.editJobId!, value).catch(() => setError(tx.error))}>{value} · {atx.download}</Button> : null)}</div> : null}
    <Field label={tx.coverText}><Textarea rows={3} value={words} onChange={event => setWords(event.currentTarget.value)} /></Field>
    {candidates.length > 1 ? <Select aria-label={tx.coverText} value={words} onChange={event => setWords(event.currentTarget.value)}>{candidates.map((value, index) => <option key={index} value={value}>{value}</option>)}</Select> : null}
    <Select aria-label={tx.coverRatio} value={size} onChange={event => setSize(event.currentTarget.value as CoverSize)}><option value="3x4">3:4 · {atx.coverXhs}</option><option value="9x16">9:16 · {atx.coverDouyin}</option></Select>
    <Button disabled={!src || busy || words.split(/\r?\n/).length > 3 || words.split(/\r?\n/).some(line => Array.from(line).length > 6)} onClick={() => void exportCover()}>{tx.overlay}</Button>
    {error ? <p role="alert">{error}</p> : null}
    </>} actions={actions} output={src ? <figure className="work-cover-preview"><img src={engineUrl(src)} alt={tx.coverFrame} /><figcaption>{words}</figcaption></figure> : <p className="work-output-empty">{text.noOutput}</p>} />
  </div>;
}
