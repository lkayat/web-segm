// Annotation primitives. We store polygon contours as vector data (resilient
// to image resampling) and brush strokes as per-class slice masks (raw
// pixels). At export time both are rasterized + merged.

export interface Point2D {
  x: number;
  y: number;
}

export type PolygonKind = 'polygon' | 'rectangle' | 'ellipse';

export interface PolygonContour {
  id: string;
  classId: string;
  kind: PolygonKind;
  points: Point2D[];
  // True once the user has explicitly closed the contour. Open polygons
  // belong to the currently-drawing tool state.
  closed: boolean;
}

export interface BrushSlice {
  // Raw mask buffer, 1 byte per pixel, value 1 = inside, 0 = outside.
  // Stored row-major (y * columns + x). null when no brush strokes exist.
  data: Uint8Array;
  columns: number;
  rows: number;
}

export interface MidlinePolyline {
  // 2+ points on this slice. Slices without an explicit midline interpolate
  // from the nearest neighbors at export.
  points: Point2D[];
}

export type ToolId =
  | 'pan-zoom'
  | 'polygon'
  | 'rectangle'
  | 'ellipse'
  | 'brush'
  | 'eraser'
  | 'flood-fill'
  | 'threshold'
  | 'midline';
