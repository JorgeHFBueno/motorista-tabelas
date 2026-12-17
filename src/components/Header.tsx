import { Box, Button, Divider, IconButton, ListItemIcon, Menu, MenuItem, Switch, Tooltip, Typography } from '@mui/material';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import MenuBookRoundedIcon from '@mui/icons-material/MenuBookRounded';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import { Link, useLocation } from 'react-router-dom';
import { lazy, Suspense, useState } from 'react';
import MenuLateral from './MenuLateral';
import BotaoAvisos from './BotaoAvisos';
import BotaoFerramentas from './BotaoFerramentas';
import BuscaPaginasCabecalho from './BuscaPaginasCabecalho';
import { useAuth } from '../contexts/AuthContext';
import { veArea } from '../services/credenciais';
import { rotaAnterior, useCabecalhoPagina } from './cabecalhoPagina';
import { ehAppMotorista, ehRotaMotorista } from '../features/saida-chegada/appMotorista';
import { useModoNoturno } from '../theme/useModoNoturno';

// Aprovar página: só nas telas do ERP, carregada só lá.
const AprovarPagina = lazy(() => import('../features/erp/AprovarPagina'));

// Header in the client portal's model: menu button, back button, page title and subtitle, notices and the signed-in user.
// Back goes up the URL to the nearest page, until the Home (rotaAnterior); the pages have no back buttons of their own.
// Pages without the side menu: the Home is the menu itself; the others are for whoever has not signed in yet.
const SEM_MENU_LATERAL = ['/', '/login', '/privacidade'];

const botaoClaroSx = {
  color: '#fff',
  bgcolor: 'rgb(255 255 255 / 0.10)',
  borderRadius: '8px',
  '&:hover': { bgcolor: 'rgb(255 255 255 / 0.15)' },
};

