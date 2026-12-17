import { Tab, Tabs } from '@mui/material';
import { Link, useLocation } from 'react-router-dom';

// Mecânica › Checklists e Revisões (2026-12-17): um item do menu, duas abas. Cada aba é a sua rota (/mecanica/checklists e
// /mecanica/revisoes), com os seus filtros na URL; trocar de aba limpa os filtros da outra.
const ABAS = [
  { rota: '/mecanica/checklists', rotulo: 'Checklists' },
  { rota: '/mecanica/revisoes', rotulo: 'Revisões' },
] as const;

export default function AbasChecklistsRevisoes() {
  const { pathname } = useLocation();
  const atual = ABAS.find((a) => pathname.startsWith(a.rota))?.rota ?? ABAS[0].rota;
  return (
    <Tabs value={atual} aria-label="Checklists e Revisões" sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
      {ABAS.map((a) => <Tab key={a.rota} value={a.rota} label={a.rotulo} component={Link} to={a.rota} />)}
    </Tabs>
  );
}
