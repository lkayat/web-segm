import * as React from 'react';
import { Box, Typography, List, ListItemButton, ListItemText, IconButton, Stack, Divider, Button } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import AddIcon from '@mui/icons-material/Add';
import { useAnnotationStore } from '../../lib/annotation/store';
import { useDatasetStore } from '../../lib/datasetStore';
import { writeDatasetConfig } from '../../lib/datasetFs';
import type { ClassDefinition } from '../../types';
import type { DatasetConfig } from '../../lib/defaultConfig';
import ExamMetadataPanel from './ExamMetadataPanel';
import LesionMetadataPanel from './LesionMetadataPanel';
import RegionTagger from './RegionTagger';

const LESION_COLORS = ['#69f0ae', '#ffd54f', '#ff8a65', '#ba68c8', '#4dd0e1', '#f06292'];

function nextLesionDefinition(existing: ClassDefinition[]): ClassDefinition {
  const existingLesionNumbers = existing
    .filter((c) => c.isLesion)
    .map((c) => {
      const m = c.id.match(/^lesion(\d+)$/);
      return m ? parseInt(m[1], 10) : NaN;
    })
    .filter((n) => !Number.isNaN(n));
  const nextNumber = existingLesionNumbers.length ? Math.max(...existingLesionNumbers) + 1 : 1;
  const color = LESION_COLORS[(nextNumber - 1) % LESION_COLORS.length];
  return {
    id: `lesion${nextNumber}`,
    name: `Lesion${nextNumber}`,
    color,
    visible: true,
    splitByMidline: false,
    isLesion: true,
  };
}

interface ClassPaletteSidebarProps {
  classes: ClassDefinition[];
  seriesInstanceUid: string | null;
  sliceCount: number;
  currentSliceIndex: number;
}

const ClassPaletteSidebar: React.FC<ClassPaletteSidebarProps> = ({
  classes,
  seriesInstanceUid,
  sliceCount,
  currentSliceIndex,
}) => {
  const activeClassId = useAnnotationStore((s) => s.activeClassId);
  const setActiveClass = useAnnotationStore((s) => s.setActiveClass);
  const datasetHandle = useDatasetStore((s) => s.handle);
  const datasetConfig = useDatasetStore((s) => s.config);
  const updateConfigInStore = useDatasetStore((s) => s.updateConfig);

  const persistConfig = async (next: DatasetConfig) => {
    updateConfigInStore(next);
    if (datasetHandle) {
      try {
        await writeDatasetConfig(datasetHandle, next);
      } catch (e) {
        console.warn('Failed to persist dataset config', e);
      }
    }
  };

  const handleToggleVisibility = (id: string) => {
    if (!datasetConfig) return;
    const next = {
      ...datasetConfig,
      classes: datasetConfig.classes.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)),
    };
    persistConfig(next);
  };

  const handleAddLesion = () => {
    if (!datasetConfig) return;
    const newLesion = nextLesionDefinition(datasetConfig.classes);
    const next = { ...datasetConfig, classes: [...datasetConfig.classes, newLesion] };
    persistConfig(next);
    setActiveClass(newLesion.id);
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', overflowY: 'auto' }}>
      <Box sx={{ px: 2, py: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="overline" color="text.secondary" sx={{ flex: 1 }}>Class palette</Typography>
        <Button startIcon={<AddIcon />} size="small" variant="outlined" onClick={handleAddLesion}>Lesion</Button>
      </Box>
      <List dense sx={{ py: 0 }}>
        {classes.map((c, idx) => {
          const active = c.id === activeClassId;
          return (
            <ListItemButton
              key={c.id}
              selected={active}
              onClick={() => setActiveClass(c.id)}
              sx={{ py: 0.5, gap: 1 }}
            >
              <Box
                sx={{
                  width: 14,
                  height: 14,
                  borderRadius: '50%',
                  backgroundColor: c.color,
                  boxShadow: '0 0 0 1px rgba(255,255,255,0.2) inset',
                }}
              />
              <ListItemText
                primary={c.name}
                secondary={
                  <Stack direction="row" spacing={1}>
                    <Typography variant="caption" color="text.secondary">{idx < 9 ? `[${idx + 1}]` : ''}</Typography>
                    {c.splitByMidline && (<Typography variant="caption" color="text.secondary">L/R split</Typography>)}
                  </Stack>
                }
              />
              <IconButton
                size="small"
                onClick={(e) => { e.stopPropagation(); handleToggleVisibility(c.id); }}
              >
                {c.visible ? <VisibilityIcon fontSize="small" /> : <VisibilityOffIcon fontSize="small" />}
              </IconButton>
            </ListItemButton>
          );
        })}
      </List>

      <Divider sx={{ my: 1 }} />
      <RegionTagger seriesInstanceUid={seriesInstanceUid} sliceCount={sliceCount} currentSliceIndex={currentSliceIndex} />

      <Divider sx={{ my: 1 }} />
      <LesionMetadataPanel classes={classes} seriesInstanceUid={seriesInstanceUid} currentSliceIndex={currentSliceIndex} />

      <Divider sx={{ my: 1 }} />
      <ExamMetadataPanel />
    </Box>
  );
};

export default ClassPaletteSidebar;
