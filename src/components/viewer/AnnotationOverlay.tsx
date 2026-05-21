import * as React from 'react';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useAnnotationStore } from '../../lib/annotation/store';
import type { Point2D, PolygonContour } from '../../lib/annotation/types';
import type { ClassDefinition } from '../../types';

interface AnnotationOverlayProps {
  /** Series this overlay applies to. */
  seriesInstanceUid: string | null;
  /** Current slice index. */
  sliceIndex: number;
  /** Total slices (used for clamping; the overlay re-renders on slice change). */
  sliceCount: number;
  /** Class palette (used for stroke colors and label text). */
  classes: ClassDefinition[];
  /** Get the live Cornerstone viewport instance (null until ready). */
  getViewport: () => any | null;
  /** Element ref the viewport is attached to (overlay matches its bounds). */
  hostElementRef: React.RefObject<HTMLDivElement>;
}

interface ScreenPoint {
  x: number;
  y: number;
}

function classById(classes: ClassDefinition[], id: string): ClassDefinition | undefined {
  return classes.find((c) => c.id === id);
}

function imageToScreen(viewport: any, imagePoint: Point2D): ScreenPoint | null {
  try {
    const out = viewport.worldToCanvas([imagePoint.x, imagePoint.y, 0]);
    if (!out) return null;
    return { x: out[0], y: out[1] };
  } catch {
    return null;
  }
}

function screenToImage(viewport: any, screenPoint: ScreenPoint): Point2D | null {
  try {
    const out = viewport.canvasToWorld([screenPoint.x, screenPoint.y]);
    if (!out) return null;
    return { x: out[0], y: out[1] };
  } catch {
    return null;
  }
}

