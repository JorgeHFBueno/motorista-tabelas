import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import { Avatar, Box, Button, ButtonBase, FormControlLabel, IconButton, InputAdornment, Menu, MenuItem, Popover, Snackbar, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { AtSign, Bell, BellOff, Building2, CheckCheck, ExternalLink, LayoutGrid, ListTodo, Mail, MailOpen, MapPin, MoreHorizontal, Search, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { gravarSilenciadas, marcarAvisoComoLido, marcarAvisoComoNaoLido, marcarTodosComoLidos, observarAvisos, observarSilenciadas, reagirAoAviso } from '../services/avisos';
import { agruparAvisos, EMOJIS_REACAO, filtrarAvisos, nomeDaPagina, paginaDoAviso, resumoReacoes, tempoRelativo, type Aviso } from '../services/avisosCore';
import { registrarAberturaDaMarcacao } from '../services/marcacoes';
import { rotaDaPagina, usaWeb } from '../services/marcacoesCore';
import { estadoPush, ligarPush, registrarAparelho, type EstadoPush } from '../services/push';
import { ehAppMotorista } from '../features/saida-chegada/appMotorista';
import { claroEscuro, fundoSuave } from '../theme/cores';
import { useCabecalhoPagina } from './cabecalhoPagina';
import MarcarPaginaDialog from './MarcarPaginaDialog';
import ConversaMarcacao from './ConversaMarcacao';
import TarefasDaPaginaDialog from './TarefasDaPaginaDialog';

// Sino do sistema, no cabeçalho de todas as telas: os avisos da pessoa (avisos/{uid}/itens), de qualquer área, em tempo
// real. O painel segue o do monday: busca, "Só não lidos", grupos por período e, em cada cartão, o tempo e a bolinha de
// não lido à direita. Clicar marca como lido e abre a tela do aviso (rota). Com o push ligado neste navegador, o aviso
// também vira notificação do sistema operacional; o clique nela abre a rota com ?aviso=<id>, que aqui marca como lido.
// Botão direito (ou toque longo) num aviso: marcar como lido/não lido, abrir em nova guia, silenciar a página e reagir.
// Página silenciada: os não lidos dela contam no número amarelo (o vermelho é o das outras) e o cartão fica amarelado.
// No topo do painel, "Marcar alguém nesta página" (piloto de 2026-12-08, marcacoes): o aviso de quem foi marcado abre a
// página com ?marcacao=<id>, que aqui grava a abertura (abertoEm; com ?via=updog, vinda do app UpDog) e sai do endereço,
// como o ?aviso=; e abre a conversa da tarefa ao lado da página (ConversaMarcacao, versão 2). Ao lado, "Tarefas da
// página" (2026-12-09) lista as tarefas desta página que a pessoa vê e abre a conversa de cada uma.

const CORES = ['#579bfc', '#00c875', '#fdab3d', '#e2445c', '#a25ddc', '#037f4c', '#ff642e', '#0086c0'];
const corDe = (nome: string) => CORES[[...nome].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % CORES.length];
// Fundos azuis dos avisos não lidos (e do aviso de push); no modo noturno, tons escuros do mesmo azul.
const AZUL = '#0073ea';
const FUNDO_AVISO = fundoSuave('#f0f6ff', AZUL, 16);
const FUNDO_NAO_LIDO = fundoSuave('#e5f0ff', AZUL, 22);
const FUNDO_NAO_LIDO_HOVER = fundoSuave('#d4e5ff', AZUL, 30);
// Páginas silenciadas (2026-12-16): o amarelo-laranja da Ledur (o dos lançamentos) no número, na bolinha e no fundo.
const AMARELO = '#E79A25';
const COR_SILENCIADO = claroEscuro(AMARELO, '#F0AE45');
const FUNDO_SILENCIADO = fundoSuave('#fff4e0', AMARELO, 22);
const FUNDO_SILENCIADO_HOVER = fundoSuave('#ffe9c2', AMARELO, 30);
const iniciais = (nome: string) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase() || '?';

type Props = { botaoSx: object };

export default function BotaoAvisos({ botaoSx }: Props) {
  const { currentUser, authorizationProfile } = useAuth();
  const uid = currentUser?.uid;
  const navigate = useNavigate();
  const local = useLocation();
  const pagina = useCabecalhoPagina();
  const podeMarcar = usaWeb(authorizationProfile) && !ehAppMotorista();
  const [marcando, setMarcando] = useState<{ titulo: string; rota: string } | null>(null);
  const [marcacaoEnviada, setMarcacaoEnviada] = useState<string | null>(null);
  const [conversa, setConversa] = useState<string | null>(null);
  const [tarefasDaPagina, setTarefasDaPagina] = useState<{ caminho: string; titulo: string } | null>(null);
  const [push, setPush] = useState<EstadoPush | null>(null);
  const [lista, setLista] = useState<Aviso[]>([]);
  // Páginas silenciadas (avisos/{uid}.silenciadas): no sino, apagadas e fora do número; sem notificação do sistema.
  const [silenciadas, setSilenciadas] = useState<Record<string, string>>({});
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const [ancoraMais, setAncoraMais] = useState<HTMLElement | null>(null);
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const [busca, setBusca] = useState('');
  const [menuAviso, setMenuAviso] = useState<{ aviso: Aviso; x: number; y: number } | null>(null);
  const [erroReacao, setErroReacao] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) { setLista([]); return undefined; }
    return observarAvisos(uid, setLista);
  }, [uid]);
  useEffect(() => {
    if (!uid) { setSilenciadas({}); return undefined; }
    return observarSilenciadas(uid, setSilenciadas);
  }, [uid]);

  // Push: o estado deste navegador; ligado, renova o aparelho (o token do navegador pode mudar).
  useEffect(() => {
    if (!uid) return;
    let vivo = true;
    estadoPush().then((estado) => {
      if (!vivo) return;
      setPush(estado);
      if (estado === 'ligado') registrarAparelho(uid).catch(e => console.warn('[avisos] aparelho não registrado', e));
    });
    return () => { vivo = false; };
  }, [uid]);

  // Veio de uma notificação do sistema: marca o aviso como lido e tira o ?aviso= do endereço. Veio de uma marcação
  // (pelo sino, pela notificação ou numa nova guia): grava a abertura (só a primeira conta) e tira o ?marcacao=.
  useEffect(() => {
    const params = new URLSearchParams(local.search);
    const id = params.get('aviso');
    const marcacao = params.get('marcacao');
    if ((!id && !marcacao) || !uid) return;
    if (id) marcarAvisoComoLido(uid, id).catch(e => console.warn('[avisos] não marcado como lido', e));
    if (marcacao) {
      const via = params.get('via') === 'updog' ? 'updog' : 'aviso';
      registrarAberturaDaMarcacao(marcacao, uid, via).catch(() => { /* já aberta antes, ou não é de quem foi marcado */ });
      setConversa(marcacao);
    }
    params.delete('aviso');
    params.delete('marcacao');
    if (marcacao) params.delete('via');
    const resto = params.toString();
    navigate({ pathname: local.pathname, search: resto ? `?${resto}` : '', hash: local.hash }, { replace: true });
  }, [local.search, local.pathname, local.hash, uid, navigate]);

  const ligar = () => {
    if (uid) ligarPush(uid).then(setPush, e => { console.warn('[avisos] push não ligado', e); setPush('desligado'); });
  };

  const naoLidas = lista.filter(n => !n.lida && !(paginaDoAviso(n) in silenciadas)).length;
  const naoLidasSilenciadas = lista.filter(n => !n.lida && paginaDoAviso(n) in silenciadas).length;
  const fechar = () => { setAncoraMais(null); setAncora(null); };
  const abrir = (n: Aviso) => {
    fechar();
    if (uid && !n.lida) marcarAvisoComoLido(uid, n.id).catch(e => console.warn('[avisos] não marcado como lido', e));
    if (n.rota) navigate(n.rota);
  };
  const fecharMenuAviso = () => setMenuAviso(null);
  const alternarLida = (n: Aviso) => {
    fecharMenuAviso();
    if (!uid) return;
    (n.lida ? marcarAvisoComoNaoLido(uid, n.id) : marcarAvisoComoLido(uid, n.id)).catch(e => console.warn('[avisos] não alterado', e));
  };
  const abrirEmNovaGuia = (n: Aviso) => {
    fecharMenuAviso();
    if (!n.rota) return;
    window.open(n.rota, '_blank', 'noopener');
    if (uid && !n.lida) marcarAvisoComoLido(uid, n.id).catch(e => console.warn('[avisos] não marcado como lido', e));
  };
  // Clicar de novo no emoji que já é o meu tira a reação.
  const reagir = (n: Aviso, emoji: string) => {
    fecharMenuAviso();
    const meu = n.reacoes.find(r => r.uid === uid)?.emoji;
    setErroReacao(null);
    reagirAoAviso(n.id, meu === emoji ? null : emoji).catch(e => {
      console.warn('[avisos] reação não gravada', e);
      setErroReacao('Não foi possível reagir. Tente de novo.');
    });
  };
  const abrirMarcacao = () => {
    fechar();
    const titulo = pagina?.titulo?.trim() || (local.pathname === '/' ? 'Início' : local.pathname);
    setMarcando({ titulo, rota: rotaDaPagina(local.pathname, local.search) });
  };
  const abrirTarefasDaPagina = () => {
    fechar();
    const titulo = pagina?.titulo?.trim() || (local.pathname === '/' ? 'Início' : local.pathname);
    setTarefasDaPagina({ caminho: local.pathname, titulo });
  };
  const silenciar = (n: Aviso) => {
    fecharMenuAviso();
    if (!uid) return;
    const pagina = paginaDoAviso(n);
    const novas = { ...silenciadas };
    if (pagina in novas) delete novas[pagina];
    else novas[pagina] = nomeDaPagina(pagina, n);
    gravarSilenciadas(uid, novas).catch(e => console.warn('[avisos] página não silenciada', e));
  };
  const reativar = (pagina: string) => {
    setAncoraMais(null);
    if (!uid) return;
    const novas = { ...silenciadas };
    delete novas[pagina];
    gravarSilenciadas(uid, novas).catch(e => console.warn('[avisos] página não reativada', e));
  };
  const marcarTodos = () => {
    setAncoraMais(null);
    if (uid) marcarTodosComoLidos(uid).catch(e => console.warn('[avisos] não marcados como lidos', e));
  };
  const filtrados = filtrarAvisos(soNaoLidas ? lista.filter(n => !n.lida) : lista, busca, n => [n.deNome, n.titulo, n.local, n.mensagem]);
  const grupos = agruparAvisos(filtrados, new Date(), n => n.criadoEm);

  return (
    <>
      <Tooltip title="Avisos">
        <IconButton
          aria-label={`Avisos${naoLidas ? `: ${naoLidas} não lidos` : ''}${naoLidasSilenciadas ? `, ${naoLidasSilenciadas} de páginas silenciadas` : ''}`}
          onClick={(e) => setAncora(e.currentTarget)}
          sx={{ ...botaoSx, width: 40, height: 40, position: 'relative' }}
        >
          <Bell size={20} />
          {naoLidas > 0 && (
            <Box component="span" sx={{
              position: 'absolute', top: -5, right: -5, bgcolor: '#d83a52', color: '#fff', fontSize: 10, fontWeight: 700,
              minWidth: 18, height: 18, borderRadius: '9px', display: 'grid', placeItems: 'center', px: '4px', border: '2px solid var(--ledur-cabecalho)',
            }}>
              {naoLidas > 9 ? '9+' : naoLidas}
            </Box>
          )}
          {naoLidasSilenciadas > 0 && (
            <Box component="span" sx={{
              position: 'absolute', bottom: -5, right: -5, bgcolor: COR_SILENCIADO, color: '#12293B', fontSize: 10, fontWeight: 700,
              minWidth: 18, height: 18, borderRadius: '9px', display: 'grid', placeItems: 'center', px: '4px', border: '2px solid var(--ledur-cabecalho)',
            }}>
              {naoLidasSilenciadas > 9 ? '9+' : naoLidasSilenciadas}
            </Box>
          )}
        </IconButton>
      </Tooltip>
      <Popover
        open={Boolean(ancora)} anchorEl={ancora} onClose={fechar}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 460, maxWidth: 'calc(100vw - 16px)', maxHeight: 'min(620px, calc(100vh - 16px))', display: 'flex', flexDirection: 'column', overflow: 'hidden' } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, pl: 2.25, pr: 1.5, pt: 1.75, pb: 0.75 }}>
          <Typography component="h3" sx={{ fontSize: 22, fontWeight: 600, flex: 1 }}>Avisos</Typography>
          <Tooltip title="Mais opções">
            <IconButton size="small" aria-label="Mais opções dos avisos" onClick={(e) => setAncoraMais(e.currentTarget)}><MoreHorizontal size={18} /></IconButton>
          </Tooltip>
          <Tooltip title="Fechar">
            <IconButton size="small" aria-label="Fechar os avisos" onClick={fechar}><X size={18} /></IconButton>
          </Tooltip>
          <Menu anchorEl={ancoraMais} open={Boolean(ancoraMais)} onClose={() => setAncoraMais(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
            <MenuItem onClick={marcarTodos} sx={{ gap: 1, fontSize: 14 }}><CheckCheck size={15} />Marcar todos como lidos</MenuItem>
            {Object.keys(silenciadas).length > 0 && [
              <Typography key="titulo" sx={{ px: 2, pt: 1, pb: 0.5, fontSize: 12, color: 'text.secondary', borderTop: 1, borderColor: 'divider', mt: 0.5 }}>
                Páginas silenciadas
              </Typography>,
              ...Object.entries(silenciadas).sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([pagina, nome]) => (
                <MenuItem key={pagina} onClick={() => reativar(pagina)} sx={{ gap: 1, fontSize: 14 }} title={pagina}>
                  <Bell size={15} />Reativar {nome}
                </MenuItem>
              )),
            ]}
          </Menu>
        </Box>
        {podeMarcar && (
          <Box sx={{ display: 'flex', gap: 1, px: 2.25, pt: 0.5 }}>
            <Button variant="outlined" startIcon={<AtSign size={16} />} onClick={abrirMarcacao} sx={{ flex: '1 1 auto', whiteSpace: 'nowrap', fontSize: 13, px: 1.25 }}>
              Marcar alguém nesta página
            </Button>
            <Button variant="outlined" startIcon={<ListTodo size={16} />} onClick={abrirTarefasDaPagina} sx={{ flex: '1 1 auto', whiteSpace: 'nowrap', fontSize: 13, px: 1.25 }}>
              Tarefas da página
            </Button>
          </Box>
        )}
        {(push === 'desligado' || push === 'bloqueado') && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mx: 2.25, mt: 0.5, px: 1.5, py: 1, borderRadius: 2, bgcolor: FUNDO_AVISO, fontSize: 13 }}>
            <Box component="span" sx={{ flex: 1 }}>
              {push === 'desligado'
                ? 'Receba os avisos como notificação neste computador, mesmo com o sistema fechado.'
                : 'As notificações estão bloqueadas neste navegador. Para receber, libere em Notificações, no cadeado ao lado do endereço.'}
            </Box>
            {push === 'desligado' && <Button size="small" variant="contained" onClick={ligar} sx={{ flex: 'none' }}>Ativar</Button>}
          </Box>
        )}
        {erroReacao && <Typography variant="body2" color="error" sx={{ mx: 2.25, mt: 0.5 }}>{erroReacao}</Typography>}
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 12px', px: 2.25, pt: 1, pb: 1.5, borderBottom: 1, borderColor: 'divider' }}>
          <TextField
            size="small" placeholder="Buscar por pessoa, título ou local" value={busca} onChange={e => setBusca(e.target.value)}
            sx={{ flex: 1, minWidth: 0, '& input': { fontSize: 13 } }}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search size={15} /></InputAdornment> } }}
          />
          <FormControlLabel
            control={<Switch size="small" checked={soNaoLidas} onChange={e => setSoNaoLidas(e.target.checked)} />}
            label="Só não lidos" sx={{ m: 0, gap: 0.5, '& .MuiFormControlLabel-label': { fontSize: 13, whiteSpace: 'nowrap' } }}
          />
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.5, pt: 0.5, pb: 1.5 }}>
          {!grupos.length && (
            <Typography variant="body2" color="text.secondary" sx={{ px: 0.75, py: 2 }}>
              {busca.trim() ? 'Nenhum aviso encontrado.' : `Nenhum aviso${soNaoLidas ? ' não lido' : ''}.`}
            </Typography>
          )}
          {grupos.map(g => (
            <Box component="section" key={g.periodo}>
              <Typography component="h4" sx={{ m: '12px 6px 8px', fontSize: 14, fontWeight: 700 }}>{g.periodo}</Typography>
              {g.avisos.map(n => (
                <Cartao key={n.id} aviso={n} silenciado={paginaDoAviso(n) in silenciadas} onAbrir={() => abrir(n)} onMenu={(x, y) => setMenuAviso({ aviso: n, x, y })} />
              ))}
            </Box>
          ))}
        </Box>
      </Popover>
      <Menu
        open={Boolean(menuAviso)} onClose={fecharMenuAviso}
        anchorReference="anchorPosition" anchorPosition={menuAviso ? { top: menuAviso.y, left: menuAviso.x } : undefined}
        slotProps={{ paper: { sx: { minWidth: 230 } } }}
      >
        {menuAviso && [
          <MenuItem key="lida" onClick={() => alternarLida(menuAviso.aviso)} sx={{ gap: 1, fontSize: 14 }}>
            {menuAviso.aviso.lida ? <><Mail size={15} />Marcar como não lido</> : <><MailOpen size={15} />Marcar como lido</>}
          </MenuItem>,
          <MenuItem key="guia" disabled={!menuAviso.aviso.rota} onClick={() => abrirEmNovaGuia(menuAviso.aviso)} sx={{ gap: 1, fontSize: 14 }}>
            <ExternalLink size={15} />Abrir em nova guia
          </MenuItem>,
          <MenuItem key="silenciar" onClick={() => silenciar(menuAviso.aviso)} sx={{ gap: 1, fontSize: 14 }}>
            {paginaDoAviso(menuAviso.aviso) in silenciadas
              ? <><Bell size={15} />Reativar {silenciadas[paginaDoAviso(menuAviso.aviso)]}</>
              : <><BellOff size={15} />Silenciar {nomeDaPagina(paginaDoAviso(menuAviso.aviso), menuAviso.aviso)}</>}
          </MenuItem>,
          <Box key="reagir" sx={{ px: 1.5, pt: 1, pb: 0.5, borderTop: 1, borderColor: 'divider', mt: 0.5 }}>
            <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.5 }}>
              {menuAviso.aviso.grupo ? 'Reagir (todos do aviso veem)' : 'Este aviso não aceita reação'}
            </Typography>
            {menuAviso.aviso.grupo && (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.25, maxWidth: 220 }}>
                {EMOJIS_REACAO.map(emoji => {
                  const meu = menuAviso.aviso.reacoes.find(r => r.uid === uid)?.emoji === emoji;
                  return (
                    <IconButton
                      key={emoji} size="small" aria-label={`Reagir com ${emoji}`} title={meu ? 'Tirar a reação' : undefined}
                      onClick={() => reagir(menuAviso.aviso, emoji)}
                      sx={{ fontSize: 18, width: 34, height: 34, bgcolor: meu ? FUNDO_NAO_LIDO : undefined, outline: meu ? `1px solid ${AZUL}` : undefined }}
                    >
                      {emoji}
                    </IconButton>
                  );
                })}
              </Box>
            )}
          </Box>,
        ]}
      </Menu>
      {marcando && (
        <MarcarPaginaDialog
          aberto titulo={marcando.titulo} rota={marcando.rota} onFechar={() => setMarcando(null)}
          onEnviada={(n) => { setMarcando(null); setMarcacaoEnviada(n === 1 ? 'Marcação enviada para 1 pessoa.' : `Marcação enviada para ${n} pessoas.`); }}
        />
      )}
      {tarefasDaPagina && (
        <TarefasDaPaginaDialog
          caminho={tarefasDaPagina.caminho} titulo={tarefasDaPagina.titulo} onFechar={() => setTarefasDaPagina(null)}
          onAbrir={(id) => { setTarefasDaPagina(null); setConversa(id); }}
        />
      )}
      {conversa && uid && <ConversaMarcacao id={conversa} uid={uid} onFechar={() => setConversa(null)} />}
      <Snackbar
        open={Boolean(marcacaoEnviada)} autoHideDuration={4000} onClose={() => setMarcacaoEnviada(null)} message={marcacaoEnviada}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      />
    </>
  );
}

