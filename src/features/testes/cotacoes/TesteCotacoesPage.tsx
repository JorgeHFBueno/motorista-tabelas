import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert, Box, Button, Chip, Container, Divider, Drawer, FormControlLabel, IconButton, InputAdornment, List, ListItemButton, MenuItem, Paper,
  Snackbar, Stack, Switch, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, ToggleButton,
  ToggleButtonGroup, Tooltip, Typography,
} from '@mui/material';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import AttachFileRounded from '@mui/icons-material/AttachFileRounded';
import ChatOutlined from '@mui/icons-material/ChatOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { inteiro, pctSinal, reais, reais2 } from '../../compras/comprasCore';
import {
  CONVERSAS_ALHEIAS, COTACOES, OPCOES_API, SITUACOES, comparar, conversaDaOferta, custoMensal, economia, ordenarOfertas, precoEfetivo,
  totalOferta, type Cotacao, type Mensagem, type Oferta, type OpcaoApi,
} from './dadosCotacoes';
import './cotacoes.css';

/**
 * /testes/cotacoes (2026-12-09, protótipo para a diretoria): a etapa entre o quadro de Compras do Friday (a demanda) e /almoxarifado/compras
 * (o histórico). O robô do outro DEV manda e-mail a centenas de fornecedores, quem se interessa chama no WhatsApp, uma IA cota e o
 * resultado chega aqui: as propostas lado a lado, comparadas entre si e com a última compra. A aba Conversas mostra como as mensagens
 * chegariam em cada opção de API do WhatsApp. Tudo fictício e em memória (dadosCotacoes.ts): nada lê nem grava no Firestore.
 */
const HOJE = '2026-12-09';
const dataBr = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

type Aba = 'cotacoes' | 'conversas' | 'robo';

