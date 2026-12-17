import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Box, ButtonBase, Card, CardActionArea, Chip, Collapse, Link, Skeleton, Stack, Typography } from '@mui/material';
import NotificationsNoneRoundedIcon from '@mui/icons-material/NotificationsNoneRounded';
import EventOutlinedIcon from '@mui/icons-material/EventOutlined';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import KeyboardArrowUpRoundedIcon from '@mui/icons-material/KeyboardArrowUpRounded';
import novidades from 'virtual:novidades';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea, veArea } from '../../services/credenciais';
import { marcarAvisoComoLido, observarAvisos } from '../../services/avisos';
import { tempoRelativo, type Aviso } from '../../services/avisosCore';
import { entraNoFriday } from '../friday-gestao-interna/acesso';
import { novidadesPara, type Novidade } from './novidadesCore';
import { COR_LANCAMENTO, LANCAMENTOS, lancamentosPara, marcarVisto, semCommitsDeLancamentos, type Lancamento } from './lancamentos';
import TutorialLancamento from './TutorialLancamento';
import { prazosProximos, type Prazo } from './prazosCore';
import { claroEscuro, fundoSuave, TEXTO_MARINHO } from '../../theme/cores';

// Painel do topo da Home (2026-11-30): à esquerda, "Para você" (últimos avisos do sino e prazos próximos do Friday);
// à direita, "Novidades" (patch notes tirados dos commits no build). The Manuscript, 01_ROTAS_E_NAVEGACAO.md (Home).
// Desde 2026-12-03, a primeira coluna é "Meus projetos" para quem é responsável de alguma etapa dos Projetos
// estratégicos (gestao-projetos); para os demais, continua "Avisos" (os avisos seguem no sino). A barra passou a se chamar
// "Projetos, prazos e novidades" (pedido do responsável, 2026-12-03).

const QUANTOS = 4;
// Azul-marinho da Ledur, como o card do ERP e do Motorista (no modo noturno, o azul claro do tema, como lá).
const COR = {
  fundo: fundoSuave('#EEF2F6', '#8DB8DE'),
  destaque: claroEscuro('#12293B', '#8DB8DE'),
  hover: claroEscuro('#12293B14', 'rgb(141 184 222 / 0.08)'),
  borda: claroEscuro('#12293B40', 'rgb(141 184 222 / 0.25)'),
};
// Aberto (^) ou recolhido (>): a escolha fica neste navegador. Recolhido, nada é lido (nem os prazos do Friday).
// Sem escolha salva: aberto no computador e recolhido no celular (tela abaixo de 600 px, onde ele fica embaixo das áreas).
const CHAVE_ABERTO = 'ledur:painel-inicio-aberto';
const celular = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 599.95px)').matches;
const lerAberto = () => {
  let salvo: string | null = null;
  try { salvo = localStorage.getItem(CHAVE_ABERTO); } catch { /* sem escolha salva */ }
  return salvo === '1' ? true : salvo === '0' ? false : !celular();
};
// Prazos: lidos de novo no máximo a cada 15 minutos por aba (são várias leituras do Friday). Meus projetos, idem.
const VALIDADE_PRAZOS = 15 * 60 * 1000;

const linhaSx = {
  display: 'flex', alignItems: 'flex-start', gap: 1, width: '100%', textAlign: 'left', borderRadius: 1, px: 1, py: 0.75,
  '&:hover, &:focus-visible': { bgcolor: 'action.hover' },
} as const;
const duasLinhas = { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const;
const dataCurta = (iso: string) => { const [, m, d] = iso.split('-'); return `${d}/${m}`; };

function Secao({ icone, titulo, acao, children }: { icone: ReactNode; titulo: string; acao?: ReactNode; children: ReactNode }) {
  return (
    <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 1, color: TEXTO_MARINHO }}>
        <Box sx={{ display: 'flex', color: 'secondary.main', '& svg': { fontSize: 20 } }}>{icone}</Box>
        <Typography sx={{ fontWeight: 700, fontSize: 15, flex: 1 }}>{titulo}</Typography>
        {acao}
      </Stack>
      {children}
    </Stack>
  );
}

const Vazio = ({ children }: { children: ReactNode }) => <Typography variant="body2" color="text.secondary" sx={{ px: 1, py: 0.75 }}>{children}</Typography>;
const Carregando = () => <Stack sx={{ px: 1 }}>{[0, 1, 2].map((i) => <Skeleton key={i} height={28} />)}</Stack>;

