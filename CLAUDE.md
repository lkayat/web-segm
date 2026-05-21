# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Frontend (Next.js renderer)
npm run dev          # Dev server at http://localhost:3000
npm run build        # Static export to out/  (used by Electron)
npm run lint         # ESLint via next lint

# Python sidecar
uvicorn python.app:app --host 127.0.0.1 --port 8765 --reload

# Electron (dev — points the window at a running `next dev`)
npm run dev                               # in one terminal
WEB_SEGM_DEV_URL=http://localhost:3000 \
  electron electron/main.js               # in another  (or `npm run electron:dev`)

# Cross-platform installers
npm run dist:python   # PyInstaller build of the sidecar → dist-python/
npm run dist          # next build → out/ + electron-builder → dist/
```

No JS test framework is configured.

## High-level architecture

The app is split into three coordinated parts:

1. **Renderer** (`src/`) — Next.js 16 (Pages Router) + React + MUI dark theme. Built as a **static export** (`output: 'export'` in `next.config.js`) so the Electron shell can serve it from `file://` without a Node runtime.
2. **Python sidecar** (`python/`) — FastAPI service that runs AI segmentation models. Spawned and managed by the Electron main process; standalone in dev.
3. **Electron shell** (`electron/`) — Main process spawns the sidecar, picks a free port for it, injects the endpoint into the renderer via the preload script, and opens a `BrowserWindow` on the static export.

The renderer is **single-user, local-only by design**. All persistence happens via the browser File System Access API — the user picks a dataset folder once, the handle persists in IndexedDB across sessions, and reads/writes go through that handle. There is no backend for user data.

### Data model

- **Dataset folder** — chosen by user via `window.showDirectoryPicker()`. Stores `.web-segm/config.json` with the class palette + hanging-protocol presets + W/L presets.
- **Case folder** (immediate child of the dataset folder) — contains DICOM files for one exam. Drafts live at `<case>/.web-segm/drafts/<seriesUid>.draft.json`; final exports at `<case>/<seriesDescription>_<className>.nii.gz` + `<seriesDescription>_seg.json`.
- **Series** — DICOM files grouped by `SeriesInstanceUID`, sorted along the slice normal.
- **Annotations** — polygon contours per `(seriesUid, sliceIndex, classId)` in a Zustand store (`src/lib/annotation/store.ts`). Brush masks were specced but aren't implemented yet (polygon-first MVP).
- **Classes** — Prostate / PZ / TZ / CZ / Lesion1..N, configurable per dataset. PZ + TZ are flagged `splitByMidline` and auto-split into L/R at export time based on per-slice midline polylines.
- **Lesion metadata** (per lesion class): PI-RADS (1–5, N/A), region (apex/midgland/base — auto-suggested from current slice), zone (PZ/TZ), side (L/R/midline — auto-suggested from midline), free-text notes.
- **Exam-level metadata**: PI-QUAL (1–5), T2W hypointensity score (1–4 from Bura et al.), notes.
- **Region boundaries** (per series): two slice indices marking apex→mid and mid→base transitions.

### Renderer key directories