export default function TesteCotacoesPage() {
  // ?cotacao=COT-… (vindo de um pedido aprovado em /testes/pedidos-compra) abre nela; com &aba=conversas, nas conversas dela.
  const [params] = useSearchParams();
  const inicial = COTACOES.find((c) => c.id === params.get('cotacao'))?.id ?? null;
  const [aba, setAba] = useState<Aba>(inicial && params.get('aba') === 'conversas' ? 'conversas' : 'cotacoes');
  const [cotacoes, setCotacoes] = useState<Cotacao[]>(COTACOES);
  const [aviso, setAviso] = useState('');

  const conferir = (cotacao: string, oferta: string) => setCotacoes((cs) => cs.map((c) => c.id !== cotacao ? c
    : { ...c, ofertas: c.ofertas.map((o) => o.id === oferta ? { ...o, conferida: true, confianca: 1 } : o) }));
  const decidir = (cotacao: string, fornecedor: string) => {
    setCotacoes((cs) => cs.map((c) => c.id === cotacao ? { ...c, situacao: 'decidida', vencedora: fornecedor } : c));
    setAviso(`${fornecedor} escolhido. No teste nada vai ao Friday; na produção, o item do quadro de Compras receberia o fornecedor e o preço.`);
  };

  const abertas = cotacoes.filter((c) => c.situacao !== 'decidida');
  const prontas = cotacoes.filter((c) => c.situacao === 'pronta');
  const aConferir = cotacoes.reduce((s, c) => s + c.ofertas.filter((o) => !o.conferida).length, 0);
  const economiaProntas = prontas.reduce((s, c) => s + Math.max(0, economia(c) ?? 0), 0);

  return (
    <>
      <div className="cot-aviso" role="note">
        <ScienceRounded fontSize="small" />
        <strong>Teste de interface · Cotações</strong>
        <span>Protótipo para avaliação. Fornecedores, preços e conversas são fictícios, em memória: nada é salvo, nada vai ao WhatsApp, e recarregar volta ao início.</span>
      </div>

      <Container maxWidth="xl" sx={{ py: 4 }}>
        <Stack spacing={0.5} sx={{ mb: 2 }}>
          <Typography variant="h5">Cotações</Typography>
          <Typography color="text.secondary">
            Entre a demanda (quadro de Compras do Friday) e o histórico (Gestão › Compras): o mesmo item cotado com vários fornecedores, comparado entre eles e com a última compra.
          </Typography>
        </Stack>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
          <Indicador valor={inteiro(abertas.length)} rotulo="cotações em andamento" />
          <Indicador valor={inteiro(prontas.length)} rotulo="prontas para decidir" />
          <Indicador valor={inteiro(aConferir)} rotulo="leituras da IA a conferir" />
          <Indicador valor={reais(economiaProntas)} rotulo="economia das prontas frente à última compra" />
        </Stack>

        <Tabs value={aba} onChange={(_, v: Aba) => setAba(v)} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab value="cotacoes" label="Cotações" />
          <Tab value="conversas" label="Conversas (opções de API)" />
          <Tab value="robo" label="Integração com o robô" />
        </Tabs>

        {aba === 'cotacoes' && <AbaCotacoes cotacoes={cotacoes} inicial={inicial} conferir={conferir} decidir={decidir} />}
        {aba === 'conversas' && <AbaConversas cotacoes={cotacoes} inicial={inicial} avisar={setAviso} />}
        {aba === 'robo' && <AbaRobo />}
      </Container>

      <Snackbar open={Boolean(aviso)} autoHideDuration={6000} onClose={() => setAviso('')} message={aviso} />
    </>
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

function AbaCotacoes({ cotacoes, inicial, conferir, decidir }: {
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
            <Tooltip title="Na produção, abriria o item no quadro de Compras do Friday">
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

const AUTOR: Record<Mensagem['autor'], string> = { ia: 'IA de compras', fornecedor: '', comprador: 'Compras', sistema: '' };

function Conversa({ mensagens, mostrarCanal, nome }: { mensagens: Mensagem[]; mostrarCanal?: boolean; nome?: string }) {
  return (
    <div className="cot-conversa" style={{ flex: 1 }}>
      {mensagens.map((m, i) => (
        <div key={i} className={`cot-bolha ${m.autor}`}>
          {m.autor !== 'sistema' && (
            <span className="cot-bolha-autor">
              {m.autor === 'fornecedor' ? nome ?? 'Fornecedor' : AUTOR[m.autor]}
              {mostrarCanal && m.autor !== 'fornecedor' && (m.celular ? ' · pelo celular (app)' : ' · pela API')}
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

// ---------------------------------------------------------------- Conversas (opções de API)

type Situ = 'todas' | 'conferir' | 'cotou' | 'decidida';

function AbaConversas({ cotacoes, inicial, avisar }: { cotacoes: Cotacao[]; inicial: string | null; avisar: (texto: string) => void }) {
  const [opcao, setOpcao] = useState<OpcaoApi>('cloud');
  const [busca, setBusca] = useState('');
  const [filtroCot, setFiltroCot] = useState(inicial ?? 'todas');
  const [situ, setSitu] = useState<Situ>('todas');
  const [sel, setSel] = useState<string | null>(null);
  const info = OPCOES_API[opcao];

  const conversas = useMemo(() => cotacoes.flatMap((c) => c.ofertas.map((o, i) => {
    const mensagens = conversaDaOferta(c, o, i);
    // Na coexistência, o comprador às vezes responde pelo celular: a mensagem aparece junto com as da IA.
    if (opcao === 'coexistencia' && i % 3 === 0) mensagens.push({ autor: 'comprador', celular: true, hora: '16:02', texto: `${o.contato}, consegue melhorar o preço se fecharmos hoje?` });
    return { chave: `${c.id}/${o.id}`, c, o, mensagens };
  })), [cotacoes, opcao]);

  const termo = busca.trim().toLowerCase();
  const filtradas = conversas.filter(({ c, o, mensagens }) =>
    (filtroCot === 'todas' || c.id === filtroCot)
    && (situ === 'todas' || (situ === 'conferir' && !o.conferida) || (situ === 'cotou' && o.conferida && c.situacao !== 'decidida') || (situ === 'decidida' && c.situacao === 'decidida'))
    && (!termo || `${o.fornecedor} ${o.contato} ${c.item} ${mensagens.map((m) => m.texto).join(' ')}`.toLowerCase().includes(termo)));
  const atual = filtradas.find((x) => x.chave === sel) ?? filtradas[0];

  return (
    <Stack spacing={2}>
      <ToggleButtonGroup exclusive size="small" value={opcao} onChange={(_, v: OpcaoApi | null) => v && setOpcao(v)} sx={{ flexWrap: 'wrap' }}>
        {(Object.keys(OPCOES_API) as OpcaoApi[]).map((k) => <ToggleButton key={k} value={k} sx={{ px: 2 }}>{OPCOES_API[k].titulo}</ToggleButton>)}
      </ToggleButtonGroup>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
          <Typography variant="h6" sx={{ flex: 1 }}>{info.titulo}</Typography>
          <Chip label={info.selo} color={info.seloCor} />
        </Stack>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(5, 1fr)' } }}>
          {([['Como funciona', info.comoFunciona], ['O que enxergamos', info.enxerga], ['Custo', info.custo], ['Riscos', info.riscos], ['Na tela interna', info.interno]] as const).map(([t, v]) => (
            <Box key={t}><Typography variant="subtitle2">{t}</Typography><Typography variant="body2" color="text.secondary">{v}</Typography></Box>
          ))}
        </Box>
      </Paper>

      {opcao === 'naoOficial' && <Alert severity="error">Esta opção lê todas as conversas do número, inclusive as que não são de Compras (em cinza na lista), e o número pode ser bloqueado pelo WhatsApp a qualquer momento.</Alert>}
      {opcao === 'coexistencia' && <Alert severity="info">Ao ligar o número à API, as conversas individuais dos últimos 6 meses podem ser trazidas (sem grupos). As mensagens mostram se saíram da IA (API) ou do celular.</Alert>}
      {opcao === 'provedor' && <Alert severity="info">As conversas moram no provedor e são espelhadas no nosso banco pelo webhook dele. Última sincronização: há 2 min (simulado).</Alert>}

      <Paper variant="outlined" sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, height: { md: 560 }, overflow: 'hidden' }}>
        <Stack sx={{ width: { xs: '100%', md: 340 }, flexShrink: 0, borderRight: { md: 1 }, borderColor: 'divider', minHeight: 0 }}>
          <Stack spacing={1} sx={{ p: 1.5 }}>
            <TextField size="small" placeholder="Buscar fornecedor, item ou texto" value={busca} onChange={(e) => setBusca(e.target.value)}
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRounded fontSize="small" /></InputAdornment> } }} />
            <Stack direction="row" spacing={1}>
              <TextField select size="small" label="Cotação" value={filtroCot} onChange={(e) => setFiltroCot(e.target.value)} sx={{ flex: 1 }}>
                <MenuItem value="todas">Todas</MenuItem>
                {cotacoes.filter((c) => c.ofertas.length).map((c) => <MenuItem key={c.id} value={c.id}>{c.id}</MenuItem>)}
              </TextField>
              <TextField select size="small" label="Situação" value={situ} onChange={(e) => setSitu(e.target.value as Situ)} sx={{ flex: 1 }}>
                <MenuItem value="todas">Todas</MenuItem>
                <MenuItem value="conferir">A conferir</MenuItem>
                <MenuItem value="cotou">Cotou</MenuItem>
                <MenuItem value="decidida">Decididas</MenuItem>
              </TextField>
            </Stack>
          </Stack>
          <Divider />
          <List disablePadding sx={{ overflowY: 'auto', flex: 1 }}>
            {filtradas.map((x) => (
              <ListItemButton key={x.chave} selected={x.chave === atual?.chave} onClick={() => setSel(x.chave)} divider sx={{ display: 'block' }}>
                <Stack direction="row" justifyContent="space-between" spacing={1}>
                  <Typography fontWeight={700} variant="body2" noWrap>{x.o.fornecedor}</Typography>
                  <Typography variant="caption" color="text.secondary">{x.mensagens[x.mensagens.length - 1].hora}</Typography>
                </Stack>
                <Typography variant="caption" color="text.secondary" display="block" noWrap>{x.c.id} · {x.mensagens.filter((m) => m.autor === 'fornecedor' || m.celular).slice(-1)[0].texto}</Typography>
                <Stack direction="row" spacing={0.5} sx={{ mt: 0.5 }}>
                  {!x.o.conferida && <Chip size="small" color="warning" label="A conferir" />}
                  {x.c.vencedora === x.o.fornecedor && <Chip size="small" color="primary" label="Escolhida" />}
                </Stack>
              </ListItemButton>
            ))}
            {opcao === 'naoOficial' && !termo && filtroCot === 'todas' && situ === 'todas' && CONVERSAS_ALHEIAS.map((a) => (
              <ListItemButton key={a.nome} divider sx={{ display: 'block', opacity: 0.55 }} onClick={() => avisar('Conversa fora de Compras: na opção não oficial ela também é lida.')}>
                <Typography fontWeight={700} variant="body2">{a.nome}</Typography>
                <Typography variant="caption" color="text.secondary" display="block" noWrap>{a.ultima}</Typography>
                <Chip size="small" variant="outlined" label="Não é de Compras" sx={{ mt: 0.5 }} />
              </ListItemButton>
            ))}
            {filtradas.length === 0 && <Typography color="text.secondary" sx={{ p: 2 }}>Nenhuma conversa com esses filtros.</Typography>}
          </List>
        </Stack>

        <Stack sx={{ flex: 1, minWidth: 0, minHeight: { xs: 420, md: 0 } }}>
          {atual ? (
            <>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 2, py: 1.25 }} flexWrap="wrap" useFlexGap>
                <Box sx={{ flex: 1, minWidth: 180 }}>
                  <Typography fontWeight={700}>{atual.o.fornecedor}</Typography>
                  <Typography variant="caption" color="text.secondary">{atual.c.id} · {atual.c.item}</Typography>
                </Box>
                {(opcao === 'cloud' || opcao === 'coexistencia') && <Chip size="small" variant="outlined" color="success" label="Janela de 24 h aberta · respostas grátis" />}
                {opcao === 'provedor' && <Button size="small" variant="outlined" onClick={() => avisar('Na produção, abriria a conversa na tela do provedor.')}>Abrir no provedor</Button>}
                {opcao === 'naoOficial' && <Chip size="small" variant="outlined" color="error" label="Sessão do WhatsApp Web (QR Code)" />}
              </Stack>
              <Divider />
              <Conversa mensagens={atual.mensagens} mostrarCanal={opcao === 'coexistencia'} nome={atual.o.contato} />
              <Divider />
              <Stack direction="row" spacing={1} sx={{ p: 1.5 }}>
                <TextField size="small" fullWidth placeholder="Assumir a conversa e responder (a IA pausa)" disabled />
                <Button variant="contained" disabled>Enviar</Button>
              </Stack>
            </>
          ) : <Typography color="text.secondary" sx={{ p: 3 }}>Escolha uma conversa.</Typography>}
        </Stack>
      </Paper>

      <SimuladorCusto opcao={opcao} />
    </Stack>
  );
}

function SimuladorCusto({ opcao }: { opcao: OpcaoApi }) {
  const [cotacoesMes, setCotacoesMes] = useState(40);
  const [fornecedores, setFornecedores] = useState(15);
  const [retomadas, setRetomadas] = useState(20);
  const [marketing, setMarketing] = useState(false);
  const r = custoMensal(cotacoesMes, fornecedores, retomadas / 100, marketing);
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
      <Typography fontWeight={700}>Custo do WhatsApp por mês (simulação)</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Como o primeiro contato é por e-mail e o fornecedor chama no WhatsApp, a conversa abre a janela de 24 h sem custo. Só paga a mensagem que retoma uma conversa parada há mais de 24 h (um modelo aprovado pela Meta).
      </Typography>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }}>
        <TextField size="small" type="number" label="Cotações por mês" value={cotacoesMes} onChange={(e) => setCotacoesMes(num(e.target.value))} />
        <TextField size="small" type="number" label="Fornecedores por cotação" value={fornecedores} onChange={(e) => setFornecedores(num(e.target.value))} />
        <TextField size="small" type="number" label="Retomadas após 24 h (%)" value={retomadas} onChange={(e) => setRetomadas(Math.min(100, num(e.target.value)))} />
        <FormControlLabel control={<Switch checked={marketing} onChange={(e) => setMarketing(e.target.checked)} />} label="Meta classificar o modelo como marketing" />
      </Stack>
      <Divider sx={{ my: 2 }} />
      {opcao === 'naoOficial' ? (
        <Typography>Sem tarifa da Meta: {inteiro(r.conversas)} conversas por mês, com o risco de perder o número.</Typography>
      ) : (
        <Typography>
          {inteiro(r.conversas)} conversas por mês, {inteiro(r.retomadas)} retomadas pagas: cerca de <strong>US$ {r.dolares.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong> por mês
          {opcao === 'provedor' ? ', mais a mensalidade do provedor.' : '.'}
          <Typography component="span" variant="body2" color="text.secondary"> Tarifas da Meta para o Brasil, a conferir: utilidade US$ 0,0068 e marketing US$ 0,0625 por mensagem.</Typography>
        </Typography>
      )}
    </Paper>
  );
}

// ---------------------------------------------------------------- Integração com o robô

const PASSOS: Array<[string, string, string]> = [
  ['1', 'E-mail a centenas de fornecedores', 'Robô do outro DEV. O e-mail leva o código da cotação e um link para chamar no WhatsApp (o primeiro contato não é pelo WhatsApp, para seguir as regras dele).'],
  ['2', 'Fornecedor chama no WhatsApp', 'O link já traz a mensagem com o código (ex.: "COT-0418"), e a conversa nasce ligada à cotação.'],
  ['3', 'IA conversa e cota', 'Pergunta preço, unidade, frete, prazo e validade; lê fotos e PDFs; marca o que ficou em dúvida.'],
  ['4', 'Chega ao interno', 'A cotação e as propostas entram aqui (contrato abaixo), com a conversa completa.'],
  ['5', 'Compras confere e decide', 'Uma pessoa confere as leituras em dúvida e escolhe a proposta.'],
  ['6', 'Friday e compra', 'O item do quadro de Compras recebe o fornecedor e o preço; a nota depois aparece em Gestão › Compras.'],
];

const CONTRATO = `{
  "cotacao": "COT-0418",
  "item": "Cimento CP-II-F-32 (saco 50 kg)",
  "quantidade": 400,
  "unidade": "sc",
  "produtoErp": 10234,            // código do produto, para casar com o histórico
  "fridayItem": "1793804120703975/…", // item do quadro de Compras
  "funil": { "emails": 186, "whatsapp": 23, "cotaram": 6 },
  "propostas": [
    {
      "fornecedor": { "nome": "Depósito Serra Gaúcha", "cnpj": "00.000.000/0001-00", "whatsapp": "+55 51 9…" },
      "precoUnitario": 35.40,
      "precoPrazo": { "valor": 36.20, "condicao": "28 dias" },
      "frete": 380.00,
      "prazoEntregaDias": 3,
      "validade": "2026-12-12",
      "confianca": 0.96,
      "origem": "texto",            // texto | foto | pdf | audio
      "conversaId": "wa:…"          // para abrir a conversa completa
    }
  ],
  "atualizadoEm": "2026-12-09T11:20:00-03:00"
}`;

const ALINHAR = [
  'Casar o produto: o fornecedor escreve "cimento CP-II 50kg" e a nota diz "CIMENTO CPII-E-32 SC 50KG". O robô manda o código do produto (ERP) ou uma pessoa casa aqui?',
  'Unidade: saco × kg × caixa. A IA converte ou só confirma a unidade da cotação?',
  'Ligar a conversa à cotação: código no link do e-mail (wa.me com texto pronto) ou a IA pergunta?',
  'Quem guarda a conversa: o robô (e manda o link) ou o nosso banco (webhook da API)?',
  'Confiança mínima para entrar como conferida sem uma pessoa olhar.',
  'Descadastro e LGPD: o fornecedor que pede para não receber mais sai da lista de e-mails.',
];

function AbaRobo() {
  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 } }}>
        <Typography fontWeight={700} sx={{ mb: 1.5 }}>Fluxo</Typography>
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(6, 1fr)' } }}>
          {PASSOS.map(([n, titulo, texto]) => (
            <Paper key={n} variant="outlined" sx={{ p: 1.5, borderColor: n === '4' || n === '5' ? 'secondary.main' : undefined }}>
              <Typography variant="caption" color="text.secondary" fontWeight={700}>{n === '4' || n === '5' ? `${n} · nesta tela` : `${n} · ${n === '6' ? 'depois' : 'robô'}`}</Typography>
              <Typography fontWeight={700} variant="body2">{titulo}</Typography>
              <Typography variant="body2" color="text.secondary">{texto}</Typography>
            </Paper>
          ))}
        </Box>
      </Paper>

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} alignItems="stretch">
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, flex: 1, minWidth: 0 }}>
          <Typography fontWeight={700}>O que o robô entrega ao interno (proposta para alinhar)</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Uma cotação por envio, atualizada a cada proposta nova. Valores fictícios.</Typography>
          <pre className="cot-json">{CONTRATO}</pre>
        </Paper>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, flex: 1 }}>
          <Typography fontWeight={700} sx={{ mb: 1 }}>Pontos a alinhar com o outro DEV</Typography>
          <Stack component="ol" spacing={1} sx={{ pl: 2.5, m: 0 }}>
            {ALINHAR.map((t) => <Typography component="li" variant="body2" key={t}>{t}</Typography>)}
          </Stack>
        </Paper>
      </Stack>
    </Stack>
  );
}
