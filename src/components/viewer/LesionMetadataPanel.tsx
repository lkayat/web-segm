import * as React from 'react';
import { useMemo } from 'react';
import { Box, Typography, FormControl, InputLabel, Select, MenuItem, TextField, Stack } from '@mui/material';
import { useAnnotationStore } from '../../lib/annotation/store';
import { regionForSlice } from './RegionTagger';
import type {
  ClassDefinition,
  LesionMetadata,
  PiRads,
  RegionLabel,
  ZoneLabel,
  SideLabel,
} from '../../types';

interface LesionMetadataPanelProps {
  classes: ClassDefinition[];
  seriesInstanceUid: string | null;
  currentSliceIndex: number;
}

const PIRADS_OPTIONS: PiRads[] = [1, 2, 3, 4, 5, 'N/A'];
const REGION_OPTIONS: RegionLabel[] = ['apex', 'midgland', 'base', 'N/A'];
const ZONE_OPTIONS: ZoneLabel[] = ['PZ', 'TZ', 'N/A'];
const SIDE_OPTIONS: SideLabel[] = ['L', 'R', 'midline', 'N/A'];

function defaultLesionMeta(autoRegion: RegionLabel): LesionMetadata {
  return { piRads: 'N/A', region: autoRegion, zone: 'N/A', side: 'N/A', notes: '' };
}

const LesionMetadataPanel: React.FC<LesionMetadataPanelProps> = ({
  classes,
  seriesInstanceUid,
  currentSliceIndex,
}) => {
  const activeClassId = useAnnotationStore((s) => s.activeClassId);
  const lesionMetadata = useAnnotationStore((s) => s.lesionMetadata);
  const setLesionMetadata = useAnnotationStore((s) => s.setLesionMetadata);
  const boundaries = useAnnotationStore((s) =>
    seriesInstanceUid ? s.regionBoundaries[seriesInstanceUid] : undefined
  );

  const activeClass = classes.find((c) => c.id === activeClassId);
  const isLesion = !!activeClass?.isLesion;

  const autoRegion: RegionLabel = useMemo(() => {
    return regionForSlice(currentSliceIndex, boundaries?.apexMidEnd ?? null, boundaries?.midBaseEnd ?? null);
  }, [currentSliceIndex, boundaries?.apexMidEnd, boundaries?.midBaseEnd]);

  if (!isLesion || !activeClass) {
    return (
      <Box sx={{ px: 2, py: 1.5 }}>
        <Typography variant="overline" color="text.secondary">Lesion metadata</Typography>
        <Typography variant="caption" color="text.secondary">Select a lesion class to edit its metadata.</Typography>
      </Box>
    );
  }

  const md = lesionMetadata[activeClass.id] ?? defaultLesionMeta(autoRegion);

  const update = <K extends keyof LesionMetadata>(key: K, value: LesionMetadata[K]) => {
    setLesionMetadata(activeClass.id, { ...md, [key]: value });
  };

  return (
    <Box sx={{ px: 2, py: 1.5 }}>
      <Typography variant="overline" color="text.secondary">{activeClass.name} metadata</Typography>
      <Stack spacing={1.5} sx={{ mt: 1 }}>
        <FormControl size="small" fullWidth>
          <InputLabel>PI-RADS</InputLabel>
          <Select
            label="PI-RADS"
            value={md.piRads}
            onChange={(e) => update('piRads', e.target.value as PiRads)}
          >
            {PIRADS_OPTIONS.map((o) => (<MenuItem key={String(o)} value={o}>{String(o)}</MenuItem>))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel>Region</InputLabel>
          <Select
            label="Region"
            value={md.region}
            onChange={(e) => update('region', e.target.value as RegionLabel)}
          >
            {REGION_OPTIONS.map((o) => (
              <MenuItem key={o} value={o}>
                {o}{o === autoRegion && o !== 'N/A' ? '  (auto)' : ''}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel>Zone</InputLabel>
          <Select
            label="Zone"
            value={md.zone}
            onChange={(e) => update('zone', e.target.value as ZoneLabel)}
          >
            {ZONE_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel>Side</InputLabel>
          <Select
            label="Side"
            value={md.side}
            onChange={(e) => update('side', e.target.value as SideLabel)}
          >
            {SIDE_OPTIONS.map((o) => (<MenuItem key={o} value={o}>{o}</MenuItem>))}
          </Select>
        </FormControl>
        <TextField
          size="small"
          label="Notes"
          multiline
          maxRows={4}
          value={md.notes}
          onChange={(e) => update('notes', e.target.value)}
        />
      </Stack>
    </Box>
  );
};

export default LesionMetadataPanel;
