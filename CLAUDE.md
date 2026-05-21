# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # Start dev server at http://localhost:3000
npm run build    # Production build
npm run lint     # ESLint via next lint
```

No test framework is configured.

## Status

This is the **segm1.1 rebuild branch**. The original `main` was a Next.js prototype with everything mocked (fake DICOM, fake AI, fake exports, fake collaboration). We're rebuilding it into a real prostate MRI annotation tool against a single-user, local-folder workflow.

The full implementation plan is in `C:\Users\Leonardo\.claude\plans\i-noticed-that-everything-wobbly-lecun.md` — read it before making structural changes.

**Phase 0 (cleanup) — DONE:**
- Removed `/login` page, collaborators panel, `socket.io-client`, `react-dnd`
- Removed the three mock util files (`aiIntegration`, `dicomHandler`, `exportHandler`)
- Removed the old `segmentation.tsx` page
- Switched theme to dark medical-imaging palette
- `src/types/index.ts` rewritten with the real domain types (classes, lesion metadata, etc.)
- `src/pages/index.tsx` is now a placeholder waiting for the real folder picker (Phase 1)

**Phases ahead:** see the plan file for Phases 1–7.

## Architecture target (what we're building)

**Electron desktop app** with a **Next.js renderer** and a **Python FastAPI sidecar** (for AI inference). Packaged via `electron-builder` to NSIS (.exe) for Windows and AppImage/.deb for Linux.

- **File I/O**: browser File System Access API. The user picks a dataset folder once; the handle persists across sessions via IndexedDB.
- **Dataset layout**: one folder per exam, many single-frame `.dcm` files grouped by `SeriesInstanceUID`. Per-dataset config at `.web-segm/config.json`.
- **Annotation paradigm**: contour-first (polygon/spline primary, brush secondary). Stored hybrid — polygons + per-class binary mask. Exported as one binary NIfTI per class + a JSON manifest.
- **Classes**: Prostate, PZ, TZ, CZ, Lesion1..N (configurable, per-dataset). The "M" suffix you may see in user references means **midgland** (anatomical region), not "Mask".
- **Anatomical regions**: apex / midgland / base, defined per-series by two boundary slice indices. Used to auto-suggest lesion location.
- **Midline**: per-slice user-drawn polyline with interpolation between sparse slices. Used to auto-split paired classes (e.g. PZ → PZ_L + PZ_R) at export.
- **Hanging protocols**: 1-pane (T2W ax) / 2-pane (T2W ax + MRF T2 ax) / 3-pane (+ ADC). MRF detected by series description containing both "MRF" and "T2".
- **Save model**: auto-save drafts to `.web-segm/drafts/`, explicit "Save Final" writes the binary NIfTIs + manifest.

## Key conventions

- TypeScript strict mode is on (`strictNullChecks` enabled).
- Avoid reintroducing `socket.io-client`, `react-dnd`, or the old `User`/`CollaborationSession` types — this app is intentionally single-user/local.
- The Next.js Pages Router is used (not the App Router).
