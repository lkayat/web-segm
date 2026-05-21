import * as React from 'react';
import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/router';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
  ButtonGroup,
  Button,
  CircularProgress,
  Alert,
  Container,
  Drawer,
  Stack,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import MenuIcon from '@mui/icons-material/Menu';
import SaveIcon from '@mui/icons-material/Save';
import { useDatasetStore } from '../lib/datasetStore';
import {
  loadStoredDatasetHandle,
  verifyPermission,
  getCaseHandle,
  readDatasetConfig,
  writeDatasetConfig,
} from '../lib/datasetFs';
import { parseCase, type ParsedSeries } from '../lib/dicomCase';
import {
  applyHangingProtocol,
  findProtocolById,
  inferSequenceType,
  type PaneAssignment,
} from '../lib/hangingProtocol';
import { resolveInitialWL } from '../lib/wlPresets';
import type { DatasetConfig, WLPreset } from '../lib/defaultConfig';
import { useAnnotationStore } from '../lib/annotation/store';

// Cornerstone touches `window`; load the viewport on the client only.
const Viewport = dynamic(() => import('../components/viewer/Viewport'), { ssr: false });
const SeriesPicker = dynamic(() => import('../components/viewer/SeriesPicker'), { ssr: false });
const AnnotationToolbar = dynamic(() => import('../components/viewer/AnnotationToolbar'), { ssr: false });

const SIDEBAR_WIDTH = 280;

type LoadStage = 'init' | 'permission-needed' | 'parsing' | 'ready' | 'error';