function Avisos({ uid }: { uid: string }) {
  const navigate = useNavigate();
  const [lista, setLista] = useState<Aviso[] | null>(null);
  // A mesma consulta do sino (os 50 mais recentes): o Firestore aproveita a mesma escuta, sem leituras a mais.
  useEffect(() => observarAvisos(uid, setLista), [uid]);
  const abrir = (n: Aviso) => {
    if (!n.lida) marcarAvisoComoLido(uid, n.id).catch((e) => console.warn('[avisos] não marcado como lido', e));
    if (n.rota) navigate(n.rota);
  };
  return (
    <Secao icone={<NotificationsNoneRoundedIcon />} titulo="Avisos">
      {!lista ? <Carregando /> : !lista.length ? <Vazio>Nenhum aviso.</Vazio> : lista.slice(0, QUANTOS).map((n) => (
        <ButtonBase key={n.id} onClick={() => abrir(n)} sx={linhaSx}>
          <Box sx={{ width: 8, height: 8, mt: 0.9, flexShrink: 0, borderRadius: '50%', bgcolor: n.lida ? 'transparent' : 'secondary.main' }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={{ ...duasLinhas, fontWeight: n.lida ? 400 : 600 }}>
              {n.deNome ? <><strong>{n.deNome}</strong> {n.titulo}</> : n.titulo}
            </Typography>
            <Typography variant="caption" color="text.secondary">{tempoRelativo(n.criadoEm)}{n.local ? ` · ${n.local}` : ''}</Typography>
          </Box>
        </ButtonBase>
      ))}
    </Secao>
  );
}

/** Linha de Meus projetos, já resumida (vai para o sessionStorage). */
type LinhaProjeto = { id: number; nome: string; etapa: string | null; prazo: string | null; atrasada: boolean };

/** Meus projetos (2026-12-03): os projetos em que a pessoa é responsável; sem nenhum (ou se a leitura falhar), os Avisos. */
function MeusProjetosOuAvisos({ uid }: { uid: string }) {
  const navigate = useNavigate();
  const [lista, setLista] = useState<LinhaProjeto[] | null>(null);
  useEffect(() => {
    const chave = `ledur:projetos-home:${uid}`;
    try {
      const salvo = JSON.parse(sessionStorage.getItem(chave) ?? 'null') as { em: number; lista: LinhaProjeto[] } | null;
      if (salvo && Date.now() - salvo.em < VALIDADE_PRAZOS) { setLista(salvo.lista); return; }
    } catch { /* sem cache */ }
    let vivo = true;
    // Uma consulta: 1 leitura (no mínimo) mais 1 por projeto da pessoa.
    Promise.all([import('../gestao-projetos/projetosDados'), import('../gestao-projetos/projetosDominio')])
      .then(async ([dados, dominio]) => {
        const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
        return dominio.meusProjetos(await dados.lerMeusProjetos(uid), uid, hoje).map(({ projeto, proxima, atrasada }) => ({
          id: projeto.id, nome: projeto.nome, etapa: proxima?.etapa ?? null, prazo: proxima && dominio.ehData(proxima.prazo) ? proxima.prazo : null, atrasada,
        }));
      })
      .then((linhas) => {
        try { sessionStorage.setItem(chave, JSON.stringify({ em: Date.now(), lista: linhas })); } catch { /* só nesta visita */ }
        if (vivo) setLista(linhas);
      })
      .catch((e) => { console.warn('[home] projetos indisponíveis', e); if (vivo) setLista([]); });
    return () => { vivo = false; };
  }, [uid]);
  if (!lista) return <Secao icone={<FlagOutlinedIcon />} titulo="Meus projetos"><Carregando /></Secao>;
  if (!lista.length) return <Avisos uid={uid} />;
  return (
    <Secao icone={<FlagOutlinedIcon />} titulo="Meus projetos" acao={<Link component="button" type="button" underline="hover" sx={{ fontSize: 13 }} onClick={() => navigate('/gestao/projetos')}>Ver todos</Link>}>
      {lista.slice(0, QUANTOS).map((p) => (
        <ButtonBase key={p.id} onClick={() => navigate('/gestao/projetos')} sx={linhaSx}>
          <Typography variant="caption" sx={{ flexShrink: 0, mt: 0.25, minWidth: 40, fontWeight: 700, color: p.atrasada ? 'error.main' : 'text.secondary' }}>
            {p.prazo ? dataCurta(p.prazo) : '—'}
          </Typography>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={duasLinhas}>{p.id}. {p.nome}</Typography>
            <Typography variant="caption" color={p.atrasada ? 'error.main' : 'text.secondary'} noWrap component="div">
              {p.etapa ? `${p.atrasada ? 'Atrasada · ' : ''}${p.etapa}` : 'Suas etapas estão concluídas'}
            </Typography>
          </Box>
        </ButtonBase>
      ))}
    </Secao>
  );
}

function Prazos({ uid }: { uid: string }) {
  const [lista, setLista] = useState<Prazo[] | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    const chave = `ledur:prazos-home:${uid}`;
    try {
      const salvo = JSON.parse(sessionStorage.getItem(chave) ?? 'null') as { em: number; lista: Prazo[] } | null;
      if (salvo && Date.now() - salvo.em < VALIDADE_PRAZOS) { setLista(salvo.lista); return; }
    } catch { /* sem cache */ }
    let vivo = true;
    // O Friday só carrega aqui, depois dos cards (a Home não espera por ele).
    import('../friday-gestao-interna/api')
      .then(({ meuTrabalho }) => meuTrabalho())
      .then((itens) => {
        const proximos = prazosProximos(itens);
        try { sessionStorage.setItem(chave, JSON.stringify({ em: Date.now(), lista: proximos })); } catch { /* só nesta visita */ }
        if (vivo) setLista(proximos);
      })
      .catch((e) => { console.warn('[home] prazos do Friday indisponíveis', e); if (vivo) setErro(true); });
    return () => { vivo = false; };
  }, [uid]);
  return (
    <Secao icone={<EventOutlinedIcon />} titulo="Prazos do Friday" acao={<Link href="/friday/meu-trabalho" underline="hover" sx={{ fontSize: 13 }}>Meu trabalho</Link>}>
      {erro ? <Vazio>Não foi possível ler os prazos agora.</Vazio> : !lista ? <Carregando /> : !lista.length ? <Vazio>Nada atrasado nem nos próximos 7 dias.</Vazio> : lista.slice(0, QUANTOS).map((p) => (
        <ButtonBase key={p.id} href={p.rota} sx={linhaSx}>
          <Typography variant="caption" sx={{ flexShrink: 0, mt: 0.25, minWidth: 40, fontWeight: 700, color: p.atrasado ? 'error.main' : p.hoje ? 'success.main' : 'text.secondary' }}>
            {p.hoje ? 'Hoje' : dataCurta(p.data)}
          </Typography>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" sx={duasLinhas}>{p.nome}</Typography>
            <Typography variant="caption" color={p.atrasado ? 'error.main' : 'text.secondary'} noWrap component="div">
              {p.atrasado ? `${p.diasAtraso} d atrasado · ` : ''}{p.quadro}
            </Typography>
          </Box>
        </ButtonBase>
      ))}
    </Secao>
  );
}

