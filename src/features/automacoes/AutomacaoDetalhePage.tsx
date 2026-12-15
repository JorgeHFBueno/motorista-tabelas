import { Fragment, useState, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import { Link as RouterLink, useParams } from 'react-router-dom';
import remarkGfm from 'remark-gfm';
import {
  Alert, Box, Button, Chip, CircularProgress, Collapse, Container, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Snackbar, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import {
  RESULTADOS, agendaTexto, automacaoPorId, corEtapa, dataBr, dataHoraBr, duracaoTexto, erroAlemDoResumo, execucoesTexto, trechoTexto, horaPrevista, porHorario, proximaExecucao, resultadoDe, rodadasDe,
  rotuloDaRodada, rotuloDe, type Automacao, type AvisoDoRobo, type Correcao, type Rodada,
} from './automacoes';
import { NOTA_DA_MAQUINA, linkDaFicha, notasDoRobo, semLinksDoObsidian } from './acervo';
import { comDetalhe } from './adaptar';
import { fecharProblema, useAgora, useCentral, useDestinos, useDetalhe, useProcessos } from './dados';
import ProcessosAcompanhados from './ProcessosAcompanhados';
import RoboLed from './RoboLed';
import { rostoDe } from './rostosLed';
import { FaixaHistorico } from './AutomacoesPage';
import './automacoes.css';

/**
 * /automacoes/:id (área automacoes): os detalhes técnicos de um robô: o que aconteceu e o que fazer (causa, passos, como
 * conferir, caso conhecido e o diagnóstico do chat, quando houver), as etapas e saídas da última rodada, o trecho do log,
 * as últimas 30 rodadas, a ficha técnica, as notas do acervo e as fichas do caderno de casos. O que o vigia ainda não mandou fica "a
 * confirmar". "Marcar como resolvido" fecha o problema (quem edita a área); a volta seguinte do vigia fica sabendo. O
 * "Pode fazer" é da fase 2.
 */
export default function AutomacaoDetalhePage() {
  const { id } = useParams();
  const central = useCentral(false); // o detalhe já lê as rodadas do robô
  const base = automacaoPorId(central.automacoes, id);
  const detalhe = useDetalhe(id, central.carregando ? null : `${base?.atual?.id ?? ''}|${base?.atual?.fim ?? ''}`);
  const { currentUser } = useAuth();
  const acompanhados = useProcessos(id, currentUser?.uid);
  // A cor do robô que aguarda o horário vem da última rodada: espera as rodadas para não piscar em cinza.
  if (central.carregando || (base && !base.atual && detalhe.carregando)) return <Stack alignItems="center" sx={{ py: 6 }}><CircularProgress /></Stack>;
  if (!base) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="warning" action={<Button component={RouterLink} to="/automacoes">Voltar</Button>}>Robô não encontrado na Central.</Alert>
      </Container>
    );
  }
  const doCadastro = (Array.isArray(central.cadastro?.robos) ? central.cadastro!.robos : []).find((r: { id: string }) => r.id === id);
  const a = { ...comDetalhe(base, detalhe.rodadas, detalhe.casos, doCadastro), correcoes: detalhe.correcoes, avisos: detalhe.avisos };
  return <Detalhe a={a} lista={central.automacoes} carregando={detalhe.carregando} erro={detalhe.erro} acompanhados={acompanhados} />;
}

const A_CONFIRMAR = 'a confirmar';

