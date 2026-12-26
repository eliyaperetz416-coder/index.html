// The modules the page needs before it can show anything: everything app.js imports,
// directly or through other modules (static imports only), plus js/firebase.js and the
// Firebase files it imports. index.html asks for all of them at once (modulepreload).
import { readFileSync } from 'node:fs';
import { dirname, join, normalize, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)); // also right on Windows
const STATIC_IMPORT = /^\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;

export function staticImports(start) {
  const seen = new Set();
  const external = new Set();
  const walk = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    const src = readFileSync(join(ROOT, rel), 'utf8');
    for (const m of src.matchAll(STATIC_IMPORT)) {
      const spec = m[1] || m[2];
      if (/^https?:/.test(spec)) { external.add(spec); continue; }
      walk(posix.normalize(posix.join(posix.dirname(rel), spec)));
    }
  };
  walk(start);
  return { local: [...seen], external: [...external] };
}

export function pageModules() {
  const app = staticImports('js/app.js');
  const fb = staticImports('js/firebase.js');
  const local = [...new Set([...app.local, ...fb.local])];
  return { local, external: [...new Set([...app.external, ...fb.external])] };
}
