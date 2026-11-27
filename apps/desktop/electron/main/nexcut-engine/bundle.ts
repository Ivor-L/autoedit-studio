import { accessSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import type { EngineLaunchConfig } from "./config";

function file(root: string, value: unknown): string {
  if (typeof value !== "string" || isAbsolute(value) || value.includes("\\") || value.split("/").some(part => !part || part === "." || part === "..")) throw new Error("Invalid bundled runtime path");
  const path = join(root, value);
  let part = root;
  for (const name of value.split("/")) { part = join(part, name); if (lstatSync(part).isSymbolicLink()) throw new Error("Symlinked bundled runtime"); }
  const canonical = realpathSync(path), within = relative(root, canonical);
  if (within === ".." || within.startsWith(`..${sep}`) || isAbsolute(within) || !statSync(canonical).isFile()) throw new Error("Bundled runtime escapes installation");
  return canonical;
}

/** Only signed installation resources, never an inferred developer executable. */
export function bundledEngineConfig(resourcesPath: string | undefined, dataDir: string): EngineLaunchConfig | null {
  if (!resourcesPath || !isAbsolute(resourcesPath)) return null;
  const candidate = join(resourcesPath, "nexcut-engine");
  if (!existsSync(candidate)) return null;
  if (lstatSync(candidate).isSymbolicLink()) throw new Error("Symlinked engine installation");
  const root = realpathSync(candidate), manifest = file(root, "bundle.json");
  if (statSync(manifest).size > 16 * 1024 * 1024) throw new Error("Oversized engine manifest");
  const data = JSON.parse(readFileSync(manifest, "utf8"));
  const backend = process.platform === "darwin" && process.arch === "arm64" ? "mlx-whisper" : "faster-whisper";
  if (data.version !== 1 || data.platform !== process.platform || data.arch !== process.arch || data.backend !== backend) throw new Error("Bundled engine architecture mismatch");
  const python = file(root, data.python), ffmpeg = file(root, data.ffmpeg), ffprobe = file(root, data.ffprobe);
  const entry = file(root, "tools/engine.py");
  const folder = backend === "mlx-whisper" ? "models/mlx-whisper-large-v3-turbo" : "models/faster-whisper-large-v3-turbo";
  const weight = file(root, folder + (backend === "mlx-whisper" ? "/weights.safetensors" : "/model.bin"));
  file(root, folder + "/config.json");
  if (backend === "faster-whisper") file(root, folder + "/tokenizer.json");
  if (statSync(weight).size < 100 * 1024 * 1024) throw new Error("Incomplete bundled ASR model");
  for (const path of [python, ffmpeg, ffprobe]) accessSync(path, constants.X_OK);
  // Mutable work never enters a signed/read-only app installation. New app-owned
  // folders contain no copied user media or runtime code from external roots.
  mkdirSync(dataDir, { recursive: true });
  const mutable = join(realpathSync(dataDir), "nexcut-engine");
  if (existsSync(mutable) && lstatSync(mutable).isSymbolicLink()) throw new Error("Unsafe local engine data");
  mkdirSync(mutable, { recursive: true });
  for (const name of ["assets", "library", "styles", "models", "productions", "references", "packages"]) {
    const path = join(mutable, name);
    if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error("Unsafe local engine directory");
    mkdirSync(path, { recursive: true });
  }
  return { root: realpathSync(mutable), python, entry, bundled: { model: join(root, folder), asrPython: python, ffmpeg, ffprobe } };
}