function Detalhe({ a, lista, carregando, erro, acompanhados }: {
  a: Automacao; lista: Automacao[]; carregando: boolean; erro: string | null; acompanhados: ReturnType<typeof useProcessos>;
}) {
  const agora = useAgora();
  const { authorizationProfile, currentUser } = useAuth();
  const podeFechar = editaArea(authorizationProfile, 'automacoes');
  const destinos = useDestinos();
  // O robô que acompanha processos (as licitações do portal_compras) mostra-os primeiro; a situação dele fica recolhida.
  const comProcessos = acompanhados.processos.length > 0;
  const [verRobo, setVerRobo] = useState(false);
  const eu = currentUser?.uid ? { uid: currentUser.uid, nome: authorizationProfile?.nome?.trim() || 'Sem nome' } : null;
  const [aviso, setAviso] = useState('');
  const [fechando, setFechando] = useState(false);
  const rodadas = rodadasDe(a);
  const proxima = proximaExecucao(a.agenda, agora);
  const res = RESULTADOS[resultadoDe(a)];
  const atual = a.atual;
  const notas = notasDoRobo(a.id);
  const correcoes = a.correcoes ?? [];
  const doProblema = correcoes.filter((c) => a.pendencia?.id && c.problema === a.pendencia.id);

  return (
    <>
      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Button component={RouterLink} to="/automacoes" startIcon={<ArrowBackRounded />} sx={{ mb: 1.5 }}>Central dos robôs</Button>
        {erro && <Alert severity="error" sx={{ mb: 2 }}>Não foi possível ler as rodadas e as fichas: {erro}</Alert>}

        <Paper variant="outlined" sx={{ borderWidth: 3, borderColor: res.cor, borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ sm: 'center' }}>
            <RoboLed modelo="monitor" rosto={rostoDe(a)} resultado={resultadoDe(a)} largura={150} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="h5" fontWeight={800}>{a.nome}</Typography>
                <Chip color={res.chip} label={rotuloDe(a)} sx={{ fontWeight: 700 }} />
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>{a.descricao}</Typography>
              {atual && <Typography fontWeight={700} sx={{ mt: 1, color: res.escura }}>{atual.resumo}</Typography>}
              {atual?.erro && erroAlemDoResumo(atual) && <Erro texto={atual.erro} />}
              <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                {atual?.trecho
                  ? <Info rotulo="Trecho atual" valor={trechoTexto(atual.trecho)} />
                  : <Info rotulo="Última rodada" valor={atual ? `${dataHoraBr(atual.inicio)} · ${atual.naoRodou ? 'não começou' : duracaoTexto(atual.inicio, atual.fim)}` : 'ainda sem leitura'} />}
                <Info rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
                <Info rotulo="Agenda" valor={agendaTexto(a.agenda)} />
                <Info rotulo="Tecnologia" valor={a.tecnologia ?? A_CONFIRMAR} />
                {atual?.registro && <Info rotulo="Registro" valor={atual.registro} />}
              </Stack>
              <FaixaHistorico rodadas={rodadas} />
            </Box>
          </Stack>
        </Paper>

        {comProcessos && (
          <ProcessosAcompanhados robo={a.id} processos={acompanhados.processos} erro={acompanhados.erro} uid={currentUser?.uid ?? null} eu={eu}
            destinos={destinos[a.id] ?? []} podeEscolher={podeFechar} />
        )}

        {a.pendencia && (
          <Paper variant="outlined" sx={(t) => ({ borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5, borderColor: res.paleta ? res.cor : 'warning.main', bgcolor: alpha(t.palette[res.paleta ?? 'warning'].main, 0.06) })}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 1.5 }}>
              <Box>
                <Typography variant="overline" sx={{ color: res.escura, fontWeight: 800 }}>Aguardando você</Typography>
                <Typography variant="h6" fontWeight={800}>{a.pendencia.titulo}</Typography>
              </Box>
              {podeFechar && a.pendencia.id && (
                <Button variant="outlined" startIcon={<CheckRounded />} onClick={() => setFechando(true)}>Marcar como resolvido</Button>
              )}
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {a.pendencia.abertoEm ? `Aberto em ${dataHoraBr(a.pendencia.abertoEm)}` : ''}
              {(a.problemasAbertos ?? 0) > 1 ? ` · mais ${(a.problemasAbertos ?? 0) - 1} problema(s) aberto(s) neste robô` : ''}
            </Typography>
            {a.pendencia.diagnostico?.texto && (
              <Secao titulo={`Diagnóstico${a.pendencia.diagnostico.por ? ` (${a.pendencia.diagnostico.por})` : ''}`}>
                <Texto>{a.pendencia.diagnostico.texto}</Texto>
              </Secao>
            )}
            {a.pendencia.causa && <Secao titulo="Causa"><Texto>{a.pendencia.causa}</Texto></Secao>}
            {a.pendencia.oQueFazer.length > 0 && (
              <Secao titulo="O que fazer">
                <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
                  {a.pendencia.oQueFazer.map((p) => <li key={p}><Texto>{p}</Texto></li>)}
                </Box>
              </Secao>
            )}
            {a.pendencia.comoConferir && <Secao titulo="Como conferir"><Texto>{a.pendencia.comoConferir}</Texto></Secao>}
            {a.pendencia.caso && <Secao titulo="Caso conhecido"><Typography variant="body2">{a.casos.find((c) => c.id === a.pendencia?.caso)?.nome ?? a.pendencia.caso}</Typography></Secao>}
            {doProblema.length > 0 && <Secao titulo="Correções feitas"><Correcoes lista={doProblema} /></Secao>}
            {!a.pendencia.causa && !a.pendencia.oQueFazer.length && !a.pendencia.diagnostico?.texto && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>Caso novo, ainda sem ficha nem diagnóstico: o chat do Samuel explica; o trecho do log está abaixo.</Typography>
            )}
          </Paper>
        )}

        {comProcessos && (
          <Button color="inherit" onClick={() => setVerRobo((v) => !v)} sx={{ mb: 1.5 }}
            endIcon={<ExpandMoreRounded sx={{ transform: verRobo ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />}>
            Situação do robô (rodadas, log, ficha técnica)
          </Button>
        )}
        <Collapse in={!comProcessos || verRobo} unmountOnExit>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, gap: 2.5, alignItems: 'start' }}>
          <Stack spacing={2.5} sx={{ minWidth: 0 }}>
            <Bloco titulo="Etapas da última rodada">
              {a.etapas.length === 0 ? <Vazio texto="Etapas a confirmar." /> : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow><TableCell>Etapa</TableCell><TableCell>Script</TableCell><TableCell sx={{ whiteSpace: 'nowrap' }}>Grava no ERP</TableCell><TableCell>Resultado</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                      {a.etapas.map((e) => (
                        <TableRow key={e.nome}>
                          <TableCell sx={{ fontWeight: 600 }}>{e.nome}</TableCell>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{e.script}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{e.grava ? 'Sim' : 'Não'}</TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={1} alignItems="center">
                              <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: corEtapa(e.resultado), flex: 'none' }} />
                              <span>{e.resumo}</span>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Bloco>

            {atual && atual.saidas.length > 0 && (
              <Bloco titulo="Saídas da rodada">
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.5 }}>
                  {atual.saidas.map((s) => (
                    <Box key={s.rotulo} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.25 }}>
                      <Typography variant="caption" color="text.secondary">{s.rotulo}</Typography>
                      <Typography fontWeight={800}>{s.valor}</Typography>
                    </Box>
                  ))}
                </Box>
              </Bloco>
            )}

            <Bloco titulo="Trecho do log">
              {atual?.log.length ? <pre className="aut-log">{atual.log.join('\n')}</pre> : <Vazio texto="Sem trecho de log ainda." />}
            </Bloco>

            <Bloco titulo="Últimas rodadas">
              {carregando ? <CircularProgress size={22} /> : rodadas.length === 0 ? <Vazio texto="Nenhuma rodada lida ainda." /> : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow><TableCell>Início</TableCell><TableCell>Duração</TableCell><TableCell>Resultado</TableCell><TableCell>Resumo</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                      {porHorario(rodadas).map((h, i) => (
                        <Fragment key={h.ultima.id ?? h.ultima.inicio}>
                          <LinhaRodada r={h.ultima} tentativa={h.anteriores.length ? h.anteriores.length + 1 : undefined} atual={i === 0 && Boolean(atual)} />
                          {h.anteriores.map((r, k) => <LinhaRodada key={r.id ?? r.inicio} r={r} tentativa={h.anteriores.length - k} anterior />)}
                        </Fragment>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              )}
            </Bloco>
          </Stack>

          <Stack spacing={2.5} sx={{ minWidth: 0 }}>
            <Bloco titulo="Ficha técnica">
              <Stack spacing={1.25}>
                <Info rotulo="Máquina" valor={a.maquina} />
                <Info rotulo="Tarefa no Agendador" valor={a.tarefa ?? A_CONFIRMAR} mono={Boolean(a.tarefa)} />
                <Info rotulo="Comando" valor={a.comando ?? A_CONFIRMAR} mono={Boolean(a.comando)} />
                <Info rotulo="Pasta" valor={a.pasta ?? A_CONFIRMAR} mono={Boolean(a.pasta)} />
                {a.relatorios && <Info rotulo="Relatórios" valor={a.relatorios} mono />}
                <Info rotulo="Log" valor={a.log ?? A_CONFIRMAR} mono={Boolean(a.log)} />
                <Info rotulo="Grava no ERP" valor={a.grava === undefined ? A_CONFIRMAR : a.grava ? 'Sim' : 'Não'} />
                {a.dependeDe?.length ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>Depende de</Typography>
                    <Stack direction="row" spacing={1}>
                      {a.dependeDe.map((d) => {
                        const dep = automacaoPorId(lista, d);
                        return dep && <Link key={d} component={RouterLink} to={`/automacoes/${d}`} variant="body2">{dep.nome}</Link>;
                      })}
                    </Stack>
                  </Box>
                ) : null}
                {a.tarefa && (
                  <Typography variant="body2" color="text.secondary">
                    Rodar à mão: <Box component="code" sx={{ fontSize: 12 }}>Start-ScheduledTask "{a.tarefa}"</Box>
                  </Typography>
                )}
              </Stack>
            </Bloco>

            <Bloco titulo="Acervo">
              <Stack spacing={0.75} alignItems="flex-start">
                {[...notas, NOTA_DA_MAQUINA].map((n) => <Link key={n.nome} href={n.link} target="_blank" rel="noreferrer" variant="body2">{n.nome}</Link>)}
                <Typography variant="caption" color="text.secondary">
                  {notas.length ? 'O que falta nesta ficha costuma estar na nota do robô.' : 'Este robô ainda não tem nota ligada à Central.'} A da máquina tem as tarefas e os horários. Abre no GitHub, para quem tem acesso ao acervo.
                </Typography>
              </Stack>
            </Bloco>

            {!comProcessos && a.avisos?.length ? <Bloco titulo="Avisos enviados"><Avisos lista={a.avisos} /></Bloco> : null}

            {correcoes.length > 0 && <Bloco titulo="Correções"><Correcoes lista={correcoes} /></Bloco>}

            <Bloco titulo="Caderno de casos">
              {a.casos.length === 0 ? <Vazio texto="Nenhuma ficha ligada a este robô." /> : (
                <Stack spacing={1.5}>
                  {a.casos.map((c) => (
                    <Box key={c.id ?? c.nome} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" spacing={1}>
                        <Typography variant="body2" fontWeight={800}>
                          {c.rascunho ? `${c.nome} (rascunho)` : <Link href={linkDaFicha(c.nome)} target="_blank" rel="noreferrer">{c.nome}</Link>}
                        </Typography>
                        {c.vezes !== undefined && (
                          <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                            {c.vezes} {c.vezes === 1 ? 'vez' : 'vezes'}{c.vezes > 0 && c.ultimaEm ? ` · última em ${dataBr(c.ultimaEm)}` : ''}
                          </Typography>
                        )}
                      </Stack>
                      {c.sintoma && <Secao titulo="Sintoma"><Texto>{c.sintoma}</Texto></Secao>}
                      {c.causa && <Secao titulo="Causa"><Texto>{c.causa}</Texto></Secao>}
                      {c.solucao && <Secao titulo="Conserto"><Texto>{c.solucao}</Texto></Secao>}
                      {c.comando && <Secao titulo="Comando"><Box component="code" sx={{ fontSize: 12, wordBreak: 'break-word' }}>{c.comando}</Box></Secao>}
                      {c.comoConferir && <Secao titulo="Como conferir"><Texto>{c.comoConferir}</Texto></Secao>}
                      {c.autonomia && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>Autonomia: {c.autonomia}</Typography>}
                    </Box>
                  ))}
                </Stack>
              )}
            </Bloco>
          </Stack>
        </Box>
        </Collapse>
      </Container>

      {fechando && a.pendencia?.id && (
        <FecharProblema titulo={a.pendencia.titulo}
          onCancelar={() => setFechando(false)}
          onConfirmar={async (nota) => {
            try {
              await fecharProblema(a.pendencia!.id!, { uid: currentUser?.uid ?? '', nome: authorizationProfile?.nome?.trim() || 'Sem nome' }, nota);
              setAviso('Problema resolvido. Na próxima volta, o vigia fica sabendo.');
            } catch (e) {
              setAviso(`Não foi possível fechar: ${e instanceof Error ? e.message : String(e)}`);
            }
            setFechando(false);
          }} />
      )}
      <Snackbar open={Boolean(aviso)} autoHideDuration={6000} onClose={() => setAviso('')} message={aviso} />
    </>
  );
}

