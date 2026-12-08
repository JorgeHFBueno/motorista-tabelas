import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Container, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import {
  INICIO_TABELA, LIMITE_LISTA, ORDEM_PRECO_TEXTO, ORDEM_TEXTO, PASSO_TABELA, analisePrecos, dataBr, descPadrao, decimal2, desempenho, principalFornecedor, documentoTexto, efeitoTexto, escalaRedonda,
  filtroInicial, fornecedoresDaSelecao, inteiro, mensalPorEmpresa, mensagemDeErro, ordenado, pct, pctSinal, precosPorMes, produtosDaSelecao,
  quantidade, rankingMaterial, reais, reais2, reaisCurto, resumoGasto, retratoValido, rotuloMes, rotuloMesCurto, somaPor, temFiltro, temFiltroPreco, linhas, C,
  type BasePreco, type Direcao, type Filtro, type Ordem, type OrdemPreco, type Retrato,
} from './comprasCore';
import { lerRetratoCompras } from './comprasDados';
import './compras.css';

// Gestão › Compras (2026-12-03; The Manuscript, 03_APLICACAO_WEB/21_COMPRAS.md): o custo do material que as três empresas compraram
// no ano, pelas NF-e e NFS-e recebidas, a partir do retrato que o robô do Financeiro envia todo dia (comprasApi) e a Function
// comprasRetrato devolve a quem vê a área compras. Veio da aba Compras do /MKI do ledur-dashboard-financeiro (PR #37 do Samuel).
// Os filtros rodam no navegador e valem para todos os quadros; clicar numa barra ou linha filtra por ela. Nada fica gravado.

const corEmpresa = (i: number) => `var(--cmp-${(i % 3) + 1})`;
const corRegime = (i: number) => `var(--cmp-${(i % 4) + 1})`;
const Cor = ({ cor }: { cor: string }) => <i className="cmp-cor" style={{ background: cor }} />;

function Quadro({ titulo, descricao, children }: { titulo: ReactNode; descricao?: ReactNode; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Typography variant="h6" component="h2">{titulo}</Typography>
      {descricao && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>{descricao}</Typography>}
      {children}
    </Paper>
  );
}

function Subtitulo({ children }: { children: ReactNode }) {
  return <Typography variant="subtitle2" component="h3" sx={{ mt: 2, mb: 1 }}>{children}</Typography>;
}

function Indicadores({ itens }: { itens: Array<[string, string, string]> }) {
  return (
    <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5}>
      {itens.map(([rotulo, valor, nota]) => (
        <Paper key={rotulo} variant="outlined" sx={{ p: 2, flex: '1 1 200px', minWidth: 0 }}>
          <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
          <Typography variant="h5" component="p" sx={{ my: 0.5, fontSize: { xs: '1.2rem', lg: '1.4rem' }, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
          <Typography variant="caption" color="text.secondary">{nota}</Typography>
        </Paper>
      ))}
    </Stack>
  );
}

type Barra = { chave: number; valor: number; nome: string; ativo: boolean; cor?: string; dica?: string };

/** Barras horizontais clicáveis; o valor do mouse vai no title. */
function ListaBarras({ itens, aoClicar, curto = reaisCurto, rolagem = false }: { itens: Barra[]; aoClicar?: (chave: number) => void; curto?: (v: number) => string; rolagem?: boolean }) {
  if (!itens.length) return <Typography variant="body2" color="text.secondary">Sem compras nesse filtro.</Typography>;
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <div className={`cmp-hbs${itens.some((i) => i.ativo) ? ' com-sel' : ''}${rolagem ? ' rolagem' : ''}`}>
      {itens.map((i) => (
        <button key={i.chave} type="button" className="cmp-hb" aria-pressed={i.ativo} title={i.dica ?? i.nome} onClick={() => aoClicar?.(i.chave)}>
          <span className="cmp-hb-l">{i.nome}</span>
          <span className="cmp-hb-t"><i style={{ width: `${(100 * i.valor) / max}%`, background: i.cor ?? 'var(--cmp-1)' }} /></span>
          <span className="cmp-hb-v">{curto(i.valor)}</span>
        </button>
      ))}
    </div>
  );
}

/** As 12 maiores, com "Mostrar todos"; o item escolhido aparece mesmo fora das 12. */
function ListaComMais({ mapa, nome, selecionado, aoEscolher }: { mapa: Map<number, number>; nome: (c: number) => string; selecionado: number | null; aoEscolher: (c: number) => void }) {
  const [todos, setTodos] = useState(false);
  const soma = [...mapa.values()].reduce((a, b) => a + b, 0);
  const ordem = ordenado(mapa);
  const visiveis = todos ? ordem : ordem.slice(0, LIMITE_LISTA);
  if (selecionado !== null && !visiveis.some(([c]) => c === selecionado)) {
    const achado = ordem.find(([c]) => c === selecionado);
    if (achado) visiveis.push(achado);
  }
  return (
    <>
      <ListaBarras rolagem={todos} aoClicar={aoEscolher}
        itens={visiveis.map(([chave, valor]) => ({ chave, valor, nome: nome(chave), ativo: selecionado === chave, dica: `${nome(chave)}: ${reais(valor)} (${pct(soma ? valor / soma : 0)} da seleção)` }))} />
      {ordem.length > LIMITE_LISTA && <Button size="small" onClick={() => setTodos((t) => !t)} sx={{ mt: 0.5 }}>{todos ? `Mostrar só as ${LIMITE_LISTA} maiores` : `Mostrar todos (${ordem.length})`}</Button>}
    </>
  );
}