function centroid(points: Point2D[]): Point2D | null {
  if (!points.length) return null;
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

const AnnotationOverlay: React.FC<AnnotationOverlayProps> = ({
  seriesInstanceUid,
  sliceIndex,
  classes,
  getViewport,
  hostElementRef,
}) => {
  const activeTool = useAnnotationStore((s) => s.activeTool);
  const activeClassId = useAnnotationStore((s) => s.activeClassId);
  const showLabels = useAnnotationStore((s) => s.showLabels);
  const inProgressPolygon = useAnnotationStore((s) => s.inProgressPolygon);
  const polygonsForSlice = useAnnotationStore((s) =>
    seriesInstanceUid ? s.polygons[seriesInstanceUid]?.[sliceIndex] ?? [] : []
  );
  const beginPolygon = useAnnotationStore((s) => s.beginPolygon);
  const appendVertex = useAnnotationStore((s) => s.appendVertex);
  const commitInProgress = useAnnotationStore((s) => s.commitInProgress);
  const cancelInProgress = useAnnotationStore((s) => s.cancelInProgress);
  const removePolygon = useAnnotationStore((s) => s.removePolygon);

  // Cursor position in image coords. Drives the rubber-band edge from the
  // last committed vertex to the cursor while a polygon is being drawn.
  const [cursorImage, setCursorImage] = useState<Point2D | null>(null);

  // We force re-render on every Cornerstone IMAGE_RENDERED event (pan, zoom,
  // scroll). This is the cheapest way to keep the SVG aligned with the canvas.
  const [, setRenderTick] = useState(0);
  const tickRef = useRef(0);
  const triggerRerender = useCallback(() => {
    tickRef.current += 1;
    setRenderTick(tickRef.current);
  }, []);

  useEffect(() => {
    const el = hostElementRef.current;
    if (!el) return;
    const handler = () => triggerRerender();
    el.addEventListener('CORNERSTONE_IMAGE_RENDERED', handler);
    el.addEventListener('CORNERSTONE_CAMERA_MODIFIED', handler);
    el.addEventListener('CORNERSTONE_STACK_NEW_IMAGE', handler);
    // Also kick a render shortly after mount in case the viewport is ready
    // but hasn't fired an event yet.
    const t = setTimeout(triggerRerender, 50);
    return () => {
      el.removeEventListener('CORNERSTONE_IMAGE_RENDERED', handler);
      el.removeEventListener('CORNERSTONE_CAMERA_MODIFIED', handler);
      el.removeEventListener('CORNERSTONE_STACK_NEW_IMAGE', handler);
      clearTimeout(t);
    };
  }, [hostElementRef, triggerRerender]);

  // Keyboard: Enter/Escape commit/cancel an in-progress polygon.
  useEffect(() => {
    if (activeTool !== 'polygon') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && inProgressPolygon && seriesInstanceUid) {
        e.preventDefault();
        commitInProgress(seriesInstanceUid, sliceIndex);
      } else if (e.key === 'Escape' && inProgressPolygon) {
        e.preventDefault();
        cancelInProgress();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTool, inProgressPolygon, seriesInstanceUid, sliceIndex, commitInProgress, cancelInProgress]);

  const isInteractive = activeTool === 'polygon';

  const handleSvgClick = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!isInteractive || !seriesInstanceUid || !activeClassId) return;
      const viewport = getViewport();
      if (!viewport) return;
      const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
      const screen: ScreenPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const img = screenToImage(viewport, screen);
      if (!img) return;

      if (e.detail >= 2) {
        // double-click → close
        commitInProgress(seriesInstanceUid, sliceIndex);
        return;
      }

      if (!inProgressPolygon) {
        beginPolygon(seriesInstanceUid, sliceIndex, activeClassId, 'polygon', img);
      } else {
        appendVertex(img);
      }
    },
    [
      isInteractive,
      seriesInstanceUid,
      activeClassId,
      getViewport,
      inProgressPolygon,
      beginPolygon,
      appendVertex,
      commitInProgress,
      sliceIndex,
    ]
  );

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if (!isInteractive || !inProgressPolygon) return;
      const viewport = getViewport();
      if (!viewport) return;
      const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
      const screen: ScreenPoint = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const img = screenToImage(viewport, screen);
      if (img) setCursorImage(img);
    },
    [isInteractive, inProgressPolygon, getViewport]
  );

  // Reset rubber-band when the polygon ends.
  useEffect(() => {
    if (!inProgressPolygon) setCursorImage(null);
  }, [inProgressPolygon]);

  const handleContextMenu = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      // While drawing, right-click commits like double-click. Off-tool, allow
      // the browser default (or fall through to Cornerstone WL).
      if (isInteractive && inProgressPolygon && seriesInstanceUid) {
        e.preventDefault();
        commitInProgress(seriesInstanceUid, sliceIndex);
      }
    },
    [isInteractive, inProgressPolygon, seriesInstanceUid, sliceIndex, commitInProgress]
  );

  // Synthesize the in-progress polygon with a "ghost" trailing vertex so
  // we render a closing rubber-band edge from the last committed vertex to
  // the cursor (which appendVertex/moveLastVertex emulate).
  const renderInProgress = (): React.ReactNode => {
    if (!inProgressPolygon) return null;
    const viewport = getViewport();
    if (!viewport) return null;
    const cls = classById(classes, inProgressPolygon.classId);
    const color = cls?.color ?? '#ffcc00';
    const screenPts = inProgressPolygon.points
      .map((p) => imageToScreen(viewport, p))
      .filter((p): p is ScreenPoint => !!p);
    if (screenPts.length < 1) return null;
    const rubber = cursorImage ? imageToScreen(viewport, cursorImage) : null;
    const allPts = rubber ? [...screenPts, rubber] : screenPts;
    const d = `M ${allPts.map((p) => `${p.x} ${p.y}`).join(' L ')}`;
    return (
      <g key="in-progress" pointerEvents="none">
        <path d={d} stroke={color} strokeWidth={2} fill="none" strokeDasharray="6 4" />
        {screenPts.map((p, idx) => (
          <circle key={idx} cx={p.x} cy={p.y} r={3.5} fill={color} stroke="#000" strokeWidth={0.5} />
        ))}
      </g>
    );
  };

  const renderCommittedPolygons = (): React.ReactNode => {
    const viewport = getViewport();
    if (!viewport) return null;
    return polygonsForSlice.map((poly: PolygonContour) => {
      const cls = classById(classes, poly.classId);
      const color = cls?.color ?? '#ffffff';
      const screenPts = poly.points
        .map((p) => imageToScreen(viewport, p))
        .filter((p): p is ScreenPoint => !!p);
      if (screenPts.length < 2) return null;
      const d = `M ${screenPts.map((p) => `${p.x} ${p.y}`).join(' L ')} Z`;
      const label = cls?.name ?? poly.classId;
      const c = centroid(poly.points);
      const labelScreen = c ? imageToScreen(viewport, c) : null;
      return (
        <g key={poly.id}>
          <path
            d={d}
            stroke={color}
            strokeWidth={1.5}
            fill="none"
            onContextMenu={(e) => {
              if (e.shiftKey && seriesInstanceUid) {
                e.preventDefault();
                removePolygon(seriesInstanceUid, sliceIndex, poly.id);
              }
            }}
          />
          {showLabels && labelScreen && (
            <text
              x={labelScreen.x}
              y={labelScreen.y}
              fill={color}
              fontFamily="monospace"
              fontSize={12}
              textAnchor="middle"
              dominantBaseline="middle"
              style={{ paintOrder: 'stroke', stroke: '#000', strokeWidth: 3, strokeLinejoin: 'round' }}
            >
              {label}
            </text>
          )}
        </g>
      );
    });
  };

  return (
    <svg
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: isInteractive ? 'auto' : 'none',
        cursor: isInteractive ? 'crosshair' : 'default',
      }}
      onClick={handleSvgClick}
      onMouseMove={handleSvgMouseMove}
      onContextMenu={handleContextMenu}
    >
      {renderCommittedPolygons()}
      {renderInProgress()}
    </svg>
  );
};

export default AnnotationOverlay;
