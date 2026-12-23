import { useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { cancelarTitulo, excluirTitulo, gravarTitulo, useParcelas, useTitulo } from './titulosErp';
import {
  AVISO_TITULOS_REAL, FORM_VAZIO, formDoTitulo, lerValor, opcao, parcelasPrevistas, tituloDaFicha, valorCampo, type FormTitulo, type LinhaRateio, type TituloErp,
} from './titulosRegras';

// /erp/titulos/:codigo: Lançamento de Títulos (FN_Lancamentos do Elevor) com dados reais (Módulo 2 — Financeiro, parte 1, 2026-12-10).
// Título a pagar ou a receber, com as seções recolhidas do Elevor (Outros Dados, Pagamento, Referenciar Documento, Arquivos), o rateio
// por centro de custo (plano, centro e subcentro dos catálogos reais) e, no título gravado, as baixas e as parcelas do documento.
// `novo` abre vazio; com condição de pagamento, mostra as parcelas que a Function vai gravar. Gravar, Cancelar (com o motivo) e
// Excluir vão às Functions; Pagar/Receber abre a baixa (/erp/baixa, parte 2). The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const LINHA_VAZIA: LinhaRateio = { plano: '', centro: '', subcentro: '', valor: '' };
type Copia = { f: FormTitulo; rateio: LinhaRateio[] };

function Ficha({ t, copia, padrao }: { t: TituloErp | null; copia?: Copia; padrao: Partial<FormTitulo> }) {
  const navigate = useNavigate();
  const novo = !t;
  const vindo = useLocation().state as { mensagem?: string } | null;
  const inicial = copia ?? (t ? formDoTitulo(t) : { f: { ...FORM_VAZIO(hoje()), ...padrao }, rateio: [LINHA_VAZIA] });
  const [f, setF] = useState<FormTitulo>(inicial.f);
  const [rateio, setRateio] = useState<LinhaRateio[]>(inicial.rateio);
  const [secao, setSecao] = useState<Record<string, boolean>>({ outros: false, pagamento: novo, referenciar: true, arquivos: false });
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(vindo?.mensagem ? { texto: vindo.mensagem } : null);
  const [gravando, setGravando] = useState(false);
  const [motivo, setMotivo] = useState<string | null>(null);
  useTituloPagina(t ? `Título ${t.numero}/${t.sequencia}` : 'Lançamento de Títulos');

  const empresas = useItensCatalogo('empresas').itens;
  const tiposDoc = useItensCatalogo('tipos-documento').itens;
  const situacoes = useItensCatalogo('situacoes-titulo').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const meios = useItensCatalogo('meios-pagamento').itens;
  const condicoes = useItensCatalogo('condicoes-pagamento').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const subcentros = useItensCatalogo('subcentros-custo').itens;
  const pessoas = useIndicePessoas().entradas;
  const doDocumento = useParcelas(t?.grupo ?? null, t?.parcelas ?? 1);
  const analiticas = useMemo(() => planos.filter((p) => p.analitica === '1'), [planos]);
  const subDe = (centro: string) => {
    const lista = (centros.find((c) => c.codigo === centro)?.subcentros ?? '').split(',').filter(Boolean);
    return subcentros.filter((s) => lista.includes(s.codigo));
  };

  const ro = Boolean(t?.cancelamento);
  const pago = t ? t.valor - t.saldo : 0;
  const total = lerValor(f.valor) || 0;
  const somaRateio = rateio.reduce((s, r) => s + (lerValor(r.valor) || 0), 0);
  const falta = Math.round((total - somaRateio) * 100) / 100;
  const parcelas = novo && f.condicao ? parcelasPrevistas(condicoes.find((c) => c.codigo === f.condicao), total, f.emissao) : [];
  const pessoa = pessoas.find((p) => p.codigo === f.pessoa);
  const set = (k: keyof FormTitulo) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const mudarValor = (v: string) => {
    setF((x) => ({ ...x, valor: v }));
    // Rateio de uma linha só acompanha o valor do título.
    if (rateio.length === 1) setRateio((l) => [{ ...l[0], valor: v }]);
  };

  const gravar = async () => {
    const titulo = tituloDaFicha(f, rateio, novo);
    if (typeof titulo === 'string') return setMensagem({ texto: titulo, erro: true });
    setGravando(true);
    setMensagem(null);
    try {
      const codigos = await gravarTitulo(t?.codigo ?? null, titulo);
      const texto = novo ? (codigos.length > 1 ? `${codigos.length} parcelas gravadas (${codigos.join(', ')}).` : `Título gravado com o código ${codigos[0]}.`) : 'Título gravado.';
      if (novo) navigate(`/erp/titulos/${codigos[0]}`, { state: { mensagem: texto } });
      else setMensagem({ texto });
    } catch (e) {
      setMensagem({ texto: mensagemDoErro(e), erro: true });
    } finally {
      setGravando(false);
    }
  };
  const cancelar = async () => {
    if (!t || !motivo?.trim()) return setMensagem({ texto: 'Informe o motivo do cancelamento.', erro: true });
    setGravando(true);
    try { await cancelarTitulo(t.codigo, motivo); setMotivo(null); setMensagem({ texto: 'Título cancelado.' }); } catch (e) { setMensagem({ texto: mensagemDoErro(e), erro: true }); } finally { setGravando(false); }
  };
  const excluir = async () => {
    if (!t || !window.confirm(`Excluir o título ${t.numero}/${t.sequencia}? Não tem volta.`)) return;
    setGravando(true);
    try { await excluirTitulo(t.codigo); navigate('/erp/titulos'); } catch (e) { setMensagem({ texto: mensagemDoErro(e), erro: true }); setGravando(false); }
  };

  const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;
  const dupla = (r1: string, c1: ReactNode, r2: string, c2: ReactNode) => (
    <div className="form-linha dupla"><div className="form-rotulo">{r1}</div><div className="form-controle">{c1}</div><div className="form-rotulo">{r2}</div><div className="form-controle">{c2}</div></div>
  );
  const recolhida = (k: string, rotulo: string) => (
    <div className="secao-recolhida">
      <button type="button" className="link-botao" aria-expanded={secao[k]} onClick={() => setSecao((x) => ({ ...x, [k]: !x[k] }))}>
        {rotulo} {secao[k] ? <ExpandLessIcon /> : <ExpandMoreIcon />}
      </button>
    </div>
  );
  const catalogo = (k: keyof FormTitulo, rotulo: string, itens: Array<Record<string, string>>, classe = 'campo medio', vazio = true, desab = ro) => (
    <select className={classe} aria-label={rotulo} value={f[k]} onChange={set(k)} disabled={desab}>
      {vazio && <option value="" />}{itens.map((i) => <option key={i.codigo} value={i.codigo}>{opcao(i)}</option>)}
    </select>
  );
  const numeroCampo = (k: keyof FormTitulo, rotulo: string) => <input className="campo mini num" aria-label={rotulo} value={f[k]} onChange={set(k)} disabled={ro} />;
  const dataCampo = (k: keyof FormTitulo, rotulo: string) => <input type="date" className="campo curto" aria-label={rotulo} value={f[k]} onChange={set(k)} disabled={ro} />;
  const abreviatura = tiposDoc.find((d) => d.codigo === f.tipoDocumento)?.abreviatura ?? '';

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      {t?.cancelamento && <div className="mensagem erro">Título cancelado em {data(t.cancelamento.quando)}: {t.cancelamento.motivo}</div>}
      <div className="ficha-elevor largo lanc-titulo">
        {linha('Tipo:', novo ? (
          <div className="opcoes">
            {([['P', 'Pagar'], ['R', 'Receber']] as const).map(([v, r]) => (
              <label key={v} className="opcao"><input type="radio" name="tipo-titulo" checked={f.tipo === v} onChange={() => setF((x) => ({ ...x, tipo: v, tipoDocumento: '' }))} /> {r}</label>
            ))}
          </div>
        ) : <input className="campo curto destaque" aria-label="Tipo" readOnly value={f.tipo === 'R' ? 'Receber' : 'Pagar'} />)}
        {linha('Empresa:', catalogo('empresa', 'Empresa', empresas, 'campo medio', true, ro || pago > 0))}
        {linha('Linha Digitável:', <input className="campo lt-linha" aria-label="Linha Digitável" value={f.linhaDigitavel} onChange={set('linhaDigitavel')} disabled={ro} placeholder="código de barras do boleto" />)}
        {linha('Cliente/Fornecedor:', <span className="lt-pessoa">
          <input className="campo lt-pessoa-cod" aria-label="Código do cliente/fornecedor" readOnly tabIndex={-1} value={pessoa?.codigo ?? f.pessoa} />
          <input className="campo lt-pessoa-nome" aria-label="Cliente/Fornecedor" list="titulo-pessoas" disabled={ro || pago > 0} placeholder="código ou nome"
            value={pessoa ? `${pessoa.codigo} - ${pessoa.nome}` : f.pessoa ? (t?.pessoa === f.pessoa ? `${t.pessoa} - ${t.nomePessoa}` : f.pessoa) : ''}
            onChange={(e) => setF((x) => ({ ...x, pessoa: e.target.value.split(' - ')[0].trim() }))} />
          <datalist id="titulo-pessoas">{pessoas.filter((p) => p.ativo).map((p) => <option key={p.codigo} value={`${p.codigo} - ${p.nome}`} />)}</datalist>
          {pessoa && <Link to={`/erp/pessoas/${pessoa.codigo}`} title="Abrir o cadastro">ficha</Link>}
        </span>)}
        {dupla('Número Título:', <input className="campo lt-curto" aria-label="Número Título" value={f.numero} onChange={set('numero')} disabled={ro} />,
          'Sequência:', <input className="campo mini" aria-label="Sequência" readOnly tabIndex={-1}
            value={novo ? (parcelas.length > 1 ? `1/${parcelas.length}` : '1') : `${t.sequencia}${t.parcelas > 1 ? `/${t.parcelas}` : ''}`} />)}
        {linha('Tipo Documento:', <>{catalogo('tipoDocumento', 'Tipo Documento', tiposDoc.filter((d) => !d.tipo || d.tipo === f.tipo))}
          <input className="campo mini" aria-label="Abreviatura" readOnly tabIndex={-1} value={abreviatura} /></>)}
        {linha('Situação:', catalogo('situacao', 'Situação', situacoes, 'campo curto-medio'))}
        {dupla('Data Emissão:', dataCampo('emissao', 'Data Emissão'),
          'Data Vencimento:', novo && parcelas.length ? <span className="muted small">pela condição (Pagamento)</span> : dataCampo('vencimento', 'Data Vencimento'))}
        {dupla('Valor Documento:', <input className="campo curto num destaque lt-curto" aria-label="Valor Documento" value={f.valor} onChange={(e) => mudarValor(e.target.value)} disabled={ro || pago > 0} />,
          'Data Programação:', novo && parcelas.length > 1 ? <span className="muted small">pelas parcelas, abaixo</span> : dataCampo('programacao', 'Data Programação'))}
        {t && linha('Saldo:', <input className="campo curto num" aria-label="Saldo" readOnly tabIndex={-1} value={moeda(t.saldo)} />)}
        {rateio.length <= 1 && linha('Plano de Contas:', (
          <select className="campo lt-plano" aria-label="Plano de Contas" value={rateio[0]?.plano ?? ''} disabled={ro}
            onChange={(e) => setRateio((l) => [{ ...(l[0] ?? LINHA_VAZIA), plano: e.target.value }])}>
            <option value="" />{analiticas.map((p) => <option key={p.codigo} value={p.codigo}>{p.conta} {p.descricao}</option>)}
          </select>
        ))}
        {linha('Histórico:', <input className="campo lt-historico" aria-label="Histórico" value={f.historico} onChange={set('historico')} disabled={ro} maxLength={200} />)}
        {recolhida('outros', 'Outros Dados')}
        {secao.outros && <>
          {dupla('Desconto Pontual.$:', numeroCampo('descontoPontualidade', 'Desconto Pontual'), 'Multa:', numeroCampo('multa', 'Multa'))}
          {dupla('Taxa Correção Juros %:', numeroCampo('juros', 'Taxa Correção Juros'), 'Competência:', (
            <input className="campo curto" type="month" aria-label="Competência" value={f.competencia} onChange={set('competencia')} disabled={ro}
              title="Mês da DRE por competência (vazio = mês da emissão)" />
          ))}
        </>}
        {recolhida('pagamento', 'Pagamento')}
        {secao.pagamento && <>
          {linha('Banco:', catalogo('banco', 'Banco', contas))}
          {novo && linha('Condição Pagamento:', (
            <select className="campo medio" aria-label="Condição Pagamento" value={f.condicao} onChange={set('condicao')}>
              <option value="">Parcela única (vencimento acima)</option>
              {condicoes.filter((c) => c.ativo === '1').map((c) => <option key={c.codigo} value={c.codigo}>{c.descricao}</option>)}
            </select>
          ))}
          {linha('Meio de pagamento:', catalogo('meio', 'Meio de pagamento', meios))}
        </>}
        {recolhida('referenciar', 'Referenciar Documento')}
        {secao.referenciar && <>
          {linha('Referenciar:', (
            <div className="opcoes">
              {['NF', 'CTe', 'CTeOS'].map((v) => (
                <label key={v} className="opcao"><input type="radio" name="referenciar" checked={f.referenciarTipo === v} disabled={ro} onChange={() => setF((x) => ({ ...x, referenciarTipo: v }))} /> {v}</label>
              ))}
            </div>
          ))}
          {linha('Número Documento:', <input className="campo lt-ref-numero" aria-label="Número Documento" value={f.referenciarNumero} onChange={set('referenciarNumero')} disabled={ro} />)}
        </>}
        {recolhida('arquivos', 'Arquivos')}
        {secao.arquivos && <p className="muted small lt-arquivos">Os arquivos do título (boleto, comprovante) entram quando o ERP tiver o envio de arquivos.</p>}
      </div>

      <div className="ficha-elevor-corpo">
        {parcelas.length > 0 && (
          <>
            <div className="secao-titulo">Parcelas</div>
            <table className="grade compacta">
              <thead><tr><th className="num">Parcela</th><th>Vencimento</th><th className="num">Valor</th></tr></thead>
              <tbody>{parcelas.map((p, i) => <tr key={i}><td className="num">{i + 1}/{parcelas.length}</td><td>{data(p.vencimento)}</td><td className="num">{moeda(p.valor)}</td></tr>)}</tbody>
            </table>
          </>
        )}
        <div className="secao-titulo">Centros de Custo</div>
        <table className="grade compacta">
          <thead><tr>{rateio.length > 1 && <th>Plano de contas</th>}<th>Centro de Custo</th><th>Subcentro (obra)</th><th className="num">Valor</th>{!ro && <th />}</tr></thead>
          <tbody>
            {rateio.map((r, i) => {
              const mudar = (aj: Partial<LinhaRateio>) => setRateio((l) => l.map((x, j) => (j === i ? { ...x, ...aj } : x)));
              return (
                <tr key={i}>
                  {rateio.length > 1 && (
                    <td><select className="campo cheio" aria-label={`Plano de contas da linha ${i + 1}`} value={r.plano} disabled={ro} onChange={(e) => mudar({ plano: e.target.value })}>
                      <option value="" />{analiticas.map((p) => <option key={p.codigo} value={p.codigo}>{p.conta} {p.descricao}</option>)}
                    </select></td>
                  )}
                  <td><select className="campo cheio" aria-label={`Centro de custo da linha ${i + 1}`} value={r.centro} disabled={ro} onChange={(e) => mudar({ centro: e.target.value, subcentro: '' })}>
                    <option value="" />{centros.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
                  </select></td>
                  <td><select className="campo cheio" aria-label={`Subcentro da linha ${i + 1}`} value={r.subcentro} disabled={ro || !r.centro} onChange={(e) => mudar({ subcentro: e.target.value })}>
                    <option value="" />{subDe(r.centro).map((s) => <option key={s.codigo} value={s.codigo}>{opcao(s)}</option>)}
                  </select></td>
                  <td className="num">{ro ? moeda(lerValor(r.valor)) : <input className="campo curto num" aria-label={`Valor da linha ${i + 1}`} value={r.valor} onChange={(e) => mudar({ valor: e.target.value })} />}</td>
                  {!ro && <td><button data-grava type="button" className="btn btn-icone" aria-label={`Tirar a linha ${i + 1}`} disabled={rateio.length === 1} onClick={() => setRateio((l) => l.filter((_, j) => j !== i))}><DeleteOutlineIcon /></button></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!ro && (
          <div className="linha-entrada">
            <button type="button" className="btn" onClick={() => setRateio((l) => [...l, { ...LINHA_VAZIA, plano: l[0]?.plano ?? '', valor: falta > 0 ? valorCampo(falta) : '' }])}>
              <AddIcon /> Centro de custo
            </button>
            {Math.abs(falta) > 0.005 && <span className={falta < 0 ? 'negativo' : 'muted'}>{falta > 0 ? `Falta distribuir ${moeda(falta)}` : `Passou ${moeda(-falta)} do valor`}</span>}
          </div>
        )}
        <div className="total-centros"><b>Total Centros de Custo</b><span>{moeda(somaRateio)}</span></div>

        {motivo !== null && (
          <div className="linha-entrada">
            <input className="campo cheio" aria-label="Motivo do cancelamento" placeholder="motivo do cancelamento" value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} />
            <button data-grava type="button" className="btn" disabled={gravando} onClick={() => void cancelar()}>Confirmar cancelamento</button>
            <button type="button" className="btn" onClick={() => setMotivo(null)}>Voltar</button>
          </div>
        )}
        {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
        <div className="botoes">
          <button data-grava type="button" className="btn primario" disabled={ro || gravando} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava type="button" className="btn" onClick={() => navigate('/erp/titulos/novo')}>Novo</button>
          <button data-grava type="button" className="btn" disabled={novo || ro || pago > 0 || gravando || Boolean(t?.importadoEm)}
            title={t?.importadoEm ? 'Título que veio do Elevor não se exclui: cancele.' : undefined} onClick={() => void excluir()}>Excluir</button>
          <button data-grava type="button" className="btn" disabled={novo}
            onClick={() => navigate('/erp/titulos/novo', { state: { copia: { f: { ...f, numero: '', emissao: hoje(), vencimento: '', programacao: '', condicao: '' }, rateio } } })}>Copiar</button>
          {t && <button data-grava type="button" className="btn" disabled={ro || pago > 0} onClick={() => setMotivo('')}>Cancelar título</button>}
          {t && <button data-grava type="button" className="btn" disabled={ro || !(t.saldo > 0)} onClick={() => navigate(`/erp/baixa?titulos=${t.codigo}`)}>
            <PaymentsOutlinedIcon /> {t.tipo === 'R' ? 'Receber' : 'Pagar'}
          </button>}
          <button type="button" className="btn" onClick={() => navigate('/erp/titulos')}>Consulta</button>
        </div>
      </div>

      {t && (
        <div className="ficha-elevor-corpo">
          <div className="secao-titulo">Pagamentos / recebimentos (baixas)</div>
          {t.baixas.length === 0 ? <p className="muted">Nenhuma baixa.</p> : (
            <table className="grade compacta">
              <thead><tr><th>Data</th><th className="num">Recibo</th><th>Conta</th><th className="num">Principal</th><th className="num">Juros</th><th className="num">Multa</th><th className="num">Desconto</th></tr></thead>
              <tbody>
                {t.baixas.map((b) => (
                  <tr key={`${b.recibo}-${b.data}`}>
                    <td>{data(b.data)}</td><td className="num"><Link className="linha-link" to={`/erp/exclusao-baixas?pagamento=${b.recibo}`} title="Ver o pagamento (e excluir a baixa)">{b.recibo}</Link></td><td>{opcao(contas.find((c) => c.codigo === b.conta)) || b.conta}</td><td className="num">{moeda(b.valor)}</td>
                    <td className="num">{moeda(b.juros)}</td><td className="num">{moeda(b.multa)}</td><td className="num">{moeda(b.desconto)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {t.parcelas > 1 && (
            <>
              <div className="secao-titulo">Parcelas deste documento</div>
              <table className="grade compacta">
                <thead><tr><th className="num">Parcela</th><th>Vencimento</th><th className="num">Valor</th><th className="num">Saldo</th></tr></thead>
                <tbody>
                  {doDocumento.map((p) => (
                    <tr key={p.codigo} className={p.codigo === t.codigo ? 'selecionada' : undefined}>
                      <td className="num"><Link className="linha-link" to={`/erp/titulos/${p.codigo}`}>{p.sequencia}/{p.parcelas}</Link></td>
                      <td>{data(p.vencimento)}</td><td className="num">{moeda(p.valor)}</td><td className="num">{p.cancelamento ? 'cancelado' : moeda(p.saldo)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function ErpTituloPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const copia = (useLocation().state as { copia?: Copia } | null)?.copia;
  // Novo já com tipo (?tipo=P|R) e situação (?situacao=<código>), como o Novo da Consulta de Adiantamentos.
  const [params] = useSearchParams();
  const padrao: Partial<FormTitulo> = {};
  if (params.get('tipo') === 'P' || params.get('tipo') === 'R') padrao.tipo = params.get('tipo') as 'P' | 'R';
  if (params.get('situacao')) padrao.situacao = params.get('situacao')!;
  const novo = id === 'novo';
  const { titulo, carregando, erro } = useTitulo(novo ? null : id);
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !titulo) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Título não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/titulos')}>Consulta</button></div>
      </div>
    );
  }
  // key: trocar de título (ou Copiar para um novo) recomeça a ficha; o título gravado de novo (atualizadoEm) também.
  return <Ficha key={`${id}-${copia ? 'copia' : ''}-${params.toString()}`} t={titulo} copia={copia} padrao={padrao} />;
}
