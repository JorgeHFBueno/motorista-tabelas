import { Box, Button, Card, CardActionArea, CardContent, Collapse, InputAdornment, Stack, TextField, Typography, useMediaQuery, useTheme } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthorizationProfile } from '../hooks/useAuthorizationProfile';
import { buscarPaginas, filtrarMenuPrincipal, type MenuPrincipalItem } from '../components/menuPrincipal';
import { useOrdemMenu } from '../components/ordemMenu';
import PainelInicio from '../features/home/PainelInicio';
import DestaqueLancamento from '../features/home/DestaqueLancamento';
import MascoteCorvo from '../features/mascote/MascoteCorvo';
import { useMascoteLigado } from '../features/mascote/preferenciaMascote';
import { claroEscuro, fundoSuave, TEXTO_MARINHO } from '../theme/cores';

// Modo noturno: o destaque do card fica mais claro (o azul-marinho vira o azul claro do tema) e o fundo pastel vira um tom
// escuro do destaque. O card CRT (DEV) é escuro nos dois modos e fica como está.
const destaqueEscuro = (accent: string) => (accent.toUpperCase() === '#12293B' ? '#8DB8DE' : `color-mix(in srgb, ${accent} 60%, #e6ecf1)`);
const coresDoCard = ({ accent, color, crt }: MenuPrincipalItem) => crt
  ? { fundo: color, destaque: accent, borda: `${accent}59`, hover: `${accent}1A` }
  : {
    fundo: fundoSuave(color, destaqueEscuro(accent)),
    destaque: claroEscuro(accent, destaqueEscuro(accent)),
    borda: claroEscuro(`${accent}59`, `color-mix(in srgb, ${destaqueEscuro(accent)} 35%, transparent)`),
    hover: claroEscuro(`${accent}1A`, `color-mix(in srgb, ${destaqueEscuro(accent)} 12%, transparent)`),
  };

