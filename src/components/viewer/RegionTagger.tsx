import * as React from 'react';
import { Box, Typography, Stack, Button, Tooltip } from '@mui/material';
import { useAnnotationStore } from '../../lib/annotation/store';

interface RegionTaggerProps {
  seriesInstanceUid: string | null;
  sliceCount: number;
  currentSliceIndex: number;
}

/**
 * The user marks two boundary slices for an axial prostate series:
 *   slices [0 .. apexMidEnd)         = apex
 *   slices [apexMidEnd .. midBaseEnd) = midgland
 *   slices [midBaseEnd .. end)        = base
 * Either boundary can be unset (null), in which case the upstream region falls
 * through. We expose both as one-click "set to current slice" actions so the
 * user can scroll to the right slice in the viewer and pin the boundary.
 */
const RegionTagger: React.FC<RegionTaggerProps> = ({ seriesInstanceUid, sliceCount, currentSliceIndex }) => {
  const boundaries = useAnnotationStore((s) =>
    seriesInstanceUid ? s.regionBoundaries[seriesInstanceUid] : undefined
  );
  const setBoundaries = useAnnotationStore((s) => s.setRegionBoundaries);
  if (!seriesInstanceUid || sliceCount === 0) {
    return (
      <Box sx={{ px: 2, py: 1.5 }}>
        <Typography variant="overline" color="text.secondary">Anatomical region</Typography>
        <Typography variant="caption" color="text.secondary">Load a series to tag regions.</Typography>
      </Box>
    );
  }
  const apexMidEnd = boundaries?.apexMidEnd ?? null;
  const midBaseEnd = boundaries?.midBaseEnd ?? null;

  const apexFrac = apexMidEnd != null ? apexMidEnd / sliceCount : 0;
  const baseFrac = midBaseEnd != null ? midBaseEnd / sliceCount : 1;

  const onSet = (which: 'apex-mid' | 'mid-base') => {
    if (which === 'apex-mid') {
      const newAM = currentSliceIndex;
      const newMB = midBaseEnd != null && midBaseEnd <= newAM ? newAM + 1 : midBaseEnd;
      setBoundaries(seriesInstanceUid, newAM, newMB);
    } else {
      const newMB = currentSliceIndex;
      const newAM = apexMidEnd != null && apexMidEnd >= newMB ? newMB - 1 : apexMidEnd;
      setBoundaries(seriesInstanceUid, newAM, newMB);
    }
  };
  const onClear = () => setBoundaries(seriesInstanceUid, null, null);

  return (
    <Box sx={{ px: 2, py: 1.5 }}>
      <Typography variant="overline" color="text.secondary">Anatomical region</Typography>
      {/* Slice strip with current marker and the two region boundaries */}
      <Box sx={{ position: 'relative', height: 18, mt: 0.5, mb: 1 }}>
        <Box sx={{ position: 'absolute', inset: 0, display: 'flex', borderRadius: 1, overflow: 'hidden' }}>
          <Box sx={{ width: `${apexFrac * 100}%`, backgroundColor: '#3949ab' }} />
          <Box sx={{ width: `${(baseFrac - apexFrac) * 100}%`, backgroundColor: '#00897b' }} />
          <Box sx={{ width: `${(1 - baseFrac) * 100}%`, backgroundColor: '#c62828' }} />
        </Box>
        {/* Current slice indicator */}
        <Box
          sx={{
            position: 'absolute',
            top: -2,
            bottom: -2,
            left: `${(currentSliceIndex / Math.max(1, sliceCount - 1)) * 100}%`,
            width: 2,
            backgroundColor: '#fff',
            transform: 'translateX(-50%)',
          }}
        />
      </Box>
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>
        <Tooltip title="Slices below this index are apex">
          <Button size="small" variant="outlined" onClick={() => onSet('apex-mid')}>
            Apex⇢Mid at #{currentSliceIndex + 1}
          </Button>
        </Tooltip>
        <Tooltip title="Slices below this index are midgland; at/above are base">
          <Button size="small" variant="outlined" onClick={() => onSet('mid-base')}>
            Mid⇢Base at #{currentSliceIndex + 1}
          </Button>
        </Tooltip>
        <Button size="small" variant="text" color="warning" onClick={onClear}>Clear</Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
        apex: 1–{apexMidEnd ?? '—'} · midgland: {apexMidEnd != null ? apexMidEnd + 1 : '—'}–{midBaseEnd ?? '—'} · base: {midBaseEnd != null ? midBaseEnd + 1 : '—'}–{sliceCount}
      </Typography>
    </Box>
  );
};

export default RegionTagger;

/**
 * Pure helper used elsewhere (lesion-metadata auto-suggest, manifest output)
 * to classify a slice index given the boundary state.
 */
export function regionForSlice(
  sliceIndex: number,
  apexMidEnd: number | null,
  midBaseEnd: number | null
): 'apex' | 'midgland' | 'base' | 'N/A' {
  if (apexMidEnd == null && midBaseEnd == null) return 'N/A';
  if (apexMidEnd != null && sliceIndex < apexMidEnd) return 'apex';
  if (midBaseEnd != null && sliceIndex >= midBaseEnd) return 'base';
  return 'midgland';
}
