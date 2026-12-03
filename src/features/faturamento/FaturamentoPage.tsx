import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, CircularProgress, Container, MenuItem, Paper, Stack,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { useAuth } from '../../contexts/AuthContext';
import { editaArea } from '../../services/credenciais';
import {
  CATEGORIAS_RECEITA, COR, MAX_DIAS_NOTAS, MAX_DIAS_TOTAIS, POR_QUE_FORA, ROTULO_CURTO, compacto, dataBr, empresaCurta,
  erroDoPeriodo, escalaRedonda, foraEmGrupos, hojeIso, mensagemDeErro, mesCurto, mesLongo, moeda, percentual,
  periodoNotasPadrao, periodoPadrao, quantidade, reaisCurto, rotulo, trimestreRotulo,
  type CategoriaReceita, type NotasFaturamento, type ResumoFaturamento,
} from './faturamentoCore';
import { consultarFaturamento, consultarNotas } from './faturamentoDados';
import './faturamento.css';

// Gestão › Faturamento (2026-12-03; The Manuscript, 03_APLICACAO_WEB/20_FATURAMENTO.md): a receita bruta do grupo, lida do ERP360
// a cada consulta (Functions faturamentoResumo e faturamentoNotas), por mês, trimestre, tipo e empresa; à parte, as vendas entre
// empresas do grupo e o que ficou fora. Área faturamento: 'ver' vê os totais; 'editar' também os clientes e as notas.
// Veio da aba Faturamento do /MKI do ledur-dashboard-financeiro. Nada fica gravado no navegador.

const Cor = ({ categoria }: { categoria: CategoriaReceita }) => <i className="fat-cor" style={{ background: COR[categoria] }} />;

function Quadro({ titulo, descricao, children }: { titulo: string; descricao?: ReactNode; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h6" component="h2">{titulo}</Typography>
      {descricao && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>{descricao}</Typography>}
      {children}
    </Paper>
  );
}

