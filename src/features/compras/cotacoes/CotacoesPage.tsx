import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Container, Divider, Drawer, FormControlLabel, IconButton, List, ListItemButton, Paper, Snackbar, Stack, Switch, Tab,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, Tooltip, Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import { inteiro, pctSinal, reais, reais2 } from '../comprasCore';
import ConversasWhatsapp from './ConversasWhatsapp';
import {
  COTACOES, SITUACOES, comparar, conversaDaOferta, economia, ordenarOfertas, precoEfetivo, totalOferta, type Cotacao, type Mensagem, type Oferta,
} from './dadosCotacoes';
import './cotacoes.css';

/**
 * /compras/cotacoes: a etapa entre o pedido de compra (/compras/pedidos) e o histórico (/compras/painel). O robô do outro DEV
 * manda e-mail aos fornecedores, quem se interessa chama no WhatsApp das Cotações e as propostas são comparadas entre si e com a
 * última compra.
 * - Conversas (desde 2026-12-16): o WhatsApp de verdade, pela ponte do PC de automações (ConversasWhatsapp.tsx).
 * - Propostas: ainda com dados de teste em memória (dadosCotacoes.ts), até o robô entregar as propostas dele.
 */
const HOJE = '2026-12-09';
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

type Aba = 'conversas' | 'propostas';

export default function CotacoesPage() {
  // ?cotacao=COT-… (vindo de um pedido em /compras/pedidos) abre nas propostas dela; com &aba=conversas, nas conversas dela.
  const [params] = useSearchParams();
  const pedida = params.get('cotacao');
  const inicial = COTACOES.find((c) => c.id === pedida)?.id ?? null;
  const [aba, setAba] = useState<Aba>(inicial && params.get('aba') !== 'conversas' ? 'propostas' : 'conversas');
  const [cotacoes, setCotacoes] = useState<Cotacao[]>(COTACOES);
  const [aviso, setAviso] = useState('');

  const conferir = (cotacao: string, oferta: string) => setCotacoes((cs) => cs.map((c) => c.id !== cotacao ? c
    : { ...c, ofertas: c.ofertas.map((o) => o.id === oferta ? { ...o, conferida: true, confianca: 1 } : o) }));
  const decidir = (cotacao: string, fornecedor: string) => {
    setCotacoes((cs) => cs.map((c) => c.id === cotacao ? { ...c, situacao: 'decidida', vencedora: fornecedor } : c));
    setAviso(`${fornecedor} escolhido. No teste nada é gravado; na produção, o pedido de compra receberia o fornecedor e o preço.`);
  };

  return (
    <>
      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Typography variant="h5">Cotações</Typography>
          <Typography color="text.secondary">
            As conversas do WhatsApp das Cotações com os fornecedores e as propostas comparadas entre si e com a última compra.
          </Typography>
        </Stack>

        <Tabs value={aba} onChange={(_, v: Aba) => setAba(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="conversas" label="Conversas" />
          <Tab value="propostas" label="Propostas (teste)" />
        </Tabs>

        {aba === 'conversas' && <ConversasWhatsapp cotacaoInicial={params.get('aba') === 'conversas' ? pedida : null} />}
        {aba === 'propostas' && <AbaPropostas cotacoes={cotacoes} inicial={inicial} conferir={conferir} decidir={decidir} />}
      </Container>

      <Snackbar open={Boolean(aviso)} autoHideDuration={6000} onClose={() => setAviso('')} message={aviso} />
    </>
  );
}

// ---------------------------------------------------------------- Propostas (dados de teste)

function AbaPropostas({ cotacoes, inicial, conferir, decidir }: {
  cotacoes: Cotacao[]; inicial: string | null; conferir: (cotacao: string, oferta: string) => void; decidir: (cotacao: string, fornecedor: string) => void;
}) {
  const abertas = cotacoes.filter((c) => c.situacao !== 'decidida');
  const prontas = cotacoes.filter((c) => c.situacao === 'pronta');
  const aConferir = cotacoes.reduce((s, c) => s + c.ofertas.filter((o) => !o.conferida).length, 0);
  const economiaProntas = prontas.reduce((s, c) => s + Math.max(0, economia(c) ?? 0), 0);
  return (
    <Stack spacing={2}>
      <div className="cot-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Dados de teste</strong>
        <span>Fornecedores, preços e conversas desta aba são fictícios, em memória: nada é salvo, e recarregar volta ao início. As propostas de verdade chegam quando o robô de cotação entregar as dele.</span>
      </div>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <Indicador valor={inteiro(abertas.length)} rotulo="cotações em andamento" />
        <Indicador valor={inteiro(prontas.length)} rotulo="prontas para decidir" />
        <Indicador valor={inteiro(aConferir)} rotulo="leituras da IA a conferir" />
        <Indicador valor={reais(economiaProntas)} rotulo="economia das prontas frente à última compra" />
      </Stack>
      <ListaCotacoes cotacoes={cotacoes} inicial={inicial} conferir={conferir} decidir={decidir} />
    </Stack>
  );
}

function Indicador({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: 1 }}>
      <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.1 }}>{valor}</Typography>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
    </Paper>
  );
}

