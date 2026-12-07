# Contextual sound packaging

The paired engine soundDesign v1 uses an installer-owned palette under
`assets/sfx/contextual/`. Its director module executes in the cloud worker;
only validation/event resolution and reviewed audio ship locally. No UI/IPC,
installer/runtime manifest schema, database or paid feature is added here.

When a catalog exists, the existing cloud-resource gate validates unique stable
IDs, actual installed recordings, SHA-256, finite measured loudness/timing,
CC0 source notices, usage/avoidance metadata and provenance. Whoosh/swish cannot
enter the contextual palette. Old packages without this optional catalog retain
their existing v2 checks. The engine builder must take this palette from current
CODE_ROOT, never an older reviewed resource snapshot.

Source implementation and offline tests do not mean the installed app or cloud
worker has been replaced. Release needs a matched engine director bundle and
client package with the exact same catalog bytes. A paid/live listening acceptance
was not performed; no provider work, push or deployment is implied.

Validation: `node --test apps/desktop/test/cloud-engine-bundle.test.mjs` covers
accepted catalog, wrong recording hash, absent media, unreviewed licensing and
muted family, plus existing cloud runtime safety. No binary is executed by these
parser fixtures. Rollback this build-time gate alongside the paired feature;
historical videos and profiles remain untouched.

## Local verification

The eleven cloud-resource regression tests passed, including current contextual
catalog acceptance and rejected missing media, wrong digest, unreviewed license
and sweep family. The same validator passed on the actual paired engine release
resource tree with all thirteen recordings. Biome lint, style-token lint,
desktop typecheck and electron-vite build passed. Existing host dependencies were
reused without installs or shared shim rewrites. No UI behavior changed and no
app-instance automation or installer release was started.
