import * as React from 'react';
import { Box, Typography, FormControl, InputLabel, Select, MenuItem, TextField, Stack } from '@mui/material';
import { useAnnotationStore } from '../../lib/annotation/store';
import type { ExamMetadata, PiQual, T2Hypo } from '../../types';

const PIQUAL_OPTIONS: PiQual[] = [1, 2, 3, 4, 5, 'N/A'];
const T2HYPO_OPTIONS: T2Hypo[] = [1, 2, 3, 4, 'N/A'];

const DEFAULT_EXAM_META: ExamMetadata = { piQual: 'N/A', t2Hypointensity: 'N/A', notes: '' };

const ExamMetadataPanel: React.FC = () => {
  const examMetadata = useAnnotationStore((s) => s.examMetadata) ?? DEFAULT_EXAM_META;
  const setExamMetadata = useAnnotationStore((s) => s.setExamMetadata);

  const update = <K extends keyof ExamMetadata>(key: K, value: ExamMetadata[K]) => {
    setExamMetadata({ ...examMetadata, [key]: value });
  };

  return (
    <Box sx={{ px: 2, py: 1.5 }}>
      <Typography variant="overline" color="text.secondary">Exam-level metadata</Typography>
      <Stack spacing={1.5} sx={{ mt: 1 }}>
        <FormControl size="small" fullWidth>
          <InputLabel>PI-QUAL</InputLabel>
          <Select
            label="PI-QUAL"
            value={examMetadata.piQual}
            onChange={(e) => update('piQual', e.target.value as PiQual)}
          >
            {PIQUAL_OPTIONS.map((o) => (<MenuItem key={String(o)} value={o}>{String(o)}</MenuItem>))}
          </Select>
        </FormControl>
        <FormControl size="small" fullWidth>
          <InputLabel>T2W hypointensity (Bura et al.)</InputLabel>
          <Select
            label="T2W hypointensity (Bura et al.)"
            value={examMetadata.t2Hypointensity}
            onChange={(e) => update('t2Hypointensity', e.target.value as T2Hypo)}
          >
            {T2HYPO_OPTIONS.map((o) => (<MenuItem key={String(o)} value={o}>{String(o)}</MenuItem>))}
          </Select>
        </FormControl>
        <TextField
          size="small"
          label="Exam notes"
          multiline
          maxRows={4}
          value={examMetadata.notes}
          onChange={(e) => update('notes', e.target.value)}
        />
      </Stack>
    </Box>
  );
};

export default ExamMetadataPanel;