export default function Header() {
  const { currentUser, authorizationProfile, signOut } = useAuth();
  const location = useLocation();
  const pagina = useCabecalhoPagina();
  const [menuLateralOpen, setMenuLateralOpen] = useState(false);
  const [menuUsuario, setMenuUsuario] = useState<HTMLElement | null>(null);
  const { noturno, alternar: alternarModoNoturno } = useModoNoturno();
  // App Motorista instalado: nada leva para fora de /motorista (sem menu lateral, sem voltar à Home, sem Meu perfil).
  const appMotorista = ehAppMotorista();
  const comMenuLateral = Boolean(currentUser) && !appMotorista && !SEM_MENU_LATERAL.includes(location.pathname);
  const anterior = rotaAnterior(location.pathname);
  // Not before signing in.
  const comVoltar = Boolean(currentUser) && anterior !== null && location.pathname !== '/login'
    && (!appMotorista || ehRotaMotorista(anterior));
  const nome = authorizationProfile?.nome || currentUser?.displayName || currentUser?.email || '';
  // Home (2026-12-17): a busca de páginas à esquerda e as boas-vindas no centro do cabeçalho.
  const naHome = Boolean(currentUser) && !appMotorista && location.pathname === '/';
  const naErp = location.pathname === '/erp' || location.pathname.startsWith('/erp/');

  return (
    <>
      <Box
        component="header"
        sx={{ bgcolor: 'var(--ledur-cabecalho)', color: '#fff', borderBottom: '1px solid rgb(255 255 255 / 0.10)' }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.5, md: 2 }, px: { xs: 2, md: 4 }, py: { xs: 1.5, md: 2 } }}>
          {comMenuLateral && (
            <Tooltip title="Menu">
              <IconButton aria-label="Abrir menu" onClick={() => setMenuLateralOpen(true)} sx={{ ...botaoClaroSx, width: 40, height: 40 }}>
                <MenuRoundedIcon />
              </IconButton>
            </Tooltip>
          )}

          {comVoltar && anterior && (
            <Tooltip title="Voltar">
              <IconButton aria-label="Voltar" component={Link} to={anterior} sx={{ ...botaoClaroSx, width: 40, height: 40 }}>
                <ArrowBackRoundedIcon />
              </IconButton>
            </Tooltip>
          )}

          {naHome && (
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex' }}>
              <BuscaPaginasCabecalho />
            </Box>
          )}

          {/* Na Home, as laterais têm o mesmo flex: as boas-vindas ficam no centro (e somem no celular, onde falta espaço). */}
          <Box sx={naHome ? { flex: 'none', textAlign: 'center', display: { xs: 'none', md: 'block' } } : { minWidth: 0, flex: 1 }}>
            {pagina ? (
              <>
                <Typography component="h1" noWrap sx={{ fontSize: { xs: 17, md: 20 }, fontWeight: 600, lineHeight: 1.3 }}>
                  {pagina.logo
                    ? <Box component="img" src={pagina.logo} alt={pagina.titulo} sx={{ display: 'block', height: { xs: 34, md: 44 }, maxWidth: '100%', objectFit: 'contain', objectPosition: 'left center' }} />
                    : pagina.titulo}
                </Typography>
                {pagina.subtitulo && (
                  <Typography noWrap sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 14, color: 'rgb(255 255 255 / 0.70)' }}>
                    {pagina.subtitulo}
                  </Typography>
                )}
              </>
            ) : (
              <Box component={Link} to="/" sx={{ display: 'inline-flex' }}>
                <Box component="img" src="/logo-ledur-branco.png" alt="Ledur" sx={{ height: 32 }} />
              </Box>
            )}
          </Box>

          {currentUser ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, ...(naHome && { flex: 1, justifyContent: 'flex-end' }) }}>
              {/* Aprovar página (2026-11-26): nas telas do ERP, quem edita o ERP aprova ou não cada página (erp-aprovacoes). */}
              {naErp && veArea(authorizationProfile, 'erp') && (
                <Suspense fallback={null}><AprovarPagina titulo={pagina?.titulo ?? ''} botaoSx={botaoClaroSx} /></Suspense>
              )}
              {/* Ferramentas de tela (Canvas): área Tools (2026-11-19; o adm2 sempre vê). */}
              {veArea(authorizationProfile, 'tools') && <BotaoFerramentas botaoSx={botaoClaroSx} />}
              {/* The system's notices, from every area (avisos/{uid}/itens). */}
              <BotaoAvisos botaoSx={botaoClaroSx} />
              {/* The Manuscript (2026-11-30): a header button instead of a Home card; the side menu keeps it. */}
              {!appMotorista && veArea(authorizationProfile, 'manuscript') && (
                <Tooltip title="The Manuscript">
                  <IconButton aria-label="The Manuscript" component={Link} to="/the-manuscript/mapa" sx={{ ...botaoClaroSx, width: 40, height: 40 }}>
                    <MenuBookRoundedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              <Button
                aria-label="Menu do usuário"
                onClick={(e) => setMenuUsuario(e.currentTarget)}
                sx={{ ...botaoClaroSx, minHeight: 40, px: 1.5, gap: 1, fontWeight: 500, fontSize: 14 }}
              >
                <PersonOutlineRoundedIcon fontSize="small" />
                <Box component="span" sx={{ display: { xs: 'none', md: 'inline' }, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {nome}
                </Box>
                <ExpandMoreRoundedIcon fontSize="small" sx={{ opacity: 0.7 }} />
              </Button>
              <Menu anchorEl={menuUsuario} open={Boolean(menuUsuario)} onClose={() => setMenuUsuario(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { minWidth: 240 } } }}>
                <Box sx={{ px: 2, py: 1 }}>
                  <Typography fontWeight={700} noWrap>{nome}</Typography>
                  {currentUser.email && currentUser.email !== nome && <Typography variant="body2" color="text.secondary" noWrap>{currentUser.email}</Typography>}
                </Box>
                <Divider />
                {!appMotorista && (
                  <MenuItem component={Link} to="/perfil" onClick={() => setMenuUsuario(null)}>
                    <ListItemIcon><PersonOutlineRoundedIcon fontSize="small" /></ListItemIcon>
                    Meu perfil
                  </MenuItem>
                )}
                {/* Modo noturno (2026-11-30): todas as telas; salvo neste navegador. O menu fica aberto para ver a troca. */}
                <MenuItem onClick={alternarModoNoturno} role="menuitemcheckbox" aria-checked={noturno}>
                  <ListItemIcon><DarkModeOutlinedIcon fontSize="small" /></ListItemIcon>
                  <Box component="span" sx={{ flex: 1 }}>Modo noturno</Box>
                  <Switch size="small" edge="end" checked={noturno} tabIndex={-1} sx={{ pointerEvents: 'none' }} inputProps={{ 'aria-hidden': true }} />
                </MenuItem>
                <MenuItem onClick={() => { setMenuUsuario(null); signOut(); }}>
                  <ListItemIcon><LogoutRoundedIcon fontSize="small" /></ListItemIcon>
                  Sair
                </MenuItem>
              </Menu>
            </Box>
          ) : location.pathname !== '/login' && !ehRotaMotorista(location.pathname) && (
            <Button component={Link} to="/login" sx={{ ...botaoClaroSx, minHeight: 40, px: 2 }}>
              Entrar
            </Button>
          )}
        </Box>
      </Box>
      {comMenuLateral && <MenuLateral open={menuLateralOpen} onClose={() => setMenuLateralOpen(false)} />}
    </>
  );
}