function useLargura(inicial: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [L, setL] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setL(Math.max(300, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, L] as const;
}

/** Dica ao lado da coluna (à direita na primeira metade, à esquerda na segunda). */
const posicaoDica = (centro: number, L: number, meiaLargura: number) => ({
  left: `${(centro / L) * 100}%`,
  transform: centro < L / 2 ? `translateX(${meiaLargura + 10}px)` : `translateX(calc(-100% - ${meiaLargura + 10}px))`,
});

/** Gasto por mês, empilhado por empresa; o clique num mês filtra o período para ele (de novo, volta ao ano). */
function GraficoMensal({ d, f, aoClicarMes }: { d: Retrato; f: Filtro; aoClicarMes: (mes: number) => void }) {
  const [ref, L] = useLargura(760);
  const [foco, setFoco] = useState<number | null>(null);
  const meses = mensalPorEmpresa(d, f);
  const A = 260;
  const esq = 72;
  const topo = 18;
  const base = A - 30;
  const escala = escalaRedonda(Math.max(...meses.map((m) => m.total)));
  const teto = escala[escala.length - 1];
  const y = (v: number) => base - (v / teto) * (base - topo);
  const faixa = (L - esq) / meses.length;
  const larg = Math.min(44, faixa * 0.62);
  return (
    <div className="cmp-grafico" ref={ref}>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label="Gasto por mês, empilhado por empresa">
        {escala.map((t) => (
          <g key={t}>
            <line className="cmp-grade" x1={esq} x2={L} y1={y(t)} y2={y(t)} />
            <text className="cmp-eixo" x={esq - 8} y={y(t)} dy="0.32em" textAnchor="end">{t === 0 ? 'R$ 0' : reaisCurto(t)}</text>
          </g>
        ))}
        {meses.map((m, i) => {
          const x = esq + i * faixa + (faixa - larg) / 2;
          const fora = m.mes < f.de || m.mes > f.ate;
          const ativos = d.empresas.map((_, j) => j).filter((j) => m.porEmpresa[j] > 0);
          let acumulado = 0;
          return (
            <g key={m.mes} className={`cmp-coluna${fora || (foco !== null && foco !== i) ? ' apagada' : ''}`}>
              {ativos.map((j, n) => {
                const v = m.porEmpresa[j];
                const yTopo = y(acumulado + v);
                const altura = Math.max(1, y(acumulado) - yTopo - (n > 0 ? 2 : 0));
                acumulado += v;
                if (n < ativos.length - 1) return <rect key={j} x={x} y={yTopo} width={larg} height={altura} fill={corEmpresa(j)} />;
                const r = Math.min(4, altura, larg / 2);
                return <path key={j} fill={corEmpresa(j)} d={`M${x},${yTopo + altura}V${yTopo + r}Q${x},${yTopo} ${x + r},${yTopo}H${x + larg - r}Q${x + larg},${yTopo} ${x + larg},${yTopo + r}V${yTopo + altura}Z`} />;
              })}
              {larg >= 26 && m.total > 0 && <text className="cmp-valor" x={x + larg / 2} y={y(m.total) - 7} textAnchor="middle">{reaisCurto(m.total).replace('R$ ', '')}</text>}
              <text className="cmp-eixo" x={x + larg / 2} y={base + 20} textAnchor="middle">{rotuloMesCurto(m.mes)}{m.mes === d.mesParcial ? '*' : ''}</text>
            </g>
          );
        })}
        {meses.map((m, i) => (
          <rect key={m.mes} x={esq + i * faixa} y={topo} width={faixa} height={base - topo} fill="transparent" style={{ cursor: 'pointer' }}
            onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} onClick={() => aoClicarMes(m.mes)} />
        ))}
      </svg>
      {foco !== null && (
        <div className="cmp-dica" style={posicaoDica(esq + (foco + 0.5) * faixa, L, larg / 2)}>
          <b>{rotuloMes(meses[foco].mes)}{meses[foco].mes === d.mesParcial ? ' (parcial)' : ''}</b>
          {meses[foco].total > 0 ? (
            <>
              {d.empresas.map((e, j) => <div key={e}><span><Cor cor={corEmpresa(j)} /> {e}</span><span>{reais(meses[foco].porEmpresa[j])}</span></div>)}
              <div><b>Total</b><b>{reais(meses[foco].total)}</b></div>
            </>
          ) : <div>Sem compras no mês</div>}
        </div>
      )}
    </div>
  );
}

function MiniBarras({ valores }: { valores: number[] }) {
  const W = 88;
  const H = 22;
  const max = Math.max(...valores, 0) || 1;
  const larg = W / valores.length;
  return (
    <svg className="cmp-mini" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {valores.map((v, i) => { const h = ((H - 1) * v) / max; return <rect key={i} x={i * larg + 0.5} y={H - h} width={Math.max(1, larg - 2)} height={h} />; })}
    </svg>
  );
}

function MiniLinha({ precos }: { precos: Array<number | null> }) {
  const validos = precos.filter((p): p is number => p !== null);
  if (validos.length < 2) return null;
  const W = 88;
  const H = 22;
  const min = Math.min(...validos);
  const faixa = Math.max(...validos) - min || 1;
  const x = (i: number) => 2 + ((W - 6) * i) / (precos.length - 1);
  const y = (v: number) => H - 3 - ((H - 6) * (v - min)) / faixa;
  let d = '';
  let ultimo: [number, number] = [0, 0];
  precos.forEach((p, i) => { if (p === null) return; d += `${d ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p).toFixed(1)}`; ultimo = [x(i), y(p)]; });
  return <svg className="cmp-mini" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><path d={d} /><circle cx={ultimo[0]} cy={ultimo[1]} r={2.5} /></svg>;
}

