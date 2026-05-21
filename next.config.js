/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Note: @icr/polyseg-wasm (pulled in transitively by @cornerstonejs/tools)
  // ships an ES-module that statically imports a .wasm file. Bundlers reject
  // it. We patch the offending package's index.js to a stub via
  // scripts/patch-polyseg.js (wired into the postinstall script).
};

module.exports = nextConfig;
