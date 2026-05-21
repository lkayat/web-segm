import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'dark',
    primary: {
      main: '#4ea0ff',
    },
    secondary: {
      main: '#ffb74d',
    },
    background: {
      default: '#0a0a0a',
      paper: '#161616',
    },
    text: {
      primary: '#eaeaea',
      secondary: '#9a9a9a',
    },
    divider: '#2a2a2a',
  },
  typography: {
    fontFamily: '"Inter", "Roboto", "Helvetica", "Arial", sans-serif',
    h1: { fontSize: '2.25rem', fontWeight: 600 },
    h2: { fontSize: '1.75rem', fontWeight: 600 },
    h3: { fontSize: '1.4rem', fontWeight: 600 },
    button: { fontWeight: 500 },
  },
  shape: { borderRadius: 6 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { textTransform: 'none' },
      },
    },
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: '#0a0a0a',
          color: '#eaeaea',
          fontFeatureSettings: '"cv11", "ss01"',
        },
      },
    },
  },
});
