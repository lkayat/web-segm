import * as React from 'react';
import { useEffect } from 'react';
import { Box, ToggleButton, ToggleButtonGroup, Tooltip, Divider, Chip } from '@mui/material';
import PanToolIcon from '@mui/icons-material/PanTool';
import TimelineIcon from '@mui/icons-material/Timeline';
import LabelIcon from '@mui/icons-material/Label';
import LabelOffIcon from '@mui/icons-material/LabelOff';
import { useAnnotationStore } from '../../lib/annotation/store';
import type { ClassDefinition } from '../../types';
import type { ToolId } from '../../lib/annotation/types';

interface AnnotationToolbarProps {
  classes: ClassDefinition[];
}

const TOOLS: { id: ToolId; label: string; hotkey: string; icon: React.ReactNode }[] = [
  { id: 'pan-zoom', label: 'Pan / Zoom / W-L', hotkey: 'V', icon: <PanToolIcon fontSize="small" /> },
  { id: 'polygon', label: 'Polygon', hotkey: 'P', icon: <TimelineIcon fontSize="small" /> },
];

const AnnotationToolbar: React.FC<AnnotationToolbarProps> = ({ classes }) => {
  const activeTool = useAnnotationStore((s) => s.activeTool);
  const setActiveTool = useAnnotationStore((s) => s.setActiveTool);
  const activeClassId = useAnnotationStore((s) => s.activeClassId);
  const setActiveClass = useAnnotationStore((s) => s.setActiveClass);
  const showLabels = useAnnotationStore((s) => s.showLabels);
  const toggleLabels = useAnnotationStore((s) => s.toggleLabels);

  // Default active class = first class once classes are available.
  useEffect(() => {
    if (!activeClassId && classes.length > 0) {
      setActiveClass(classes[0].id);
    }
  }, [activeClassId, classes, setActiveClass]);

  // Hotkeys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const k = e.key.toLowerCase();
      if (k === 'v') setActiveTool('pan-zoom');
      else if (k === 'p') setActiveTool('polygon');
      else if (k === 'l') toggleLabels();
      else if (/^[1-9]$/.test(k)) {
        const idx = parseInt(k, 10) - 1;
        if (classes[idx]) setActiveClass(classes[idx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setActiveTool, toggleLabels, classes, setActiveClass]);

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.5,
        py: 0.75,
        borderBottom: 1,
        borderColor: 'divider',
        backgroundColor: 'background.paper',
      }}
    >
      <ToggleButtonGroup
        size="small"
        value={activeTool}
        exclusive
        onChange={(_, v) => v && setActiveTool(v as ToolId)}
      >
        {TOOLS.map((t) => (
          <Tooltip key={t.id} title={`${t.label}  (${t.hotkey})`}>
            <ToggleButton value={t.id} sx={{ px: 1.5 }}>
              {t.icon}
            </ToggleButton>
          </Tooltip>
        ))}
      </ToggleButtonGroup>

      <Divider orientation="vertical" flexItem />

      {/* Quick class picker (full palette UI ships in Phase 4) */}
      <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', overflowX: 'auto' }}>
        {classes.map((c, i) => {
          const active = c.id === activeClassId;
          return (
            <Tooltip key={c.id} title={`${c.name}  (${i + 1})`}>
              <Chip
                size="small"
                label={c.name}
                onClick={() => setActiveClass(c.id)}
                sx={{
                  borderColor: c.color,
                  color: active ? '#000' : c.color,
                  backgroundColor: active ? c.color : 'transparent',
                  borderWidth: 1.5,
                  borderStyle: 'solid',
                  fontWeight: active ? 600 : 400,
                }}
              />
            </Tooltip>
          );
        })}
      </Box>

      <Box sx={{ flex: 1 }} />

      <Tooltip title={`${showLabels ? 'Hide' : 'Show'} inline labels  (L)`}>
        <ToggleButton
          size="small"
          value="labels"
          selected={showLabels}
          onClick={toggleLabels}
        >
          {showLabels ? <LabelIcon fontSize="small" /> : <LabelOffIcon fontSize="small" />}
        </ToggleButton>
      </Tooltip>
    </Box>
  );
};

export default AnnotationToolbar;
