import { create } from 'zustand';
import type { PolygonContour, MidlinePolyline, ToolId, Point2D } from './types';
import type { LesionMetadata, ExamMetadata } from '../../types';

// State is scoped per `seriesInstanceUid → sliceIndex` so the viewer can swap
// the displayed series without losing what the user has drawn elsewhere.
// The persisted draft (Phase 5) is just this state, serialized.

interface PolygonsBySlice {
  [sliceIndex: number]: PolygonContour[];
}

interface SeriesPolygons {
  [seriesInstanceUid: string]: PolygonsBySlice;
}

interface MidlinesBySlice {
  [sliceIndex: number]: MidlinePolyline;
}

interface SeriesMidlines {
  [seriesInstanceUid: string]: MidlinesBySlice;
}

interface LesionMetadataMap {
  // classId of lesion → metadata
  [classId: string]: LesionMetadata;
}

interface AnnotationState {
  // Active context
  caseName: string | null;
  activeTool: ToolId;
  activeClassId: string | null;
  showLabels: boolean;

  // Active in-progress polygon (vertices being added). Stored separately from
  // the committed polygons so escape/cancel can wipe it without touching saved
  // work.
  inProgressPolygon: PolygonContour | null;

  // Persistent annotations
  polygons: SeriesPolygons;
  midlines: SeriesMidlines;
  lesionMetadata: LesionMetadataMap;
  examMetadata: ExamMetadata | null;

  // Region (apex/midgland/base) boundaries per series — slice indices.
  regionBoundaries: Record<string, { apexMidEnd: number | null; midBaseEnd: number | null }>;

  // Mutators
  setCase(caseName: string): void;
  setActiveTool(tool: ToolId): void;
  setActiveClass(classId: string | null): void;
  toggleLabels(): void;

  beginPolygon(seriesUid: string, sliceIndex: number, classId: string, kind: PolygonContour['kind'], firstPoint: Point2D): void;
  appendVertex(point: Point2D): void;
  moveLastVertex(point: Point2D): void;
  cancelInProgress(): void;
  commitInProgress(seriesUid: string, sliceIndex: number): void;

  addPolygon(seriesUid: string, sliceIndex: number, polygon: PolygonContour): void;
  updatePolygon(seriesUid: string, sliceIndex: number, polygonId: string, updater: (p: PolygonContour) => PolygonContour): void;
  removePolygon(seriesUid: string, sliceIndex: number, polygonId: string): void;

  setMidline(seriesUid: string, sliceIndex: number, midline: MidlinePolyline): void;
  removeMidline(seriesUid: string, sliceIndex: number): void;

  setLesionMetadata(classId: string, md: LesionMetadata): void;
  setExamMetadata(md: ExamMetadata): void;
  setRegionBoundaries(seriesUid: string, apexMidEnd: number | null, midBaseEnd: number | null): void;

  // Bulk replace (used on draft load)
  hydrate(payload: {
    polygons?: SeriesPolygons;
    midlines?: SeriesMidlines;
    lesionMetadata?: LesionMetadataMap;
    examMetadata?: ExamMetadata | null;
    regionBoundaries?: AnnotationState['regionBoundaries'];
  }): void;

  resetForNewCase(): void;
}

function ensureSlice(map: SeriesPolygons | SeriesMidlines, uid: string, idx: number): void {
  if (!map[uid]) (map as any)[uid] = {};
  if ((map as any)[uid][idx] == null) {
    if (Array.isArray((map as any)[uid][idx])) return;
    // For polygons we want an array; for midlines we want an object — caller
    // sets the value, not us.
  }
}

let polyIdCounter = 1;
export function nextPolygonId(): string {
  return `poly-${Date.now()}-${polyIdCounter++}`;
}

