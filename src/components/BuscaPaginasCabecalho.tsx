import { InputAdornment, InputBase } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuthorizationProfile } from '../hooks/useAuthorizationProfile';
import { buscarPaginas, filtrarMenuPrincipal } from './menuPrincipal';
import { useOrdemMenu } from './ordemMenu';

// Busca de páginas no cabeçalho da Home (2026-12-17): o texto fica no endereço (?busca=), e a Home mostra os resultados
// no lugar das áreas. Enter abre o primeiro resultado; Esc limpa.
const PARAM_BUSCA = 'busca';

export default function BuscaPaginasCabecalho() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { profile } = useAuthorizationProfile();
  const { ordenar } = useOrdemMenu();
  // O campo guarda o próprio texto: o endereço muda em transição (React Router) e, preso a ele, o campo perdia letras
  // digitadas depressa e o Enter via o texto anterior.
  const [busca, setBusca] = useState(() => params.get(PARAM_BUSCA) ?? '');
  const mudar = (valor: string) => { setBusca(valor); setParams((atual) => {
    const novo = new URLSearchParams(atual);
    if (valor) novo.set(PARAM_BUSCA, valor); else novo.delete(PARAM_BUSCA);
    return novo;
  }, { replace: true }); };

  return (
    <InputBase
      value={busca}
      onChange={(e) => mudar(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          const primeira = buscarPaginas(ordenar(filtrarMenuPrincipal(profile)), busca)[0];
          if (primeira) navigate(primeira.to);
        }
        if (e.key === 'Escape') mudar('');
      }}
      placeholder="Buscar página"
      inputProps={{ 'aria-label': 'Buscar página' }}
      startAdornment={<InputAdornment position="start" sx={{ color: 'inherit' }}><SearchIcon fontSize="small" /></InputAdornment>}
      fullWidth
      sx={{ maxWidth: 360, color: '#fff', fontSize: 14, px: 1.5, py: 0.5, borderRadius: '8px', bgcolor: 'rgb(255 255 255 / 0.10)', border: '1px solid rgb(255 255 255 / 0.15)', '&.Mui-focused': { borderColor: 'rgb(255 255 255 / 0.45)' }, '& input::placeholder': { color: 'rgb(255 255 255 / 0.65)', opacity: 1 } }}
    />
  );
}