/** Uma rodada. As tentativas anteriores do mesmo horário ficam recuadas, debaixo da última. */
function LinhaRodada({ r, tentativa, atual = false, anterior = false }: { r: Rodada; tentativa?: number; atual?: boolean; anterior?: boolean }) {
  const prevista = horaPrevista(r);
  const detalhe = [tentativa && `${tentativa}ª tentativa`, !anterior && prevista && `previsto ${prevista}`].filter(Boolean).join(' · ');
  return (
    <TableRow selected={atual}>
      <TableCell sx={{ whiteSpace: 'nowrap', ...(anterior && { pl: 4 }) }}>
        {dataHoraBr(r.inicio)}
        {detalhe && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{detalhe}</Typography>}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {r.trecho ? execucoesTexto(r.trecho.execucoes) : r.naoRodou ? '—' : duracaoTexto(r.inicio, r.fim)}
        {r.trecho && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>até {r.trecho.desde.slice(0, 10) === r.trecho.ultima.slice(0, 10) ? r.trecho.ultima.slice(11, 16) : dataHoraBr(r.trecho.ultima)}</Typography>}
      </TableCell>
      <TableCell><Chip size="small" color={r.rodando ? 'info' : RESULTADOS[r.resultado].chip} label={rotuloDaRodada(r)} />
        {r.revisao && (
          <Typography variant="caption" color={r.revisao.confere ? 'text.secondary' : 'warning.dark'} sx={{ display: 'block', mt: 0.25, whiteSpace: 'nowrap' }}>
            {r.revisao.confere ? 'Revisado pelo chat' : 'Revisado: não conferia'}
          </Typography>
        )}
      </TableCell>
      <TableCell>
        {r.resumo}{r.erro && erroAlemDoResumo(r) && <Erro texto={r.erro} />}
        {r.revisao?.nota && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>Revisão: {r.revisao.nota}</Typography>}
      </TableCell>
    </TableRow>
  );
}

