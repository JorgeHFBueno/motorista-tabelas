import { useMemo, useState, type ReactNode } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Container, Link, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import { useAuth } from '../../../contexts/AuthContext';
import { veArea } from '../../../services/credenciais';
import {
  RESULTADOS, agendaTexto, agoraBrasilia, automacaoPorId, corEtapa, dataHoraBr, duracaoTexto, preencher, proximaExecucao, rodadasDe, type Automacao,
} from './automacoes';
import RoboEstado from './RoboEstado';
import { FaixaHistorico } from './TesteAutomacoesPage';
import './automacoes.css';

/**
 * /testes/automacoes/:id (2026-12-10, esqueleto): os detalhes técnicos de uma automação: o que aconteceu e o que fazer
 * (causa, passos, como conferir, caso conhecido), as etapas e saídas da última rodada, o trecho do log, o histórico, a ficha
 * técnica e o caderno de casos. "Pode fazer" e "Marcar como resolvido" só avisam o que fariam na produção.
 */
const QUADRO_FRIDAY = '/friday/quadros/1796929614072924';

export default function TesteAutomacaoDetalhePage() {
  const { id } = useParams();
  const a = automacaoPorId(id);
  if (!a) {
    return (
      <Container maxWidth="md" sx={{ py: 4 }}>
        <Alert severity="warning" action={<Button component={RouterLink} to="/testes/automacoes">Voltar</Button>}>Automação não encontrada.</Alert>
      </Container>
    );
  }
  return <Detalhe a={a} />;
}