// Toque longo (celular) abre o mesmo menu do botão direito.
const TOQUE_LONGO_MS = 550;

function Cartao({ aviso: n, silenciado, onAbrir, onMenu }: { aviso: Aviso; silenciado: boolean; onAbrir: () => void; onMenu: (x: number, y: number) => void }) {
  const nome = n.deNome ?? '';
  const toque = useRef<{ timer: number; abriuMenu: boolean } | null>(null);
  const menuPeloMouse = (e: MouseEvent) => { e.preventDefault(); onMenu(e.clientX, e.clientY); };
  const inicioToque = (e: TouchEvent) => {
    const { clientX, clientY } = e.touches[0];
    const atual = { timer: 0, abriuMenu: false };
    atual.timer = window.setTimeout(() => { atual.abriuMenu = true; onMenu(clientX, clientY); }, TOQUE_LONGO_MS);
    toque.current = atual;
  };
  const fimToque = () => { if (toque.current) window.clearTimeout(toque.current.timer); };
  const clicar = () => {
    if (toque.current?.abriuMenu) { toque.current = null; return; }
    onAbrir();
  };
  const reacoes = resumoReacoes(n.reacoes);
  const duasLinhas = { display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden' } as const;
  return (
    <ButtonBase
      onClick={clicar}
      onContextMenu={menuPeloMouse}
      onTouchStart={inicioToque} onTouchEnd={fimToque} onTouchMove={fimToque}
      sx={{
        display: 'flex', alignItems: 'flex-start', gap: 1.25, width: '100%', textAlign: 'left', p: 1.5, mb: 1, borderRadius: 2,
        border: 1, borderColor: n.lida ? 'divider' : 'transparent',
        bgcolor: n.lida ? 'background.paper' : silenciado ? FUNDO_SILENCIADO : FUNDO_NAO_LIDO,
        '&:hover': { bgcolor: n.lida ? 'action.hover' : silenciado ? FUNDO_SILENCIADO_HOVER : FUNDO_NAO_LIDO_HOVER },
      }}
    >
      <Box sx={{ position: 'relative', flex: 'none', display: 'inline-flex' }}>
        <Avatar sx={{ width: 34, height: 34, fontSize: 13, bgcolor: nome ? corDe(nome) : 'primary.main' }}>{nome ? iniciais(nome) : <Bell size={16} />}</Avatar>
        {(n.tipo === 'mencao' || n.tipo === 'marcacao') && (
          <Box component="span" sx={{ position: 'absolute', right: -3, bottom: -3, width: 18, height: 18, borderRadius: '50%', bgcolor: AZUL, color: '#fff', display: 'grid', placeItems: 'center', border: '2px solid', borderColor: 'background.paper' }}>
            <AtSign size={11} />
          </Box>
        )}
      </Box>
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75, flex: 1, minWidth: 0, fontSize: 13 }}>
        <Box component="span" sx={duasLinhas}>{nome ? <><strong>{nome}</strong> {n.titulo}</> : <strong>{n.titulo}</strong>}</Box>
        {n.mensagem && <Box component="span" sx={{ ...duasLinhas, color: 'text.secondary' }}>{n.mensagem}</Box>}
        {n.local && (
          <Box component="span" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', '& svg': { flex: 'none' } }}>
            {n.area === 'friday' ? <LayoutGrid size={13} /> : n.tipo === 'marcacao' ? <MapPin size={13} /> : <Building2 size={13} />}{n.local}
          </Box>
        )}
        {reacoes.length > 0 && (
          <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
            {reacoes.map(r => (
              <Box key={r.emoji} component="span" title={r.nomes.join(', ')} sx={{ px: 0.75, py: 0.25, borderRadius: 3, bgcolor: 'action.hover', fontSize: 12, whiteSpace: 'nowrap' }}>
                {r.emoji} {r.nomes.join(', ')}
              </Box>
            ))}
          </Box>
        )}
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: 'none', color: 'text.secondary', fontSize: 12 }}>
        {silenciado && <Box component="span" title="Página silenciada" sx={{ display: 'inline-flex', color: COR_SILENCIADO }}><BellOff size={13} /></Box>}
        <small>{tempoRelativo(n.criadoEm)}</small>
        {!n.lida && <Box component="span" aria-label="Não lido" sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: silenciado ? COR_SILENCIADO : AZUL }} />}
      </Box>
    </ButtonBase>
  );
}
