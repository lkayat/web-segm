import * as React from 'react';
import { Box, Typography, List, ListItem, ListItemButton, ListItemText, Chip, Stack } from '@mui/material';
import type { ParsedSeries } from '../../lib/dicomCase';
import { inferSequenceType } from '../../lib/hangingProtocol';

interface SeriesPickerProps {
  series: ParsedSeries[];
  paneSeriesIds: (string | null)[]; // seriesInstanceUid per pane (length = active pane count)
  activePane: number;
  onAssignToPane: (paneIndex: number, series: ParsedSeries) => void;
}

const SeriesPicker: React.FC<SeriesPickerProps> = ({ series, paneSeriesIds, activePane, onAssignToPane }) => {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ px: 2, py: 1.5, borderBottom: 1, borderColor: 'divider' }}>
        <Typography variant="overline" color="text.secondary">Series</Typography>
        <Typography variant="body2" color="text.secondary">
          {series.length} in case · click to load into pane {activePane + 1}
        </Typography>
      </Box>
      <List dense sx={{ overflowY: 'auto', flex: 1 }}>
        {series.map((s) => {
          const assignedPanes = paneSeriesIds
            .map((id, idx) => (id === s.seriesInstanceUid ? idx + 1 : null))
            .filter((n): n is number => n != null);
          const seqType = inferSequenceType(s);
          return (
            <ListItem key={s.seriesInstanceUid} disablePadding>
              <ListItemButton onClick={() => onAssignToPane(activePane, s)}>
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="body2">{s.seriesDescription}</Typography>
                      {assignedPanes.map((p) => (
                        <Chip key={p} label={`P${p}`} size="small" color="primary" />
                      ))}
                    </Stack>
                  }
                  secondary={
                    <Typography variant="caption" color="text.secondary">
                      {seqType} · {s.orientation} · {s.instances.length} sl
                      {s.rows && s.columns ? ` · ${s.columns}×${s.rows}` : ''}
                    </Typography>
                  }
                />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
    </Box>
  );
};

export default SeriesPicker;