const ROTULO_TIPO: Record<Novidade['tipo'], string> = { novo: 'Novo', correcao: 'Correção', melhoria: 'Melhoria' };

// Lançamentos (2026-12-08) ficam fixos no topo, com a etiqueta laranja "Novo recurso" e o "Como usar"; abaixo, menores,
// as novidades automáticas dos commits (correções e melhorias incluídas).
function Novidades({ lista, lancamentos, onComoUsar }: { lista: Novidade[]; lancamentos: Lancamento[]; onComoUsar: (l: Lancamento) => void }) {
  return (
    <Secao icone={<AutoAwesomeOutlinedIcon />} titulo="Novidades">
      {!lista.length && !lancamentos.length ? <Vazio>Sem novidades por enquanto.</Vazio> : (
        <Box sx={{ maxHeight: 236, overflowY: 'auto', pr: 0.5 }}>
          {lancamentos.map((l) => (
            <Box key={l.id} sx={{ px: 1, py: 1, mb: 0.5, borderRadius: 1.5, borderLeft: `3px solid ${COR_LANCAMENTO}`, bgcolor: fundoSuave('#FDF6EA', '#E79A25', 14) }}>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25 }}>
                <Typography variant="caption" color="text.secondary">{dataCurta(l.data)}</Typography>
                <Chip size="small" label="Novo recurso" sx={{ height: 18, fontSize: 11, fontWeight: 700, bgcolor: COR_LANCAMENTO, color: '#1F1300' }} />
              </Stack>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>{l.titulo}</Typography>
              <Typography variant="caption" color="text.secondary" sx={{ ...duasLinhas, display: '-webkit-box' }}>{l.resumo}</Typography>
              <Link component="button" underline="hover" onClick={() => onComoUsar(l)} sx={{ fontSize: 13, fontWeight: 700, mt: 0.25 }}>Como usar</Link>
            </Box>
          ))}
          {lista.map((n, i) => (
            <Box key={i} sx={{ px: 1, py: 0.6, borderTop: i || lancamentos.length ? '1px solid' : 'none', borderColor: 'divider' }}>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25 }}>
                <Typography variant="caption" color="text.secondary">{dataCurta(n.data)}</Typography>
                <Chip size="small" label={n.etiqueta} sx={{ height: 18, fontSize: 11 }} />
                {n.tipo !== 'novo' && <Typography variant="caption" color="text.secondary">{ROTULO_TIPO[n.tipo]}</Typography>}
              </Stack>
              <Typography variant="body2" sx={{ ...duasLinhas, fontSize: 13 }} title={n.texto}>{n.texto}</Typography>
            </Box>
          ))}
        </Box>
      )}
    </Secao>
  );
}

