import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { linhaDaBaixa, liquidoDaLinha, pedidoDaBaixa, problemaDosTitulos, type LinhaBaixa } from './baixasRegras';
import { baixar, lerTitulos, useTitulosAbertos } from './titulosErp';
import { AVISO_TITULOS_REAL, lerValor, opcao, type TituloErp } from './titulosRegras';

// /erp/baixa: Baixa de Títulos (o "Emitir Recibo" do Elevor) com dados reais (Módulo 2 — Financeiro, parte 2, 2026-12-10), como a do
// ERP do Samuel. Com ?titulos=1,2: paga ou recebe os títulos marcados na Consulta, num recibo só (um título: Parcial ou Total, multa,
// juros e descontos; vários: uma linha por título). Sem títulos: procura o título em aberto pelo tipo, empresa, cliente e número.
// Gravar chama a Function erpBaixar, que grava o recibo, as baixas, UM movimento no banco pelo líquido (escolha B) e o saldo da conta.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{children}</div></div>;
}

/** As contas ativas da empresa (a padrão, uma das empresas da conta, ou conta sem empresa). */
function useContasDaEmpresa(empresa: string) {
  const contas = useItensCatalogo('contas-bancarias').itens;
  return useMemo(() => contas.filter((c) => c.ativo === '1'
    && (c.empresa === empresa || (c.empresas ?? '').split('/').includes(empresa) || (!c.empresa && !c.empresas))), [contas, empresa]);
}