/** Preço por mês de um produto, com o mês analisado em destaque. */
function GraficoPreco({ d, produto, porMes, mesAnalisado }: { d: Retrato; produto: number; porMes: Map<number, [number, number]>; mesAnalisado: number }) {
  const [ref, L] = useLargura(560);
  const [foco, setFoco] = useState<number | null>(null);
  const p = d.produtos[produto];
  const unidade = p.unidade || 'unidade';
  const meses = d.mesesPreco;
  const A = 280;
  const esq = 64;
  const dir = 56;
  const topo = 14;
  const baixoEixo = 26;
  const pontos = meses.map((mes, i) => { const a = porMes.get(mes); return a && a[0] ? { i, mes, preco: a[1] / a[0] } : null; }).filter((x): x is { i: number; mes: number; preco: number } => x !== null);
  if (!pontos.length) return <Typography variant="body2" color="text.secondary">Sem compra com quantidade nesse filtro.</Typography>;
  const min = Math.min(...pontos.map((x) => x.preco));
  const max = Math.max(...pontos.map((x) => x.preco));
  const folga = (max - min) * 0.15 || max * 0.05 || 1;
  const baixo = Math.max(0, min - folga);
  const alto = max + folga;
  const y = (v: number) => topo + (A - topo - baixoEixo) * (1 - (v - baixo) / (alto - baixo));
  const x = (i: number) => esq + ((L - esq - dir) * i) / Math.max(1, meses.length - 1);
  const passo = (L - esq - dir) / Math.max(1, meses.length - 1);
  const ultimo = pontos[pontos.length - 1];
  const a = foco === null ? undefined : porMes.get(meses[foco]);
  return (
    <div className="cmp-grafico" ref={ref}>
      <svg width={L} height={A} viewBox={`0 0 ${L} ${A}`} role="img" aria-label={`Preço por mês de ${p.nome}`}>
        {[0, 1, 2, 3, 4].map((k) => { const v = baixo + ((alto - baixo) * k) / 4; return (
          <g key={k}><line className="cmp-grade" x1={esq} x2={L - dir} y1={y(v)} y2={y(v)} /><text className="cmp-eixo" x={esq - 8} y={y(v)} dy="0.32em" textAnchor="end">{decimal2(v)}</text></g>
        ); })}
        {meses.map((mes, i) => (mes % 100 === 1 || mes % 100 === 7 || i === meses.length - 1) && (
          <text key={mes} className="cmp-eixo" x={x(i)} y={A - 8} textAnchor="middle">{rotuloMes(mes).replace('/20', '/')}</text>
        ))}
        <path className="cmp-preco-linha" d={pontos.map((pt, n) => `${n ? 'L' : 'M'}${x(pt.i).toFixed(1)} ${y(pt.preco).toFixed(1)}`).join('')} />
        {pontos.map((pt) => <circle key={pt.mes} className={`cmp-ponto${pt.mes === mesAnalisado ? ' atual' : ''}`} cx={x(pt.i)} cy={y(pt.preco)} r={pt.mes === mesAnalisado ? 5.5 : 4} />)}
        <text className="cmp-valor" x={x(ultimo.i) + 8} y={y(ultimo.preco) + 4}>{decimal2(ultimo.preco)}</text>
        {meses.map((mes, i) => <rect key={mes} x={x(i) - passo / 2} y={topo} width={passo} height={A - topo - baixoEixo} fill="transparent" onMouseEnter={() => setFoco(i)} onMouseLeave={() => setFoco(null)} />)}
      </svg>
      {foco !== null && (
        <div className="cmp-dica" style={posicaoDica(x(foco), L, 4)}>
          <b>{rotuloMes(meses[foco])}{meses[foco] === d.mesParcial ? ' (parcial)' : ''}</b>
          {a && a[0] ? (
            <>
              <div><span>Preço por {unidade}</span><span>{reais2(a[1] / a[0])}</span></div>
              <div><span>Comprado</span><span>{quantidade(a[0])} {p.unidade ?? ''}</span></div>
              <div><span>Valor</span><span>{reais(a[1])}</span></div>
            </>
          ) : <div>Sem compra no mês</div>}
        </div>
      )}
      <Stack direction="row" spacing={2} sx={{ mt: 0.5 }}>
        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Cor cor="var(--cmp-up)" /> Mês analisado</Typography>
        <Typography variant="caption" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}><Cor cor="var(--cmp-1)" /> Outros meses com compra</Typography>
      </Stack>
    </div>
  );
}

const Num = ({ children }: { children: ReactNode }) => <TableCell className="num">{children}</TableCell>;
const Th = ({ children, num }: { children: ReactNode; num?: boolean }) => <TableCell className={num ? 'num' : undefined} sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>{children}</TableCell>;
const Participacao = ({ fracao, texto }: { fracao: number; texto: string }) => (
  <TableCell className="num"><span className="cmp-barra"><i style={{ width: `${Math.max(0, Math.min(100, 100 * fracao))}%` }} /></span>{texto}</TableCell>
);
const ORDENS_PRECO: Array<[OrdemPreco, string]> = [
  ['efeito', 'Efeito no mês'], ['variacao', 'Variação (%)'], ['diferenca', 'Diferença por unidade'], ['antes', 'Preço antes'], ['agora', 'Preço agora'],
  ['gasto', 'Gasto no mês'], ['nome', 'Produto'], ['categoria', 'Categoria'], ['unidade', 'Unidade'],
];
/** Número digitado ("10,5", "1.000", "10.5" ou, com `negativo`, "-10"); vazio ou inválido = sem limite. */
const numeroDigitado = (t: string, negativo = false) => {
  const limpo = t.trim().replace(/^[−–]/, '-');
  const sinal = negativo && limpo.startsWith('-') ? -1 : 1;
  const corpo = sinal < 0 ? limpo.slice(1).trim() : limpo;
  const n = Number((/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(corpo) ? corpo.replace(/\./g, '') : corpo).replace(',', '.'));
  return corpo === '' || !Number.isFinite(n) || n < 0 ? null : sinal * n;
};
const MaisLinhas = ({ restantes, aoClicar }: { restantes: number; aoClicar: () => void }) => (restantes > 0 ? <Button size="small" onClick={aoClicar} sx={{ mt: 1 }}>Mostrar mais ({inteiro(restantes)} restantes)</Button> : null);

