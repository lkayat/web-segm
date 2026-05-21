import { useAnnotationStore } from './store';
import type { PolygonContour, MidlinePolyline } from './types';
import type { LesionMetadata, ExamMetadata } from '../../types';

export interface DraftFile {
  version: '1.0';
  caseName: string;
  seriesInstanceUid: string;
  savedAt: string;
  polygons: Record<number, PolygonContour[]>; // sliceIndex -> contours
  midlines: Record<number, MidlinePolyline>;
  lesionMetadata: Record<string, LesionMetadata>;
  examMetadata: ExamMetadata | null;
  regionBoundaries: { apexMidEnd: number | null; midBaseEnd: number | null } | null;
}

const CONFIG_FOLDER = '.web-segm';
const DRAFTS_FOLDER = 'drafts';

async function getOrCreateSubdir(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle> {
  return parent.getDirectoryHandle(name, { create: true });
}

async function getSubdirIfExists(
  parent: FileSystemDirectoryHandle,
  name: string
): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await parent.getDirectoryHandle(name);
  } catch {
    return null;
  }
}

async function readTextFile(handle: FileSystemFileHandle): Promise<string> {
  const file = await handle.getFile();
  return file.text();
}

async function writeTextFile(
  parent: FileSystemDirectoryHandle,
  name: string,
  contents: string
): Promise<void> {
  const fh = await parent.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(contents);
  await w.close();
}

function draftFileName(seriesUid: string): string {
  // Use a sanitized version of the UID; UIDs only contain dot+digits but be safe.
  return `${seriesUid.replace(/[^\w.-]/g, '_')}.draft.json`;
}

/** Read drafts for every series in this case. Returns a map keyed by series UID. */
export async function readAllDrafts(
  caseDir: FileSystemDirectoryHandle
): Promise<Map<string, DraftFile>> {
  const out = new Map<string, DraftFile>();
  const configDir = await getSubdirIfExists(caseDir, CONFIG_FOLDER);
  if (!configDir) return out;
  const draftsDir = await getSubdirIfExists(configDir, DRAFTS_FOLDER);
  if (!draftsDir) return out;
  // @ts-expect-error - async iterator
  for await (const entry of draftsDir.values()) {
    if (entry.kind !== 'file' || !entry.name.endsWith('.draft.json')) continue;
    try {
      const raw = await readTextFile(entry as FileSystemFileHandle);
      const parsed = JSON.parse(raw) as DraftFile;
      if (parsed.version === '1.0' && parsed.seriesInstanceUid) {
        out.set(parsed.seriesInstanceUid, parsed);
      }
    } catch (e) {
      console.warn(`Failed to read draft ${entry.name}`, e);
    }
  }
  return out;
}

/** Write a draft for the given series in the case folder. */
export async function writeDraft(
  caseDir: FileSystemDirectoryHandle,
  draft: DraftFile
): Promise<void> {
  const configDir = await getOrCreateSubdir(caseDir, CONFIG_FOLDER);
  const draftsDir = await getOrCreateSubdir(configDir, DRAFTS_FOLDER);
  await writeTextFile(draftsDir, draftFileName(draft.seriesInstanceUid), JSON.stringify(draft, null, 2));
}

export async function deleteDraftsForCase(caseDir: FileSystemDirectoryHandle): Promise<void> {
  const configDir = await getSubdirIfExists(caseDir, CONFIG_FOLDER);
  if (!configDir) return;
  const draftsDir = await getSubdirIfExists(configDir, DRAFTS_FOLDER);
  if (!draftsDir) return;
  // @ts-expect-error - async iterator
  for await (const entry of draftsDir.values()) {
    if (entry.kind === 'file' && entry.name.endsWith('.draft.json')) {
      await draftsDir.removeEntry(entry.name);
    }
  }
}

/**
 * Snapshot the current annotation store state into one DraftFile per series.
 * Polygons / midlines are keyed by seriesInstanceUid in the store; we group
 * those alongside the shared exam metadata / lesion metadata.
 */
export function snapshotDrafts(caseName: string, knownSeriesUids: string[]): DraftFile[] {
  const s = useAnnotationStore.getState();
  const now = new Date().toISOString();
  return knownSeriesUids.map((uid) => ({
    version: '1.0' as const,
    caseName,
    seriesInstanceUid: uid,
    savedAt: now,
    polygons: s.polygons[uid] ?? {},
    midlines: s.midlines[uid] ?? {},
    lesionMetadata: s.lesionMetadata,
    examMetadata: s.examMetadata,
    regionBoundaries: s.regionBoundaries[uid] ?? null,
  }));
}

/** Hydrate the annotation store from the per-series drafts in a case. */
export function hydrateFromDrafts(drafts: Map<string, DraftFile>): void {
  const polygons: Record<string, Record<number, PolygonContour[]>> = {};
  const midlines: Record<string, Record<number, MidlinePolyline>> = {};
  const regionBoundaries: Record<string, { apexMidEnd: number | null; midBaseEnd: number | null }> = {};
  let lesionMetadata: Record<string, LesionMetadata> = {};
  let examMetadata: ExamMetadata | null = null;

  for (const draft of Array.from(drafts.values())) {
    polygons[draft.seriesInstanceUid] = draft.polygons;
    midlines[draft.seriesInstanceUid] = draft.midlines;
    if (draft.regionBoundaries) {
      regionBoundaries[draft.seriesInstanceUid] = draft.regionBoundaries;
    }
    // Lesion + exam metadata are shared across series; later drafts overwrite
    // earlier ones, but they should be identical anyway.
    lesionMetadata = { ...lesionMetadata, ...draft.lesionMetadata };
    if (draft.examMetadata) examMetadata = draft.examMetadata;
  }

  useAnnotationStore.getState().hydrate({
    polygons,
    midlines,
    regionBoundaries,
    lesionMetadata,
    examMetadata,
  });
}

export function mostRecentDraftTimestamp(drafts: Map<string, DraftFile>): string | null {
  let latest: string | null = null;
  for (const d of Array.from(drafts.values())) {
    if (!latest || d.savedAt > latest) latest = d.savedAt;
  }
  return latest;
}
