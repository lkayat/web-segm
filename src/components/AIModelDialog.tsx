import * as React from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Select,
  Typography,
  Card,
  CardContent,
  CardActions
} from '@mui/material';
import { styled } from '@mui/material/styles';
import { getAvailableModels } from '../utils/aiIntegration';

const StyledCard = styled(Card)(({ theme }) => ({
  margin: theme.spacing(1),
}));

interface AIModelDialogProps {
  open: boolean;
  onClose: () => void;
  onModelSelect: (modelId: string) => void;
}

const AIModelDialog = ({ open, onClose, onModelSelect }: AIModelDialogProps) => {
  const [selectedModel, setSelectedModel] = React.useState('');

  const models = getAvailableModels();

  const handleSelect = () => {
    if (selectedModel) {
      onModelSelect(selectedModel);
      onClose();
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>AI Model Selection</DialogTitle>
      <DialogContent>
        <DialogContentText>
          Select an AI model for pre-segmentation of your prostate MRI data.
        </DialogContentText>

        <Box sx={{ mt: 2 }}>
          <Typography variant="h6" gutterBottom>
            Available Models
          </Typography>

          {models.map((model) => (
            <StyledCard key={model.id}>
              <CardContent>
                <Typography variant="h6">{model.name}</Typography>
                <Typography variant="body2" color="text.secondary">
                  Version: {model.version}
                </Typography>
                <Typography variant="body2" sx={{ mt: 1 }}>
                  This model is optimized for prostate MRI segmentation and can process T2-weighted sequences.
                </Typography>
              </CardContent>
              <CardActions>
                <Button
                  size="small"
                  onClick={() => {
                    setSelectedModel(model.id);
                    handleSelect();
                  }}
                >
                  Select
                </Button>
              </CardActions>
            </StyledCard>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
};

export default AIModelDialog;