- `src/pages/` — `index.tsx` (landing + folder picker + case grid), `viewer.tsx` (the main workspace).
- `src/lib/datasetFs.ts` — wraps the dataset `FileSystemDirectoryHandle`: pick/persist, permission re-grant, case listing with DICOM count + draft/finished detection, config read/write.
- `src/lib/dicomCase.ts` — parses an entire case folder with `dicom-parser`, groups by `SeriesInstanceUID`, derives orientation from `ImageOrientationPatient`, sorts slices by image position projection.
- `src/lib/hangingProtocol.ts` — scoring-based matcher for the 3 hanging-protocol presets: 1-pane (T2W ax), 2-pane (T2W ax + MRF T2 ax), 3-pane (+ ADC). MRF is detected by series description containing both "MRF" and "T2".
- `src/lib/cornerstone/bootstrap.ts` — lazy, client-only init of Cornerstone3D + tools + dicom-image-loader. Object-URL bookkeeping for `wadouri:` imageIds.
- `src/lib/cornerstone/toolGroup.ts` — shared tool group binding right-drag = W/L, middle-drag = pan, Ctrl+left-drag = zoom, wheel = stack scroll.
- `src/lib/wlPresets.ts` — resolves a series' initial W/L (DICOM tags first, per-sequence preset second).
- `src/lib/annotation/{store,types,rasterize,draftIO,exportPipeline}.ts` — the annotation engine + autosave + final export.
- `src/lib/nifti.ts` — hand-rolled NIfTI-1 writer for binary segmentation volumes, optional gzip via `pako`.
- `src/lib/ai.ts` — client for the Python sidecar (`/health`, `/models`, `/segment/{model_id}`).
- `src/components/viewer/` — `Viewport.tsx` (Cornerstone wrapper + region-label overlay + slot for `AnnotationOverlay`), `SeriesPicker.tsx`, `AnnotationToolbar.tsx`, `AnnotationOverlay.tsx` (SVG layer for polygons), `ClassPaletteSidebar.tsx`, `RegionTagger.tsx`, `LesionMetadataPanel.tsx`, `ExamMetadataPanel.tsx`, `AIModelDialog.tsx`.

### Python sidecar (`python/`)

- `app.py` — FastAPI app with `/health`, `/models`, `/segment/{model_id}`. CORS allows the renderer (localhost and `file://`).
- `models/registry.py` — registers each `SegmentationModel` subclass.
- `models/prostate_3d.py` — placeholder model that returns a centered ellipsoid. To plug in a real model, drop weights alongside the file, swap `_predict_placeholder` for a real forward pass, and add `torch` to `requirements.txt`.

### Electron (`electron/`)

- `main.js` — spawns the sidecar via `pythonSidecar.start(app.isPackaged)`, picks a free port, waits for `/health` to come up, then opens `BrowserWindow` on `out/index.html`. Also handles the static-export refresh edge case: when `file:///.../out/viewer` 404s on hard refresh, retry against `viewer.html`.
- `pythonSidecar.js` — process lifecycle. Dev: `python -m uvicorn python.app:app --port <auto>`. Packaged: spawns the PyInstaller binary at `${process.resourcesPath}/python-sidecar/web-segm-sidecar`.
- `preload.js` — injects the sidecar endpoint into `window.WEB_SEGM_AI_ENDPOINT` so `src/lib/ai.ts` knows where to call.
- `../electron-builder.yml` — NSIS installer for Windows, AppImage + .deb for Linux. Bundles `dist-python/` as `python-sidecar/` extraResource.

## Important gotchas

- **`@icr/polyseg-wasm` patch.** Cornerstone tools transitively imports this package, which ships an ES module with a static `.wasm` import that Turbopack / webpack reject. `scripts/patch-polyseg.js` (run as `postinstall`) rewrites the package's `dist/index.js` to a stub. We don't use Cornerstone's polygon-segmentation feature, so this is safe. If a future Cornerstone upgrade fixes the issue upstream, the patch becomes a no-op.
- **File System Access API requires Chromium.** Works in Chrome / Edge / Brave during dev, and inside Electron (which is Chromium). Firefox and Safari are not supported.
- **Cornerstone touches `window` on import.** Always import via the `getCornerstone()` lazy bootstrap or behind `next/dynamic({ ssr: false })`. Never import statically from the top of a page component.
- **Polygon tool is the only drawing tool wired up.** Brush, eraser, rectangle, ellipse, flood fill, threshold, and the midline polyline are reserved as future tool types in `src/lib/annotation/types.ts` and the store; the UI and event plumbing for them haven't been built yet. Adding them = adding a new tool case in `AnnotationOverlay.tsx` + a toolbar entry.

## Conventions

- TypeScript strict mode with `strictNullChecks` on.
- Pages Router (not App Router) — keep new pages in `src/pages/`.
- Avoid reintroducing `socket.io-client`, `react-dnd`, `User`, or `CollaborationSession` — this is intentionally single-user / local.
- Per-dataset config lives in `<dataset>/.web-segm/config.json` and is the source of truth. Don't hardcode class lists outside `src/lib/defaultConfig.ts`.
