import * as React from 'react';
import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Box,
  Stack,
  Alert,
  CircularProgress,
  RadioGroup,
  FormControlLabel,
  Radio,
  Chip,
} from '@mui/material';
import { listModels, ping, type AIModelInfo } from '../../lib/ai';

interface AIModelDialogProps {
  open: boolean;
  onClose: () => void;
  onRun: (modelId: string) => void;
}

const AIModelDialog: React.FC<AIModelDialogProps> = ({ open, onClose, onRun }) => {
  const [models, setModels] = useState<AIModelInfo[] | null>(null);
  const [selected, setSelected] = useState<string>('');
  const [reachable, setReachable] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setModels(null);
    (async () => {
      const ok = await ping();
      setReachable(ok);
      if (!ok) return;
      try {
        const m = await listModels();
        setModels(m);
        if (m.length && !selected) setSelected(m[0].id);
      } catch (e: any) {
        setError(e?.message ?? 'Failed to load models');
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>AI pre-segmentation</DialogTitle>
      <DialogContent>
        {reachable === false && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            The local Python sidecar isn't reachable at <code>http://127.0.0.1:8765</code>.
            Start it with <code>uvicorn python.app:app --port 8765</code>.
          </Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {reachable === true && models === null && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
            <CircularProgress size={28} />
          </Box>
        )}
        {models && models.length === 0 && (
          <Typography color="text.secondary">No models registered.</Typography>
        )}
        {models && models.length > 0 && (
          <RadioGroup value={selected} onChange={(_, v) => setSelected(v)}>
            <Stack spacing={1}>
              {models.map((m) => (
                <Box
                  key={m.id}
                  sx={{
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1,
                    p: 1.5,
                    backgroundColor: selected === m.id ? 'action.selected' : undefined,
                  }}
                >
                  <FormControlLabel
                    value={m.id}
                    control={<Radio />}
                    label={
                      <Box>
                        <Typography variant="body1">{m.display_name}</Typography>
                        <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
                          <Chip size="small" label={m.input_modality} variant="outlined" />
                          {m.output_classes.map((c) => (
                            <Chip key={c} size="small" label={c} variant="outlined" />
                          ))}
                        </Stack>
                        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                          {m.description}
                        </Typography>
                      </Box>
                    }
                  />
                </Box>
              ))}
            </Stack>
          </RadioGroup>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!selected || reachable !== true}
          onClick={() => selected && onRun(selected)}
        >
          Run on active series
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AIModelDialog;
