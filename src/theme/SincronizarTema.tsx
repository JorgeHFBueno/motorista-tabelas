import { useEffect } from 'react';
import { useColorScheme } from '@mui/material/styles';

// O Bootstrap (telas do ERP) tem o próprio atributo de tema (data-bs-theme): segue o do MUI.
export default function SincronizarTema() {
  const { mode } = useColorScheme();
  useEffect(() => {
    const modo = mode === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-bs-theme', modo);
  }, [mode]);
  return null;
}
