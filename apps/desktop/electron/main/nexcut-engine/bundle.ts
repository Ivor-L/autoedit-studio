import { accessSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import type { EngineLaunchConfig } from "./config";

function file(root: string, value: unknown): string {
  if (typeof value !== "string" || /[\x00-\x1f:]/.test(value) || isAbsolute(value) || value.includes("\\") || value.split("/").some(part => !part || part === "." || part === "..")) throw new Error("Invalid bundled runtime path");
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
  const cloud = data.version === 2 && data.backend === "qwen-cloud";
  if ((!cloud && (data.version !== 1 || data.backend !== backend)) || data.platform !== process.platform || data.arch !== process.arch) throw new Error("Bundled engine architecture mismatch");
  const python = file(root, data.python), ffmpeg = file(root, data.ffmpeg), ffprobe = file(root, data.ffprobe);
  const entry = file(root, "tools/engine.py");
  let installed: EngineLaunchConfig["bundled"];
  if (cloud) {
    const manifest = file(root, "runtime/runtime.json");
    if (statSync(manifest).size > 16384) throw new Error("Oversized runtime manifest");
    const runtime = JSON.parse(readFileSync(manifest, "utf8"));
    const keys = ["python", "ffmpeg", "ffprobe", "node", "hypit", "chromium"] as const;
    const allowed = ["version", "platform", "arch", "backend", ...keys];
    if (Object.keys(runtime).length !== allowed.length || Object.keys(runtime).some(key => !allowed.includes(key)) || runtime.version !== 2 || runtime.platform !== process.platform || runtime.arch !== process.arch || runtime.backend !== "qwen-cloud") throw new Error("Invalid bundled cloud runtime");
    for (const key of keys) {
      if (typeof runtime[key] !== "string" || data[key] !== `runtime/${runtime[key]}`) throw new Error("Bundle/runtime path mismatch");
      const path = file(root, data[key]);
      if (key !== "hypit") accessSync(path, constants.X_OK);
    }
    for (const key of ["ffmpeg", "ffprobe", "node"]) if (runtime[key].split("/").at(-1) !== key + (process.platform === "win32" ? ".exe" : "")) throw new Error("Noncanonical bundled PATH tool name");
    if (!/\.(?:mjs|cjs|js)$/.test(data.hypit) || !data.hypit.includes("node_modules/")) throw new Error("Hypit must be an installed JS CLI");
    installed = { backend: "qwen-cloud", manifest, asrPython: python, ffmpeg, ffprobe,
      node: file(root, data.node), hypit: file(root, data.hypit), chromium: file(root, data.chromium) };
  } else {
    const folder = backend === "mlx-whisper" ? "models/mlx-whisper-large-v3-turbo" : "models/faster-whisper-large-v3-turbo";
    const weight = file(root, folder + (backend === "mlx-whisper" ? "/weights.safetensors" : "/model.bin"));
    file(root, folder + "/config.json");
    if (backend === "faster-whisper") file(root, folder + "/tokenizer.json");
    if (statSync(weight).size < 100 * 1024 * 1024) throw new Error("Incomplete bundled ASR model");
    for (const path of [python, ffmpeg, ffprobe]) accessSync(path, constants.X_OK);
    installed = { model: join(root, folder), asrPython: python, ffmpeg, ffprobe };
  }
  // Mutable work never enters a signed/read-only app installation. New app-owned
  // folders contain no copied user media or runtime code from external roots.
  if (!isAbsolute(dataDir)) throw new Error("Engine data directory must be absolute");
  const suffix = relative(root, dataDir);
  if (!suffix || (!suffix.startsWith(`..${sep}`) && suffix !== ".." && !isAbsolute(suffix))) throw new Error("Mutable engine data cannot enter installation");
  if (existsSync(dataDir) && lstatSync(dataDir).isSymbolicLink()) throw new Error("Symlinked app data directory");
  mkdirSync(dataDir, { recursive: true });
  const canonicalData = realpathSync(dataDir), canonicalSuffix = relative(root, canonicalData);
  if (!canonicalSuffix || (!canonicalSuffix.startsWith(`..${sep}`) && canonicalSuffix !== ".." && !isAbsolute(canonicalSuffix))) throw new Error("Mutable engine data cannot enter installation");
  const mutable = join(canonicalData, "nexcut-engine");
  const withinInstall = relative(root, mutable), containsInstall = relative(mutable, root);
  const inside = (value: string) => !value || (value !== ".." && !value.startsWith(`..${sep}`) && !isAbsolute(value));
  if (inside(withinInstall) || inside(containsInstall)) throw new Error("Mutable engine root overlaps installation");
  if (existsSync(mutable) && lstatSync(mutable).isSymbolicLink()) throw new Error("Unsafe local engine data");
  mkdirSync(mutable, { recursive: true });
  for (const name of ["assets", "library", "styles", "models", "productions", "references", "packages"]) {
    const path = join(mutable, name);
    if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw new Error("Unsafe local engine directory");
    mkdirSync(path, { recursive: true });
  }
  return { root: realpathSync(mutable), python, entry, bundled: installed };
}