/** Os consertos de código, do mais novo para o mais antigo, com o link do commit (abre para quem tem acesso ao repositório). */
function Correcoes({ lista }: { lista: Correcao[] }) {
  return (
    <Stack spacing={1.25}>
      {lista.map((c) => (
        <Box key={c.id}>
          <Typography variant="body2">{c.descricao}</Typography>
          <Typography variant="caption" color="text.secondary">
            {c.em ? `${dataHoraBr(c.em)} · ` : ''}{c.repositorio} {c.link ? <Link href={c.link} target="_blank" rel="noreferrer">{c.commit}</Link> : c.commit}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}

/** Os últimos avisos que o robô mandou ao sino, do mais novo para o mais antigo; o link abre fora da WEB (no portal). */
function Avisos({ lista }: { lista: AvisoDoRobo[] }) {
  return (
    <Stack spacing={1.25}>
      {lista.map((v) => (
        <Box key={v.id}>
          <Typography variant="body2" fontWeight={700}>{v.link ? <Link href={v.link} target="_blank" rel="noreferrer">{v.titulo}</Link> : v.titulo}</Typography>
          {v.texto && <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>{v.texto}</Typography>}
          <Typography variant="caption" color="text.secondary">
            {v.em ? dataHoraBr(v.em) : ''}{v.em ? ' · ' : ''}{v.avisados === 1 ? '1 pessoa avisada' : `${v.avisados} pessoas avisadas`}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}

/** A linha de erro que o robô registrou. */
function Erro({ texto }: { texto: string }) {
  return <Typography component="code" sx={{ display: 'block', mt: 0.5, fontFamily: 'monospace', fontSize: 12, color: 'error.dark', wordBreak: 'break-word' }}>{texto}</Typography>;
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, p: { xs: 2, md: 2.5 } }}>
      <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>{titulo}</Typography>
      {children}
    </Paper>
  );
}

function Vazio({ texto }: { texto: string }) {
  return <Typography variant="body2" color="text.secondary">{texto}</Typography>;
}

/** Texto das fichas e do diagnóstico, escrito em Markdown no acervo (listas, negrito e código). */
function Texto({ children }: { children: string }) {
  return <Box className="aut-texto"><Markdown remarkPlugins={[remarkGfm]}>{semLinksDoObsidian(children)}</Markdown></Box>;
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography variant="caption" fontWeight={800} sx={{ display: 'block', textTransform: 'uppercase', letterSpacing: 0.4 }}>{titulo}</Typography>
      {children}
    </Box>
  );
}

function Info({ rotulo, valor, mono = false }: { rotulo: string; valor: string; mono?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block' }}>{rotulo}</Typography>
      <Typography variant="body2" fontWeight={600} color={valor === A_CONFIRMAR ? 'text.secondary' : undefined}
        sx={mono ? { fontFamily: 'monospace', fontSize: 12.5, wordBreak: 'break-all' } : undefined}>{valor}</Typography>
    </Box>
  );
}

function FecharProblema({ titulo, onCancelar, onConfirmar }: { titulo: string; onCancelar: () => void; onConfirmar: (nota: string) => Promise<void> }) {
  const [nota, setNota] = useState('');
  const [salvando, setSalvando] = useState(false);
  return (
    <Dialog open onClose={onCancelar} fullWidth maxWidth="sm">
      <DialogTitle>Marcar como resolvido</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>{titulo}</Typography>
        <TextField label="O que foi feito (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} fullWidth multiline minRows={2}
          inputProps={{ maxLength: 500 }} helperText="Vai junto para o vigia, que soma a ocorrência na ficha do caso." />
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancelar} disabled={salvando}>Cancelar</Button>
        <Button variant="contained" disabled={salvando} onClick={async () => { setSalvando(true); await onConfirmar(nota); }}>Resolvido</Button>
      </DialogActions>
    </Dialog>
  );
}
