import * as React from 'react';
import { useEffect, useRef, useState, useCallback } from 'react';
import { Box, Typography, CircularProgress } from '@mui/material';
import { getCornerstone, fileHandleToImageId, revokeImageIds } from '../../lib/cornerstone/bootstrap';
import type { ParsedSeries } from '../../lib/dicomCase';
import type { WLPreset } from '../../lib/defaultConfig';
import type { ClassDefinition } from '../../types';
import AnnotationOverlay from './AnnotationOverlay';

export interface ViewportProps {
  id: string;
  toolGroupId: string;
  series: ParsedSeries | null;
  initialWL: WLPreset | null;
  currentIndex: number;
  onSliceCountKnown?: (count: number) => void;
  onIndexChanged?: (index: number) => void;
  onWLChanged?: (wl: WLPreset) => void;
  label?: string;
  regionLabel?: string | null;
  classes?: ClassDefinition[];
}

const Viewport: React.FC<ViewportProps> = ({
  id,
  toolGroupId,
  series,
  initialWL,
  currentIndex,
  onSliceCountKnown,
  onIndexChanged,
  onWLChanged,
  label,
  regionLabel,
  classes,
}) => {
  const elRef = useRef<HTMLDivElement | null>(null);
  const renderingEngineRef = useRef<any>(null);
  const viewportRef = useRef<any>(null);
  const imageIdsRef = useRef<string[]>([]);
  const lastReportedIndexRef = useRef<number>(-1);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentDisplayIndex, setCurrentDisplayIndex] = useState(0);

  const getViewport = useCallback(() => viewportRef.current, []);

  // Initialize the viewport once when the element + series exist.
  useEffect(() => {
    if (!elRef.current || !series) return;
    const el = elRef.current;
    let cancelled = false;
    let createdEngine: any = null;
    let createdImageIds: string[] = [];

    (async () => {
      try {
        setLoading(true);
        setErrorMsg(null);
        const { cs, csTools } = await getCornerstone();
        if (cancelled) return;

        // Build image IDs in slice order.
        const ids = await Promise.all(series.instances.map((inst) => fileHandleToImageId(inst.fileHandle)));
        if (cancelled) {
          revokeImageIds(ids);
          return;
        }
        createdImageIds = ids;
        imageIdsRef.current = ids;
        onSliceCountKnown?.(ids.length);

        // Create or reuse rendering engine for this viewport id.
        const engineId = `engine-${id}`;
        let engine = cs.getRenderingEngine(engineId);
        if (!engine) {
          engine = new cs.RenderingEngine(engineId);
          createdEngine = engine;
        }
        renderingEngineRef.current = engine;

        // Create a stack viewport.
        engine.enableElement({
          viewportId: id,
          type: cs.Enums.ViewportType.STACK,
          element: el as HTMLDivElement,
          defaultOptions: { background: [0, 0, 0] },
        });
        const viewport = engine.getViewport(id);
        viewportRef.current = viewport;

        // Add viewport to the tool group (created externally and shared).
        const toolGroup = csTools.ToolGroupManager.getToolGroup(toolGroupId);
        if (toolGroup) {
          toolGroup.addViewport(id, engineId);
        }

        const startIdx = Math.min(Math.max(0, currentIndex), ids.length - 1);
        await (viewport as any).setStack(ids, startIdx);

        if (initialWL) {
          (viewport as any).setProperties({
            voiRange: {
              lower: initialWL.center - initialWL.width / 2,
              upper: initialWL.center + initialWL.width / 2,
            },
          });
        }
        (viewport as any).render();
        setCurrentDisplayIndex(startIdx);
        lastReportedIndexRef.current = startIdx;

        // Subscribe to image-rendered events to surface slice index + voi changes.
        const elEl = el as any;
        const handleImageRendered = () => {
          try {
            const idx = (viewport as any).getCurrentImageIdIndex();
            if (idx !== lastReportedIndexRef.current) {
              lastReportedIndexRef.current = idx;
              setCurrentDisplayIndex(idx);
              onIndexChanged?.(idx);
            }
            const props = (viewport as any).getProperties?.();
            const voi = props?.voiRange;
            if (voi && onWLChanged) {
              onWLChanged({
                center: (voi.lower + voi.upper) / 2,
                width: voi.upper - voi.lower,
              });
            }
          } catch {
            /* viewport might be in teardown */
          }
        };
        elEl.addEventListener(cs.Enums.Events.IMAGE_RENDERED, handleImageRendered);
        elEl._handleImageRendered = handleImageRendered;

        setLoading(false);
      } catch (e: any) {
        console.error(`Viewport ${id} failed to initialize`, e);
        if (!cancelled) {
          setErrorMsg(e?.message ?? 'Failed to load series.');
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
      const engine = renderingEngineRef.current;
      try {
        const elEl = el as any;
        if (elEl?._handleImageRendered) {
          // Best-effort cleanup; if cs.Enums isn't loaded, just skip.
          elEl.removeEventListener('CORNERSTONE_IMAGE_RENDERED', elEl._handleImageRendered);
          delete elEl._handleImageRendered;
        }
        engine?.disableElement?.(id);
      } catch (e) {
        console.warn('Viewport cleanup failed', e);
      }
      if (createdImageIds.length) {
        revokeImageIds(createdImageIds);
      }
      if (createdEngine) {
        try { createdEngine.destroy?.(); } catch { /* noop */ }
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [series?.seriesInstanceUid, id, toolGroupId]);

  // React to external `currentIndex` changes (sync scroll from siblings).
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (imageIdsRef.current.length === 0) return;
    const clamped = Math.min(Math.max(0, currentIndex), imageIdsRef.current.length - 1);
    if (clamped === lastReportedIndexRef.current) return;
    try {
      (viewport as any).setImageIdIndex?.(clamped);
      (viewport as any).render?.();
    } catch (e) {
      console.warn('Failed to sync index', e);
    }
  }, [currentIndex]);

  return (
    <Box
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: '#000',
        overflow: 'hidden',
        outline: '1px solid #1d1d1d',
      }}
    >
      <div
        ref={elRef}
        style={{ width: '100%', height: '100%', userSelect: 'none' }}
        onContextMenu={(e) => e.preventDefault()}
      />
      {/* Top-left label */}
      <Box
        sx={{
          position: 'absolute',
          top: 8,
          left: 12,
          color: '#cfd8dc',
          fontFamily: 'monospace',
          fontSize: 12,
          pointerEvents: 'none',
          textShadow: '0 0 4px #000',
          display: 'flex',
          flexDirection: 'column',
          gap: 0.25,
        }}
      >
        <span>{label ?? series?.seriesDescription ?? '—'}</span>
        {regionLabel && <span style={{ color: '#9ccc65' }}>{regionLabel}</span>}
      </Box>
      {/* Bottom-right slice indicator */}
      {series && (
        <Box
          sx={{
            position: 'absolute',
            bottom: 8,
            right: 12,
            color: '#cfd8dc',
            fontFamily: 'monospace',
            fontSize: 12,
            pointerEvents: 'none',
            textShadow: '0 0 4px #000',
          }}
        >
          {currentDisplayIndex + 1} / {series.instances.length}
        </Box>
      )}
      {loading && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CircularProgress size={28} />
        </Box>
      )}
      {errorMsg && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 2 }}>
          <Typography color="error" variant="body2">{errorMsg}</Typography>
        </Box>
      )}
      {!series && !loading && !errorMsg && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Typography color="text.secondary" variant="body2">No series</Typography>
        </Box>
      )}
      {series && classes && (
        <AnnotationOverlay
          seriesInstanceUid={series.seriesInstanceUid}
          sliceIndex={currentDisplayIndex}
          sliceCount={series.instances.length}
          classes={classes}
          getViewport={getViewport}
          hostElementRef={elRef as React.RefObject<HTMLDivElement>}
        />
      )}
    </Box>
  );
};

export default Viewport;