export const useAnnotationStore = create<AnnotationState>((set) => ({
  caseName: null,
  activeTool: 'pan-zoom',
  activeClassId: null,
  showLabels: true,
  inProgressPolygon: null,
  polygons: {},
  midlines: {},
  lesionMetadata: {},
  examMetadata: null,
  regionBoundaries: {},

  setCase: (caseName) => set({ caseName }),
  setActiveTool: (tool) => set({ activeTool: tool }),
  setActiveClass: (classId) => set({ activeClassId: classId }),
  toggleLabels: () => set((s) => ({ showLabels: !s.showLabels })),

  beginPolygon: (seriesUid, sliceIndex, classId, kind, firstPoint) =>
    set((s) => ({
      inProgressPolygon: {
        id: nextPolygonId(),
        classId,
        kind,
        points: [firstPoint],
        closed: false,
      },
    })),

  appendVertex: (point) =>
    set((s) => {
      if (!s.inProgressPolygon) return s;
      return {
        inProgressPolygon: {
          ...s.inProgressPolygon,
          points: [...s.inProgressPolygon.points, point],
        },
      };
    }),

  moveLastVertex: (point) =>
    set((s) => {
      if (!s.inProgressPolygon || s.inProgressPolygon.points.length === 0) return s;
      const pts = s.inProgressPolygon.points.slice();
      pts[pts.length - 1] = point;
      return {
        inProgressPolygon: { ...s.inProgressPolygon, points: pts },
      };
    }),

  cancelInProgress: () => set({ inProgressPolygon: null }),

  commitInProgress: (seriesUid, sliceIndex) =>
    set((s) => {
      const p = s.inProgressPolygon;
      if (!p || p.points.length < 3) {
        return { inProgressPolygon: null };
      }
      const closed = { ...p, closed: true };
      const seriesMap = { ...s.polygons };
      const sliceMap = { ...(seriesMap[seriesUid] ?? {}) };
      const list = sliceMap[sliceIndex] ?? [];
      sliceMap[sliceIndex] = [...list, closed];
      seriesMap[seriesUid] = sliceMap;
      return { polygons: seriesMap, inProgressPolygon: null };
    }),

  addPolygon: (seriesUid, sliceIndex, polygon) =>
    set((s) => {
      const seriesMap = { ...s.polygons };
      const sliceMap = { ...(seriesMap[seriesUid] ?? {}) };
      const list = sliceMap[sliceIndex] ?? [];
      sliceMap[sliceIndex] = [...list, polygon];
      seriesMap[seriesUid] = sliceMap;
      return { polygons: seriesMap };
    }),

  updatePolygon: (seriesUid, sliceIndex, polygonId, updater) =>
    set((s) => {
      const sliceMap = s.polygons[seriesUid]?.[sliceIndex];
      if (!sliceMap) return s;
      const idx = sliceMap.findIndex((p) => p.id === polygonId);
      if (idx < 0) return s;
      const newList = sliceMap.slice();
      newList[idx] = updater(newList[idx]);
      return {
        polygons: {
          ...s.polygons,
          [seriesUid]: { ...s.polygons[seriesUid], [sliceIndex]: newList },
        },
      };
    }),

  removePolygon: (seriesUid, sliceIndex, polygonId) =>
    set((s) => {
      const sliceMap = s.polygons[seriesUid]?.[sliceIndex];
      if (!sliceMap) return s;
      const filtered = sliceMap.filter((p) => p.id !== polygonId);
      return {
        polygons: {
          ...s.polygons,
          [seriesUid]: { ...s.polygons[seriesUid], [sliceIndex]: filtered },
        },
      };
    }),

  setMidline: (seriesUid, sliceIndex, midline) =>
    set((s) => ({
      midlines: {
        ...s.midlines,
        [seriesUid]: { ...(s.midlines[seriesUid] ?? {}), [sliceIndex]: midline },
      },
    })),

  removeMidline: (seriesUid, sliceIndex) =>
    set((s) => {
      const cur = s.midlines[seriesUid];
      if (!cur) return s;
      const next = { ...cur };
      delete next[sliceIndex];
      return { midlines: { ...s.midlines, [seriesUid]: next } };
    }),

  setLesionMetadata: (classId, md) =>
    set((s) => ({ lesionMetadata: { ...s.lesionMetadata, [classId]: md } })),

  setExamMetadata: (md) => set({ examMetadata: md }),

  setRegionBoundaries: (seriesUid, apexMidEnd, midBaseEnd) =>
    set((s) => ({
      regionBoundaries: {
        ...s.regionBoundaries,
        [seriesUid]: { apexMidEnd, midBaseEnd },
      },
    })),

  hydrate: (payload) =>
    set((s) => ({
      polygons: payload.polygons ?? s.polygons,
      midlines: payload.midlines ?? s.midlines,
      lesionMetadata: payload.lesionMetadata ?? s.lesionMetadata,
      examMetadata: payload.examMetadata ?? s.examMetadata,
      regionBoundaries: payload.regionBoundaries ?? s.regionBoundaries,
    })),

  resetForNewCase: () =>
    set({
      caseName: null,
      activeTool: 'pan-zoom',
      activeClassId: null,
      inProgressPolygon: null,
      polygons: {},
      midlines: {},
      lesionMetadata: {},
      examMetadata: null,
      regionBoundaries: {},
    }),
}));