const ViewerPage: React.FC = () => {
  const router = useRouter();
  const caseName = typeof router.query.case === 'string' ? router.query.case : null;

  const datasetHandle = useDatasetStore((s) => s.handle);
  const datasetConfig = useDatasetStore((s) => s.config);
  const updateConfigInStore = useDatasetStore((s) => s.updateConfig);
  const setDatasetInStore = useDatasetStore((s) => s.setDataset);
  const setAnnotationCase = useAnnotationStore((s) => s.setCase);
  const resetAnnotationsForNewCase = useAnnotationStore((s) => s.resetForNewCase);

  const [stage, setStage] = useState<LoadStage>('init');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [series, setSeries] = useState<ParsedSeries[]>([]);
  const [paneCount, setPaneCount] = useState<1 | 2 | 3>(1);
  const [paneAssignments, setPaneAssignments] = useState<PaneAssignment[]>([]);
  const [paneIndices, setPaneIndices] = useState<number[]>([0, 0, 0]);
  const [activePane, setActivePane] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Track whether we've ever applied the default hanging protocol so we
  // don't re-apply on every config change.
  const protocolAppliedRef = useRef(false);

  // Load + parse the case.
  useEffect(() => {
    if (!router.isReady) return;
    if (!caseName) {
      setErrorMsg('No case specified in the URL.');
      setStage('error');
      return;
    }
    (async () => {
      try {
        setStage('init');
        setErrorMsg(null);
        let dsHandle = datasetHandle;
        let dsConfig = datasetConfig;

        if (!dsHandle) {
          // Hard refresh — restore from IndexedDB.
          const stored = await loadStoredDatasetHandle();
          if (!stored) {
            router.replace('/');
            return;
          }
          const granted = (await stored.queryPermission({ mode: 'readwrite' })) === 'granted';
          if (!granted) {
            // Need a user gesture to re-grant; bounce back to landing.
            setStage('permission-needed');
            return;
          }
          dsHandle = stored;
          dsConfig = await readDatasetConfig(stored);
          setDatasetInStore(stored, dsConfig, []);
        }
        if (!dsConfig) {
          dsConfig = await readDatasetConfig(dsHandle);
          updateConfigInStore(dsConfig);
        }

        setStage('parsing');
        const caseHandle = await getCaseHandle(dsHandle, caseName);
        const parsed = await parseCase(caseHandle);
        setSeries(parsed);
        // Phase 5 will hydrate from any existing draft. For now we reset
        // annotation state per case so navigating between cases doesn't leak
        // the previous case's polygons.
        resetAnnotationsForNewCase();
        setAnnotationCase(caseName);

        // Apply default hanging protocol (the first one whose match count is > 0).
        const protocol =
          findProtocolById(dsConfig.hangingProtocols, dsConfig.defaultProtocolId) ??
          dsConfig.hangingProtocols[0] ??
          null;
        if (protocol && !protocolAppliedRef.current) {
          const assignments = applyHangingProtocol(protocol, parsed);
          setPaneAssignments(assignments);
          setPaneCount(Math.max(1, Math.min(3, assignments.length)) as 1 | 2 | 3);
          protocolAppliedRef.current = true;
        }
        setStage('ready');
      } catch (e: any) {
        console.error(e);
        setErrorMsg(e?.message ?? 'Failed to open case.');
        setStage('error');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, caseName]);

  // Switch pane count: reuse existing assignments or apply matching protocol.
  const handleLayoutChange = useCallback((newCount: 1 | 2 | 3) => {
    setPaneCount(newCount);
    if (!datasetConfig) return;
    const protocolId = newCount === 1 ? '1pane' : newCount === 2 ? '2pane' : '3pane';
    const protocol = findProtocolById(datasetConfig.hangingProtocols, protocolId);
    if (!protocol) return;
    const assigned = applyHangingProtocol(protocol, series);
    setPaneAssignments(assigned);
    setPaneIndices([0, 0, 0]);
    setActivePane((prev) => Math.min(prev, newCount - 1));
  }, [datasetConfig, series]);

  // Assigning a series to a pane manually overrides protocol selection.
  const handleAssignSeriesToPane = useCallback((paneIndex: number, s: ParsedSeries) => {
    setPaneAssignments((prev) => {
      const next = [...prev];
      while (next.length <= paneIndex) next.push({ pos: next.length, series: null });
      next[paneIndex] = { ...next[paneIndex], pos: paneIndex, series: s };
      return next;
    });
    setPaneIndices((prev) => {
      const next = [...prev];
      next[paneIndex] = 0;
      return next;
    });
  }, []);

  // Synchronized proportional scroll.
  const handlePaneIndexChanged = useCallback((paneIndex: number, idx: number) => {
    setPaneIndices((prev) => {
      const seriesForPane = paneAssignments[paneIndex]?.series;
      if (!seriesForPane) return prev;
      const total = seriesForPane.instances.length;
      if (total <= 1) return prev;
      const fraction = idx / (total - 1);
      const next = prev.slice();
      next[paneIndex] = idx;
      for (let j = 0; j < paneAssignments.length; j++) {
        if (j === paneIndex) continue;
        const sj = paneAssignments[j]?.series;
        if (!sj || sj.instances.length <= 1) continue;
        const target = Math.round(fraction * (sj.instances.length - 1));
        if (target !== next[j]) next[j] = target;
      }
      return next;
    });
  }, [paneAssignments]);

  // Persist W/L to dataset config when the user adjusts a viewport.
  const handlePaneWLChanged = useCallback(
    (paneIndex: number, wl: WLPreset) => {
      // Debounce: only persist after a brief idle.
      const s = paneAssignments[paneIndex]?.series;
      if (!s || !datasetHandle || !datasetConfig) return;
      const seqType = inferSequenceType(s);
      if (seqType === 'OTHER') return;
      const existing = datasetConfig.wlPresets[seqType];
      // Avoid saving micro-jitter on every render-rounded value.
      if (existing && Math.abs(existing.center - wl.center) < 1 && Math.abs(existing.width - wl.width) < 1) {
        return;
      }
      pendingWLRef.current[seqType] = wl;
      if (wlTimerRef.current) clearTimeout(wlTimerRef.current);
      wlTimerRef.current = setTimeout(async () => {
        if (!datasetHandle || !datasetConfig) return;
        const merged: DatasetConfig = {
          ...datasetConfig,
          wlPresets: { ...datasetConfig.wlPresets, ...pendingWLRef.current },
        };
        pendingWLRef.current = {};
        wlTimerRef.current = null;
        updateConfigInStore(merged);
        try {
          await writeDatasetConfig(datasetHandle, merged);
        } catch (e) {
          console.warn('Failed to persist W/L preset', e);
        }
      }, 800);
    },
    [paneAssignments, datasetHandle, datasetConfig, updateConfigInStore]
  );
  const pendingWLRef = useRef<Record<string, WLPreset>>({});
  const wlTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Bootstrap the cornerstone tool group once the page is ready.
  useEffect(() => {
    if (stage !== 'ready') return;
    let cancelled = false;
    (async () => {
      const { ensureViewerToolGroup } = await import('../lib/cornerstone/toolGroup');
      await ensureViewerToolGroup();
      if (cancelled) return;
    })();
    return () => { cancelled = true; };
  }, [stage]);

  const paneSeriesIds = useMemo(
    () =>
      Array.from({ length: paneCount }, (_, i) => paneAssignments[i]?.series?.seriesInstanceUid ?? null),
    [paneCount, paneAssignments]
  );

  if (stage === 'init' || stage === 'parsing') {
    return (
      <FullScreenCenter>
        <Stack alignItems="center" spacing={2}>
          <CircularProgress />
          <Typography color="text.secondary">{stage === 'parsing' ? 'Parsing DICOM files…' : 'Loading…'}</Typography>
        </Stack>
      </FullScreenCenter>
    );
  }
  if (stage === 'permission-needed') {
    return (
      <FullScreenCenter>
        <Container maxWidth="sm">
          <Alert severity="warning" sx={{ mb: 2 }}>
            The browser needs you to re-grant access to your dataset folder. Return to the landing page.
          </Alert>
          <Button variant="contained" onClick={() => router.replace('/')}>Back to landing</Button>
        </Container>
      </FullScreenCenter>
    );
  }
  if (stage === 'error') {
    return (
      <FullScreenCenter>
        <Container maxWidth="sm">
          <Alert severity="error" sx={{ mb: 2 }}>{errorMsg ?? 'Something went wrong.'}</Alert>
          <Button variant="contained" onClick={() => router.replace('/')}>Back to landing</Button>
        </Container>
      </FullScreenCenter>
    );
  }

  return (
    <Box sx={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Top bar */}
      <Box
        sx={{
          px: 2,
          py: 1,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          gap: 1,
        }}
      >
        <IconButton onClick={() => setSidebarOpen((v) => !v)} size="small">
          <MenuIcon />
        </IconButton>
        <Tooltip title="Back to dataset">
          <IconButton onClick={() => router.push('/')} size="small">
            <ArrowBackIcon />
          </IconButton>
        </Tooltip>
        <Box sx={{ flex: 1 }}>
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1 }}>case</Typography>
          <Typography variant="body1" sx={{ lineHeight: 1.1 }}>{caseName}</Typography>
        </Box>
        <ButtonGroup size="small" variant="outlined">
          <Button
            variant={paneCount === 1 ? 'contained' : 'outlined'}
            onClick={() => handleLayoutChange(1)}
          >1‑pane</Button>
          <Button
            variant={paneCount === 2 ? 'contained' : 'outlined'}
            onClick={() => handleLayoutChange(2)}
          >2‑pane</Button>
          <Button
            variant={paneCount === 3 ? 'contained' : 'outlined'}
            onClick={() => handleLayoutChange(3)}
          >3‑pane</Button>
        </ButtonGroup>
        <Tooltip title="Save (Phase 5)">
          <span>
            <Button size="small" variant="contained" startIcon={<SaveIcon />} disabled>
              Save
            </Button>
          </span>
        </Tooltip>
      </Box>

      {/* Annotation toolbar */}
      {datasetConfig && <AnnotationToolbar classes={datasetConfig.classes} />}

      <Box sx={{ flex: 1, display: 'flex', minHeight: 0 }}>
        {/* Series picker drawer */}
        <Drawer
          variant="persistent"
          open={sidebarOpen}
          sx={{
            width: sidebarOpen ? SIDEBAR_WIDTH : 0,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              position: 'relative',
              width: SIDEBAR_WIDTH,
              boxSizing: 'border-box',
              borderRight: 1,
              borderColor: 'divider',
            },
          }}
        >
          <SeriesPicker
            series={series}
            paneSeriesIds={paneSeriesIds}
            activePane={activePane}
            onAssignToPane={handleAssignSeriesToPane}
          />
        </Drawer>

        {/* Pane grid */}
        <Box
          sx={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: `repeat(${paneCount}, 1fr)`,
            gap: 0,
            backgroundColor: '#050505',
          }}
        >
          {Array.from({ length: paneCount }, (_, i) => {
            const assignment = paneAssignments[i];
            const s = assignment?.series ?? null;
            const wl = s && datasetConfig ? resolveInitialWL(s, datasetConfig) : null;
            return (
              <Box
                key={`pane-${i}`}
                onMouseDown={() => setActivePane(i)}
                sx={{
                  width: '100%',
                  height: '100%',
                  outline: activePane === i ? '2px solid #4ea0ff' : '1px solid transparent',
                  outlineOffset: '-2px',
                }}
              >
                <Viewport
                  id={`viewport-${i}`}
                  toolGroupId={'web-segm-viewer-tools'}
                  series={s}
                  initialWL={wl}
                  currentIndex={paneIndices[i] ?? 0}
                  label={s ? `${assignment?.label ?? s.seriesDescription}` : 'No series'}
                  classes={datasetConfig?.classes}
                  onIndexChanged={(idx) => handlePaneIndexChanged(i, idx)}
                  onWLChanged={(w) => handlePaneWLChanged(i, w)}
                />
              </Box>
            );
          })}
        </Box>
      </Box>
    </Box>
  );
};

const FullScreenCenter: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</Box>
);

export default ViewerPage;
