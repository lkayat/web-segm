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
import { regionForSlice } from '../components/viewer/RegionTagger';
import {
  readAllDrafts,
  writeDraft,
  hydrateFromDrafts,
  snapshotDrafts,
  mostRecentDraftTimestamp,
} from '../lib/annotation/draftIO';
import { buildExport, writeExport } from '../lib/annotation/exportPipeline';
import { runPreSegmentation } from '../lib/ai';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Snackbar,
} from '@mui/material';

// Cornerstone touches `window`; load the viewport on the client only.
const Viewport = dynamic(() => import('../components/viewer/Viewport'), { ssr: false });
const SeriesPicker = dynamic(() => import('../components/viewer/SeriesPicker'), { ssr: false });
const AnnotationToolbar = dynamic(() => import('../components/viewer/AnnotationToolbar'), { ssr: false });
const ClassPaletteSidebar = dynamic(() => import('../components/viewer/ClassPaletteSidebar'), { ssr: false });
const AIModelDialog = dynamic(() => import('../components/viewer/AIModelDialog'), { ssr: false });

const SIDEBAR_WIDTH = 280;

type LoadStage = 'init' | 'permission-needed' | 'parsing' | 'resume-prompt' | 'ready' | 'error';

const ViewerPage: React.FC = () => {
  const router = useRouter();
  const caseName = typeof router.query.case === 'string' ? router.query.case : null;

  const datasetHandle = useDatasetStore((s) => s.handle);
  const datasetConfig = useDatasetStore((s) => s.config);
  const updateConfigInStore = useDatasetStore((s) => s.updateConfig);
  const setDatasetInStore = useDatasetStore((s) => s.setDataset);
  const setAnnotationCase = useAnnotationStore((s) => s.setCase);
  const resetAnnotationsForNewCase = useAnnotationStore((s) => s.resetForNewCase);
  const regionBoundaries = useAnnotationStore((s) => s.regionBoundaries);

  const [stage, setStage] = useState<LoadStage>('init');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [series, setSeries] = useState<ParsedSeries[]>([]);
  const [paneCount, setPaneCount] = useState<1 | 2 | 3>(1);
  const [paneAssignments, setPaneAssignments] = useState<PaneAssignment[]>([]);
  const [paneIndices, setPaneIndices] = useState<number[]>([0, 0, 0]);
  const [activePane, setActivePane] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [caseHandle, setCaseHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<{ count: number; lastSavedAt: string | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [aiDialogOpen, setAiDialogOpen] = useState(false);
  const [aiRunning, setAiRunning] = useState(false);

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
        // Reset per-case state.
        protocolAppliedRef.current = false;
        setPaneAssignments([]);
        setPaneIndices([0, 0, 0]);
        setActivePane(0);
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
        const cHandle = await getCaseHandle(dsHandle, caseName);
        setCaseHandle(cHandle);
        const parsed = await parseCase(cHandle);
        setSeries(parsed);
        resetAnnotationsForNewCase();
        setAnnotationCase(caseName);

        // Phase 5: check for existing drafts and prompt to resume.
        const drafts = await readAllDrafts(cHandle);
        if (drafts.size > 0) {
          setPendingDrafts({ count: drafts.size, lastSavedAt: mostRecentDraftTimestamp(drafts) });
          // Stash drafts in a ref so the user's choice can hydrate them.
          pendingDraftsMapRef.current = drafts;
          setStage('resume-prompt');
          return;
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
  const pendingDraftsMapRef = useRef<Map<string, any> | null>(null);

  // Apply hanging protocol once we're confirmed ready (post resume-prompt).
  const applyDefaultProtocol = useCallback((parsed: ParsedSeries[], dsConfig: DatasetConfig) => {
    if (protocolAppliedRef.current) return;
    const protocol =
      findProtocolById(dsConfig.hangingProtocols, dsConfig.defaultProtocolId) ??
      dsConfig.hangingProtocols[0] ??
      null;
    if (protocol) {
      const assignments = applyHangingProtocol(protocol, parsed);
      setPaneAssignments(assignments);
      setPaneCount(Math.max(1, Math.min(3, assignments.length)) as 1 | 2 | 3);
      protocolAppliedRef.current = true;
    }
  }, []);

  // When we hit "ready" without a resume prompt (or after the user chose), apply the protocol.
  useEffect(() => {
    if (stage === 'ready' && datasetConfig && series.length > 0 && !protocolAppliedRef.current) {
      applyDefaultProtocol(series, datasetConfig);
    }
  }, [stage, datasetConfig, series, applyDefaultProtocol]);

  const handleResumeDecision = useCallback((resume: boolean) => {
    if (resume && pendingDraftsMapRef.current) {
      hydrateFromDrafts(pendingDraftsMapRef.current);
    }
    pendingDraftsMapRef.current = null;
    setPendingDrafts(null);
    setStage('ready');
  }, []);

  // Auto-save drafts: debounced reaction to relevant store changes.
  const polygonsState = useAnnotationStore((s) => s.polygons);
  const midlinesState = useAnnotationStore((s) => s.midlines);
  const lesionMetadataState = useAnnotationStore((s) => s.lesionMetadata);
  const examMetadataState = useAnnotationStore((s) => s.examMetadata);
  const regionBoundariesState = useAnnotationStore((s) => s.regionBoundaries);

  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (stage !== 'ready' || !caseHandle || !caseName) return;
    if (series.length === 0) return;
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    draftSaveTimerRef.current = setTimeout(async () => {
      try {
        const uids = series.map((s) => s.seriesInstanceUid);
        const drafts = snapshotDrafts(caseName, uids);
        // Only write drafts for series that have at least one polygon/midline.
        for (const d of drafts) {
          const hasPolys = Object.keys(d.polygons).length > 0;
          const hasMidlines = Object.keys(d.midlines).length > 0;
          const hasRegion = d.regionBoundaries && (d.regionBoundaries.apexMidEnd != null || d.regionBoundaries.midBaseEnd != null);
          if (hasPolys || hasMidlines || hasRegion) {
            await writeDraft(caseHandle, d);
          }
        }
      } catch (e) {
        console.warn('Auto-save failed', e);
      }
    }, 1500);
    return () => {
      if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    };
  }, [stage, caseHandle, caseName, series, polygonsState, midlinesState, lesionMetadataState, examMetadataState, regionBoundariesState]);

  const handleSaveFinal = useCallback(async () => {
    if (!caseHandle || !caseName || !datasetConfig) return;
    setSaving(true);
    try {
      let exported = 0;
      for (const s of series) {
        const polys = polygonsState[s.seriesInstanceUid];
        const midlines = midlinesState[s.seriesInstanceUid];
        const hasAnything = (polys && Object.keys(polys).length > 0) || (midlines && Object.keys(midlines).length > 0);
        if (!hasAnything) continue;
        const result = buildExport(caseName, {
          series: s,
          classes: datasetConfig.classes,
          polygonsBySlice: polys ?? {},
          midlinesBySlice: midlines ?? {},
          lesionMetadata: lesionMetadataState,
          examMetadata: examMetadataState,
          regionBoundaries: regionBoundariesState[s.seriesInstanceUid] ?? null,
        });
        await writeExport(caseHandle, result);
        exported += result.masks.length;
      }
      setToast(exported > 0 ? `Saved ${exported} mask file(s) + manifest.` : 'Nothing to export yet.');
    } catch (e: any) {
      console.error(e);
      setToast(`Save failed: ${e?.message ?? e}`);
    } finally {
      setSaving(false);
    }
  }, [caseHandle, caseName, datasetConfig, series, polygonsState, midlinesState, lesionMetadataState, examMetadataState, regionBoundariesState]);

  const handleRunAI = useCallback(async (modelId: string) => {
    setAiDialogOpen(false);
    const activeSeries = paneAssignments[activePane]?.series;
    if (!activeSeries || !caseHandle) return;
    setAiRunning(true);
    try {
      const maskBytes = await runPreSegmentation(activeSeries, modelId);
      // Drop the raw mask into the case folder so the user can inspect it.
      // Real integration (decoding the NIfTI and feeding it into the active
      // class) will follow once the model returns real segmentations.
      const fileName = `${activeSeries.seriesDescription.replace(/\s+/g, '_')}_${modelId}.nii.gz`;
      const fh = await caseHandle.getFileHandle(fileName, { create: true });
      const w = await fh.createWritable();
      await w.write(new Blob([maskBytes as BlobPart]));
      await w.close();
      setToast(`AI mask saved: ${fileName}`);
    } catch (e: any) {
      console.error(e);
      setToast(`AI failed: ${e?.message ?? e}`);
    } finally {
      setAiRunning(false);
    }
  }, [paneAssignments, activePane, caseHandle]);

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

  if (stage === 'resume-prompt') {
    return (
      <ResumeDialog
        open
        count={pendingDrafts?.count ?? 0}
        lastSavedAt={pendingDrafts?.lastSavedAt ?? null}
        onChoose={handleResumeDecision}
      />
    );
  }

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
        <Tooltip title="Run AI pre-segmentation on the active pane's series">
          <span>
            <Button
              size="small"
              variant="outlined"
              onClick={() => setAiDialogOpen(true)}
              disabled={aiRunning || !paneAssignments[activePane]?.series}
            >
              {aiRunning ? 'AI…' : 'AI Pre-seg'}
            </Button>
          </span>
        </Tooltip>
        <Tooltip title="Export per-class NIfTI masks + manifest">
          <span>
            <Button
              size="small"
              variant="contained"
              startIcon={<SaveIcon />}
              onClick={handleSaveFinal}
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save'}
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
                  regionLabel={
                    s
                      ? (() => {
                          const b = regionBoundaries[s.seriesInstanceUid];
                          const r = regionForSlice(paneIndices[i] ?? 0, b?.apexMidEnd ?? null, b?.midBaseEnd ?? null);
                          return r === 'N/A' ? null : `slice ${(paneIndices[i] ?? 0) + 1} · ${r}`;
                        })()
                      : null
                  }
                  classes={datasetConfig?.classes}
                  onIndexChanged={(idx) => handlePaneIndexChanged(i, idx)}
                  onWLChanged={(w) => handlePaneWLChanged(i, w)}
                />
              </Box>
            );
          })}
        </Box>

        {/* Right sidebar — class palette + region tagger + lesion/exam metadata */}
        {datasetConfig && (
          <Box
            sx={{
              width: 320,
              flexShrink: 0,
              borderLeft: 1,
              borderColor: 'divider',
              backgroundColor: 'background.paper',
            }}
          >
            <ClassPaletteSidebar
              classes={datasetConfig.classes}
              seriesInstanceUid={paneAssignments[activePane]?.series?.seriesInstanceUid ?? null}
              sliceCount={paneAssignments[activePane]?.series?.instances.length ?? 0}
              currentSliceIndex={paneIndices[activePane] ?? 0}
            />
          </Box>
        )}
      </Box>

      <Snackbar
        open={!!toast}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        message={toast ?? ''}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />

      <AIModelDialog
        open={aiDialogOpen}
        onClose={() => setAiDialogOpen(false)}
        onRun={handleRunAI}
      />
    </Box>
  );
};

const ResumeDialog: React.FC<{
  open: boolean;
  count: number;
  lastSavedAt: string | null;
  onChoose: (resume: boolean) => void;
}> = ({ open, count, lastSavedAt, onChoose }) => (
  <Dialog open={open}>
    <DialogTitle>Resume previous work?</DialogTitle>
    <DialogContent>
      <DialogContentText>
        Found {count} draft{count === 1 ? '' : 's'} for this case
        {lastSavedAt ? ` (last edited ${new Date(lastSavedAt).toLocaleString()})` : ''}. Resume where
        you left off, or start fresh?
      </DialogContentText>
    </DialogContent>
    <DialogActions>
      <Button onClick={() => onChoose(false)} color="warning">Discard &amp; start fresh</Button>
      <Button onClick={() => onChoose(true)} variant="contained">Resume</Button>
    </DialogActions>
  </Dialog>
);

const FullScreenCenter: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{children}</Box>
);

export default ViewerPage;
