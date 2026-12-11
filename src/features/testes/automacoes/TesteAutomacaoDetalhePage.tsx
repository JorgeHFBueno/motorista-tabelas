import { useState, type ReactNode } from 'react';
import { Link as RouterLink, useParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Container, Link, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography,
} from '@mui/material';
import { alpha } from '@mui/material/styles';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import {
  RESULTADOS, agendaTexto, agoraBrasilia, automacaoPorId, corEtapa, dataHoraBr, duracaoTexto, proximaExecucao, resultadoDe, rodadasDe, rotuloDe,
  type Automacao,
} from './automacoes';
import RoboEstado from './RoboEstado';
import { FaixaHistorico } from './TesteAutomacoesPage';
import './automacoes.css';

/**
 * /testes/automacoes/:id (2026-12-10, esqueleto; só adm2): os detalhes técnicos de uma automação: o que aconteceu e o que
 * fazer (causa, passos, como conferir, caso conhecido), as etapas e saídas da última rodada, o trecho do log, as rodadas
 * conhecidas, a ficha técnica e as fichas do caderno de casos. O que ainda não sabemos fica "a confirmar". "Pode fazer" e
 * "Marcar como resolvido" só avisam o que fariam.
 */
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

const A_CONFIRMAR = 'a confirmar';

function Detalhe({ a }: { a: Automacao }) {
  const [agora] = useState(agoraBrasilia);
  const [aviso, setAviso] = useState('');
  const rodadas = rodadasDe(a);
  const proxima = proximaExecucao(a.agenda, agora);
  const res = RESULTADOS[resultadoDe(a)];
  const temGravacaoParada = a.etapas.some((e) => e.grava && e.resultado === 'pulada');
  const atual = a.atual;

  return (
    <>
      <div className="aut-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Teste de interface · Central dos robôs</strong>
        <span>Em memória: os botões só dizem o que fariam.</span>
      </div>

      <Container maxWidth="xl" sx={{ py: 3 }}>
        <Button component={RouterLink} to="/testes/automacoes" startIcon={<ArrowBackRounded />} sx={{ mb: 1.5 }}>Central dos robôs</Button>

        <Paper variant="outlined" sx={{ borderWidth: 3, borderColor: res.cor, borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} alignItems={{ sm: 'center' }}>
            <RoboEstado resultado={resultadoDe(a)} dormindo={atual?.naoRodou} tamanho={130} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="h5" fontWeight={800}>{a.nome}</Typography>
                <Chip color={res.chip} label={rotuloDe(a)} sx={{ fontWeight: 700 }} />
              </Stack>
              <Typography color="text.secondary" sx={{ mt: 0.5 }}>{a.descricao}</Typography>
              {atual && <Typography fontWeight={700} sx={{ mt: 1, color: res.escura }}>{atual.resumo}</Typography>}
              <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap sx={{ mt: 1.5 }}>
                <Info rotulo="Última rodada" valor={atual ? `${dataHoraBr(atual.inicio)} · ${atual.naoRodou ? 'não começou' : duracaoTexto(atual.inicio, atual.fim)}` : 'ainda sem leitura'} />
                <Info rotulo="Próxima" valor={proxima ? dataHoraBr(proxima) : '—'} />
                <Info rotulo="Agenda" valor={agendaTexto(a.agenda)} />
                <Info rotulo="Tecnologia" valor={a.tecnologia ?? A_CONFIRMAR} />
              </Stack>
              <FaixaHistorico rodadas={rodadas} />
            </Box>
          </Stack>
        </Paper>

        {a.pendencia && res.paleta && (
          <Paper variant="outlined" sx={(t) => ({ borderRadius: 3, p: { xs: 2, md: 3 }, mb: 2.5, borderColor: res.cor, bgcolor: alpha(t.palette[res.paleta!].main, 0.06) })}>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} justifyContent="space-between" alignItems={{ md: 'center' }} sx={{ mb: 1.5 }}>
              <Box>
                <Typography variant="overline" sx={{ color: res.escura, fontWeight: 800 }}>Aguardando você</Typography>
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
                  onClick={() => setAviso('Na produção, a pendência sairia da lista, com quem marcou e quando.')}>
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

            <Bloco titulo="Rodadas conhecidas">
              {rodadas.length === 0 ? <Vazio texto="Nenhuma rodada lida ainda." /> : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow><TableCell>Início</TableCell><TableCell>Duração</TableCell><TableCell>Resultado</TableCell><TableCell>Resumo</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                      {rodadas.map((r, i) => (
                        <TableRow key={r.inicio} selected={i === 0 && Boolean(atual)}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataHoraBr(r.inicio)}</TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{duracaoTexto(r.inicio, r.fim)}</TableCell>
                          <TableCell><Chip size="small" color={RESULTADOS[r.resultado].chip} label={RESULTADOS[r.resultado].rotulo} /></TableCell>
                          <TableCell>{r.resumo}</TableCell>
                        </TableRow>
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
                <Info rotulo="Grava no ERP" valor={a.grava === undefined ? A_CONFIRMAR : a.grava ? 'Sim: as etapas que gravam esperam o "Pode fazer"' : 'Não: só leitura'} />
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
                {a.tarefa && (
                  <Typography variant="body2" color="text.secondary">
                    Rodar à mão: <Box component="code" sx={{ fontSize: 12 }}>Start-ScheduledTask "{a.tarefa}"</Box>
                  </Typography>
                )}
              </Stack>
            </Bloco>

            <Bloco titulo="Caderno de casos">
              {a.casos.length === 0 ? <Vazio texto="Nenhuma ficha ligada a este robô." /> : (
                <Stack spacing={1.5}>
                  {a.casos.map((c) => (
                    <Box key={c.nome} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between" spacing={1}>
                        <Typography variant="body2" fontWeight={800}>{c.nome}</Typography>
                        {c.vezes !== undefined && <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>{c.vezes} {c.vezes === 1 ? 'vez' : 'vezes'}</Typography>}
                      </Stack>
                      {c.causa && <Typography variant="body2" sx={{ mt: 0.5 }}><b>Causa:</b> {c.causa}</Typography>}
                      {c.solucao && <Typography variant="body2"><b>Solução:</b> {c.solucao}</Typography>}
                    </Box>
                  ))}
                  <Typography variant="caption" color="text.secondary">O conteúdo das fichas (sintoma, causa, conserto, comando, como conferir) está no acervo do Samuel.</Typography>
                </Stack>
              )}
            </Bloco>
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

function Vazio({ texto }: { texto: string }) {
  return <Typography variant="body2" color="text.secondary">{texto}</Typography>;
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
      <Typography variant="body2" fontWeight={600} color={valor === A_CONFIRMAR ? 'text.secondary' : undefined}
        sx={mono ? { fontFamily: 'monospace', fontSize: 12.5, wordBreak: 'break-all' } : undefined}>{valor}</Typography>
    </Box>
  );
}
