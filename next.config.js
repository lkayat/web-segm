/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // The Electron shell ships the renderer as a static export and serves it
  // from a file:// URL. `npm run build` produces `out/` which electron-builder
  // bundles into the asar archive (see package.json#build.files).
  output: 'export',
  // file:// URLs can't host trailing-slash redirects.
  trailingSlash: false,
  images: { unoptimized: true },
  // Note: @icr/polyseg-wasm (pulled in transitively by @cornerstonejs/tools)
  // ships an ES module that statically imports a .wasm file. Bundlers reject
  // it. We patch the offending package's index.js to a stub via
  // scripts/patch-polyseg.js (wired into the postinstall script).
};

module.exports = nextConfig;
