// Build-time validation only; never executes audio tools or downloads resources.
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const SOUND_CATALOG = 'assets/sfx/contextual/catalog.json';

export function contextualSoundContract(root, index, localPath) {
  if (!index.has(SOUND_CATALOG)) return; // Previous releases remain valid.
  if (!index.has('tools/sound_design.py')) throw new Error('Missing contextual sound runtime');
  const file = localPath(root, SOUND_CATALOG);
  if (statSync(file).size > 256 * 1024) throw new Error('Oversized contextual sound catalog');
  const catalog = JSON.parse(readFileSync(file, 'utf8'));
  if (catalog?.version !== 1 || !Array.isArray(catalog.sounds) || catalog.sounds.length > 256) throw new Error('Invalid contextual sound catalog');
  const ids = new Set(), digests = new Set();
  for (const item of catalog.sounds) {
    if (!item || typeof item.id !== 'string' || !/^[a-z][a-z0-9._-]{0,79}$/.test(item.id) || ids.has(item.id)) throw new Error('Invalid contextual sound identity');
    ids.add(item.id);
    if (['whoosh', 'swish'].includes(item.kind)) throw new Error('Muted sweep in contextual sound catalog');
    if (item.license !== 'CC0-1.0' || !['interface', 'impact', 'rpg'].includes(item.sourcePack)) throw new Error('Unreviewed contextual sound license/source');
    const license = `assets/sfx/contextual/LICENSE-${item.sourcePack}.txt`;
    if (!index.has(license) || !/Creative Commons Zero|CC0/.test(readFileSync(localPath(root, license), 'utf8'))) throw new Error('Missing contextual sound license notice');
    if (typeof item.file !== 'string' || !/^assets\/sfx\/contextual\/[a-z][a-z0-9._-]*\.wav$/.test(item.file) || !index.has(item.file)) throw new Error('Missing contextual sound recording');
    if (!['duration', 'lufs', 'peak_db', 'peakAt'].every(key => Number.isFinite(item[key])) || item.duration <= 0 || item.duration > 10 || item.peakAt < 0 || item.peakAt > item.duration) throw new Error('Invalid measured contextual sound metadata');
    if (!Array.isArray(item.purposes) || !item.purposes.length || item.purposes.some(value => typeof value !== 'string' || !value)) throw new Error('Invalid contextual sound purpose');
    if (!['title', 'fit', 'avoid'].every(key => typeof item[key] === 'string' && item[key].trim())) throw new Error('Missing contextual sound usage metadata');
    const digest = createHash('sha256').update(readFileSync(localPath(root, item.file))).digest('hex');
    if (digest !== item.sha256 || digests.has(digest)) throw new Error('Contextual sound integrity or duplicate recording');
    digests.add(digest);
  }
  if (!index.has('assets/sfx/contextual/SOURCES.json')) throw new Error('Missing contextual sound provenance');
}