function Baixa({ titulos }: { titulos: TituloErp[] }) {
  const navigate = useNavigate();
  const t0 = titulos[0];
  const [linhas, setLinhas] = useState<LinhaBaixa[]>(() => titulos.map(linhaDaBaixa));
  const [cab, setCab] = useState({ data: hoje(), conta: t0.banco, meio: t0.meio, historico: '' });
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [gravando, setGravando] = useState(false);
  const [feito, setFeito] = useState<{ recibo: string; total: number } | null>(null);
  const contas = useContasDaEmpresa(t0.empresa);
  const meios = useItensCatalogo('meios-pagamento').itens;
  const empresas = useItensCatalogo('empresas').itens;
  const um = linhas.length === 1 ? linhas[0] : null;
  const principal = um ? lerValor(um.valor) : 0;
  const total = linhas.reduce((s, l) => s + liquidoDaLinha(l), 0);
  const mudar = (k: number, aj: Partial<LinhaBaixa>) => setLinhas((l) => l.map((x, j) => (j === k ? { ...x, ...aj } : x)));
  const umaPessoa = titulos.every((t) => t.pessoa === t0.pessoa);
  const verbo = t0.tipo === 'R' ? 'recebido' : 'pago';

  const gravar = async () => {
    const pedido = pedidoDaBaixa(cab, linhas, hoje());
    if (typeof pedido === 'string') return setMensagem({ texto: pedido, erro: true });
    setGravando(true);
    setMensagem(null);
    try {
      const r = await baixar(pedido);
      setFeito({ recibo: r.recibo, total: r.total });
    } catch (e) {
      setMensagem({ texto: mensagemDoErro(e), erro: true });
    } finally {
      setGravando(false);
    }
  };

  if (feito) {
    const conta = opcao(contas.find((c) => c.codigo === cab.conta)) || cab.conta;
    return (
      <div className="erp-elevor">
        <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
        <div className="mensagem">Recibo {feito.recibo} gravado: {moeda(feito.total)} {verbo} em {data(cab.data)}, lançado em {conta}.</div>
        <div className="ficha-elevor-corpo">
          <p className="muted small">Títulos: {titulos.map((t, k) => (
            <span key={t.codigo}>{k ? ', ' : ''}<Link className="linha-link" to={`/erp/titulos/${t.codigo}`}>{t.numero}/{t.sequencia}</Link></span>
          ))}. Para desfazer, use a <Link className="linha-link" to={`/erp/exclusao-baixas?pagamento=${feito.recibo}`}>Exclusão de Baixas</Link>.</p>
          <div className="botoes">
            <button type="button" className="btn" onClick={() => navigate('/erp/titulos')}>Consulta</button>
            <button type="button" className="btn" onClick={() => navigate('/erp/baixa')}>Nova baixa</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="ficha-elevor largo baixa-titulos">
        <Linha rotulo="Tipo:">
          <div className="opcoes">
            {[['P', 'Pagar'], ['R', 'Receber']].map(([v, r]) => (
              <label key={v} className="opcao"><input type="radio" name="tipo-baixa" readOnly checked={t0.tipo === v} disabled={t0.tipo !== v} /> {r}</label>
            ))}
          </div>
        </Linha>
        <Linha rotulo="Empresa:"><input className="campo medio" aria-label="Empresa" readOnly tabIndex={-1} value={opcao(empresas.find((e) => e.codigo === t0.empresa)) || t0.empresa} /></Linha>
        <Linha rotulo="Cliente/Fornecedor:">
          <input className="campo cheio" aria-label="Cliente/Fornecedor" readOnly tabIndex={-1}
            value={umaPessoa ? `${t0.pessoa} - ${t0.nomePessoa}` : `${titulos.length} títulos marcados`} />
        </Linha>
        {um && <>
          <Linha rotulo="Número/Seq:">
            <input className="campo curto" aria-label="Número" readOnly tabIndex={-1} value={t0.numero} />
            <input className="campo mini" aria-label="Sequência" readOnly tabIndex={-1} value={`${t0.sequencia}${t0.parcelas > 1 ? `/${t0.parcelas}` : ''}`} />
          </Linha>
          <div className="form-linha dupla">
            <div className="form-rotulo">Valor Documento:</div><div className="form-controle"><input className="campo curto num" aria-label="Valor Documento" readOnly tabIndex={-1} value={moeda(t0.valor)} /></div>
            <div className="form-rotulo">Saldo:</div><div className="form-controle"><input className="campo curto num" aria-label="Saldo" readOnly tabIndex={-1} value={moeda(t0.saldo)} /></div>
          </div>
          <div className="form-linha dupla">
            <div className="form-rotulo">Data Emissão:</div><div className="form-controle"><input className="campo curto" aria-label="Data Emissão" readOnly tabIndex={-1} value={data(t0.emissao)} /></div>
            <div className="form-rotulo">Data Vencimento:</div><div className="form-controle"><input className="campo curto" aria-label="Data Vencimento" readOnly tabIndex={-1} value={data(t0.vencimento)} /></div>
          </div>
          <hr className="divisoria" />
          <Linha rotulo="Forma Pagamento:">
            <div className="opcoes">
              <label className="opcao"><input type="radio" name="forma" checked={!(principal >= t0.saldo - 0.005)} onChange={() => mudar(0, { valor: '' })} /> Parcial</label>
              <label className="opcao"><input type="radio" name="forma" checked={principal >= t0.saldo - 0.005} onChange={() => mudar(0, { valor: linhaDaBaixa(t0).valor })} /> Total</label>
            </div>
          </Linha>
        </>}
        <Linha rotulo="Banco:">
          <select className="campo medio" aria-label="Banco" value={cab.conta} onChange={(e) => setCab((c) => ({ ...c, conta: e.target.value }))}>
            <option value="">Escolha a conta</option>
            {contas.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
            {cab.conta && !contas.some((c) => c.codigo === cab.conta) && <option value={cab.conta}>{cab.conta}</option>}
          </select>
        </Linha>
        {um ? <>
          <div className="form-linha dupla">
            <div className="form-rotulo">Data:</div>
            <div className="form-controle"><input type="date" className="campo curto" aria-label="Data" max={hoje()} value={cab.data} onChange={(e) => setCab((c) => ({ ...c, data: e.target.value }))} /></div>
            <div className="form-rotulo">Valor:</div>
            <div className="form-controle"><input className="campo curto num" aria-label="Valor" value={um.valor} onChange={(e) => mudar(0, { valor: e.target.value })} /></div>
          </div>
          <div className="form-linha dupla">
            <div className="form-rotulo">Multa (+):</div>
            <div className="form-controle"><input className="campo curto num" aria-label="Multa" placeholder="0,00" value={um.multa} onChange={(e) => mudar(0, { multa: e.target.value })} /></div>
            <div className="form-rotulo">Juros (+):</div>
            <div className="form-controle"><input className="campo curto num" aria-label="Juros" placeholder="0,00" value={um.juros} onChange={(e) => mudar(0, { juros: e.target.value })} /></div>
          </div>
          <Linha rotulo="Descontos (-):"><input className="campo curto num" aria-label="Descontos" placeholder="0,00" value={um.desconto} onChange={(e) => mudar(0, { desconto: e.target.value })} /></Linha>
          <Linha rotulo="Valor Líq.:"><input className="campo curto num destaque" aria-label="Valor Líquido" readOnly tabIndex={-1} value={Number.isNaN(total) ? '' : moeda(total)} /></Linha>
        </> : (
          <Linha rotulo="Data:"><input type="date" className="campo curto" aria-label="Data" max={hoje()} value={cab.data} onChange={(e) => setCab((c) => ({ ...c, data: e.target.value }))} /></Linha>
        )}
        <Linha rotulo="Meio de pagamento:">
          <select className="campo medio" aria-label="Meio de pagamento" value={cab.meio} onChange={(e) => setCab((c) => ({ ...c, meio: e.target.value }))}>
            <option value="" />{meios.map((m) => <option key={m.codigo} value={m.codigo}>{opcao(m)}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Histórico:">
          <input className="campo cheio" aria-label="Histórico" value={cab.historico} maxLength={200}
            placeholder={`vazio = ${t0.tipo === 'R' ? 'Recebimento' : 'Pagamento'} + número dos títulos`} onChange={(e) => setCab((c) => ({ ...c, historico: e.target.value }))} />
        </Linha>
      </div>
      {!um && (
        <table className="grade compacta">
          <thead>
            <tr>
              <th>Cliente/Fornecedor</th><th>Título</th><th>Vencimento</th><th className="num">Dias</th><th className="num">Saldo</th><th className="num">Valor (principal)</th>
              <th className="num">Multa (+)</th><th className="num">Juros (+)</th><th className="num">Descontos (-)</th><th className="num">Valor Líq.</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, k) => {
              const dias = Math.max(0, Math.round((Date.parse(cab.data) - Date.parse(l.titulo.vencimento)) / 86400000));
              const rotulo = `${l.titulo.numero}/${l.titulo.sequencia}`;
              const liq = liquidoDaLinha(l);
              return (
                <tr key={l.titulo.codigo}>
                  <td>{l.titulo.nomePessoa}</td>
                  <td><Link className="linha-link" to={`/erp/titulos/${l.titulo.codigo}`}>{rotulo}</Link></td>
                  <td>{data(l.titulo.vencimento)}</td>
                  <td className={`num${dias > 0 ? ' negativo' : ''}`}>{dias || ''}</td>
                  <td className="num">{moeda(l.titulo.saldo)}</td>
                  <td className="num"><input className="campo curto num" aria-label={`Valor do título ${rotulo}`} value={l.valor} onChange={(e) => mudar(k, { valor: e.target.value })} /></td>
                  <td className="num"><input className="campo mini num" aria-label={`Multa do título ${rotulo}`} value={l.multa} onChange={(e) => mudar(k, { multa: e.target.value })} /></td>
                  <td className="num"><input className="campo mini num" aria-label={`Juros do título ${rotulo}`} value={l.juros} onChange={(e) => mudar(k, { juros: e.target.value })} /></td>
                  <td className="num"><input className="campo mini num" aria-label={`Descontos do título ${rotulo}`} value={l.desconto} onChange={(e) => mudar(k, { desconto: e.target.value })} /></td>
                  <td className="num"><b>{Number.isNaN(liq) ? '' : moeda(liq)}</b></td>
                </tr>
              );
            })}
          </tbody>
          <tfoot><tr className="linha-total"><td colSpan={9}>Total {verbo}</td><td className="num">{Number.isNaN(total) ? '' : moeda(total)}</td></tr></tfoot>
        </table>
      )}
      <div className="ficha-elevor-corpo">
        <p className="muted small">Valor menor que o saldo deixa o título em aberto com a diferença (baixa parcial). Para quitar com abatimento, use Descontos.
          O recibo é emitido sempre, e o banco recebe um lançamento só, pelo total.</p>
        {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
        <div className="botoes">
          <button type="button" className="btn primario" disabled={gravando} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar'}</button>
          <button type="button" className="btn" onClick={() => navigate('/erp/baixa')}>Novo</button>
          {um && <button type="button" className="btn" onClick={() => navigate(`/erp/titulos/${t0.codigo}`)}>Editar Título</button>}
          <button type="button" className="btn" onClick={() => navigate('/erp/titulos')}>Consulta</button>
        </div>
      </div>
    </div>
  );
}

/** Baixa aberta pelo menu: procura o título em aberto pelo tipo, empresa, cliente e número, como no Elevor. */
function ProcurarTitulo() {
  const navigate = useNavigate();
  const [f, setF] = useState({ tipo: 'P' as 'P' | 'R', empresa: '', pessoa: '', numero: '' });
  const [pesquisou, setPesquisou] = useState(false);
  const { linhas, carregando, erro } = useTitulosAbertos([f.tipo]);
  const empresas = useItensCatalogo('empresas').itens;
  const pessoas = useMemo(() => [...new Map(linhas.map((t) => [t.pessoa, t.nomePessoa])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')), [linhas]);
  const numero = f.numero.trim().toUpperCase();
  const achados = linhas.filter((t) => (!f.empresa || t.empresa === f.empresa) && (!f.pessoa || t.pessoa === f.pessoa) && (!numero || t.numero.includes(numero)));
  const pesquisar = () => {
    if (achados.length === 1) navigate(`/erp/baixa?titulos=${achados[0].codigo}`);
    else setPesquisou(true);
  };
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="ficha-elevor largo" onSubmit={(e) => { e.preventDefault(); pesquisar(); }}>
        <Linha rotulo="Tipo:">
          <div className="opcoes">
            {([['P', 'Pagar'], ['R', 'Receber']] as const).map(([v, r]) => (
              <label key={v} className="opcao"><input type="radio" name="tipo-procura" checked={f.tipo === v} onChange={() => { setF((x) => ({ ...x, tipo: v, pessoa: '' })); setPesquisou(false); }} /> {r}</label>
            ))}
          </div>
        </Linha>
        <Linha rotulo="Empresa:">
          <select className="campo medio" aria-label="Empresa" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value }))}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Cliente/Fornecedor:">
          <select className="campo cheio" aria-label="Cliente/Fornecedor" value={f.pessoa} onChange={(e) => setF((x) => ({ ...x, pessoa: e.target.value }))}>
            <option value="" />{pessoas.map(([codigo, nome]) => <option key={codigo} value={codigo}>{codigo} - {nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Número/Seq:">
          <input className="campo curto" aria-label="Número" value={f.numero} onChange={(e) => setF((x) => ({ ...x, numero: e.target.value }))} />
          <button className="btn" type="submit" disabled={carregando}><SearchIcon /> Pesquisar</button>
        </Linha>
      </form>
      {erro && <div className="mensagem erro">{erro}</div>}
      {pesquisou && (
        <div className="ficha-elevor-corpo">
          {achados.length === 0 ? <p className="muted">Nenhum título em aberto com esses dados.</p> : (
            <table className="grade compacta">
              <thead><tr><th>Cliente/Fornecedor</th><th>Número</th><th className="num">Seq.</th><th>Vencimento</th><th className="num">Saldo</th></tr></thead>
              <tbody>
                {achados.slice(0, 200).map((t) => (
                  <tr key={t.codigo}>
                    <td>{t.nomePessoa}</td><td><Link className="linha-link" to={`/erp/baixa?titulos=${t.codigo}`}>{t.numero}</Link></td>
                    <td className="num">{t.sequencia}{t.parcelas > 1 ? `/${t.parcelas}` : ''}</td><td>{data(t.vencimento)}</td><td className="num">{moeda(t.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

export default function ErpBaixaPage() {
  useTituloPagina('Baixa de Títulos');
  const [params] = useSearchParams();
  const chave = params.get('titulos') ?? '';
  const [lidos, setLidos] = useState<{ chave: string; titulos: TituloErp[]; erro: string } | null>(null);
  useEffect(() => {
    const codigos = chave.split(',').filter((c) => /^\d+$/.test(c));
    if (!codigos.length) return;
    let vivo = true;
    lerTitulos(codigos)
      .then((titulos) => { if (vivo) setLidos({ chave, titulos, erro: '' }); })
      .catch(() => { if (vivo) setLidos({ chave, titulos: [], erro: 'Não foi possível ler os títulos.' }); });
    return () => { vivo = false; };
  }, [chave]);
  if (!chave) return <ProcurarTitulo />;
  const atual = lidos?.chave === chave ? lidos : null;
  if (!atual) return <div className="erp-elevor"><div className="mensagem">Carregando…</div></div>;
  const problema = atual.erro || problemaDosTitulos(atual.titulos);
  if (problema) {
    return (
      <div className="erp-elevor">
        <div className="mensagem erro">{problema}</div>
        <div className="botoes"><Link className="btn" to="/erp/titulos">Consulta</Link></div>
      </div>
    );
  }
  return <Baixa key={chave} titulos={atual.titulos} />;
}