function Detalhe({ a }: { a: Automacao }) {
  const { authorizationProfile } = useAuth();
  const veFriday = veArea(authorizationProfile, 'friday');
  const [agora] = useState(agoraBrasilia);
  const [aviso, setAviso] = useState('');
  const rodadas = useMemo(() => rodadasDe(a, agora), [a, agora]);
  const ultima = rodadas[0];
  const proxima = proximaExecucao(a.agenda, agora);
  const res = RESULTADOS[a.atual.resultado];
  const temGravacaoParada = a.etapas.some((e) => e.grava && e.resultado === 'pulada');

  return (
    <>
      <div className="aut-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Teste de interface · Central dos robôs</strong>
        <span>Dados fictícios, em memória: os botões só dizem o que fariam.</span>
      </div>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Button component={RouterLink} to="/testes/automacoes" startIcon={<ArrowBackRounded />} sx={{ mb: 1.5 }}>Central dos robôs</Button>

        <Paper variant="outlined" sx={{ borderWidth: 3, borderColor: `${res.cor}.main`, borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ sm: 'center' }}>
            <RoboEstado resultado={a.atual.resultado} dormindo={a.atual.naoRodou} tamanho={150} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="h5" fontWeight={800}>{a.nome}</Typography>
                <Chip color={res.cor} label={a.atual.naoRodou ? 'Não rodou' : res.rotulo} sx={{ fontWeight: 700 }} />
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>{a.descricao}</Typography>
              <Typography fontWeight={700} sx={{ mt: 1, color: a.atual.resultado === 'ok' ? 'text.primary' : `${res.cor}.dark` }}>{a.atual.resumo}</Typography>
              <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                <Info rotulo="Última rodada" valor={`${dataHoraBr(ultima.inicio)} · ${a.atual.naoRodou ? 'não começou' : duracaoTexto(ultima.inicio, ultima.fim)}`} />
                <Info rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
                <Info rotulo="Agenda" valor={agendaTexto(a.agenda)} />
                <Info rotulo="Tecnologia" valor={a.tecnologia} />
              </Stack>
              <FaixaHistorico rodadas={rodadas} />
            </Box>
          </Stack>
        </Paper>

        {a.pendencia && (
          <Paper variant="outlined" sx={(t) => ({ borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5, borderColor: `${res.cor}.main`, bgcolor: alpha(t.palette[res.cor].main, 0.06) })}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 1.5 }}>
              <Box>
                <Typography variant="overline" sx={{ color: `${res.cor}.dark`, fontWeight: 800 }}>{a.pendencia.aguardandoVoce ? 'Aguardando você' : 'Problema aberto'}</Typography>
                <Typography variant="h6" fontWeight={800}>{a.pendencia.titulo}</Typography>
              </Box>
              <Stack direction="row" spacing={1}>
                {temGravacaoParada && (
                  <Button variant="contained" color="success" startIcon={<PlayArrowRounded />}
                    onClick={() => setAviso('Na produção, o robô receberia o "Pode fazer" e rodaria as etapas que gravam no ERP.')}>
                    Pode fazer
                  </Button>
                )}
                <Button variant="outlined" startIcon={<CheckRounded />}
                  onClick={() => setAviso('Na produção, a pendência iria para Resolvidos, com quem marcou e quando.')}>
                  Marcar como resolvido
                </Button>
              </Stack>
            </Stack>
            <Secao titulo="Causa"><Typography variant="body2">{a.pendencia.causa}</Typography></Secao>
            <Secao titulo="O que fazer">
              <Box component="ol" sx={{ m: 0, pl: 2.5 }}>
                {a.pendencia.oQueFazer.map((p) => <Typography key={p} component="li" variant="body2" sx={{ mb: 0.5 }}>{p}</Typography>)}
              </Box>
            </Secao>
            <Secao titulo="Como conferir"><Typography variant="body2">{a.pendencia.comoConferir}</Typography></Secao>
            {a.pendencia.caso && <Secao titulo="Caso conhecido"><Typography variant="body2">{a.pendencia.caso}</Typography></Secao>}
          </Paper>
        )}

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '3fr 2fr' }, gap: 2.5, alignItems: 'start' }}>
          <Stack spacing={2.5} sx={{ minWidth: 0 }}>
            <Bloco titulo="Etapas da última rodada">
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
            </Bloco>

            {a.atual.saidas.length > 0 && (
              <Bloco titulo="Saídas da rodada">
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1.5 }}>
                  {a.atual.saidas.map((s) => (
                    <Box key={s.rotulo} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.25 }}>
                      <Typography variant="caption" color="text.secondary">{s.rotulo}</Typography>
                      <Typography fontWeight={800}>{s.valor}</Typography>
                    </Box>
                  ))}
                </Box>
              </Bloco>
            )}

            <Bloco titulo="Trecho do log">
              <pre className="aut-log">{a.atual.log.map((l) => preencher(l, ultima.inicio)).join('\n')}</pre>
            </Bloco>

            <Bloco titulo="Histórico de rodadas">
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow><TableCell>Início</TableCell><TableCell>Duração</TableCell><TableCell>Resultado</TableCell><TableCell>Resumo</TableCell></TableRow>
                  </TableHead>
                  <TableBody>
                    {rodadas.map((r, i) => (
                      <TableRow key={r.inicio} selected={i === 0}>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataHoraBr(r.inicio)}</TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>{duracaoTexto(r.inicio, r.fim)}</TableCell>
                        <TableCell><Chip size="small" color={RESULTADOS[r.resultado].cor} label={RESULTADOS[r.resultado].rotulo} /></TableCell>
                        <TableCell>{r.resumo}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Bloco>
          </Stack>

          <Stack spacing={2.5} sx={{ minWidth: 0 }}>
            <Bloco titulo="Ficha técnica">
              <Stack spacing={1.25}>
                <Info rotulo="Máquina" valor={a.maquina} />
                <Info rotulo="Tarefa no Agendador" valor={a.tarefa} mono />
                <Info rotulo="Comando" valor={a.comando} mono />
                <Info rotulo="Pasta" valor={a.pasta} mono />
                {a.relatorios && <Info rotulo="Relatórios" valor={a.relatorios} mono />}
                <Info rotulo="Grava no ERP" valor={a.grava ? 'Sim: as etapas que gravam esperam o "Pode fazer"' : 'Não: só leitura'} />
                {a.dependeDe?.length ? (
                  <Box>
                    <Typography variant="caption" color="text.secondary" fontWeight={700}>Depende de</Typography>
                    <Stack direction="row" spacing={1}>
                      {a.dependeDe.map((d) => {
                        const dep = automacaoPorId(d);
                        return dep && <Link key={d} component={RouterLink} to={`/testes/automacoes/${d}`} variant="body2">{dep.nome}</Link>;
                      })}
                    </Stack>
                  </Box>
                ) : null}
                <Typography variant="body2" color="text.secondary">
                  Rodar à mão: <Box component="code" sx={{ fontSize: 12 }}>Start-ScheduledTask "{a.tarefa}"</Box>
                </Typography>
              </Stack>
            </Bloco>

            <Bloco titulo="Caderno de casos">
              {a.casos.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Nenhum caso registrado para este robô.</Typography>
              ) : (
                <Stack spacing={1.5}>
                  {a.casos.map((c) => (
                    <Box key={c.nome} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" spacing={1}>
                        <Typography variant="body2" fontWeight={800}>{c.nome}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{c.vezes === 0 ? 'primeira vez' : `${c.vezes} ${c.vezes === 1 ? 'vez' : 'vezes'}`}</Typography>
                      </Stack>
                      <Typography variant="body2" sx={{ mt: 0.5 }}><b>Causa:</b> {c.causa}</Typography>
                      <Typography variant="body2"><b>Solução:</b> {c.solucao}</Typography>
                    </Box>
                  ))}
                </Stack>
              )}
            </Bloco>

            {veFriday && (
              <Typography variant="body2" color="text.secondary">
                Hoje os problemas chegam no <Link component={RouterLink} to={QUADRO_FRIDAY}>quadro Central dos robôs do Friday</Link>.
              </Typography>
            )}
          </Stack>
        </Box>
      </Container>

      <Snackbar open={Boolean(aviso)} autoHideDuration={6000} onClose={() => setAviso('')} message={aviso} />
    </>
  );
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, p: { xs: 2, md: 2.5 } }}>
      <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5 }}>{titulo}</Typography>
      {children}
    </Paper>
  );
}

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Box sx={{ mt: 1.5 }}>
      <Typography variant="caption" fontWeight={800} sx={{ textTransform: 'uppercase', letterSpacing: 0.4 }}>{titulo}</Typography>
      {children}
    </Box>
  );
}

function Info({ rotulo, valor, mono = false }: { rotulo: string; valor: string; mono?: boolean }) {
  return (
    <Box sx={{ minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: 'block' }}>{rotulo}</Typography>
      <Typography variant="body2" fontWeight={600} sx={mono ? { fontFamily: 'monospace', fontSize: 12.5, wordBreak: 'break-all' } : undefined}>{valor}</Typography>
    </Box>
  );
}