// ---------------------------------------------------------------- Cotações

function ListaCotacoes({ cotacoes, inicial, conferir, decidir }: {
  cotacoes: Cotacao[]; inicial: string | null; conferir: (cotacao: string, oferta: string) => void; decidir: (cotacao: string, fornecedor: string) => void;
}) {
  const [sel, setSel] = useState(inicial ?? cotacoes[0].id);
  const c = cotacoes.find((x) => x.id === sel) ?? cotacoes[0];
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
      <Paper variant="outlined" sx={{ width: { xs: '100%', md: 320 }, flexShrink: 0 }}>
        <List disablePadding>
          {cotacoes.map((x, i) => {
            const melhor = ordenarOfertas(x)[0];
            const cmp = melhor ? comparar(melhor.precoUn, x.ultimaCompra) : null;
            return (
              <ListItemButton key={x.id} selected={x.id === c.id} onClick={() => setSel(x.id)} divider={i < cotacoes.length - 1} sx={{ display: 'block', py: 1.25 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                  <Typography variant="caption" color="text.secondary" fontWeight={700}>{x.id}</Typography>
                  <Chip size="small" label={SITUACOES[x.situacao].rotulo} color={SITUACOES[x.situacao].cor} variant={x.situacao === 'decidida' ? 'filled' : 'outlined'} />
                </Stack>
                <Typography fontWeight={700} sx={{ mt: 0.5 }}>{x.item}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {inteiro(x.quantidade)} {x.unidade} · {x.ofertas.length} {x.ofertas.length === 1 ? 'proposta' : 'propostas'}
                  {cmp && <> · melhor <ChipComparacao variacao={cmp.variacao} rotulo={cmp.rotulo} texto /></>}
                </Typography>
              </ListItemButton>
            );
          })}
        </List>
      </Paper>
      <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
        <DetalheCotacao key={c.id} c={c} conferir={conferir} decidir={decidir} />
      </Box>
    </Stack>
  );
}

function ChipComparacao({ variacao, rotulo, texto }: { variacao: number; rotulo: string; texto?: boolean }) {
  const cor = rotulo === 'Mais barato' ? 'success' : rotulo === 'Mais caro' ? 'error' : 'default';
  const label = rotulo === 'Igual' ? 'Igual' : `${rotulo} (${pctSinal(variacao)})`;
  if (texto) return <Box component="span" sx={{ color: cor === 'default' ? 'text.secondary' : `${cor}.main`, fontWeight: 700 }}>{label.toLowerCase()}</Box>;
  return <Chip size="small" label={label} color={cor} variant="outlined" />;
}

function DetalheCotacao({ c, conferir, decidir }: { c: Cotacao; conferir: (cotacao: string, oferta: string) => void; decidir: (cotacao: string, fornecedor: string) => void }) {
  const [comFrete, setComFrete] = useState(false);
  const [conversa, setConversa] = useState<Oferta | null>(null);
  const ofertas = ordenarOfertas(c);
  const melhor = ofertas[0];
  const menorUnitario = [...c.ofertas].sort((a, b) => a.precoUn - b.precoUn)[0];
  const eco = economia(c);

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
          <Box>
            <Typography variant="caption" color="text.secondary" fontWeight={700}>{c.id} · aberta em {dataBr(c.abertaEm)} {c.abertaEm.slice(11, 16)}</Typography>
            <Typography variant="h6">{c.item}</Typography>
            <Typography color="text.secondary">{inteiro(c.quantidade)} {c.unidade} · {c.obra}</Typography>
          </Box>
          <Stack spacing={1} alignItems={{ sm: 'flex-end' }}>
            <Chip label={SITUACOES[c.situacao].rotulo} color={SITUACOES[c.situacao].cor} />
            <Tooltip title="Na produção, abriria o pedido de compra">
              <Chip size="small" variant="outlined" label={`Friday: ${c.pedidoFriday}`} />
            </Tooltip>
          </Stack>
        </Stack>

        <Typography variant="subtitle2" sx={{ mt: 2, mb: 1 }}>Funil do robô</Typography>
        <div className="cot-funil">
          <div className="cot-funil-passo"><strong>{inteiro(c.funil.emails)}</strong><span>e-mails enviados</span></div>
          <ArrowForwardRounded className="cot-funil-seta" fontSize="small" />
          <div className="cot-funil-passo"><strong>{inteiro(c.funil.whatsapp)}</strong><span>chamaram no WhatsApp</span></div>
          <ArrowForwardRounded className="cot-funil-seta" fontSize="small" />
          <div className="cot-funil-passo"><strong>{inteiro(c.funil.cotaram)}</strong><span>deram preço</span></div>
          <ArrowForwardRounded className="cot-funil-seta" fontSize="small" />
          <div className="cot-funil-passo"><strong>{inteiro(c.ofertas.filter((o) => o.conferida).length)}</strong><span>conferidas</span></div>
        </div>

        <Alert severity={c.ultimaCompra ? 'info' : 'warning'} variant="outlined" sx={{ mt: 2 }}>
          {c.ultimaCompra ? (
            <>Última compra: <strong>{reais2(c.ultimaCompra.precoUn)}/{c.unidade}</strong> com {c.ultimaCompra.fornecedor} em {c.ultimaCompra.mes} ({inteiro(c.ultimaCompra.quantidade)} {c.unidade}), preço médio do mês em Gestão › Compras.
              {eco !== null && <> A melhor proposta {eco >= 0 ? <>economiza <strong>{reais(eco)}</strong></> : <>custa <strong>{reais(-eco)}</strong> a mais</>} frente a repetir a última compra.</>}</>
          ) : <>Primeira compra deste item: sem histórico em Gestão › Compras para comparar.</>}
        </Alert>
      </Paper>

      <Paper variant="outlined">
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} sx={{ px: 2, pt: 1.5, pb: 1 }} spacing={1}>
          <Typography fontWeight={700}>Propostas, do menor total para o maior</Typography>
          <FormControlLabel control={<Switch size="small" checked={comFrete} onChange={(e) => setComFrete(e.target.checked)} />} label="Comparar com o frete rateado" />
        </Stack>
        {ofertas.length === 0 ? (
          <Typography color="text.secondary" sx={{ px: 2, pb: 2 }}>O robô ainda está enviando os e-mails; nenhum fornecedor chamou no WhatsApp.</Typography>
        ) : (
          <TableContainer>
            <Table size="small" sx={{ '& td, & th': { whiteSpace: 'nowrap' } }}>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Fornecedor</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Preço/{c.unidade}</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Frete</TableCell>
                  <TableCell sx={{ fontWeight: 700 }} align="right">Total</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>× última compra</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Entrega</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Validade</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Leitura da IA</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {ofertas.map((o) => {
                  const base = comFrete ? precoEfetivo(o, c.quantidade) : o.precoUn;
                  const cmp = comparar(base, c.ultimaCompra);
                  const vencida = o.validade < HOJE;
                  const escolhida = c.vencedora === o.fornecedor;
                  return (
                    <TableRow key={o.id} selected={escolhida} sx={o === melhor && !c.vencedora ? { '& td': { bgcolor: 'action.hover' } } : undefined}>
                      <TableCell sx={{ minWidth: 220, whiteSpace: 'normal !important' }}>
                        <Typography fontWeight={700} variant="body2">{o.fornecedor}</Typography>
                        <Typography variant="caption" color="text.secondary">{o.cidade} · {o.contato}</Typography>
                        <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }} flexWrap="wrap" useFlexGap>
                          {o === melhor && <Chip size="small" color="success" label="Melhor total" />}
                          {o === menorUnitario && o !== melhor && <Tooltip title="Menor preço por unidade, mas o frete pesa no total"><Chip size="small" variant="outlined" label="Menor preço/un" /></Tooltip>}
                          {escolhida && <Chip size="small" color="primary" label="Escolhida" />}
                        </Stack>
                      </TableCell>
                      <TableCell align="right">
                        {reais2(base)}
                        {o.precoPrazo && <Typography variant="caption" color="text.secondary" display="block">{reais2(o.precoPrazo.valor)} em {o.precoPrazo.condicao}</Typography>}
                      </TableCell>
                      <TableCell align="right">{o.frete === 0 ? 'incluso' : reais2(o.frete)}</TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{reais2(totalOferta(o, c.quantidade))}</TableCell>
                      <TableCell>{cmp ? <ChipComparacao variacao={cmp.variacao} rotulo={cmp.rotulo} /> : <Typography variant="caption" color="text.secondary">sem histórico</Typography>}</TableCell>
                      <TableCell>{o.prazoDias} {o.prazoDias === 1 ? 'dia' : 'dias'}</TableCell>
                      <TableCell sx={{ color: vencida ? 'error.main' : undefined, whiteSpace: 'nowrap' }}>{dataBr(o.validade).slice(0, 5)}{vencida && ' · vencida'}</TableCell>
                      <TableCell>
                        {o.conferida
                          ? <Chip size="small" variant="outlined" color="success" label="Conferida" />
                          : <Tooltip title={o.observacao ?? 'Confiança baixa na leitura'}><Chip size="small" color="warning" label={`A conferir · ${Math.round(o.confianca * 100)}%`} onClick={() => conferir(c.id, o.id)} /></Tooltip>}
                        {o.anexo && <Typography variant="caption" color="text.secondary" display="block">lido de {o.anexo}</Typography>}
                      </TableCell>
                      <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip title="Ver a conversa"><IconButton size="small" onClick={() => setConversa(o)} aria-label={`Conversa com ${o.fornecedor}`}><ChatOutlined fontSize="small" /></IconButton></Tooltip>
                        {c.situacao !== 'decidida' && (
                          <Tooltip title={!o.conferida ? 'Confira a leitura antes de escolher' : vencida ? 'Proposta vencida: peça para renovar' : ''}>
                            <span><Button size="small" disabled={!o.conferida || vencida} onClick={() => decidir(c.id, o.fornecedor)}>Escolher</Button></span>
                          </Tooltip>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      <Drawer anchor="right" open={Boolean(conversa)} onClose={() => setConversa(null)} PaperProps={{ sx: { width: { xs: '100%', sm: 460 } } }}>
        {conversa && <PainelConversa c={c} o={conversa} indice={c.ofertas.indexOf(conversa)} fechar={() => setConversa(null)} />}
      </Drawer>
    </Stack>
  );
}

function PainelConversa({ c, o, indice, fechar }: { c: Cotacao; o: Oferta; indice: number; fechar: () => void }) {
  const campos: Array<[string, string]> = [
    ['Preço', `${reais2(o.precoUn)}/${c.unidade} à vista`],
    ...(o.precoPrazo ? [['A prazo', `${reais2(o.precoPrazo.valor)} em ${o.precoPrazo.condicao}`] as [string, string]] : []),
    ['Frete', o.frete === 0 ? 'incluso' : reais2(o.frete)],
    ['Entrega', `${o.prazoDias} dias`],
    ['Validade', dataBr(o.validade)],
    ['Confiança', `${Math.round(o.confianca * 100)}%`],
  ];
  return (
    <Stack sx={{ height: '100%' }}>
      <Stack direction="row" alignItems="center" sx={{ p: 2 }} spacing={1}>
        <Box sx={{ flex: 1 }}>
          <Typography fontWeight={700}>{o.fornecedor}</Typography>
          <Typography variant="caption" color="text.secondary">{o.contato} · {o.cidade} · {c.id}</Typography>
        </Box>
        <IconButton onClick={fechar} aria-label="Fechar"><CloseRounded /></IconButton>
      </Stack>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="subtitle2" sx={{ mb: 1 }}>O que a IA leu</Typography>
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
          {campos.map(([k, v]) => <Chip key={k} size="small" variant="outlined" label={<><strong>{k}:</strong> {v}</>} />)}
        </Stack>
      </Box>
      <Divider />
      <Conversa mensagens={conversaDaOferta(c, o, indice)} nome={o.contato} />
    </Stack>
  );
}

const AUTOR: Record<Mensagem['autor'], string> = { ia: 'IA de compras', fornecedor: '', sistema: '' };

function Conversa({ mensagens, nome }: { mensagens: Mensagem[]; nome?: string }) {
  return (
    <div className="cot-conversa" style={{ flex: 1 }}>
      {mensagens.map((m, i) => (
        <div key={i} className={`cot-bolha ${m.autor}`}>
          {m.autor !== 'sistema' && (
            <span className="cot-bolha-autor">
              {m.autor === 'fornecedor' ? nome ?? 'Fornecedor' : AUTOR[m.autor]}
            </span>
          )}
          {m.anexo && <span className="cot-anexo"><AttachFileRounded fontSize="inherit" />{m.anexo}</span>}
          {m.texto}
          {m.autor !== 'sistema' && <span className="cot-bolha-hora">{m.hora}</span>}
        </div>
      ))}
    </div>
  );
}
