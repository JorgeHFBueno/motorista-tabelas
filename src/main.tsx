import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider } from '@mui/material';
import 'bootstrap/dist/css/bootstrap.min.css';
import './index.css';
// Modo noturno do ERP num arquivo à parte (só [data-tema="dark"]), para não mexer nos CSS das telas do ERP.
import './features/erp/erpEscuro.css';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext';
import { initPwa } from './pwa/pwaClient.ts';
import { CHAVE_TEMA, ledurTheme } from './theme/ledurTheme';
import SincronizarTema from './theme/SincronizarTema';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider theme={ledurTheme} defaultMode="light" modeStorageKey={CHAVE_TEMA}>
      <CssBaseline />
      <SincronizarTema />
      <AuthProvider>
        <App />
      </AuthProvider>
    </ThemeProvider>
  </StrictMode>,
);

initPwa();
