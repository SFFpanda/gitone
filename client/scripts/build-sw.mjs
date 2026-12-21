/**
 * Generates dist/sw.js after a Vite build.
 *
 * Vite gives its assets content-hashed names, so the list of files to
 * precache is only known once the build has run. This walks dist, writes the
 * list into the service worker template, and stamps it with a build id so a
 * new deploy replaces the old cache instead of adding to it.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '..', 'dist');

/** Every file in dist, as a path relative to dist. */
function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(relative(dist, full));
  }
  return out;
}

const files = walk(dist)
  .filter((f) => f !== 'sw.js')
  // Source maps are for debugging; caching them offline is wasted space.
  .filter((f) => !f.endsWith('.map'))
  .sort();

// The build id is the hash of everything we are about to cache, so an
// unchanged build keeps its cache and a changed one gets a fresh name.
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(dist, f)));
const build = hash.digest('hex').slice(0, 12);

const precache = files.map((f) => `./${f.split('\\').join('/')}`);

const template = readFileSync(join(here, 'sw-template.js'), 'utf8');
const sw = template
  .replace('__BUILD__', build)
  .replace('__PRECACHE__', JSON.stringify(precache, null, 2));

if (sw.includes('__BUILD__') || sw.includes('__PRECACHE__')) {
  throw new Error('sw-template.js placeholders were not all replaced');
}

writeFileSync(join(dist, 'sw.js'), sw);
console.log(`sw.js written: build ${build}, ${precache.length} files precached`);
