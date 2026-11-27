import { accessSync, constants, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { bundledEngineConfig } from "./bundle";

export type EngineLaunchConfig = { root: string; python: string; entry: string; bundled?: { model?: string; asrPython: string; ffmpeg: string; ffprobe: string; backend?: "qwen-cloud"; manifest?: string; node?: string; hypit?: string; chromium?: string } };

type ConfigInput = {
  dataDir: string;
  resourcesPath?: string;
  isPackaged: boolean;
  env?: NodeJS.ProcessEnv;
};

function invalid(detail: string): never {
  throw Object.assign(new Error(`Invalid NexCut engine configuration: ${detail}. Set absolute root/python/codeRoot paths in nexcut-engine.json or NEXCUT_ENGINE_ROOT/NEXCUT_ENGINE_PYTHON/NEXCUT_ENGINE_CODE_ROOT.`), {
    code: "NEXCUT_ENGINE_CONFIG_INVALID",
  });
}

function canonical(value: unknown, field: string, directory: boolean): string {
  if (typeof value !== "string" || !isAbsolute(value) || value.includes("\0")) {
    return invalid(`${field} must be an absolute ${directory ? "directory" : "file"} path`);
  }
  try {
    const path = realpathSync(value);
    const stat = statSync(path);
    if (directory ? !stat.isDirectory() : !stat.isFile()) return invalid(`${field} has the wrong file type`);
    // Explicit local configuration is the trust source, not a health reply.
    if (process.platform !== "win32" && (stat.mode & 0o002) !== 0) return invalid(`${field} must not be world-writable`);
    accessSync(path, directory ? constants.R_OK | constants.X_OK : constants.R_OK);
    return path;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "NEXCUT_ENGINE_CONFIG_INVALID") throw error;
    return invalid(`${field} must exist and be accessible`);
  }
}

/** No discovery, installation, PATH lookup, or packaged developer-path fallback. */
export function resolveEngineConfig(options: ConfigInput): EngineLaunchConfig | null {
  const env = options.env ?? process.env;
  const keys = ["NEXCUT_ENGINE_ROOT", "NEXCUT_ENGINE_PYTHON", "NEXCUT_ENGINE_CODE_ROOT"] as const;
  let input: Record<string, unknown>;
  if (keys.some(key => env[key] !== undefined)) {
    input = { root: env.NEXCUT_ENGINE_ROOT, python: env.NEXCUT_ENGINE_PYTHON, codeRoot: env.NEXCUT_ENGINE_CODE_ROOT };
  } else {
    if (!isAbsolute(options.dataDir)) return invalid("dataDir must be absolute");
    const file = join(options.dataDir, "nexcut-engine.json");
    try {
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size > 16 * 1024) return invalid("nexcut-engine.json must be a regular file of at most 16 KiB");
      if (process.platform !== "win32" && (stat.mode & 0o002) !== 0) return invalid("nexcut-engine.json must not be world-writable");
      const parsed: unknown = JSON.parse(readFileSync(file, "utf8"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return invalid("nexcut-engine.json must contain an object");
      input = parsed as Record<string, unknown>;
      if (Object.keys(input).some(key => !["root", "python", "codeRoot"].includes(key))) return invalid("only root, python and codeRoot are supported");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return options.isPackaged ? bundledEngineConfig(options.resourcesPath, options.dataDir) : null;
      if ((error as NodeJS.ErrnoException).code === "NEXCUT_ENGINE_CONFIG_INVALID") throw error;
      return invalid("nexcut-engine.json must be readable valid JSON");
    }
  }
  for (const field of ["root", "python", "codeRoot"]) {
    if (input[field] !== undefined && (typeof input[field] !== "string" || !input[field])) return invalid(`${field} must be a nonempty path string`);
  }
  const root = canonical(input.root ?? input.codeRoot, "root", true);
  const codeRoot = canonical(input.codeRoot ?? input.root, "codeRoot", true);
  const targetPython = canonical(input.python, "python", false);
  // Python locates pyvenv.cfg relative to the invoked executable path. Resolving
  // its symlink to the base interpreter silently discards the existing venv.
  const python = resolve(input.python as string);
  try { accessSync(targetPython, constants.X_OK); accessSync(python, constants.X_OK); } catch { return invalid("python must be executable"); }
  const entry = canonical(join(codeRoot, "tools", "engine.py"), "codeRoot/tools/engine.py", false);
  const within = relative(codeRoot, entry);
  if (within === ".." || within.startsWith(`..${sep}`) || isAbsolute(within)) return invalid("engine.py must remain inside codeRoot");
  return { root, python, entry };
}