export default function HomeDashboard() {
  const { loading: authorizationLoading, profile } = useAuthorizationProfile();
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const duasColunas = useMediaQuery(useTheme().breakpoints.up('sm'));
  // Drag a card onto another to reorder (saved in this browser; the side menu follows the same order).
  const { ordenar, mover, restaurar, personalizada } = useOrdemMenu();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);
  // Ferramenta Corvo (Ferramentas, no cabeçalho): o corvo 3D no canto da Home.
  const mascote = useMascoteLigado();
  // Busca de páginas (2026-12-17): título ou descrição; enquanto há texto, os resultados ocupam o lugar das áreas.
  const [busca, setBusca] = useState('');
  const navigate = useNavigate();

  if (authorizationLoading || !profile) {
    return null;
  }

  // The Manuscript is the header button here (foraDaHome).
  const resolvedActions = ordenar(filtrarMenuPrincipal(profile).filter((item) => !item.foraDaHome));
  // Na busca entram também as páginas fora dos cards (The Manuscript).
  const encontradas = buscarPaginas(ordenar(filtrarMenuPrincipal(profile)), busca);
  const soltar = () => { if (arrastando && alvo) mover(arrastando, alvo); setArrastando(null); setAlvo(null); };
  // Duas colunas de verdade (alternando, na ordem do menu): abrir um grupo de um lado não empurra o outro.
  const colunas = duasColunas
    ? [resolvedActions.filter((_item, index) => index % 2 === 0), resolvedActions.filter((_item, index) => index % 2 === 1)]
    : [resolvedActions];

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        justifyContent: 'center',
        p: { xs: 2, sm: 3 },
        pt: { xs: 3, sm: 6 },
        background:
          'radial-gradient(circle at top left, light-dark(rgba(47, 107, 152, 0.12), rgba(92, 151, 201, 0.1)), transparent 28rem), linear-gradient(180deg, light-dark(#ffffff, #0f151b) 0%, light-dark(#f7f9fb, #121a21) 100%)',
      }}
    >
      <Box component="main" maxWidth={960} width="100%" sx={{ display: 'flex', flexDirection: 'column' }}>
        {/* Lançamento novo ainda não visto: sempre no topo, também no celular (2026-12-08). */}
        <DestaqueLancamento />
        {/* Para você (avisos e prazos do Friday) e Novidades: acima das áreas; no celular, embaixo, para as áreas
            continuarem na primeira tela. */}
        <Box sx={{ order: { xs: 1, sm: 0 }, mt: { xs: 3, sm: 0 }, mb: { xs: 0, sm: 3 } }}>
          <PainelInicio />
        </Box>
        <TextField
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && encontradas[0]) navigate(encontradas[0].to);
            if (e.key === 'Escape') setBusca('');
          }}
          placeholder="Buscar página pelo nome ou pelo que ela faz"
          size="small"
          fullWidth
          slotProps={{
            htmlInput: { 'aria-label': 'Buscar página' },
            input: { startAdornment: <InputAdornment position="start"><SearchIcon fontSize="small" /></InputAdornment> },
          }}
          sx={{ mb: 3, bgcolor: 'background.paper', borderRadius: 1 }}
        />
        {busca.trim() && (
          encontradas.length ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
              {encontradas.map((pagina) => (
                <Card key={pagina.to} variant="outlined" sx={{ borderColor: coresDoCard(pagina.area).borda, borderRadius: 2, bgcolor: pagina.area.crt ? undefined : coresDoCard(pagina.area).fundo }}>
                  <CardActionArea
                    href={pagina.to}
                    aria-label={`Abrir ${pagina.grupo ? `${pagina.grupo} › ` : ''}${pagina.label}`}
                    sx={{ p: 2, height: '100%', '&:hover': { bgcolor: coresDoCard(pagina.area).hover } }}
                  >
                    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ color: TEXTO_MARINHO }}>
                      <Box sx={{ color: pagina.area.crt ? 'text.secondary' : coresDoCard(pagina.area).destaque, display: 'flex', '& svg': { fontSize: 24 } }}>{pagina.icon}</Box>
                      <Box sx={{ minWidth: 0 }}>
                        {pagina.grupo && <Typography variant="caption" color="text.secondary">{pagina.grupo}</Typography>}
                        <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }}>{pagina.label}</Typography>
                        {pagina.descricao && <Typography variant="body2" color="text.secondary">{pagina.descricao}</Typography>}
                      </Box>
                    </Stack>
                  </CardActionArea>
                </Card>
              ))}
            </Box>
          ) : (
            <Typography color="text.secondary" textAlign="center" sx={{ py: 3 }}>
              Nenhuma página com “{busca.trim()}”.
            </Typography>
          )
        )}
        {/* uma coluna no celular; a partir de sm, duas colunas independentes */}
        <Box
          sx={{
            display: busca.trim() ? 'none' : 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            alignItems: 'start',
            gap: 3,
          }}
        >
          {colunas.map((coluna, colunaIndex) => (
            <Stack key={colunaIndex} spacing={3}>
              {coluna.map((action) => (
                <Card
                  key={action.label}
                  elevation={1}
                  onDragOver={(e) => { if (arrastando && arrastando !== action.label) { e.preventDefault(); setAlvo(action.label); } }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAlvo((a) => (a === action.label ? null : a)); }}
                  onDrop={(e) => { e.preventDefault(); soltar(); }}
                  sx={{ opacity: arrastando === action.label ? 0.4 : 1, outline: alvo === action.label ? `2px dashed ${coresDoCard(action).destaque}` : 'none', outlineOffset: 3, transition: 'opacity 0.15s ease' }}
                >
                  <CardActionArea
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', action.label);
                      // The whole card as the drag image, not the link's address.
                      const card = e.currentTarget.parentElement;
                      if (card) { const r = card.getBoundingClientRect(); e.dataTransfer.setDragImage(card, e.clientX - r.left, e.clientY - r.top); }
                      setArrastando(action.label);
                    }}
                    onDragEnd={() => { setArrastando(null); setAlvo(null); }}
                    onClick={action.children
                      ? () => setExpandedGroup((current) => current === action.label ? null : action.label)
                      : undefined}
                    {...(action.children ? {} : { href: action.to! })}
                    aria-expanded={action.children ? expandedGroup === action.label : undefined}
                    aria-label={action.crt ? action.label : undefined}
                    className={action.crt ? 'dev-crt-card' : undefined}
                    sx={{
                      height: { xs: 68, sm: 76 },
                      backgroundColor: coresDoCard(action).fundo,
                      borderTop: `4px solid ${coresDoCard(action).destaque}`,
                      transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                      '&:hover': {
                        transform: 'translateY(-3px)',
                        boxShadow: '0 8px 24px -4px rgb(0 0 0 / 0.1)',
                      },
                    }}
                  >
                    <CardContent sx={{ height: '100%', py: 1.25 }}>
                      <Stack
                        direction="row"
                        alignItems="center"
                        justifyContent="center"
                        spacing={1.5}
                        sx={{ height: '100%', color: TEXTO_MARINHO }}
                      >
                        <Box sx={{ color: coresDoCard(action).destaque, display: 'flex' }}>{action.icon}</Box>
                        {/* Card CRT (DEV): só o ícone, sem texto nem seta. */}
                        {!action.crt && (
                          <Typography variant="h6" fontWeight={700}>
                            {action.label}
                          </Typography>
                        )}
                        {!action.crt && (action.children
                          ? <ExpandMoreIcon sx={{ ml: 'auto', transform: expandedGroup === action.label ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                          : <ChevronRightRoundedIcon sx={{ ml: 'auto' }} />)}
                      </Stack>
                    </CardContent>
                  </CardActionArea>
                  {action.children && (
                    <Collapse in={expandedGroup === action.label} timeout="auto" unmountOnExit>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, p: 1.5 }}>
                        {action.children.map((child) => (
                          <Card key={child.label} variant="outlined" sx={{ borderColor: coresDoCard(action).borda, borderRadius: 2, bgcolor: coresDoCard(action).fundo }}>
                            <CardActionArea
                              href={child.to}
                              aria-label={`Abrir ${child.label}`}
                              sx={{ minHeight: 120, p: 2, transition: 'transform 0.2s ease, background-color 0.2s ease', '&:hover': { bgcolor: coresDoCard(action).hover, transform: 'translateY(-2px)' }, '&:focus-visible': { outline: `3px solid ${coresDoCard(action).destaque}`, outlineOffset: -3 } }}
                            >
                              <Stack alignItems="center" justifyContent="center" spacing={0.75} sx={{ height: '100%', color: TEXTO_MARINHO }}>
                                <Box sx={{ color: coresDoCard(action).destaque, display: 'flex', '& svg': { fontSize: 24 } }}>{child.icon}</Box>
                                <Typography sx={{ fontSize: 18, fontWeight: 700 }}>{child.label}</Typography>
                                <Typography variant="body2" color="text.secondary" textAlign="center">{child.descricao}</Typography>
                              </Stack>
                            </CardActionArea>
                          </Card>
                        ))}
                      </Box>
                    </Collapse>
                  )}
                </Card>
              ))}
            </Stack>
          ))}
        </Box>
        {/* Only after someone reorders: back to the default order, here and in the side menu. */}
        {personalizada && !busca.trim() && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
            <Button size="small" startIcon={<RestartAltRoundedIcon />} onClick={restaurar} sx={{ color: 'text.secondary' }}>
              Restaurar ordem padrão
            </Button>
          </Box>
        )}
      </Box>
      {mascote && <MascoteCorvo />}
    </Box>
  );
}
