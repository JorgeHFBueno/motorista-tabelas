import { useNavigate } from 'react-router-dom';
import { ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { useAuth } from '../../../contexts/AuthContext';
import { temCredencial } from '../../../services/credenciais';

/**
 * Normal | Retro da Central dos robôs. Cada visual é uma rota: o Normal (/testes/automacoes, só adm2) e o Retro
 * (/testes/automacoes/retro, só a credencial Retr0; nem o adm2 entra sem ela).
 */
export default function SeletorVisual({ atual, escuro = false }: { atual: 'normal' | 'retro'; escuro?: boolean }) {
  const navigate = useNavigate();
  const { authorizationProfile } = useAuth();
  const podeRetro = temCredencial(authorizationProfile, 'retr0');
  const cores = escuro
    ? { color: '#a3b0bc', borderColor: '#3a4654', '&.Mui-selected': { color: '#0f151b', bgcolor: '#f0ae45' }, '&.Mui-selected:hover': { bgcolor: '#f0ae45' } }
    : {};

  return (
    <ToggleButtonGroup size="small" exclusive value={atual} sx={{ mb: 2.5 }}
      onChange={(_, v: 'normal' | 'retro' | null) => { if (v && v !== atual) navigate(v === 'retro' ? '/testes/automacoes/retro' : '/testes/automacoes'); }}>
      <ToggleButton value="normal" sx={{ px: 2.5, fontWeight: 700, ...cores }}>Normal</ToggleButton>
      {podeRetro ? (
        <ToggleButton value="retro" sx={{ px: 2.5, fontWeight: 700, ...cores }}>Retro</ToggleButton>
      ) : (
        <Tooltip title="Só para a credencial Retr0">
          <span><ToggleButton value="retro" disabled sx={{ px: 2.5, fontWeight: 700 }}>Retro</ToggleButton></span>
        </Tooltip>
      )}
    </ToggleButtonGroup>
  );
}
