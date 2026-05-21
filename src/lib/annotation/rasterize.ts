import type { Point2D, PolygonContour } from './types';

/**
 * Fills a polygon contour into a destination Uint8Array mask of size
 * (columns × rows) using a scanline algorithm. Writes 1 into any pixel whose
 * center lies inside the polygon. Modifies the destination in place.
 */
export function rasterizePolygon(
  poly: PolygonContour,
  columns: number,
  rows: number,
  dest: Uint8Array
): void {
  const pts = poly.points;
  if (pts.length < 3) return;
  // Find bounding box, clamp to image.
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(rows - 1, Math.ceil(maxY));

  for (let y = yStart; y <= yEnd; y++) {
    const yc = y + 0.5;
    // Collect x intersections of the horizontal line y = yc with polygon edges.
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      // Half-open rule to avoid double counting at vertex meets.
      const aAbove = a.y > yc;
      const bAbove = b.y > yc;
      if (aAbove === bAbove) continue;
      const t = (yc - a.y) / (b.y - a.y);
      const x = a.x + t * (b.x - a.x);
      xs.push(x);
    }
    xs.sort((u, v) => u - v);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = Math.max(0, Math.floor(xs[i]));
      const x1 = Math.min(columns - 1, Math.ceil(xs[i + 1]) - 1);
      if (x1 < x0) continue;
      const rowOff = y * columns;
      for (let x = x0; x <= x1; x++) {
        dest[rowOff + x] = 1;
      }
    }
  }
}

/**
 * Given a polygon point and an optional per-slice midline, decide which side
 * of the midline the polygon falls on. Used at export time to split paired
 * classes (PZ -> PZ_L / PZ_R) when the class is marked splitByMidline.
 *
 * Returns 'L' / 'R' / 'midline' if the centroid is close to the line.
 */
export function sideOfMidline(
  centroid: Point2D,
  midline: { points: Point2D[] } | null
): 'L' | 'R' | 'midline' {
  if (!midline || midline.points.length < 2) return 'midline';
  // Use the line from first to last point as the midline direction.
  const p0 = midline.points[0];
  const p1 = midline.points[midline.points.length - 1];
  const dx = p1.x - p0.x;
  const dy = p1.y - p0.y;
  // Signed cross product: positive = left, negative = right.
  const cross = dx * (centroid.y - p0.y) - dy * (centroid.x - p0.x);
  if (Math.abs(cross) < 1e-6) return 'midline';
  // Convention: positive cross = patient's right (since image x increases to
  // patient's left in standard radiology display). This is approximate; the
  // user can override via the lesion-metadata "side" dropdown.
  return cross > 0 ? 'R' : 'L';
}

export function polygonCentroid(points: Point2D[]): Point2D {
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}
