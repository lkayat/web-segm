import * as React from 'react';
import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import {
  Box,
  Typography,
  Button,
  Container,
  Stack,
  Alert,
  Chip,
  IconButton,
  Tooltip,
  CircularProgress,
  Card,
  CardActionArea,
  CardContent,
} from '@mui/material';
import FolderOpenIcon from '@mui/icons-material/FolderOpen';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import RefreshIcon from '@mui/icons-material/Refresh';
import ImageIcon from '@mui/icons-material/Image';
import EditNoteIcon from '@mui/icons-material/EditNote';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import {
  isFileSystemAccessSupported,
  pickDatasetFolder,
  storeDatasetHandle,
  loadStoredDatasetHandle,
  clearStoredDatasetHandle,
  verifyPermission,
  listCases,
  readDatasetConfig,
} from '../lib/datasetFs';
import { useDatasetStore } from '../lib/datasetStore';
import type { CaseSummary } from '../types';

type Stage = 'init' | 'no-folder' | 'permission-needed' | 'loading' | 'ready' | 'error';

const Home = () => {
  const router = useRouter();
  const { handle, datasetName, cases, setDataset, refreshCases } = useDatasetStore();
  const [stage, setStage] = useState<Stage>('init');
  const [error, setError] = useState<string | null>(null);
  const [pendingHandle, setPendingHandle] = useState<FileSystemDirectoryHandle | null>(null);

  const loadDatasetIntoStore = useCallback(async (h: FileSystemDirectoryHandle) => {
    setStage('loading');
    try {
      const [config, scanned] = await Promise.all([readDatasetConfig(h), listCases(h)]);
      setDataset(h, config, scanned);
      setStage('ready');
    } catch (e: any) {
      console.error(e);
      setError(e?.message ?? 'Failed to scan dataset folder.');
      setStage('error');
    }
  }, [setDataset]);

  // On mount: support detection + try to restore the persisted handle.
  useEffect(() => {
    if (!isFileSystemAccessSupported()) {
      setError('This browser does not support the File System Access API. Use Chrome, Edge, or the packaged desktop app.');
      setStage('error');
      return;
    }
    if (handle) {
      // Already in store from this session — just re-scan in case the folder changed.
      loadDatasetIntoStore(handle);
      return;
    }
    (async () => {
      const stored = await loadStoredDatasetHandle();
      if (!stored) {
        setStage('no-folder');
        return;
      }
      const granted = (await stored.queryPermission({ mode: 'readwrite' })) === 'granted';
      if (granted) {
        loadDatasetIntoStore(stored);
      } else {
        // Permission needs an explicit user gesture — show a prompt button.
        setPendingHandle(stored);
        setStage('permission-needed');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePick = async () => {
    setError(null);
    try {
      const picked = await pickDatasetFolder();
      await storeDatasetHandle(picked);
      await loadDatasetIntoStore(picked);
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        // User cancelled the picker — return to no-folder state quietly.
        if (!handle) setStage('no-folder');
        return;
      }
      setError(e?.message ?? 'Failed to open folder.');
      setStage('error');
    }
  };

  const handleGrantPermission = async () => {
    if (!pendingHandle) return;
    setError(null);
    const ok = await verifyPermission(pendingHandle, true);
    if (ok) {
      await loadDatasetIntoStore(pendingHandle);
      setPendingHandle(null);
    } else {
      // User denied — fall back to picker.
      await clearStoredDatasetHandle();
      setPendingHandle(null);
      setStage('no-folder');
    }
  };

  const handleSwitchFolder = async () => {
    await clearStoredDatasetHandle();
    setStage('no-folder');
  };

  const handleRescan = async () => {
    if (!handle) return;
    setStage('loading');
    try {
      const scanned = await listCases(handle);
      refreshCases(scanned);
      setStage('ready');
    } catch (e: any) {
      setError(e?.message ?? 'Rescan failed.');
      setStage('error');
    }
  };

  const handleOpenCase = (caseSummary: CaseSummary) => {
    router.push({ pathname: '/viewer', query: { case: caseSummary.folderName } });
  };

  // Render
  if (stage === 'init') {
    return <FullScreenCenter><CircularProgress /></FullScreenCenter>;
  }

  if (stage === 'error') {
    return (
      <FullScreenCenter>
        <Container maxWidth="sm">
          <Alert severity="error" sx={{ mb: 3 }}>{error ?? 'Something went wrong.'}</Alert>
          <Button variant="outlined" onClick={() => { setError(null); setStage('no-folder'); }}>
            Try again
          </Button>
        </Container>
      </FullScreenCenter>
    );
  }

  if (stage === 'permission-needed' && pendingHandle) {
    return (
      <FullScreenCenter>
        <Container maxWidth="sm">
          <Stack spacing={3} alignItems="center" sx={{ textAlign: 'center' }}>
            <Typography variant="h1">Reopen dataset</Typography>
            <Typography color="text.secondary">
              Granted access to <strong>{pendingHandle.name}</strong> last session. The browser
              needs you to confirm again.
            </Typography>
            <Button variant="contained" size="large" onClick={handleGrantPermission}>
              Continue with {pendingHandle.name}
            </Button>
            <Button variant="text" onClick={handlePick}>Pick a different folder</Button>
          </Stack>
        </Container>
      </FullScreenCenter>
    );
  }

  if (stage === 'no-folder') {
    return (
      <FullScreenCenter>
        <Container maxWidth="sm">
          <Stack spacing={3} alignItems="center" sx={{ textAlign: 'center' }}>
            <Typography variant="h1">web-segm</Typography>
            <Typography color="text.secondary">
              Prostate MRI annotation &amp; segmentation. Point the app at the folder that holds
              your exams to begin.
            </Typography>
            <Button
              variant="contained"
              size="large"
              startIcon={<FolderOpenIcon />}
              onClick={handlePick}
            >
              Open Dataset Folder
            </Button>
          </Stack>
        </Container>
      </FullScreenCenter>
    );
  }

  // stage === 'loading' or 'ready'
  const loading = stage === 'loading';
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Box
        sx={{
          px: 4,
          py: 2,
          borderBottom: 1,
          borderColor: 'divider',
          display: 'flex',
          alignItems: 'center',
          gap: 2,
        }}
      >
        <Box sx={{ flex: 1 }}>
          <Typography variant="overline" color="text.secondary">Dataset</Typography>
          <Typography variant="h3" sx={{ lineHeight: 1.1 }}>{datasetName}</Typography>
        </Box>
        <Tooltip title="Rescan folder">
          <span>
            <IconButton onClick={handleRescan} disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Button startIcon={<SwapHorizIcon />} onClick={handleSwitchFolder}>
          Switch folder
        </Button>
      </Box>

      <Box sx={{ flex: 1, px: 4, py: 3 }}>
        {loading ? (
          <FullScreenCenter><CircularProgress /></FullScreenCenter>
        ) : cases.length === 0 ? (
          <Container maxWidth="sm" sx={{ mt: 8, textAlign: 'center' }}>
            <Typography variant="h3" gutterBottom>No exams found</Typography>
            <Typography color="text.secondary">
              Each exam should be its own subfolder containing DICOM files.
            </Typography>
          </Container>
        ) : (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: 2,
            }}
          >
            {cases.map((c) => (
              <CaseCard key={c.folderName} caseSummary={c} onOpen={handleOpenCase} />
            ))}
          </Box>
        )}
      </Box>
    </Box>
  );
};

const FullScreenCenter: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    {children}
  </Box>
);

const CaseCard: React.FC<{ caseSummary: CaseSummary; onOpen: (c: CaseSummary) => void }> = ({
  caseSummary,
  onOpen,
}) => {
  return (
    <Card variant="outlined">
      <CardActionArea onClick={() => onOpen(caseSummary)}>
        <CardContent>
          <Typography variant="h3" sx={{ fontSize: '1.1rem', mb: 1 }}>{caseSummary.folderName}</Typography>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>
            <ImageIcon fontSize="small" color="action" />
            <Typography variant="body2" color="text.secondary">
              {caseSummary.dicomFileCount} DICOM files
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            {caseSummary.hasFinalExport && (
              <Chip
                icon={<CheckCircleIcon />}
                label="Exported"
                size="small"
                color="success"
                variant="outlined"
              />
            )}
            {caseSummary.hasDraft && (
              <Chip
                icon={<EditNoteIcon />}
                label="Draft"
                size="small"
                color="warning"
                variant="outlined"
              />
            )}
            {!caseSummary.hasFinalExport && !caseSummary.hasDraft && (
              <Chip label="New" size="small" variant="outlined" />
            )}
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  );
};

export default Home;