export default function PainelInicio() {
  const { currentUser, authorizationProfile } = useAuth();
  const uid = currentUser?.uid;
  const friday = entraNoFriday(authorizationProfile);
  const meusLancamentos = useMemo(() => lancamentosPara(LANCAMENTOS, (area) => veArea(authorizationProfile, area), (area) => editaArea(authorizationProfile, area)), [authorizationProfile]);
  const minhas = useMemo(() => semCommitsDeLancamentos(novidadesPara(novidades, (area) => veArea(authorizationProfile, area)), LANCAMENTOS), [authorizationProfile]);
  const [tutorial, setTutorial] = useState<Lancamento | null>(null);
  const comoUsar = (l: Lancamento) => { marcarVisto(l.id); setTutorial(l); };
  const [aberto, setAberto] = useState(lerAberto);
  const alternar = () => setAberto((a) => {
    try { localStorage.setItem(CHAVE_ABERTO, a ? '0' : '1'); } catch { /* só nesta visita */ }
    return !a;
  });
  if (!uid) return null;
  // No estilo dos cards das áreas (faixa no topo, fundo claro, ícone, título e seta): recolhido é só a barra, na largura
  // toda; aberto, o mesmo quadro mostra os avisos, os prazos e as novidades embaixo dela.
  return (
    <Card elevation={1}>
      <CardActionArea onClick={alternar} aria-expanded={aberto} aria-controls="painel-inicio"
        sx={{ height: { xs: 44, sm: 46 }, bgcolor: COR.fundo, borderTop: `3px solid ${COR.destaque}`, '&:hover': { bgcolor: COR.hover } }}>
        <Stack direction="row" alignItems="center" justifyContent="center" spacing={1} sx={{ height: '100%', color: TEXTO_MARINHO }}>
          <Box sx={{ display: 'flex', color: COR.destaque }}><DashboardOutlinedIcon fontSize="small" /></Box>
          <Typography sx={{ fontWeight: 700, fontSize: { xs: 13, sm: 14 } }}>Projetos, prazos e novidades</Typography>
          {aberto ? <KeyboardArrowUpRoundedIcon fontSize="small" /> : <ChevronRightRoundedIcon fontSize="small" />}
        </Stack>
      </CardActionArea>
      <Collapse in={aberto} timeout="auto" unmountOnExit>
        <Box id="painel-inicio" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '2fr 1fr' }, gap: 1.5, p: 1.5, bgcolor: COR.fundo }}>
          <Card variant="outlined" sx={{ p: 1.5, borderColor: COR.borda, borderRadius: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <MeusProjetosOuAvisos uid={uid} />
              {friday && <Prazos uid={uid} />}
            </Stack>
          </Card>
          <Card variant="outlined" sx={{ p: 1.5, borderColor: COR.borda, borderRadius: 2 }}>
            <Novidades lista={minhas} lancamentos={meusLancamentos} onComoUsar={comoUsar} />
          </Card>
        </Box>
      </Collapse>
      <TutorialLancamento lancamento={tutorial} onClose={() => setTutorial(null)} />
    </Card>
  );
}
