import { Box, Button, Card, CardActionArea, CardContent, Collapse, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RestartAltRoundedIcon from '@mui/icons-material/RestartAltRounded';
import { useState } from 'react';
import { useAuthorizationProfile } from '../hooks/useAuthorizationProfile';
import { filtrarMenuPrincipal } from '../components/menuPrincipal';
import { useOrdemMenu } from '../components/ordemMenu';
import PainelInicio from '../features/home/PainelInicio';

export default function HomeDashboard() {
  const { loading: authorizationLoading, profile } = useAuthorizationProfile();
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const duasColunas = useMediaQuery(useTheme().breakpoints.up('sm'));
  // Drag a card onto another to reorder (saved in this browser; the side menu follows the same order).
  const { ordenar, mover, restaurar, personalizada } = useOrdemMenu();
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<string | null>(null);

  if (authorizationLoading || !profile) {
    return null;
  }

  // The Manuscript is the header button here (foraDaHome).
  const resolvedActions = ordenar(filtrarMenuPrincipal(profile).filter((item) => !item.foraDaHome));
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
          'radial-gradient(circle at top left, rgba(47, 107, 152, 0.12), transparent 28rem), linear-gradient(180deg, #ffffff 0%, #f7f9fb 100%)',
      }}
    >
      <Box component="main" maxWidth={960} width="100%" sx={{ display: 'flex', flexDirection: 'column' }}>
        {/* Para você (avisos e prazos do Friday) e Novidades: acima das áreas; no celular, embaixo, para as áreas
            continuarem na primeira tela. */}
        <Box sx={{ order: { xs: 1, sm: 0 }, mt: { xs: 3, sm: 0 }, mb: { xs: 0, sm: 3 } }}>
          <PainelInicio />
        </Box>
        {/* uma coluna no celular; a partir de sm, duas colunas independentes */}
        <Box
          sx={{
            display: 'grid',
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
                  sx={{ opacity: arrastando === action.label ? 0.4 : 1, outline: alvo === action.label ? `2px dashed ${action.accent}` : 'none', outlineOffset: 3, transition: 'opacity 0.15s ease' }}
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
                      backgroundColor: action.color,
                      borderTop: `4px solid ${action.accent}`,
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
                        sx={{ height: '100%', color: '#12293B' }}
                      >
                        <Box sx={{ color: action.accent, display: 'flex' }}>{action.icon}</Box>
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
                          <Card key={child.label} variant="outlined" sx={{ borderColor: `${action.accent}59`, borderRadius: 2, bgcolor: action.color }}>
                            <CardActionArea
                              href={child.to}
                              aria-label={`Abrir ${child.label}`}
                              sx={{ minHeight: 120, p: 2, transition: 'transform 0.2s ease, background-color 0.2s ease', '&:hover': { bgcolor: `${action.accent}1A`, transform: 'translateY(-2px)' }, '&:focus-visible': { outline: `3px solid ${action.accent}`, outlineOffset: -3 } }}
                            >
                              <Stack alignItems="center" justifyContent="center" spacing={0.75} sx={{ height: '100%', color: '#12293B' }}>
                                <Box sx={{ color: action.accent, display: 'flex', '& svg': { fontSize: 24 } }}>{child.icon}</Box>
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
        {personalizada && (
          <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
            <Button size="small" startIcon={<RestartAltRoundedIcon />} onClick={restaurar} sx={{ color: 'text.secondary' }}>
              Restaurar ordem padrão
            </Button>
          </Box>
        )}
      </Box>
    </Box>
  );
}
