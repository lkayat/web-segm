import * as React from 'react';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { Box, Button, Typography, Container, Grid, Card, CardContent } from '@mui/material';
import { styled } from '@mui/material/styles';
import { theme } from '../lib/theme';

const StyledCard = styled(Card)(({ theme }) => ({
  height: '100%',
  display: 'flex',
  flexDirection: 'column',
  transition: 'transform 0.3s ease',
  '&:hover': {
    transform: 'translateY(-5px)',
  },
}));

const Home = () => {
  const router = useRouter();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const handleLogin = () => {
    // In a real app, this would redirect to login
    router.push('/login');
  };

  const handleNewSegmentation = () => {
    router.push('/segmentation');
  };

  if (!isClient) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <Typography>Loading...</Typography>
      </Box>
    );
  }

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Box sx={{ textAlign: 'center', mb: 6 }}>
        <Typography variant="h2" component="h1" gutterBottom>
          Prostate MRI Segmentation Tool
        </Typography>
        <Typography variant="h5" color="text.secondary" gutterBottom>
          Advanced medical imaging annotation and segmentation platform
        </Typography>
      </Box>

      <Grid container spacing={4} justifyContent="center">
        <Grid item xs={12} md={6} lg={4}>
          <StyledCard>
            <CardContent>
              <Typography variant="h5" component="h2" gutterBottom>
                Load DICOM Series
              </Typography>
              <Typography color="text.secondary" paragraph>
                Upload and manage multiple DICOM series for prostate MRI exams. Supports multi-frame
                and multi-series handling.
              </Typography>
              <Button
                variant="contained"
                color="primary"
                onClick={handleNewSegmentation}
                fullWidth
              >
                Start Segmentation
              </Button>
            </CardContent>
          </StyledCard>
        </Grid>

        <Grid item xs={12} md={6} lg={4}>
          <StyledCard>
            <CardContent>
              <Typography variant="h5" component="h2" gutterBottom>
                Annotation Tools
              </Typography>
              <Typography color="text.secondary" paragraph>
                Brush, rectangle, circle, flood fill, threshold, watershed, and active contour tools
                for precise segmentation.
              </Typography>
              <Button
                variant="contained"
                color="primary"
                onClick={handleNewSegmentation}
                fullWidth
              >
                Explore Tools
              </Button>
            </CardContent>
          </StyledCard>
        </Grid>

        <Grid item xs={12} md={6} lg={4}>
          <StyledCard>
            <CardContent>
              <Typography variant="h5" component="h2" gutterBottom>
                Collaboration
              </Typography>
              <Typography color="text.secondary" paragraph>
                Real-time multi-user support with session management and progress tracking.
              </Typography>
              <Button
                variant="contained"
                color="primary"
                onClick={handleNewSegmentation}
                fullWidth
              >
                Learn More
              </Button>
            </CardContent>
          </StyledCard>
        </Grid>
      </Grid>

      <Box sx={{ mt: 8, textAlign: 'center' }}>
        <Typography variant="h4" gutterBottom>
          Features
        </Typography>
        <Grid container spacing={2} justifyContent="center">
          <Grid item>
            <Typography variant="body1">
              • DICOM Multi-series Handling
            </Typography>
          </Grid>
          <Grid item>
            <Typography variant="body1">
              • Annotation and Segmentation Tools
            </Typography>
          </Grid>
          <Grid item>
            <Typography variant="body1">
              • Status Tracking
            </Typography>
          </Grid>
          <Grid item>
            <Typography variant="body1">
              • Multi-user Collaboration
            </Typography>
          </Grid>
          <Grid item>
            <Typography variant="body1">
              • AI Integration
            </Typography>
          </Grid>
        </Grid>
      </Box>
    </Container>
  );
};

export default Home;