function Valores({ titulo, cabecalho, linhas }: { titulo: string; cabecalho: string[]; linhas: ReactNode[][] }) {
  return (
    <Accordion disableGutters variant="outlined" sx={{ mt: 2, '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="body2" fontWeight={600}>{titulo}</Typography></AccordionSummary>
      <AccordionDetails sx={{ p: 0 }}>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow>{cabecalho.map((c, i) => <TableCell key={c} className={i ? 'num' : undefined} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
            <TableBody>{linhas.map((l, i) => <TableRow key={i}>{l.map((v, j) => <TableCell key={j} className={j ? 'num' : undefined}>{v}</TableCell>)}</TableRow>)}</TableBody>
          </Table>
        </TableContainer>
      </AccordionDetails>
    </Accordion>
  );
}

/** Barras empilhadas por mês, na largura real; a dica mostra os quatro tipos e o total do mês. */
function GraficoMensal({ mensal }: { mensal: ResumoFaturamento['mensal'] }) {
  const area = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(760);
  const [foco, setFoco] = useState<number | null>(null);
  useEffect(() => {
    const el = area.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setL(Math.max(320, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const A = 270;
  const esq = 64;
  const topo = 18;
  const base = A - 30;
  const linhas = escalaRedonda(Math.max(...mensal.map((m) => m.total)));
  const teto = linhas[linhas.length - 1];
  const y = (v: number) => base - (v / teto) * (base - topo);
  const faixa = (L - esq) / Math.max(1, mensal.length);
  const larg = Math.min(48, faixa * 0.62);
  const comAno = new Set(mensal.map((m) => m.anoMes.slice(0, 4))).size > 1;
  return (
    <div className="fat-grafico" ref={area}>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Receita bruta por mês e tipo">
        {linhas.map((t) => (
          <g key={t}>
            <line className="fat-grade" x1={esq} x2={L} y1={y(t)} y2={y(t)} />
            <text className="fat-eixo" x={esq - 8} y={y(t)} dy="0.32em" textAnchor="end">{reaisCurto(t)}</text>
          </g>
        ))}
        {mensal.map((m, i) => {
          const x = esq + i * faixa + (faixa - larg) / 2;
          let acumulado = 0;
          const segmentos = CATEGORIAS_RECEITA.filter((c) => m.porCategoria[c] > 0);
          return (
            <g key={m.anoMes} className={`fat-coluna${foco !== null && foco !== i ? ' apagada' : ''}`}>
              {segmentos.map((c, j) => {
                const v = m.porCategoria[c];
                const yTopo = y(acumulado + v);
                // 2 px de fundo entre os pedaços da pilha; o de cima tem os cantos arredondados
                const altura = Math.max(1, y(acumulado) - yTopo - (j > 0 ? 2 : 0));
                acumulado += v;
                if (j < segmentos.length - 1) return <rect key={c} x={x} y={yTopo} width={larg} height={altura} fill={COR[c]} />;
                const r = Math.min(4, altura, larg / 2);
                return <path key={c} fill={COR[c]} d={`M${x},${yTopo + altura}V${yTopo + r}Q${x},${yTopo} ${x + r},${yTopo}H${x + larg - r}Q${x + larg},${yTopo} ${x + larg},${yTopo + r}V${yTopo + altura}Z`} />;
              })}
              {larg >= 26 && m.total > 0 && <text className="fat-valor" x={x + larg / 2} y={y(m.total) - 7} textAnchor="middle">{compacto(m.total)}</text>}
              <text className="fat-eixo" x={x + larg / 2} y={base + 20} textAnchor="middle">{mesCurto(m.anoMes, comAno)}</text>
            </g>
          );
        })}
        {mensal.map((m, i) => (
          <rect key={m.anoMes} x={esq + i * faixa} y={topo} width={faixa} height={base - topo} fill="transparent"
            onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} />
        ))}
      </svg>
      {foco !== null && (
        // ao lado da coluna (à direita na primeira metade, à esquerda na segunda), sem cobrir a barra
        <div className="fat-dica" style={{
          left: `${((esq + (foco + 0.5) * faixa) / L) * 100}%`,
          transform: (esq + (foco + 0.5) * faixa) < L / 2 ? `translateX(${larg / 2 + 10}px)` : `translateX(calc(-100% - ${larg / 2 + 10}px))`,
        }}>
          <b>{mesLongo(mensal[foco].anoMes)}</b>
          {mensal[foco].total > 0 ? (
            <>
              {CATEGORIAS_RECEITA.map((c) => <div key={c}><span><Cor categoria={c} /> {ROTULO_CURTO[c]}</span><span>{moeda(mensal[foco].porCategoria[c])}</span></div>)}
              <div><b>Total</b><b>{moeda(mensal[foco].total)}</b></div>
            </>
          ) : <div>Sem receita no mês</div>}
        </div>
      )}
    </div>
  );
}

function Indicador({ titulo, valor, nota, categoria }: { titulo: string; valor: string; nota: string; categoria?: CategoriaReceita }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, flex: '1 1 210px', minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>{categoria && <Cor categoria={categoria} />}{titulo}</Typography>
      <Typography variant="h5" component="p" sx={{ my: 0.5, fontSize: { xs: '1.2rem', lg: '1.4rem' }, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      <Typography variant="caption" color="text.secondary">{nota}</Typography>
    </Paper>
  );
}

function Resultado({ d }: { d: ResumoFaturamento }) {
  const tipo = (c: CategoriaReceita) => d.porCategoria.find((p) => p.categoria === c) ?? { valor: 0, participacao: null };
  const maxEmpresa = Math.max(1, ...d.porEmpresa.map((e) => e.receitaBruta));
  const comValor = CATEGORIAS_RECEITA.filter((c) => tipo(c).valor > 0);
  const grupos = foraEmGrupos(d.fora);
  return (
    <Stack spacing={2.5}>
      <Typography variant="body1">
        De {dataBr(d.periodo.inicio)} a {dataBr(d.periodo.fim)}, o grupo teve receita bruta de <b>{moeda(d.resumo.receitaBruta)}</b>
        {comValor.map((c, i) => <span key={c}>{i === 0 ? ': ' : i === comValor.length - 1 ? ' e ' : ', '}<b>{moeda(tipo(c).valor)}</b> em {rotulo(c).toLowerCase()}</span>)}
        . As vendas entre empresas do grupo e o que ficou fora da receita não entram na conta.
      </Typography>

      <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5} aria-label="Resumo do faturamento">
        <Indicador titulo="Receita bruta" valor={moeda(d.resumo.receitaBruta)} nota={`${quantidade(d.resumo.qtdDocumentos)} notas e aluguéis`} />
        {CATEGORIAS_RECEITA.map((c) => <Indicador key={c} categoria={c} titulo={rotulo(c)} valor={moeda(tipo(c).valor)} nota={`${percentual(tipo(c).participacao)} da receita bruta`} />)}
      </Stack>

      <Quadro titulo="Receita bruta por mês" descricao="Notas pela data de emissão; aluguéis pela data em que entraram no banco. Passe o cursor nas barras para ver os valores.">
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={2} sx={{ mb: 1 }} component="ul" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {CATEGORIAS_RECEITA.map((c) => (
            <Typography key={c} component="li" variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
              <Cor categoria={c} /> {ROTULO_CURTO[c]} <b>{percentual(tipo(c).participacao)}</b>
            </Typography>
          ))}
        </Stack>
        <GraficoMensal mensal={d.mensal} />
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
          {d.trimestral.map((t) => <Chip key={t.trimestre} variant="outlined" label={<>{trimestreRotulo(t.trimestre)} <b>{moeda(t.total)}</b></>} />)}
        </Stack>
        <Valores titulo="Ver os valores mês a mês" cabecalho={['Mês', ...CATEGORIAS_RECEITA.map((c) => ROTULO_CURTO[c]), 'Total']}
          linhas={d.mensal.map((m) => [mesLongo(m.anoMes), ...CATEGORIAS_RECEITA.map((c) => moeda(m.porCategoria[c])), <b key="t">{moeda(m.total)}</b>])} />
      </Quadro>

      <Quadro titulo="Por empresa" descricao="Receita bruta de cada empresa, dividida por tipo, na mesma escala. As vendas entre empresas do grupo ficam à parte e não somam.">
        <Stack spacing={1.5}>
          {d.porEmpresa.map((e) => (
            <Box key={e.codEmpresa} title={e.empresa}>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.5 }}>
                <Typography variant="body2" fontWeight={600}>{empresaCurta(e.codEmpresa, e.empresa)}</Typography>
                <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>{moeda(e.receitaBruta)} · {percentual(e.participacao)}</Typography>
              </Stack>
              <div className="fat-barra" style={{ width: `${(e.receitaBruta / maxEmpresa) * 100}%` }}>
                {CATEGORIAS_RECEITA.filter((c) => e.porCategoria[c] > 0).map((c) => (
                  <i key={c} style={{ flex: e.porCategoria[c], background: COR[c] }} title={`${ROTULO_CURTO[c]}: ${moeda(e.porCategoria[c])}`} />
                ))}
              </div>
            </Box>
          ))}
        </Stack>
        {d.intercompany.total > 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            À parte, vendas entre empresas do grupo: {moeda(d.intercompany.total)} ({d.intercompany.porEmpresa.map((i) => `${empresaCurta(i.codEmpresa, i.empresa)} ${moeda(i.valor)}`).join('; ')}).
          </Typography>
        )}
        <Valores titulo="Ver os valores por empresa" cabecalho={['Empresa', 'Receita bruta', 'Participação', ...CATEGORIAS_RECEITA.map((c) => ROTULO_CURTO[c]), 'Entre empresas (à parte)']}
          linhas={d.porEmpresa.map((e) => [e.empresa, moeda(e.receitaBruta), percentual(e.participacao), ...CATEGORIAS_RECEITA.map((c) => moeda(e.porCategoria[c])), moeda(e.intercompany)])} />
      </Quadro>

      {d.clientes && (
        <Quadro titulo="Por cliente" descricao="Só para quem edita a área Faturamento. Os maiores clientes do período e o restante somado numa linha.">
          <TableContainer>
            <Table size="small">
              <TableHead><TableRow><TableCell sx={{ fontWeight: 700 }}>Cliente</TableCell><TableCell className="num" sx={{ fontWeight: 700 }}>Receita bruta</TableCell><TableCell className="num" sx={{ fontWeight: 700 }}>Participação</TableCell></TableRow></TableHead>
              <TableBody>
                {d.clientes.itens.map((c) => <TableRow key={c.codCliente ?? c.cliente}><TableCell>{c.cliente}</TableCell><TableCell className="num">{moeda(c.valor)}</TableCell><TableCell className="num">{percentual(c.participacao)}</TableCell></TableRow>)}
                {d.clientes.demais.quantidade > 0 && (
                  <TableRow><TableCell sx={{ color: 'text.secondary' }}>Demais {quantidade(d.clientes.demais.quantidade)} clientes</TableCell><TableCell className="num">{moeda(d.clientes.demais.valor)}</TableCell><TableCell className="num">{percentual(d.clientes.demais.participacao)}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Quadro>
      )}

      <Quadro titulo="O que ficou fora da receita" descricao="Documentos do período que não entram na receita bruta, pelo total de cada motivo, em dois grupos: o que não é venda e a venda que não conta.">
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><TableCell sx={{ fontWeight: 700 }}>Motivo</TableCell><TableCell className="num" sx={{ fontWeight: 700 }}>Documentos</TableCell><TableCell className="num" sx={{ fontWeight: 700 }}>Valor</TableCell><TableCell sx={{ fontWeight: 700 }}>Por que fica fora</TableCell></TableRow></TableHead>
            <TableBody>
              {grupos.map((g) => [
                <TableRow key={g.titulo}><TableCell colSpan={4} sx={{ bgcolor: 'action.hover' }}><b>{g.titulo}</b> <Typography component="span" variant="body2" color="text.secondary">{g.nota}</Typography></TableCell></TableRow>,
                ...(g.itens.length ? g.itens.map((f) => (
                  <TableRow key={f.categoria}><TableCell>{rotulo(f.categoria)}</TableCell><TableCell className="num">{quantidade(f.qtdDocumentos)}</TableCell><TableCell className="num">{moeda(f.valor)}</TableCell><TableCell sx={{ color: 'text.secondary' }}>{POR_QUE_FORA[f.categoria] ?? ''}</TableCell></TableRow>
                )) : [<TableRow key={`${g.titulo}-vazio`}><TableCell colSpan={4} sx={{ color: 'text.secondary' }}>Nada no período.</TableCell></TableRow>]),
              ])}
            </TableBody>
          </Table>
        </TableContainer>
      </Quadro>
    </Stack>
  );
}

/** Nota a nota (área faturamento 'editar'): até 31 dias e 200 notas, sob demanda. */
function Notas({ empresas }: { empresas: Array<{ codEmpresa: string; empresa: string }> }) {
  const padrao = periodoNotasPadrao(hojeIso());
  const [codEmpresa, setCodEmpresa] = useState('');
  const [inicio, setInicio] = useState(padrao.inicio);
  const [fim, setFim] = useState(padrao.fim);
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: NotasFaturamento | null }>({ carregando: false, erro: null, dados: null });
  const nomeEmpresa = (cod: string) => { const e = empresas.find((x) => x.codEmpresa === cod); return e ? empresaCurta(e.codEmpresa, e.empresa) : cod; };

  const consultar = async (ev: FormEvent) => {
    ev.preventDefault();
    const erro = erroDoPeriodo(inicio, fim, MAX_DIAS_NOTAS);
    if (erro) { setEstado({ carregando: false, erro, dados: null }); return; }
    setEstado({ carregando: true, erro: null, dados: null });
    try {
      setEstado({ carregando: false, erro: null, dados: await consultarNotas(codEmpresa || null, inicio, fim) });
    } catch (e) {
      console.error('Faturamento: notas', e);
      setEstado({ carregando: false, erro: mensagemDeErro(e), dados: null });
    }
  };

  const d = estado.dados;
  return (
    <Quadro titulo="Notas do faturamento" descricao="Conferência nota a nota, só para quem edita a área Faturamento. Consulta sob demanda de até 31 dias, com teto de 200 notas.">
      <Stack component="form" onSubmit={consultar} direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }}>
        <TextField select size="small" label="Empresa" value={codEmpresa} onChange={(e) => setCodEmpresa(e.target.value)} sx={{ minWidth: 180 }}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
          <MenuItem value="">Todas</MenuItem>
          {empresas.map((e) => <MenuItem key={e.codEmpresa} value={e.codEmpresa}>{empresaCurta(e.codEmpresa, e.empresa)}</MenuItem>)}
        </TextField>
        <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
        <Button type="submit" variant="contained" disabled={estado.carregando}>{estado.carregando ? 'Consultando…' : 'Consultar notas'}</Button>
        {d && <Button onClick={() => setEstado({ carregando: false, erro: null, dados: null })}>Fechar notas</Button>}
      </Stack>
      {estado.erro && <Alert severity="error" sx={{ mt: 2 }}>{estado.erro}</Alert>}
      {d && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary">
            {quantidade(d.quantidade)} nota(s) de {dataBr(d.periodo.inicio)} a {dataBr(d.periodo.fim)}{d.codEmpresa ? `, ${nomeEmpresa(d.codEmpresa)}` : ''}.
          </Typography>
          {d.truncado && <Alert severity="warning" sx={{ mt: 1 }}>Mostrando só as primeiras {d.limite} notas. Diminua o período ou escolha uma empresa.</Alert>}
          <TableContainer sx={{ mt: 1 }}>
            <Table size="small">
              <TableHead><TableRow>{['Data', 'Nota', 'Empresa', 'Cliente', 'Valor', 'Situação', 'Tipo'].map((t) => <TableCell key={t} className={t === 'Valor' ? 'num' : undefined} sx={{ fontWeight: 700 }}>{t}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {d.notas.length === 0 && <TableRow><TableCell colSpan={7} sx={{ color: 'text.secondary' }}>Nenhuma nota no período.</TableCell></TableRow>}
                {d.notas.map((n, i) => (
                  <TableRow key={`${n.codEmpresa}-${n.numero}-${i}`}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{dataBr(n.data)}</TableCell><TableCell>{n.numero}</TableCell><TableCell>{nomeEmpresa(n.codEmpresa)}</TableCell>
                    <TableCell>{n.cliente}</TableCell><TableCell className="num">{moeda(n.valor)}</TableCell>
                    <TableCell>{n.situacao === 'CANCELADA' ? 'Cancelada' : 'Autorizada'}</TableCell><TableCell>{rotulo(n.categoria)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}
    </Quadro>
  );
}

const EMPRESAS_DO_GRUPO = [{ codEmpresa: '1', empresa: 'Márcia' }, { codEmpresa: '2', empresa: 'Ledur' }, { codEmpresa: '3', empresa: 'Artebase' }];

export default function FaturamentoPage() {
  const { authorizationProfile } = useAuth();
  const podeEditar = editaArea(authorizationProfile, 'faturamento');
  const padrao = periodoPadrao(hojeIso());
  const [inicio, setInicio] = useState(padrao.inicio);
  const [fim, setFim] = useState(padrao.fim);
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: ResumoFaturamento | null }>({ carregando: true, erro: null, dados: null });
  const pedido = useRef(0);

  const consultar = async (de: string, ate: string) => {
    const erro = erroDoPeriodo(de, ate, MAX_DIAS_TOTAIS);
    if (erro) { setEstado((s) => ({ ...s, carregando: false, erro })); return; }
    const meu = ++pedido.current;
    setEstado((s) => ({ ...s, carregando: true, erro: null }));
    try {
      const dados = await consultarFaturamento(de, ate);
      if (meu === pedido.current) setEstado({ carregando: false, erro: null, dados });
    } catch (e) {
      console.error('Faturamento: totais', e);
      if (meu === pedido.current) setEstado({ carregando: false, erro: mensagemDeErro(e), dados: null });
    }
  };

  // Abre já consultando o ano até hoje, como a aba do /MKI.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void consultar(padrao.inicio, padrao.fim); }, []);

  const empresas = estado.dados?.porEmpresa.length ? estado.dados.porEmpresa : EMPRESAS_DO_GRUPO;

  return (
    <Container maxWidth="xl" sx={{ py: 3 }} className="faturamento">
      <Stack spacing={2.5}>
        <Box>
          <Typography variant="body1" color="text.secondary">
            Receita bruta do grupo: notas de serviço e de venda autorizadas, pelo valor bruto e pela data de emissão, mais os aluguéis pela data do recebimento. Período de até 1 ano.
          </Typography>
          <Stack component="form" onSubmit={(e: FormEvent) => { e.preventDefault(); void consultar(inicio, fim); }}
            direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems={{ sm: 'center' }} sx={{ mt: 2 }}>
            <TextField size="small" type="date" label="Início" value={inicio} onChange={(e) => setInicio(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField size="small" type="date" label="Fim" value={fim} onChange={(e) => setFim(e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
            <Button type="submit" variant="contained" disabled={estado.carregando}>Consultar</Button>
          </Stack>
        </Box>

        {estado.erro && <Alert severity="error">{estado.erro}</Alert>}
        {estado.carregando && !estado.dados && <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>}
        {estado.dados && (
          <Box sx={{ opacity: estado.carregando ? 0.5 : 1, transition: 'opacity 150ms' }} aria-busy={estado.carregando}>
            <Resultado d={estado.dados} />
          </Box>
        )}

        {podeEditar && <Notas empresas={empresas} />}

        <Quadro titulo="Como a receita é contada">
          <Box component="ul" sx={{ m: 0, pl: 2.5, '& li': { mb: 0.5 } }}>
            <li>Entram as notas de serviço e de venda autorizadas, pelo valor bruto (antes das retenções) e pela data de emissão.</li>
            <li>Aluguéis não têm nota: entram os lançamentos de Outros recebimentos (3.1.1.03.02) com “aluguel” no histórico, pela data do recebimento.</li>
            <li>O cliente é município quando a razão social começa por “Município de”; os demais clientes de serviço são privados.</li>
            <li>Venda de uma empresa do grupo para outra aparece à parte e não soma na receita do grupo.</li>
            <li>Os dados vêm do ERP360, lidos a cada consulta. Nada fica gravado.</li>
          </Box>
        </Quadro>
      </Stack>
    </Container>
  );
}
