import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "@pi-desktop/shared") {
    // Load the real updater contracts/notes without requiring a workspace build.
    const protocol = new URL("../../../../packages/shared/src/protocol.ts", import.meta.url).href;
    const changelog = new URL("./changelog.ts", protocol).href;
    return {
      url: `data:text/javascript,${encodeURIComponent(
        `export { IPC } from ${JSON.stringify(protocol)};\nexport { formatChangelogNotes } from ${JSON.stringify(changelog)};`,
      )}`,
      shortCircuit: true,
    };
  }
  if (specifier === "electron") {
    return {
      url: pathToFileURL(join(here, "updater-electron-stub.mjs")).href,
      shortCircuit: true,
    };
  }
  if (specifier === "electron-updater") {
    return {
      url: pathToFileURL(join(here, "updater-electron-updater-stub.mjs")).href,
      shortCircuit: true,
    };
  }
  return nextResolve(specifier, context);
}
