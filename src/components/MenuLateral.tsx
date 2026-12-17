import { Box, Collapse, Drawer, IconButton, InputAdornment, InputBase, List, ListItemButton, ListItemIcon, ListItemText, Stack, Tooltip } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthorizationProfile } from '../hooks/useAuthorizationProfile';
import { buscarPaginas, filtrarMenuPrincipal } from './menuPrincipal';
import { useOrdemMenu } from './ordemMenu';

// Menu lateral das páginas internas, aberto pelo botão de menu do cabeçalho.
export default function MenuLateral({ open, onClose }: { open: boolean; onClose: () => void }) {
  const location = useLocation();
  const { profile } = useAuthorizationProfile();
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  // Same order as the Home cards; dragging an area here reorders both (saved in this browser).
  const { ordenar, mover, restaurar, personalizada } = useOrdemMenu();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  const actions = ordenar(filtrarMenuPrincipal(profile));
  // Busca de páginas (2026-12-17), como na Home: título ou descrição; com texto, a lista vira os resultados.
  const [busca, setBusca] = useState('');
  const navigate = useNavigate();
  const encontradas = buscarPaginas(actions, busca);
  const fechar = () => { setBusca(''); onClose(); };
  const soltar = () => { if (arrastando && alvo) mover(arrastando, alvo); setArrastando(null); setAlvo(null); };

  const isActiveRoute = (to: string) => location.pathname === to || location.pathname.startsWith(`${to}/`);

  return (
    <>
      {/* Same look as the client portal's menu: logo only, active item in the technical blue. */}
      <Drawer anchor="left" open={open} onClose={fechar} slotProps={{ paper: { sx: { width: 256, maxWidth: '85vw', bgcolor: 'var(--ledur-cabecalho)', color: '#fff', borderRadius: 0 } } }}>
        {/* Barra de rolagem no tema do menu: fina e translúcida sobre o azul-marinho (antes, a clara padrão do navegador). */}
        <Box component="nav" aria-label="Menu principal" sx={{ height: '100%', overflowY: 'auto', display: 'flex', flexDirection: 'column', scrollbarWidth: 'thin', scrollbarColor: 'rgb(255 255 255 / 0.25) transparent', '&::-webkit-scrollbar': { width: 8 }, '&::-webkit-scrollbar-track': { background: 'transparent' }, '&::-webkit-scrollbar-thumb': { background: 'rgb(255 255 255 / 0.25)', borderRadius: 4 }, '&::-webkit-scrollbar-thumb:hover': { background: 'rgb(255 255 255 / 0.4)' } }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ p: 3, borderBottom: '1px solid rgb(255 255 255 / 0.10)' }}>
            <Box component={Link} to="/" onClick={fechar} aria-label="Início" sx={{ display: 'inline-flex' }}>
              <Box component="img" src="/logo-ledur-branco.png" alt="Ledur Pré-Fabricados" sx={{ height: 40, width: 'auto' }} />
            </Box>
            <Tooltip title="Fechar menu" placement="right">
              <IconButton aria-label="Fechar menu" onClick={fechar} sx={{ color: 'rgb(255 255 255 / 0.70)', mr: -1, '&:hover': { color: '#fff', bgcolor: 'rgb(255 255 255 / 0.10)' } }}>
                <ChevronLeftRoundedIcon />
              </IconButton>
            </Tooltip>
          </Stack>
          <Box sx={{ px: 2, pt: 2 }}>
            <InputBase
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && encontradas[0]) { navigate(encontradas[0].to); fechar(); }
                if (e.key === 'Escape' && busca) { e.stopPropagation(); setBusca(''); }
              }}
              placeholder="Buscar página"
              inputProps={{ 'aria-label': 'Buscar página' }}
              startAdornment={<InputAdornment position="start" sx={{ color: 'inherit' }}><SearchIcon fontSize="small" /></InputAdornment>}
              fullWidth
              sx={{ color: '#fff', fontSize: 14, px: 1.5, py: 0.5, borderRadius: '8px', bgcolor: 'rgb(255 255 255 / 0.08)', border: '1px solid rgb(255 255 255 / 0.15)', '&.Mui-focused': { borderColor: 'rgb(255 255 255 / 0.4)' }, '& input::placeholder': { color: 'rgb(255 255 255 / 0.6)', opacity: 1 } }}
            />
          </Box>
          {busca.trim() && (
            <List disablePadding sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 0.5, '& .MuiListItemButton-root': { color: 'rgb(255 255 255 / 0.85)', borderRadius: '8px', '&:hover, &:focus-visible': { color: '#fff', bgcolor: 'rgb(255 255 255 / 0.10)' } }, '& .MuiListItemText-secondary': { color: 'rgb(255 255 255 / 0.55)', fontSize: 12 } }}>
              {encontradas.map((pagina) => (
                <ListItemButton key={pagina.to} href={pagina.to} onClick={fechar} sx={{ px: 2, gap: 1.5, alignItems: 'flex-start' }}>
                  <ListItemIcon sx={{ minWidth: 0, mt: 0.5, color: 'inherit', '& svg': { fontSize: 18 } }}>{pagina.icon}</ListItemIcon>
                  <ListItemText primary={pagina.grupo ? `${pagina.grupo} › ${pagina.label}` : pagina.label} secondary={pagina.descricao} slotProps={{ primary: { sx: { fontSize: 14 } } }} />
                </ListItemButton>
              ))}
              {!encontradas.length && <Box sx={{ px: 2, py: 1, fontSize: 13, color: 'rgb(255 255 255 / 0.6)' }}>Nenhuma página com “{busca.trim()}”.</Box>}
            </List>
          )}
          <List disablePadding sx={{ display: busca.trim() ? 'none' : 'flex', p: 2, flexDirection: 'column', gap: 0.5, '& .MuiListItemButton-root': { color: 'rgb(255 255 255 / 0.70)', borderRadius: '8px', width: 'auto', transition: 'all 0.2s', '& .MuiListItemText-primary': { fontSize: 14 }, '&:hover, &:focus-visible': { color: '#fff', bgcolor: 'rgb(255 255 255 / 0.10)' }, '&.Mui-selected, &.Mui-selected:hover': { color: '#fff', bgcolor: '#2F6B98', '& .MuiListItemText-primary': { fontWeight: 500 } } } }}>
            {actions.map((action) => {
              const hasChildren = Boolean(action.children);
              const childIsActive = action.children?.some((child) => isActiveRoute(child.to)) ?? false;
              const destino = action.to ?? '';
              const expanded = expandedGroup === action.label || childIsActive;
              // A group opens its submenu; a page is a real link (the middle button opens it in a new tab).
              const selecionar = () => {
                if (hasChildren) {
                  setExpandedGroup((current) => (current === action.label ? null : action.label));
                  return;
                }
                fechar();
              };

              return (
                <Box
                  key={action.label}
                  onDragOver={(e) => { if (arrastando && arrastando !== action.label) { e.preventDefault(); setAlvo(action.label); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAlvo((a) => (a === action.label ? null : a)); }}
                  onDrop={(e) => { e.preventDefault(); soltar(); }}
                  sx={{ borderRadius: '8px', opacity: arrastando === action.label ? 0.4 : 1, outline: alvo === action.label ? '2px dashed rgb(255 255 255 / 0.6)' : 'none' }}
                >
                  {/* A group with the active page stays white; only the page itself gets the technical blue. */}
                  <ListItemButton draggable onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', action.label); setArrastando(action.label); }} onDragEnd={() => { setArrastando(null); setAlvo(null); }} selected={!hasChildren && isActiveRoute(destino)} aria-current={!hasChildren && isActiveRoute(destino) ? 'page' : undefined} aria-expanded={hasChildren ? expanded : undefined} onClick={selecionar} {...(hasChildren ? {} : { href: destino })} aria-label={action.crt ? action.label : undefined} sx={{ minHeight: 44, px: 2, gap: 1.5, ...(childIsActive && { color: '#fff !important' }) }}>
                    <ListItemIcon sx={{ minWidth: 0, color: 'inherit', '& svg': { fontSize: 20 } }}>{action.icon}</ListItemIcon>
                    {!action.crt && <ListItemText primary={action.label} />}
                    {hasChildren && <ExpandMoreIcon fontSize="small" sx={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />}
                  </ListItemButton>
                  {hasChildren && (
                    <Collapse in={expanded} timeout="auto" unmountOnExit>
                      <List disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, pt: 0.5 }}>
                        {action.children!.map((child) => (
                          <ListItemButton key={child.label} selected={isActiveRoute(child.to)} aria-current={isActiveRoute(child.to) ? 'page' : undefined} onClick={fechar} href={child.to} sx={{ minHeight: 40, pl: 5, pr: 2, gap: 1.5 }}>
                            <ListItemIcon sx={{ minWidth: 0, color: 'inherit', '& svg': { fontSize: 18 } }}>{child.icon}</ListItemIcon>
                            <ListItemText primary={child.label} />
                          </ListItemButton>
                        ))}
                      </List>
                    </Collapse>
                  )}
                </Box>
              );
            })}
          </List>
          {/* Only after someone reorders: back to the default order, here and on the Home. */}
          {personalizada && (
            <ListItemButton onClick={restaurar} sx={{ mt: 'auto', mx: 2, mb: 2, minHeight: 40, px: 2, gap: 1.5, borderRadius: '8px', color: 'rgb(255 255 255 / 0.70)', '& .MuiListItemText-primary': { fontSize: 13 }, '&:hover, &:focus-visible': { color: '#fff', bgcolor: 'rgb(255 255 255 / 0.10)' } }}>
              <ListItemIcon sx={{ minWidth: 0, color: 'inherit', '& svg': { fontSize: 18 } }}><RestartAltRoundedIcon /></ListItemIcon>
              <ListItemText primary="Restaurar ordem padrão" />
            </ListItemButton>
          )}
        </Box>
      </Drawer>
    </>
  );
}
