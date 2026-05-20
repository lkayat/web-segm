import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import {
  Box,
  Button,
  Typography,
  Container,
  Grid,
  Card,
  CardContent,
  CardHeader,
  Divider,
  AppBar,
  Toolbar,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Tabs,
  Tab,
  FormControl,
  InputLabel,
  Select,
  MenuItem as SelectMenuItem
} from '@mui/material';
import {
  Brush as BrushIcon,
  Rectangle as RectangleIcon,
  Circle as CircleIcon,
  Save as SaveIcon,
  Undo as UndoIcon,
  Redo as RedoIcon,
  Upload as UploadIcon,
  Timeline as TimelineIcon,
  Settings as SettingsIcon,
  Download as DownloadIcon,
  Archive as ArchiveIcon,
  AutoAwesome as AutoAwesomeIcon
} from '@mui/icons-material';
import { styled } from '@mui/material/styles';
import AIModelDialog from '../components/AIModelDialog';

const StyledCard = styled(Card)(({ theme }) => ({
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  marginBottom: theme.spacing(2),
}));

const SegmentationPage = () => {
  const router = useRouter();
  const [activeTool, setActiveTool] = useState('brush');
  const [isDrawing, setIsDrawing] = useState(false);
  const [user, setUser] = useState({ name: 'Dr. Smith', role: 'Radiologist' });
  const [series, setSeries] = useState<any[]>([]);
  const [selectedSeries, setSelectedSeries] = useState<any>(null);
  const [annotations, setAnnotations] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState(0);
  const [collaborators, setCollaborators] = useState([
    { id: 1, name: 'Dr. Smith', role: 'Radiologist', status: 'online' },
    { id: 2, name: 'Dr. Johnson', role: 'Urologist', status: 'online' },
    { id: 3, name: 'Dr. Williams', role: 'Pathologist', status: 'away' },
  ]);
  const [progress, setProgress] = useState({
    total: 100,
    completed: 35,
    lastUpdated: '2026-05-19 10:30',
  });
  const [showAIModelDialog, setShowAIModelDialog] = useState(false);
  const [isPreSegmenting, setIsPreSegmenting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Mock DICOM series data
  useEffect(() => {
    const mockSeries = [
      { id: 1, name: 'T2W Sagittal', modality: 'MR', frames: 120, size: '512x512' },
      { id: 2, name: 'T2W Coronal', modality: 'MR', frames: 120, size: '512x512' },
      { id: 3, name: 'DWI', modality: 'MR', frames: 60, size: '512x512' },
      { id: 4, name: 'ADC', modality: 'MR', frames: 60, size: '512x512' },
    ];
    setSeries(mockSeries);
    setSelectedSeries(mockSeries[0]);
  }, []);

  const tools = [
    { id: 'brush', name: 'Brush', icon: <BrushIcon /> },
    { id: 'rectangle', name: 'Rectangle', icon: <RectangleIcon /> },
    { id: 'circle', name: 'Circle', icon: <CircleIcon /> },
    { id: 'floodfill', name: 'Flood Fill', icon: <BrushIcon /> },
    { id: 'threshold', name: 'Threshold', icon: <BrushIcon /> },
    { id: 'watershed', name: 'Watershed', icon: <BrushIcon /> },
    { id: 'contour', name: 'Active Contour', icon: <BrushIcon /> },
  ];

  const handleToolSelect = (toolId: string) => {
    setActiveTool(toolId);
  };

  const handleSave = () => {
    // Mock save functionality
    alert('Segmentation saved successfully!');
  };

  const handleUpload = () => {
    // Mock upload functionality
    alert('DICOM files uploaded successfully!');
  };

  const handleUndo = () => {
    // Mock undo functionality
    alert('Undo action performed');
  };

  const handleRedo = () => {
    // Mock redo functionality
    alert('Redo action performed');
  };

  const handleSeriesSelect = (seriesId: number) => {
    const selected = series.find(s => s.id === seriesId);
    setSelectedSeries(selected);
  };

  const handleRunPreSegmentation = () => {
    setShowAIModelDialog(true);
  };

  const handleModelSelect = async (modelId: string) => {
    setIsPreSegmenting(true);
    try {
      // In a real implementation, this would call the AI model
      // For now, we'll simulate the process
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Mock results
      const mockResults = [
        { id: 'prostate', name: 'Prostate', confidence: 0.95 },
        { id: 'seminal-vesicles', name: 'Seminal Vesicles', confidence: 0.87 },
        { id: 'rectum', name: 'Rectum', confidence: 0.78 },
      ];

      alert(`Pre-segmentation completed with model: ${modelId}\nResults: ${mockResults.map(r => r.name).join(', ')}`);
      setIsPreSegmenting(false);
    } catch (error) {
      console.error('Pre-segmentation failed:', error);
      setIsPreSegmenting(false);
      alert('Pre-segmentation failed. Please try again.');
    }
  };

  const exportAnnotationsAsJSON = (annotations: any[], filename: string) => {
    // Mock export functionality
    alert(`Exporting annotations as JSON: ${filename}`);
  };

  const exportAnnotationsAsNIFTI = (annotations: any[], filename: string) => {
    // Mock export functionality
    alert(`Exporting annotations as NIfTI: ${filename}`);
  };

  const exportDICOMFiles = (seriesId: number, filename: string) => {
    // Mock export functionality
    alert(`Exporting DICOM files: ${filename}`);
  };

  return (
    <Container maxWidth="xl" sx={{ py: 2 }}>
      <AppBar position="static" sx={{ mb: 3 }}>
        <Toolbar>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Prostate MRI Segmentation Tool
          </Typography>
          <IconButton color="inherit">
            <SettingsIcon />
          </IconButton>
        </Toolbar>
      </AppBar>

      <Grid container spacing={2}>
        {/* Left Sidebar - Tools */}
        <Grid item xs={12} md={2}>
          <StyledCard>
            <CardHeader title="Annotation Tools" />
            <CardContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {tools.map((tool) => (
                  <Tooltip key={tool.id} title={tool.name} placement="right">
                    <Button
                      variant={activeTool === tool.id ? 'contained' : 'outlined'}
                      color={activeTool === tool.id ? 'primary' : 'secondary'}
                      onClick={() => handleToolSelect(tool.id)}
                      startIcon={tool.icon}
                      fullWidth
                      sx={{ justifyContent: 'flex-start' }}
                    >
                      {tool.name}
                    </Button>
                  </Tooltip>
                ))}
              </Box>
            </CardContent>
          </StyledCard>

          <StyledCard>
            <CardHeader title="DICOM Series" />
            <CardContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {series.map((s) => (
                  <Button
                    key={s.id}
                    variant={selectedSeries?.id === s.id ? 'contained' : 'outlined'}
                    onClick={() => handleSeriesSelect(s.id)}
                    fullWidth
                    sx={{ justifyContent: 'flex-start' }}
                  >
                    {s.name}
                  </Button>
                ))}
              </Box>
            </CardContent>
          </StyledCard>

          <StyledCard>
            <CardHeader title="Collaborators" />
            <CardContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {collaborators.map((collab) => (
                  <Box key={collab.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        backgroundColor: collab.status === 'online' ? 'green' : 'orange',
                      }}
                    />
                    <Typography variant="body2">{collab.name}</Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </StyledCard>
        </Grid>

        {/* Main Content - Viewer */}
        <Grid item xs={12} md={7}>
          <StyledCard>
            <CardHeader
              title={`Prostate MRI - ${selectedSeries?.name || 'Select Series'}`}
              action={
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Button
                    variant="outlined"
                    startIcon={<UploadIcon />}
                    onClick={handleUpload}
                  >
                    Upload
                  </Button>
                  <Button
                    variant="contained"
                    startIcon={<SaveIcon />}
                    onClick={handleSave}
                  >
                    Save
                  </Button>
                </Box>
              }
            />
            <CardContent>
              <Box sx={{ height: '600px', border: '1px solid #ccc', position: 'relative', overflow: 'hidden' }}>
                {/* Mock DICOM Viewer */}
                <Box
                  sx={{
                    width: '100%',
                    height: '100%',
                    backgroundColor: '#000',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#fff'
                  }}
                >
                  <Typography variant="h6">
                    DICOM Image Viewer
                  </Typography>
                </Box>

                {/* Mock tool overlay */}
                <Box
                  sx={{
                    position: 'absolute',
                    top: 10,
                    left: 10,
                    backgroundColor: 'rgba(0,0,0,0.7)',
                    color: '#fff',
                    padding: 1,
                    borderRadius: 1
                  }}
                >
                  <Typography variant="body2">
                    Tool: {tools.find(t => t.id === activeTool)?.name}
                  </Typography>
                </Box>
              </Box>
            </CardContent>
          </StyledCard>

          <StyledCard>
            <CardHeader title="Tools" />
            <CardContent>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                <Button
                  variant="outlined"
                  startIcon={<UndoIcon />}
                  onClick={handleUndo}
                >
                  Undo
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<RedoIcon />}
                  onClick={handleRedo}
                >
                  Redo
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<TimelineIcon />}
                >
                  History
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<UsersIcon />}
                >
                  Share
                </Button>
              </Box>
            </CardContent>
          </StyledCard>

          <StyledCard>
            <CardHeader title="Export" />
            <CardContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  fullWidth
                  onClick={() => exportAnnotationsAsJSON(annotations, 'segmentation-results')}
                >
                  Export as JSON
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<DownloadIcon />}
                  fullWidth
                  onClick={() => exportAnnotationsAsNIFTI(annotations, 'segmentation-results')}
                >
                  Export as NIfTI
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<ArchiveIcon />}
                  fullWidth
                  onClick={() => exportDICOMFiles(selectedSeries?.id || 0, 'dicom-series')}
                >
                  Export DICOM Files
                </Button>
              </Box>
            </CardContent>
          </StyledCard>
        </Grid>

        {/* Right Sidebar - Status and Progress */}
        <Grid item xs={12} md={3}>
          <StyledCard>
            <CardHeader title="Segmentation Progress" />
            <CardContent>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  {progress.completed} of {progress.total} segments completed
                </Typography>
                <Box sx={{ height: 10, backgroundColor: '#e0e0e0', borderRadius: 5, mt: 1, mb: 2 }}>
                  <Box
                    sx={{
                      height: '100%',
                      backgroundColor: '#1976d2',
                      borderRadius: 5,
                      width: `${(progress.completed / progress.total) * 100}%`
                    }}
                  />
                </Box>
                <Typography variant="caption" color="text.secondary">
                  Last updated: {progress.lastUpdated}
                </Typography>
              </Box>

              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Status
                </Typography>
                <Typography variant="body1">
                  In Progress
                </Typography>
              </Box>

              <Box>
                <Typography variant="body2" color="text.secondary">
                  AI Pre-segmentation
                </Typography>
                <Typography variant="body1">
                  Available
                </Typography>
              </Box>
            </CardContent>
          </StyledCard>

          <StyledCard>
            <CardHeader title="AI Integration" />
            <CardContent>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Pre-segmentation using AI models
              </Typography>
              <Button
                variant="outlined"
                fullWidth
                sx={{ mb: 1 }}
                onClick={handleRunPreSegmentation}
                disabled={isPreSegmenting}
              >
                {isPreSegmenting ? 'Pre-segmenting...' : 'Run Pre-segmentation'}
              </Button>
              <Button
                variant="outlined"
                fullWidth
              >
                Configure AI Model
              </Button>
            </CardContent>
          </StyledCard>

          <AIModelDialog
            open={showAIModelDialog}
            onClose={() => setShowAIModelDialog(false)}
            onModelSelect={handleModelSelect}
          />

          <StyledCard>
            <CardHeader title="Recent Activity" />
            <CardContent>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                <Typography variant="body2">
                  <strong>Dr. Smith</strong> added annotation on T2W Sagittal
                </Typography>
                <Typography variant="body2">
                  <strong>Dr. Johnson</strong> reviewed segment
                </Typography>
                <Typography variant="body2">
                  <strong>Dr. Williams</strong> shared results
                </Typography>
              </Box>
            </CardContent>
          </StyledCard>
        </Grid>
      </Grid>
    </Container>
  );
};

export default SegmentationPage;