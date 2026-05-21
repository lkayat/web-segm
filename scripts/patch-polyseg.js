// Patches @icr/polyseg-wasm in node_modules to remove its static WASM import.
// web-segm doesn't use Cornerstone's polygon-segmentation feature, but the
// tools package re-exports a path that statically loads polyseg-wasm. The
// package imports `./ICRPolySeg.wasm` as if it were an ES module, which both
// Turbopack and webpack reject. We replace the package's entry with a stub
// that throws if anyone actually tries to use it.
//
// Wired into `postinstall` so the patch survives `npm install` runs.

const fs = require('fs');
const path = require('path');

const PKG_DIR = path.resolve(__dirname, '..', 'node_modules', '@icr', 'polyseg-wasm', 'dist');
const TARGET = path.join(PKG_DIR, 'index.js');

const STUB = `// Patched by web-segm (scripts/patch-polyseg.js).
// The original module imports a .wasm file which bundlers cannot resolve as
// an ES module. We do not use polySeg, so this stub safely no-ops.
export default class ICRPolySegStub {
  async initialize() {
    throw new Error('polySeg is stubbed in web-segm.');
  }
}
`;

function main() {
  if (!fs.existsSync(TARGET)) {
    // The package isn't installed (no problem — nothing to patch).
    return;
  }
  const current = fs.readFileSync(TARGET, 'utf8');
  if (current === STUB) return; // already patched
  fs.writeFileSync(TARGET, STUB, 'utf8');
  console.log('[web-segm] patched @icr/polyseg-wasm to stub form');
}

try {
  main();
} catch (e) {
  console.warn('[web-segm] failed to patch polyseg-wasm:', e?.message ?? e);
}
