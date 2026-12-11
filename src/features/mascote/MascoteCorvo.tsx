import { useEffect, useRef } from 'react';
import { Box } from '@mui/material';

// O corvo 3D no canto inferior direito da Home (ferramenta "Corvo", preferenciaMascote.ts). O three.js e o modelo só são
// baixados quando ele aparece, em pedaços separados do resto do painel.
export default function MascoteCorvo() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let desmontar: (() => void) | null = null;
    let ativo = true;
    const movimentoReduzido = (() => {
      try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
    })();
    void import('./corvo3d').then(({ montarCorvo }) => {
      if (ativo) desmontar = montarCorvo(el, { movimentoReduzido });
    }).catch(() => { /* sem o pedaço do 3D (off-line), o canto fica vazio */ });
    return () => { ativo = false; desmontar?.(); };
  }, []);

  return (
    <Box
      ref={ref}
      aria-hidden="true"
      sx={{
        position: 'fixed', right: { xs: 8, sm: 20 }, bottom: { xs: 8, sm: 12 }, zIndex: 5,
        width: { xs: 150, sm: 210 }, height: { xs: 160, sm: 224 }, cursor: 'pointer',
      }}
    />
  );
}