function Telas({ d }: { d: Retrato }) {
  const [f, setF] = useState<Filtro>(() => filtroInicial(d));
  const muda = (parcial: Partial<Filtro>) => setF((atual) => ({ ...atual, ...parcial }));
  const alterna = <K extends 'empresa' | 'categoria' | 'fornecedor' | 'regime'>(campo: K, valor: number) => setF((atual) => ({ ...atual, [campo]: atual[campo] === valor ? null : valor }));
  const [buscaProduto, setBuscaProduto] = useState('');
  const [buscaPreco, setBuscaPreco] = useState('');
  const [buscaFornecedor, setBuscaFornecedor] = useState('');
  const [limProdutos, setLimProdutos] = useState(INICIO_TABELA);
  const [limPrecos, setLimPrecos] = useState(INICIO_TABELA);
  const [limFornecedores, setLimFornecedores] = useState(INICIO_TABELA);
  const [varMinTxt, setVarMinTxt] = useState('');
  const [varMaxTxt, setVarMaxTxt] = useState('');
  const [gastoMinTxt, setGastoMinTxt] = useState('');

  const resumo = resumoGasto(d, f);
  const gestao = desempenho(d, f);
  const principais = principalFornecedor(d, f);
  const material = rankingMaterial(d, f);
  const produtos = produtosDaSelecao(d, f, buscaProduto);
  const precos = analisePrecos(d, f, buscaPreco);
  const fornecedores = fornecedoresDaSelecao(d, f, buscaFornecedor);
  const porEmpresa = somaPor(linhas(d, f, ['empresa']), C.EMPRESA);
  const somaEmpresas = [...porEmpresa.values()].reduce((a, b) => a + b, 0);
  const fornecedoresUsados = useMemo(() => {
    const usados = new Set(d.itens.map((r) => r[C.FORNECEDOR]));
    return d.fornecedores.map((x, i) => ({ i, nome: x.nome })).filter((x) => usados.has(x.i)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [d]);
  const categoriasOrdem = useMemo(() => d.categorias.map((nome, i) => ({ nome, i })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [d]);
  const mesesPrecoTela = useMemo(() => [...d.mesesPreco].filter((m) => m >= d.meses[0]).reverse(), [d]);
  const faixaMeses = `${rotuloMesCurto(d.meses[0])} a ${rotuloMesCurto(d.meses[d.meses.length - 1])}`;
  const umaCategoria = f.categoria !== null;
  const ordenar = (ordem: Ordem) => muda(f.ordem === ordem ? { ordemDesc: !f.ordemDesc } : { ordem, ordemDesc: !ORDEM_TEXTO.includes(ordem) });
  const ThOrdem = ({ ordem, children, num }: { ordem: Ordem; children: ReactNode; num?: boolean }) => (
    <TableCell className={num ? 'num' : undefined} sx={{ fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }} onClick={() => ordenar(ordem)}
      aria-sort={f.ordem === ordem ? (f.ordemDesc ? 'descending' : 'ascending') : 'none'}>
      {children}{f.ordem === ordem ? (f.ordemDesc ? ' ▼' : ' ▲') : ''}
    </TableCell>
  );

  const mudaPreco = (parcial: Partial<Filtro>) => { muda(parcial); setLimPrecos(INICIO_TABELA); };
  const ordenarPreco = (ordem: OrdemPreco) => mudaPreco(f.precoOrdem === ordem ? { precoDesc: !f.precoDesc } : { precoOrdem: ordem, precoDesc: descPadrao(ordem, f.precoDirecao) });
  const textoPreco = ORDEM_PRECO_TEXTO.includes(f.precoOrdem);
  const limparPreco = () => {
    mudaPreco({ precoOrdem: 'efeito', precoDesc: descPadrao('efeito', f.precoDirecao), precoVarMin: null, precoVarMax: null, precoGastoMin: null });
    setVarMinTxt(''); setVarMaxTxt(''); setGastoMinTxt(''); setBuscaPreco('');
  };
  const ThPreco = ({ ordem, children, num }: { ordem: OrdemPreco; children: ReactNode; num?: boolean }) => (
    <TableCell className={num ? 'num' : undefined} sx={{ fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }} onClick={() => ordenarPreco(ordem)}
      aria-sort={f.precoOrdem === ordem ? (f.precoDesc ? 'descending' : 'ascending') : 'none'}>
      {children}{f.precoOrdem === ordem ? (f.precoDesc ? ' ▼' : ' ▲') : ''}
    </TableCell>
  );

  return (
    <Stack spacing={2.5}>
      <Typography variant="body1" color="text.secondary">
        O custo do material que as três empresas compraram em {Math.floor(d.meses[0] / 100)}, pelas NF-e e NFS-e recebidas e pela data da nota, até{' '}
        <b>{dataBr(d.dadosAte)}</b>. Serviços ficam fora. Retrato gerado em {dataBr(d.geradoEm)}. Os filtros abaixo valem para todos os quadros; clique numa
        barra ou linha para filtrar por ela.
      </Typography>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5} alignItems="center" role="group" aria-label="Filtros de compras">
          <TextField select size="small" label="De" value={f.de} onChange={(e) => { const de = Number(e.target.value); muda({ de, ate: Math.max(de, f.ate) }); }} sx={{ minWidth: 120 }}>
            {d.meses.map((m) => <MenuItem key={m} value={m}>{rotuloMes(m)}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Até" value={f.ate} onChange={(e) => { const ate = Number(e.target.value); muda({ ate, de: Math.min(ate, f.de) }); }} sx={{ minWidth: 120 }}>
            {d.meses.map((m) => <MenuItem key={m} value={m}>{rotuloMes(m)}</MenuItem>)}
          </TextField>
          <ToggleButtonGroup size="small" exclusive value={f.empresa ?? -1} onChange={(_, v) => v !== null && muda({ empresa: v === -1 ? null : v })} aria-label="Empresa">
            <ToggleButton value={-1}>Todas</ToggleButton>
            {d.empresas.map((e, i) => <ToggleButton key={e} value={i}>{e}</ToggleButton>)}
          </ToggleButtonGroup>
          <ToggleButtonGroup size="small" exclusive value={f.tipo ?? -1} onChange={(_, v) => v !== null && muda({ tipo: v === -1 ? null : v })} aria-label="Tipo de gasto">
            <ToggleButton value={-1}>Tudo</ToggleButton>
            {d.tiposGasto.map((t, i) => <ToggleButton key={t} value={i}>{t}</ToggleButton>)}
          </ToggleButtonGroup>
          <TextField select size="small" label="Categoria" value={f.categoria ?? -1} onChange={(e) => muda({ categoria: Number(e.target.value) === -1 ? null : Number(e.target.value) })} sx={{ minWidth: 180 }}>
            <MenuItem value={-1}>Todas</MenuItem>
            {categoriasOrdem.map((c) => <MenuItem key={c.i} value={c.i}>{c.nome}</MenuItem>)}
          </TextField>
          <Autocomplete size="small" sx={{ minWidth: 260, flex: '1 1 260px' }} options={fornecedoresUsados} getOptionLabel={(o) => o.nome}
            value={fornecedoresUsados.find((o) => o.i === f.fornecedor) ?? null} onChange={(_, o) => muda({ fornecedor: o ? o.i : null })}
            isOptionEqualToValue={(a, b) => a.i === b.i} renderInput={(p) => <TextField {...p} label="Fornecedor" placeholder="Digite para buscar" />} />
          {temFiltro(d, f) && <Button onClick={() => { setF((atual) => ({
            ...filtroInicial(d), precoMes: atual.precoMes, precoBase: atual.precoBase, precoDirecao: atual.precoDirecao, precoOrdem: atual.precoOrdem,
            precoDesc: atual.precoDesc, precoVarMin: atual.precoVarMin, precoVarMax: atual.precoVarMax, precoGastoMin: atual.precoGastoMin,
          })); setBuscaFornecedor(''); setBuscaProduto(''); }}>Limpar filtros</Button>}
        </Stack>
      </Paper>

      <Quadro titulo="Desempenho de Compras" descricao="Os indicadores da gestão de Compras, no período e nos filtros do topo. A referência de preço é o menor preço médio mensal pago nos 6 meses anteriores; as altas e quedas comparam com a média dos 3 meses anteriores, como no quadro de preços.">
        <Indicadores itens={[
          ['Pago acima do menor preço de 6 meses', reais(gestao.acima), gestao.comparavel ? `${pct(gestao.acima / gestao.comparavel)} de ${reaisCurto(gestao.comparavel)} comparáveis` : 'sem produto comparável'],
          ['Efeito das altas', reais(gestao.altas), 'a mais, contra a média dos 3 meses anteriores'],
          ['Efeito das quedas', reais(-gestao.quedas), 'a menos, contra a média dos 3 meses anteriores'],
          ['Peso do principal fornecedor', principais[0] ? pct(principais[0].participacao) : '—', principais[0] ? `${d.fornecedores[principais[0].fornecedor].nome} em ${d.categorias[principais[0].categoria]}` : 'sem material nesse filtro'],
        ]} />
        <Subtitulo>Mês a mês</Subtitulo>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><Th>Mês</Th><Th num>Gasto comparável</Th><Th num>Acima do menor de 6 meses</Th><Th num>% acima</Th><Th num>Efeito das altas</Th><Th num>Efeito das quedas</Th></TableRow></TableHead>
            <TableBody>
              {gestao.porMes.map((m) => (
                <TableRow key={m.mes}>
                  <TableCell>{rotuloMes(m.mes)}{m.mes === d.mesParcial ? ' (parcial)' : ''}</TableCell>
                  <Num>{reais(m.comparavel)}</Num><Num>{reais(m.acima)}</Num><Num>{m.comparavel ? pct(m.acima / m.comparavel) : '—'}</Num>
                  <Num>{reais(m.altas)}</Num><Num>{reais(-m.quedas)}</Num>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, mt: 1 }}>
          <div>
            <Subtitulo>Produtos que mais pagaram acima do menor preço</Subtitulo>
            <ListaBarras curto={reais}
              itens={gestao.produtos.slice(0, 10).map(([chave, valor]) => ({ chave, valor, nome: d.produtos[chave].nome, ativo: false, cor: 'var(--cmp-up)', dica: `${d.produtos[chave].nome}: ${reais(valor)} acima do menor preço de 6 meses` }))} />
          </div>
          <div>
            <Subtitulo>Por categoria</Subtitulo>
            <ListaBarras curto={reais} aoClicar={(c) => alterna('categoria', c)}
              itens={gestao.categorias.slice(0, 10).map(([chave, valor]) => ({ chave, valor, nome: d.categorias[chave], ativo: f.categoria === chave, cor: 'var(--cmp-up)', dica: `${d.categorias[chave]}: ${reais(valor)} acima do menor preço de 6 meses` }))} />
          </div>
        </Box>
        <Subtitulo>Peso do principal fornecedor nas maiores categorias de material</Subtitulo>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><Th>Categoria</Th><Th num>Gasto</Th><Th>Principal fornecedor</Th><Th num>Peso</Th><Th num>Fornecedores</Th></TableRow></TableHead>
            <TableBody>
              {!principais.length && <TableRow><TableCell colSpan={5} sx={{ color: 'text.secondary' }}>Sem material nesse filtro.</TableCell></TableRow>}
              {principais.map((x) => (
                <TableRow key={x.categoria} hover className={`cmp-linha${f.categoria === x.categoria ? ' sel' : ''}`} onClick={() => alterna('categoria', x.categoria)}>
                  <TableCell>{d.categorias[x.categoria]}</TableCell><Num>{reais(x.valor)}</Num><TableCell>{d.fornecedores[x.fornecedor].nome}</TableCell>
                  <Participacao fracao={x.participacao} texto={pct(x.participacao)} /><Num>{inteiro(x.fornecedores)}</Num>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Quadro>

      <Quadro titulo="Gasto por empresa, categoria e fornecedor" descricao="Clique numa barra para filtrar a tela inteira; clique de novo para tirar o filtro. No gráfico, o clique num mês filtra o período para ele.">
        <Indicadores itens={[
          ['Gasto na seleção', reais(resumo.gasto), `${inteiro(resumo.itensDeNota)} itens de nota`],
          ['Média por mês fechado', reais(resumo.mediaFechados), `${resumo.mesesFechados} ${resumo.mesesFechados === 1 ? 'mês' : 'meses'}`],
          ['Mês de maior gasto', resumo.maiorMes ? rotuloMes(resumo.maiorMes) : '—', resumo.maiorMes ? reais(resumo.valorMaiorMes) : ''],
          ['Fornecedores', inteiro(resumo.fornecedores), 'com nota na seleção'],
        ]} />
        <Subtitulo>Gasto por mês</Subtitulo>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={2} sx={{ mb: 1 }}>
          {d.empresas.map((e, j) => <Typography key={e} variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Cor cor={corEmpresa(j)} /> {e}</Typography>)}
          {d.mesParcial !== null && d.meses.includes(d.mesParcial) && <Typography variant="body2" color="text.secondary">* {rotuloMes(d.mesParcial)} parcial, até {dataBr(d.dadosAte)}</Typography>}
        </Stack>
        <GraficoMensal d={d} f={f} aoClicarMes={(mes) => muda(f.de === mes && f.ate === mes ? { de: d.meses[0], ate: d.meses[d.meses.length - 1] } : { de: mes, ate: mes })} />
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' }, mt: 1 }}>
          <div>
            <Subtitulo>Por empresa</Subtitulo>
            <ListaBarras aoClicar={(c) => alterna('empresa', c)}
              itens={ordenado(porEmpresa).map(([chave, valor]) => ({ chave, valor, nome: d.empresas[chave], cor: corEmpresa(chave), ativo: f.empresa === chave, dica: `${d.empresas[chave]}: ${reais(valor)} (${pct(somaEmpresas ? valor / somaEmpresas : 0)} da seleção)` }))} />
          </div>
          <div>
            <Subtitulo>Por categoria</Subtitulo>
            <ListaComMais mapa={somaPor(linhas(d, f, ['categoria']), C.CATEGORIA)} nome={(c) => d.categorias[c]} selecionado={f.categoria} aoEscolher={(c) => alterna('categoria', c)} />
          </div>
          <div>
            <Subtitulo>Por fornecedor</Subtitulo>
            <ListaComMais mapa={somaPor(linhas(d, f, ['fornecedor']), C.FORNECEDOR)} nome={(c) => d.fornecedores[c].nome} selecionado={f.fornecedor} aoEscolher={(c) => alterna('fornecedor', c)} />
          </div>
        </Box>
      </Quadro>

      <Quadro titulo="Categoria de material com maior gasto" descricao="Material é tudo o que não é serviço, máquina, forma ou veículo; inclui combustível, peças e alimentação. Segue o período, a empresa e o fornecedor escolhidos.">
        {!material.topo || material.gasto <= 0 ? <Typography variant="body2" color="text.secondary">Sem material nesse filtro.</Typography> : (
          <>
            <Typography variant="body1" sx={{ mb: 1.5 }}>
              <b>{d.categorias[material.topo[0]]}</b> · {reais(material.topo[1])} · {pct(material.topo[1] / material.gasto)} do material ({reais(material.gasto)})
            </Typography>
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><Th>#</Th><Th>Categoria</Th><Th>Gasto</Th><Th num>Valor</Th><Th num>% do material</Th><Th num>% acumulado</Th><Th num>{faixaMeses}</Th></TableRow></TableHead>
                <TableBody>
                  {[...material.linhas, ...(material.foraDoTopo ? [material.foraDoTopo] : [])].map((l) => (
                    <TableRow key={l.chave} hover className={`cmp-linha${f.categoria === l.chave ? ' sel' : ''}`} onClick={() => alterna('categoria', l.chave)}>
                      <TableCell>{l.posicao}</TableCell>
                      <TableCell>{d.categorias[l.chave]}</TableCell>
                      <TableCell sx={{ width: '24%' }}><span className="cmp-barra larga"><i style={{ width: `${(100 * l.valor) / material.topo![1]}%` }} /></span></TableCell>
                      <Num>{reais(l.valor)}</Num><Num>{pct(l.valor / material.gasto)}</Num><Num>{l.acumulado === null ? '—' : pct(l.acumulado)}</Num>
                      <Num><MiniBarras valores={l.meses} /></Num>
                    </TableRow>
                  ))}
                  {material.demais && (
                    <TableRow><TableCell /><TableCell sx={{ color: 'text.secondary' }}>Demais ({material.demais.quantidade})</TableCell><TableCell /><Num>{reais(material.demais.valor)}</Num><Num>{pct(material.demais.valor / material.gasto)}</Num><Num>100,0%</Num><TableCell /></TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </>
        )}
      </Quadro>

      <Quadro titulo={umaCategoria ? `Produtos de ${d.categorias[f.categoria!]}` : 'Produtos de todas as categorias'}
        descricao="Os produtos da seleção, do maior gasto para o menor. Para ver os de uma categoria, clique nela na tabela acima, na lista “Por categoria” ou escolha no filtro do topo. O preço médio é o valor dividido pela quantidade, na unidade da nota.">
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} sx={{ mb: 1 }}>
          <Typography variant="body2" sx={{ flex: 1 }}>{inteiro(produtos.quantidadeProdutos)} {produtos.quantidadeProdutos === 1 ? 'produto' : 'produtos'} · {reais(produtos.gasto)} na seleção</Typography>
          <TextField size="small" label="Buscar produto" placeholder="Ex.: tubo" value={buscaProduto} onChange={(e) => { setBuscaProduto(e.target.value); setLimProdutos(INICIO_TABELA); }} />
        </Stack>
        <TableContainer>
          <Table size="small">
            <TableHead><TableRow><Th>Produto</Th><Th>Un.</Th>{!umaCategoria && <Th>Categoria</Th>}<Th num>Quantidade</Th><Th num>Preço médio</Th><Th num>Valor</Th><Th num>% da seleção</Th><Th>Principal fornecedor</Th><Th num>{faixaMeses}</Th></TableRow></TableHead>
            <TableBody>
              {!produtos.lista.length && <TableRow><TableCell colSpan={9} sx={{ color: 'text.secondary' }}>Nenhum produto nesse filtro.</TableCell></TableRow>}
              {produtos.lista.slice(0, limProdutos).map((p) => {
                const maior = produtos.lista[0]?.valor || 1;
                return (
                  <TableRow key={p.chave}>
                    <TableCell>{d.produtos[p.chave].nome}</TableCell>
                    <TableCell>{d.produtos[p.chave].unidade ?? ''}</TableCell>
                    {!umaCategoria && <TableCell>{d.categorias[p.categoria]}</TableCell>}
                    <Num>{p.quantidade > 0 ? quantidade(p.quantidade) : '—'}</Num>
                    <Num>{p.precoMedio === null ? '—' : reais2(p.precoMedio)}</Num>
                    <Num>{reais(p.valor)}</Num>
                    <Participacao fracao={p.valor / maior} texto={pct(p.participacao)} />
                    <TableCell>{d.fornecedores[p.fornecedor].nome}{p.outrosFornecedores > 0 && <Typography component="small" variant="caption" color="text.secondary" display="block">e mais {p.outrosFornecedores} {p.outrosFornecedores === 1 ? 'fornecedor' : 'fornecedores'}</Typography>}</TableCell>
                    <Num><MiniBarras valores={p.meses} /></Num>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <MaisLinhas restantes={produtos.lista.length - limProdutos} aoClicar={() => setLimProdutos((l) => l + PASSO_TABELA)} />
      </Quadro>

      <Quadro titulo="Aumento de preços dos produtos" descricao="Preço médio pago por unidade, ponderado pela quantidade. Segue a empresa, a categoria e o fornecedor escolhidos. Ficam fora máquinas, formas, veículos e produtos com preço variando 3 vezes ou mais, porque isso costuma ser erro de grupo ou de unidade.">
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5} alignItems="center" sx={{ mb: 2 }}>
          <TextField select size="small" label="Mês analisado" value={f.precoMes} onChange={(e) => { muda({ precoMes: Number(e.target.value) }); setLimPrecos(INICIO_TABELA); }} sx={{ minWidth: 160 }}>
            {mesesPrecoTela.map((m) => <MenuItem key={m} value={m}>{rotuloMes(m)}{m === d.mesParcial ? ' (parcial)' : ''}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Comparar com" value={f.precoBase} onChange={(e) => { muda({ precoBase: e.target.value as BasePreco }); setLimPrecos(INICIO_TABELA); }} sx={{ minWidth: 240 }}>
            <MenuItem value="3m">Média dos 3 meses anteriores</MenuItem>
            <MenuItem value="ini">Primeira compra do ano</MenuItem>
            <MenuItem value="12m">Mesmo mês do ano anterior</MenuItem>
            <MenuItem value="6min">Menor preço dos 6 meses anteriores</MenuItem>
          </TextField>
          <ToggleButtonGroup size="small" exclusive value={f.precoDirecao} onChange={(_, v: Direcao | null) => { if (v) mudaPreco({ precoDirecao: v, precoDesc: descPadrao(f.precoOrdem, v) }); }} aria-label="Mostrar">
            <ToggleButton value="up">Aumentos</ToggleButton><ToggleButton value="dn">Quedas</ToggleButton><ToggleButton value="all">Todos</ToggleButton>
          </ToggleButtonGroup>
          <TextField size="small" label="Buscar produto" placeholder="Ex.: diesel" value={buscaPreco} onChange={(e) => { setBuscaPreco(e.target.value); setLimPrecos(INICIO_TABELA); }} />
        </Stack>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5} alignItems="center" sx={{ mb: 2 }}>
          <TextField select size="small" label="Ordenar por" value={f.precoOrdem} onChange={(e) => { const o = e.target.value as OrdemPreco; mudaPreco({ precoOrdem: o, precoDesc: descPadrao(o, f.precoDirecao) }); }} sx={{ minWidth: 200 }}>
            {ORDENS_PRECO.map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
          </TextField>
          <ToggleButtonGroup size="small" exclusive value={f.precoDesc ? 'desc' : 'asc'} onChange={(_, v: 'asc' | 'desc' | null) => v && mudaPreco({ precoDesc: v === 'desc' })} aria-label="Sentido da ordem">
            <ToggleButton value="desc">{textoPreco ? 'Z → A' : 'Decrescente'}</ToggleButton>
            <ToggleButton value="asc">{textoPreco ? 'A → Z' : 'Crescente'}</ToggleButton>
          </ToggleButtonGroup>
          <TextField size="small" label="Variação mín. (%)" placeholder="Ex.: 10 ou -5" value={varMinTxt} sx={{ width: 170 }}
            onChange={(e) => { setVarMinTxt(e.target.value); const n = numeroDigitado(e.target.value, true); mudaPreco({ precoVarMin: n === null ? null : n / 100 }); }} />
          <TextField size="small" label="Variação máx. (%)" placeholder="Ex.: 50 ou -10" value={varMaxTxt} sx={{ width: 170 }}
            onChange={(e) => { setVarMaxTxt(e.target.value); const n = numeroDigitado(e.target.value, true); mudaPreco({ precoVarMax: n === null ? null : n / 100 }); }} />
          <TextField size="small" label="Gasto mínimo no mês (R$)" placeholder="Ex.: 1000" value={gastoMinTxt} inputMode="decimal" sx={{ width: 230 }}
            onChange={(e) => { setGastoMinTxt(e.target.value); mudaPreco({ precoGastoMin: numeroDigitado(e.target.value) }); }} />
          {(temFiltroPreco(f) || buscaPreco) && <Button onClick={limparPreco}>Limpar ordem e limites</Button>}
        </Stack>
        <Indicadores itens={[
          ['Produtos comparados', inteiro(precos.comparados), `comprados em ${rotuloMes(f.precoMes)} e na base`],
          ['Subiram', inteiro(precos.subiram), `custaram ${reais(precos.efeitoSobe)} a mais`],
          ['Caíram', inteiro(precos.cairam), `custaram ${reais(-precos.efeitoDesce)} a menos`],
          ['Efeito no mês', efeitoTexto(precos.efeito), 'soma de aumentos e quedas'],
        ]} />
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1fr) minmax(0, 1.3fr)' }, mt: 1 }}>
          <div>
            <Subtitulo>{f.precoDirecao === 'dn' ? `Quedas que mais reduziram o gasto em ${rotuloMes(f.precoMes)}` : f.precoDirecao === 'up' ? `Aumentos que mais pesaram em ${rotuloMes(f.precoMes)}` : `Maiores efeitos em ${rotuloMes(f.precoMes)}`}</Subtitulo>
            <ListaBarras curto={reais} aoClicar={(c) => muda({ precoSel: c })}
              itens={precos.ranking.slice(0, 10).map((x) => {
                const p = d.produtos[x.chave];
                return { chave: x.chave, valor: Math.abs(x.efeito), nome: p.nome, ativo: x.chave === precos.selecionado, cor: x.efeito >= 0 ? 'var(--cmp-up)' : 'var(--cmp-dn)',
                  dica: `${p.nome}: antes ${reais2(x.base)} por ${p.unidade ?? 'unidade'}, agora ${reais2(x.preco)} (${pctSinal(x.variacao)}); efeito no mês ${efeitoTexto(x.efeito)}` };
              })} />
          </div>
          <div>
            <Subtitulo>{precos.selecionado === null ? 'Histórico de preço' : `${d.produtos[precos.selecionado].nome} (R$ por ${d.produtos[precos.selecionado].unidade || 'unidade'})`}</Subtitulo>
            {precos.selecionado === null || !precos.serieSelecionada
              ? <Typography variant="body2" color="text.secondary">Escolha um produto.</Typography>
              : <GraficoPreco d={d} produto={precos.selecionado} porMes={precos.serieSelecionada} mesAnalisado={f.precoMes} />}
          </div>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          {inteiro(precos.visiveis.length)} {precos.visiveis.length === 1 ? 'produto' : 'produtos'} na tabela. Clique no título de uma coluna para ordenar por ela. Queda conta como negativa: em Todos, Decrescente põe os maiores aumentos primeiro e as maiores quedas no fim; Variação máx. -10 mostra só quedas de 10% ou mais.
        </Typography>
        <TableContainer sx={{ mt: 1 }}>
          <Table size="small">
            <TableHead><TableRow>
              <ThPreco ordem="nome">Produto</ThPreco><ThPreco ordem="unidade">Un.</ThPreco><ThPreco ordem="categoria">Categoria</ThPreco>
              <ThPreco ordem="antes" num>Antes</ThPreco><ThPreco ordem="agora" num>Agora</ThPreco><ThPreco ordem="diferenca" num>Diferença</ThPreco>
              <ThPreco ordem="variacao" num>Variação</ThPreco><ThPreco ordem="efeito" num>Efeito no mês</ThPreco><ThPreco ordem="gasto" num>Gasto no mês</ThPreco>
              <Th num>Preço por mês</Th>
            </TableRow></TableHead>
            <TableBody>
              {!precos.visiveis.length && <TableRow><TableCell colSpan={10} sx={{ color: 'text.secondary' }}>Nenhum produto nesse filtro.</TableCell></TableRow>}
              {(() => {
                const maxVariacao = Math.max(0.01, ...precos.visiveis.map((x) => Math.abs(x.variacao)));
                const mesesAte = d.mesesPreco.filter((m) => m <= f.precoMes);
                return precos.visiveis.slice(0, limPrecos).map((x) => {
                  const p = d.produtos[x.chave];
                  return (
                    <TableRow key={x.chave} hover className={`cmp-linha${x.chave === precos.selecionado ? ' sel' : ''}`} onClick={() => muda({ precoSel: x.chave })}>
                      <TableCell>{p.nome}</TableCell><TableCell>{p.unidade ?? ''}</TableCell><TableCell>{d.categorias[p.categoria]}</TableCell>
                      <Num>{reais2(x.base)}</Num><Num>{reais2(x.preco)}</Num><Num>{`${x.diferenca > 0 ? '+' : x.diferenca < 0 ? '-' : ''}${reais2(Math.abs(x.diferenca))}`}</Num>
                      <TableCell className="num"><span className="cmp-dv"><i className={x.variacao >= 0 ? 'up' : 'dn'} style={{ width: `${(50 * Math.abs(x.variacao)) / maxVariacao}%` }} /></span>{pctSinal(x.variacao)}</TableCell>
                      <Num>{efeitoTexto(x.efeito)}</Num><Num>{reais(x.valor)}</Num>
                      <Num><MiniLinha precos={precosPorMes(mesesAte, x.porMes)} /></Num>
                    </TableRow>
                  );
                });
              })()}
            </TableBody>
          </Table>
        </TableContainer>
        <MaisLinhas restantes={precos.visiveis.length - limPrecos} aoClicar={() => setLimPrecos((l) => l + PASSO_TABELA)} />
      </Quadro>

      <Quadro titulo="Fornecedores: gasto e regime" descricao="Segue todos os filtros do topo. Clique num regime para ver só os fornecedores dele e num fornecedor para filtrar a tela.">
        <Subtitulo>Gasto por regime do fornecedor</Subtitulo>
        <div className={`cmp-segbar${f.regime !== null ? ' com-sel' : ''}`}>
          {fornecedores.porRegime.filter((r) => r.valor > 0).map((r) => (
            <button key={r.regime} type="button" aria-pressed={f.regime === r.regime} aria-label={d.regimes[r.regime]} style={{ flex: `${r.valor} 1 0`, background: corRegime(r.regime) }}
              title={`${d.regimes[r.regime]}: ${reais(r.valor)} (${pct(r.participacao)}), ${inteiro(r.fornecedores)} fornecedores`}
              onClick={() => { alterna('regime', r.regime); setLimFornecedores(INICIO_TABELA); }} />
          ))}
        </div>
        <Stack direction="row" useFlexGap flexWrap="wrap" gap={1.5}>
          {fornecedores.porRegime.map((r) => (
            <Paper key={r.regime} variant="outlined" component="button" type="button" aria-pressed={f.regime === r.regime}
              onClick={() => { alterna('regime', r.regime); setLimFornecedores(INICIO_TABELA); }}
              sx={{ p: 1.5, flex: '1 1 180px', textAlign: 'left', cursor: 'pointer', font: 'inherit', color: 'inherit', bgcolor: f.regime === r.regime ? 'action.selected' : 'background.paper', opacity: f.regime !== null && f.regime !== r.regime ? 0.6 : 1 }}>
              <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}><Cor cor={corRegime(r.regime)} /> {d.regimes[r.regime]}</Typography>
              <Typography variant="h6" component="p" sx={{ fontVariantNumeric: 'tabular-nums' }}>{reais(r.valor)}</Typography>
              <Typography variant="caption" color="text.secondary">{pct(r.participacao)} do gasto · {inteiro(r.fornecedores)} {r.fornecedores === 1 ? 'fornecedor' : 'fornecedores'}</Typography>
            </Paper>
          ))}
        </Stack>
        <TextField size="small" label="Buscar fornecedor" placeholder="Nome ou CNPJ" value={buscaFornecedor} onChange={(e) => { setBuscaFornecedor(e.target.value); setLimFornecedores(INICIO_TABELA); }} sx={{ mt: 2, mb: 1, minWidth: 280 }} />
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <ThOrdem ordem="nome">Fornecedor</ThOrdem><ThOrdem ordem="regime">Regime</ThOrdem><ThOrdem ordem="uf">UF</ThOrdem><ThOrdem ordem="gasto" num>Gasto</ThOrdem>
                <Th num>% da seleção</Th><Th>Empresas</Th><Th>Principal categoria</Th><ThOrdem ordem="meses" num>Meses com compra</ThOrdem><ThOrdem ordem="ultimo" num>Última compra</ThOrdem>
              </TableRow>
            </TableHead>
            <TableBody>
              {!fornecedores.lista.length && <TableRow><TableCell colSpan={9} sx={{ color: 'text.secondary' }}>Nenhum fornecedor nesse filtro.</TableCell></TableRow>}
              {fornecedores.lista.slice(0, limFornecedores).map((x) => {
                const forn = d.fornecedores[x.chave];
                return (
                  <TableRow key={x.chave} hover className={`cmp-linha${f.fornecedor === x.chave ? ' sel' : ''}`} onClick={() => alterna('fornecedor', x.chave)}>
                    <TableCell>{forn.nome}<Typography component="small" variant="caption" color="text.secondary" display="block">{documentoTexto(forn.documento)}</Typography></TableCell>
                    <TableCell title={forn.fonteRegime ? `Fonte: ${forn.fonteRegime}` : undefined}><Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}><Cor cor={corRegime(forn.regime)} />{d.regimes[forn.regime]}</Box></TableCell>
                    <TableCell>{forn.uf ?? ''}</TableCell>
                    <Num>{reais(x.gasto)}</Num>
                    <Participacao fracao={x.gasto / fornecedores.maxGasto} texto={pct(x.participacao)} />
                    <TableCell>{x.empresas.map((e) => d.empresas[e]).join(' + ')}</TableCell>
                    <TableCell>{d.categorias[x.categoria]}</TableCell>
                    <Num>{x.meses}</Num><Num>{rotuloMes(x.ultimo)}</Num>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
        <MaisLinhas restantes={fornecedores.lista.length - limFornecedores} aoClicar={() => setLimFornecedores((l) => l + PASSO_TABELA)} />
      </Quadro>

      <Quadro titulo="Como ler">
        <Box component="ul" sx={{ m: 0, pl: 2.5, '& li': { mb: 0.5 } }}>
          {d.notas.map((n) => <li key={n}>{n}</li>)}
          <li>O retrato vem do robô do Financeiro (notas recebidas no SIEG, cruzadas com o ERP), já somado: não há nota a nota. Nada fica gravado no navegador.</li>
        </Box>
      </Quadro>
    </Stack>
  );
}

export default function ComprasPage() {
  const [estado, setEstado] = useState<{ carregando: boolean; erro: string | null; dados: Retrato | null }>({ carregando: true, erro: null, dados: null });

  const carregar = async () => {
    setEstado({ carregando: true, erro: null, dados: null });
    try {
      const r = await lerRetratoCompras();
      if (!retratoValido(r)) { setEstado({ carregando: false, erro: 'Os dados de compras chegaram num formato inesperado.', dados: null }); return; }
      setEstado({ carregando: false, erro: r.itens.length ? null : 'Ainda não há dados de compras carregados.', dados: r.itens.length ? r : null });
    } catch (e) {
      console.error('Compras: retrato', e);
      setEstado({ carregando: false, erro: mensagemDeErro(e), dados: null });
    }
  };

  useEffect(() => { void carregar(); }, []);

  return (
    <Container maxWidth="xl" sx={{ py: 3 }} className="compras">
      {estado.carregando && <Box display="flex" justifyContent="center" py={6}><CircularProgress /></Box>}
      {estado.erro && <Alert severity="info" action={<Button color="inherit" size="small" onClick={() => void carregar()}>Tentar de novo</Button>}>{estado.erro}</Alert>}
      {estado.dados && <Telas d={estado.dados} />}
    </Container>
  );
}
