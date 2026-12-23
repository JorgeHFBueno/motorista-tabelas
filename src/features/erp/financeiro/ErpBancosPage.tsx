import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { buscarMovimentos, excluirMovimento, gravarMovimento, lerSaldos, useSaldosContas } from './bancosErp';
import {
  buscaDoExtrato, filtroExtratoVazio, montarExtrato, pedidoLancamento, pedidoTransferencia, saldosDasContas,
  type Extrato as DadosExtrato, type FiltroExtrato, type FormLancamento, type FormTransferencia, type LinhaExtrato,
} from './bancosRegras';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/bancos: Bancos/Caixa (FN_Bancos do Elevor) com dados reais (Módulo 2 — Financeiro, parte 3, 2026-12-11), como a tela do ERP
// do Samuel: abas à esquerda com a Consulta Extrato (com o banco escolhido, saldo anterior, saldo linha a linha e saldo final, pelo
// saldo de fim de mês de erp-saldos e os movimentos de erp-movimentos), Lançamentos (direto na conta, sem título; também o saldo
// inicial), Transferências (sai de uma conta e entra na outra), Troca de Arquivos (o OFX fica na Conciliação) e Saldos (o saldo de
// cada conta no fim do mês). Gravar e excluir vão às Functions erpMovimentoGravar e erpMovimentoExcluir; o movimento de uma baixa sai
// pela Exclusão de Baixas. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const ABAS = [
  { id: 'extrato', rotulo: 'Consulta Extrato' }, { id: 'lancamento', rotulo: 'Lançamentos' }, { id: 'transferencia', rotulo: 'Transferências' },
  { id: 'arquivos', rotulo: 'Troca de Arquivos' }, { id: 'saldos', rotulo: 'Saldos' },
];
const ORIGEM = { recibo: 'Baixa', transferencia: 'Transferência', lancamento: 'Lançamento', cheque: 'Cheque', adiantamento: 'Adiantamento', nota: 'Nota do Elevor' };
type Item = Record<string, string>;
const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;

function SelConta({ valor, onChange, rotulo, contas, vazio = 'Escolha a conta' }: { valor: string; onChange: (v: string) => void; rotulo: string; contas: Item[]; vazio?: string }) {
  return (
    <select className="campo cheio" aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value)}>
      <option value="">{vazio}</option>
      {contas.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
    </select>
  );
}
const contasAtivas = (contas: Item[]) => contas.filter((c) => c.ativo === '1');

export default function ErpBancosPage() {
  useTituloPagina('Bancos/Caixa');
  const [params, setParams] = useSearchParams();
  const aba = params.get('aba') ?? 'extrato';
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="tela-lateral">
        <nav className="abas-lateral" aria-label="Bancos/Caixa">
          {ABAS.map((a) => (
            <button key={a.id} type="button" className={a.id === aba ? 'ativa' : ''} aria-current={a.id === aba ? 'page' : undefined} onClick={() => setParams({ aba: a.id })}>{a.rotulo}</button>
          ))}
        </nav>
        <div className="tela-lateral-conteudo">
          {aba === 'extrato' && <Extrato />}
          {aba === 'lancamento' && <Lancamento />}
          {aba === 'transferencia' && <Transferencia />}
          {aba === 'arquivos' && <TrocaArquivos />}
          {aba === 'saldos' && <Saldos />}
        </div>
      </div>
    </div>
  );
}

function Extrato() {
  const [f, setF] = useState<FiltroExtrato>(() => filtroExtratoVazio(hoje()));
  const [r, setR] = useState<DadosExtrato | null>(null);
  const [mais, setMais] = useState(false);
  const [mostrarCentros, setMostrarCentros] = useState(false);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState<LinhaExtrato | null>(null);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const subcentros = useItensCatalogo('subcentros-custo').itens;
  const analiticas = useMemo(() => planos.filter((p) => p.analitica === '1'), [planos]);
  const set = (k: keyof FiltroExtrato) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const daEmpresa = contas.filter((c) => !f.empresa || c.empresa === f.empresa || (c.empresas ?? '').split('/').includes(f.empresa));
  const nomeConta = (c: string) => contas.find((x) => x.codigo === c)?.descricao ?? c;
  const nomePlano = (c: string) => { const p = planos.find((x) => x.codigo === c); return p ? `${p.conta ?? ''} ${p.descricao}`.trim() : c; };
  const nomeCentro = (l: { centro: string; subcentro: string }) => [centros.find((x) => x.codigo === l.centro)?.descricao, subcentros.find((x) => x.codigo === l.subcentro)?.descricao].filter(Boolean).join(' / ');

  const pesquisar = async (aviso: { texto: string } | null = null) => {
    const busca = buscaDoExtrato(f);
    if (typeof busca === 'string') return setMensagem({ texto: busca, erro: true });
    setOcupado(true);
    setMensagem(aviso);
    try {
      const [movimentos, meses] = await Promise.all([buscarMovimentos(busca), f.conta ? lerSaldos(f.conta) : Promise.resolve({})]);
      setR(montarExtrato(movimentos, f, meses));
    } catch {
      setMensagem({ texto: 'Não foi possível ler os movimentos.', erro: true });
    } finally {
      setOcupado(false);
    }
  };
  const excluir = async (m: LinhaExtrato) => {
    setOcupado(true);
    try {
      const codigos = await excluirMovimento(m.codigo);
      setConfirmar(null);
      await pesquisar({ texto: codigos.length > 1 ? 'Transferência excluída das duas contas.' : 'Lançamento excluído.' });
    } catch (e) {
      setConfirmar(null);
      setMensagem({ texto: mensagemDoErro(e), erro: true });
      setOcupado(false);
    }
  };
  const colunas = r?.comSaldo ? 8 : 7;

  return (
    <>
      <form className="ficha-elevor bancos-filtros" onSubmit={(e) => { e.preventDefault(); void pesquisar(); }}>
        {linha('Empresa:', (
          <select className="campo cheio" aria-label="Empresa" value={f.empresa} onChange={(e) => setF((x) => ({ ...x, empresa: e.target.value, conta: '' }))}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        ))}
        {linha('Banco:', <SelConta rotulo="Banco" valor={f.conta} contas={daEmpresa} vazio="Todos (sem saldo linha a linha)" onChange={(v) => setF((x) => ({ ...x, conta: v }))} />)}
        {linha('Período:', <>
          <input type="date" className="campo" aria-label="Período: de" value={f.de} onChange={set('de')} /> à{' '}
          <input type="date" className="campo" aria-label="Período: até" value={f.ate} onChange={set('ate')} />
        </>)}
        {linha('', <button type="button" className="link-botao" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>)}
        {mais && <>
          {linha('Cliente/Fornecedor:', <input className="campo curto" aria-label="Código do cliente/fornecedor" inputMode="numeric" placeholder="código" value={f.pessoa}
            onChange={(e) => setF((x) => ({ ...x, pessoa: e.target.value.replace(/\D/g, '') }))} />)}
          {linha('Plano Contas:', (
            <select className="campo cheio" aria-label="Plano Contas" value={f.plano} onChange={set('plano')}>
              <option value="" />{analiticas.map((p) => <option key={p.codigo} value={p.codigo}>{p.conta} {p.descricao}</option>)}
            </select>
          ))}
          {linha('Centro de Custo:', (
            <select className="campo medio" aria-label="Centro de Custo" value={f.centro} onChange={set('centro')}>
              <option value="" />{centros.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
            </select>
          ))}
          {linha('Histórico/Número:', <input className="campo medio" aria-label="Histórico/Número" value={f.texto} onChange={set('texto')} />)}
          {linha('Valor:', <>
            <input className="campo num bancos-valor" aria-label="Valor de" value={f.valorDe} onChange={set('valorDe')} /> à{' '}
            <input className="campo num bancos-valor" aria-label="Valor até" value={f.valorAte} onChange={set('valorAte')} />
          </>)}
          {linha('Tipo:', <Opcoes nome="tipo-extrato" valor={f.tipo} onChange={(v) => setF((x) => ({ ...x, tipo: v }))}
            opcoes={[{ valor: 'entrada' as const, rotulo: 'Entrada' }, { valor: 'saida' as const, rotulo: 'Saída' }, { valor: 'ambos' as const, rotulo: 'Ambos' }]} />)}
        </>}
        <div className="botoes"><button className="btn primario" type="submit" disabled={ocupado}><SearchIcon /> Pesquisar</button></div>
      </form>
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      {confirmar && (
        <div className="mensagem erro">
          {confirmar.origem.tipo === 'transferencia'
            ? `Excluir a transferência de ${moeda(confirmar.valor)} de ${data(confirmar.data)}? Ela sai das duas contas.`
            : `Excluir o lançamento de ${moeda(confirmar.valor)} de ${data(confirmar.data)} (${confirmar.historico})? Ele sai de ${nomeConta(confirmar.conta)}.`}
          <div className="botoes">
            <button data-grava type="button" className="btn primario" disabled={ocupado} onClick={() => void excluir(confirmar)}>Confirmar exclusão</button>
            <button type="button" className="btn" onClick={() => setConfirmar(null)}>Voltar</button>
          </div>
        </div>
      )}
      {r && (
        <table className="grade compacta bancos-extrato">
          <thead>
            <tr><th>Banco</th><th>Data</th><th>Número</th><th>Histórico</th><th>Plano / Pessoa</th><th className="num">Valor</th>{r.comSaldo && <th className="num">Saldo</th>}<th /></tr>
          </thead>
          <tbody>
            {r.comSaldo && <tr className="linha-total"><td colSpan={6}>Saldo anterior a {data(f.de)}</td><td className="num">{moeda(r.saldoAnterior)}</td><td /></tr>}
            {r.linhas.map((m) => {
              const planos = [...new Set(m.rateio.map((l) => l.plano))];
              const plano = planos.length === 1 ? nomePlano(planos[0]) : planos.length > 1 ? `${planos.length} contas` : '';
              return (
                <tr key={m.codigo}>
                  <td>{nomeConta(m.conta)}</td><td>{data(m.data)}</td>
                  <td>{m.origem.tipo === 'recibo'
                    ? <Link className="linha-link" to={`/erp/exclusao-baixas?pagamento=${m.origem.codigo}`} title="Ver o pagamento">Recibo {m.origem.codigo}</Link>
                    : m.origem.tipo === 'cheque' ? <Link className="linha-link" to={`/erp/cheques/${m.origem.codigo}`} title="Abrir o cheque">{m.documento || `Cheque ${m.origem.codigo}`}</Link>
                      : m.origem.tipo === 'adiantamento' ? <Link className="linha-link" to={`/erp/titulos/${m.origem.codigo}`} title="Abrir o título do adiantamento">{m.documento || `Título ${m.origem.codigo}`}</Link> : m.documento}</td>
                  <td>{m.historico}{m.origem.tipo !== 'recibo' && <span className="muted small"> · {m.saldoInicial ? 'Saldo inicial' : ORIGEM[m.origem.tipo]}</span>}
                    {m.contrapartida && <span className="muted small"> ({m.natureza === 'S' ? 'para' : 'de'} {nomeConta(m.contrapartida.conta)})</span>}</td>
                  <td className="small">{[plano, m.nomePessoa].filter(Boolean).join(' · ')}{mostrarCentros && m.rateio.length ? ` · ${m.rateio.map(nomeCentro).filter(Boolean).join(', ')}` : ''}</td>
                  <td className={`num${m.natureza === 'S' ? ' negativo' : ' positivo'}`}>{moeda(m.natureza === 'S' ? -m.valor : m.valor)}</td>
                  {r.comSaldo && <td className="num">{moeda(m.saldo)}</td>}
                  <td>
                    {m.conciliacao ? <span className="etiqueta ok" title="Conciliado com o extrato do banco">✓</span>
                      : (m.origem.tipo === 'lancamento' || m.origem.tipo === 'transferencia') && (
                        <button data-grava type="button" className="btn btn-icone" disabled={ocupado} aria-label={`Excluir o movimento de ${data(m.data)}`}
                          onClick={() => { setConfirmar(m); setMensagem(null); }}>
                          <DeleteOutlineIcon />
                        </button>
                      )}
                  </td>
                </tr>
              );
            })}
            {!r.linhas.length && <tr><td colSpan={colunas} className="vazio">Nenhum movimento no período.</td></tr>}
            {r.comSaldo
              ? <tr className="linha-total"><td colSpan={6}>Saldo em {data(f.ate)}</td><td className="num">{moeda(r.saldoFinal)}</td><td /></tr>
              : <tr className="linha-total"><td colSpan={5}>Total ({r.linhas.length} movimento{r.linhas.length === 1 ? '' : 's'})</td><td className="num">{moeda(r.total)}</td><td /></tr>}
          </tbody>
        </table>
      )}
      {r && !r.comSaldo && <p className="muted small">O saldo linha a linha aparece quando se escolhe um banco e nenhum filtro de "Mais Opções".</p>}
      <div className="extrato-rodape">
        <button type="button" className="btn primario" disabled={!r} onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
        <label className="opcao"><input type="checkbox" checked={mostrarCentros} onChange={(e) => setMostrarCentros(e.target.checked)} /> Mostrar Centros Custo</label>
      </div>
    </>
  );
}

function Lancamento() {
  const vazio: FormLancamento = { conta: '', data: hoje(), natureza: 'S', valor: '', historico: '', documento: '', plano: '', centro: '', subcentro: '', saldoInicial: false };
  const [f, setF] = useState(vazio);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [gravando, setGravando] = useState(false);
  const contas = contasAtivas(useItensCatalogo('contas-bancarias').itens);
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const subcentros = useItensCatalogo('subcentros-custo').itens;
  const historicos = useItensCatalogo('historicos').itens;
  const analiticas = useMemo(() => planos.filter((p) => p.analitica === '1'), [planos]);
  const doCentro = (centros.find((c) => c.codigo === f.centro)?.subcentros ?? '').split(',').filter(Boolean);
  const set = (k: 'data' | 'valor' | 'historico' | 'documento' | 'plano' | 'subcentro') => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const gravar = async () => {
    const pedido = pedidoLancamento(f, hoje());
    if (typeof pedido === 'string') return setMensagem({ texto: pedido, erro: true });
    setGravando(true);
    setMensagem(null);
    try {
      const [codigo] = await gravarMovimento(pedido);
      const conta = contas.find((c) => c.codigo === f.conta)?.descricao ?? f.conta;
      setMensagem({ texto: `Lançamento ${codigo} gravado: ${f.natureza === 'E' ? 'entrada' : 'saída'} de ${moeda(Number(pedido.valor))} em ${conta} em ${data(f.data)}.` });
      setF((x) => ({ ...vazio, conta: x.conta, data: x.data, natureza: x.natureza }));
    } catch (e) {
      setMensagem({ texto: mensagemDoErro(e), erro: true });
    } finally {
      setGravando(false);
    }
  };
  return (
    <div className="ficha-elevor bancos-form">
      <p className="muted small">Lançamento direto na conta, sem título: tarifa, rendimento, IOF, saldo inicial. Pagamento de fornecedor e recebimento de cliente vão pelos títulos.</p>
      {linha('Conta:', <SelConta rotulo="Conta" valor={f.conta} contas={contas} onChange={(v) => setF((x) => ({ ...x, conta: v }))} />)}
      {linha('Data:', <input type="date" className="campo curto" aria-label="Data" max={hoje()} value={f.data} onChange={set('data')} />)}
      {linha('Tipo:', <Opcoes nome="tipo-lancamento" valor={f.natureza} onChange={(v) => setF((x) => ({ ...x, natureza: v }))}
        opcoes={[{ valor: 'E' as const, rotulo: 'Crédito (entra)' }, { valor: 'S' as const, rotulo: 'Débito (sai)' }]} />)}
      {linha('Valor:', <input className="campo curto num" aria-label="Valor" value={f.valor} onChange={set('valor')} />)}
      {linha('Histórico:', <>
        <input className="campo cheio" aria-label="Histórico" maxLength={200} value={f.historico} onChange={set('historico')} list="historicos-padrao" />
        <datalist id="historicos-padrao">{historicos.map((h) => <option key={h.codigo} value={h.descricao} />)}</datalist>
      </>)}
      {linha('Documento:', <input className="campo medio" aria-label="Documento" maxLength={30} value={f.documento} onChange={set('documento')} />)}
      {linha('', <label className="opcao"><input type="checkbox" checked={f.saldoInicial}
        onChange={(e) => setF((x) => ({ ...x, saldoInicial: e.target.checked, plano: '', centro: '', subcentro: '' }))} /> É o saldo inicial da conta</label>)}
      {!f.saldoInicial && <>
        {linha('Plano de contas:', (
          <select className="campo cheio" aria-label="Plano de contas" value={f.plano} onChange={set('plano')}>
            <option value="" />{analiticas.map((p) => <option key={p.codigo} value={p.codigo}>{p.conta} {p.descricao}</option>)}
          </select>
        ))}
        {linha('Centro de custo:', (
          <select className="campo cheio" aria-label="Centro de custo" value={f.centro} onChange={(e) => setF((x) => ({ ...x, centro: e.target.value, subcentro: '' }))}>
            <option value="" />{centros.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
          </select>
        ))}
        {linha('Subcentro (obra):', (
          <select className="campo cheio" aria-label="Subcentro" value={f.subcentro} disabled={!doCentro.length} onChange={set('subcentro')}>
            <option value="" />{subcentros.filter((s) => doCentro.includes(s.codigo)).map((s) => <option key={s.codigo} value={s.codigo}>{opcao(s)}</option>)}
          </select>
        ))}
      </>}
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      <div className="botoes"><button data-grava type="button" className="btn primario" disabled={gravando} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar lançamento'}</button></div>
    </div>
  );
}

function Transferencia() {
  const vazio: FormTransferencia = { data: hoje(), valor: '', origem: '', destino: '', documento: '', historico: 'TRANSFERÊNCIA BANCÁRIA ENTRE BANCOS' };
  const [f, setF] = useState(vazio);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [gravando, setGravando] = useState(false);
  const contas = contasAtivas(useItensCatalogo('contas-bancarias').itens);
  const nome = (c: string) => contas.find((x) => x.codigo === c)?.descricao ?? c;
  const set = (k: keyof FormTransferencia) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const gravar = async () => {
    const pedido = pedidoTransferencia(f, hoje());
    if (typeof pedido === 'string') return setMensagem({ texto: pedido, erro: true });
    setGravando(true);
    setMensagem(null);
    try {
      await gravarMovimento(pedido);
      setMensagem({ texto: `Transferência gravada: ${moeda(Number(pedido.valor))} saiu de ${nome(f.origem)} e entrou em ${nome(f.destino)}, em ${data(f.data)}.` });
      setF((x) => ({ ...vazio, data: x.data }));
    } catch (e) {
      setMensagem({ texto: mensagemDoErro(e), erro: true });
    } finally {
      setGravando(false);
    }
  };
  return (
    <div className="ficha-elevor bancos-form">
      <p className="muted small">Mesma data e valor do banco. É o caso da transitória: RESGATE AUTOMATICO CDB = do CDB para a conta corrente; APLICACAO AUTOMATICA CDB = o contrário.</p>
      {linha('Data:', <input type="date" className="campo curto" aria-label="Data" max={hoje()} value={f.data} onChange={set('data')} />)}
      {linha('Valor:', <input className="campo curto num" aria-label="Valor" value={f.valor} onChange={set('valor')} />)}
      {linha('Sai de:', <SelConta rotulo="Sai de" valor={f.origem} contas={contas} onChange={(v) => setF((x) => ({ ...x, origem: v }))} />)}
      {linha('Entra em:', <SelConta rotulo="Entra em" valor={f.destino} contas={contas} onChange={(v) => setF((x) => ({ ...x, destino: v }))} />)}
      {linha('Número:', <input className="campo medio" aria-label="Número" maxLength={30} value={f.documento} onChange={set('documento')} />)}
      {linha('Histórico:', <input className="campo cheio" aria-label="Histórico" maxLength={200} value={f.historico} onChange={set('historico')} />)}
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      <div className="botoes"><button data-grava type="button" className="btn primario" disabled={gravando} onClick={() => void gravar()}>{gravando ? 'Gravando…' : 'Gravar transferência'}</button></div>
    </div>
  );
}

// Troca de Arquivos do Elevor: no ERP é a importação do OFX, que fica na Conciliação Bancária.
function TrocaArquivos() {
  return (
    <div className="ficha-elevor bancos-form">
      <p>O extrato do banco (OFX) é importado na <b>Conciliação Bancária</b>: lá ele entra, casa com os lançamentos do ERP e aplica as regras de lançamento automático.</p>
      <div className="botoes"><Link data-grava className="btn primario" to="/erp/financeiro/conciliacao">Importar OFX na Conciliação</Link></div>
    </div>
  );
}

function Saldos() {
  const [mes, setMes] = useState(hoje().slice(0, 7));
  const contas = useItensCatalogo('contas-bancarias').itens;
  const empresas = useItensCatalogo('empresas').itens;
  const { saldos, carregando, erro } = useSaldosContas();
  const lista = saldosDasContas(contas, saldos, mes);
  const total = lista.reduce((s, c) => s + c.saldo, 0);
  const mesTexto = (m: string) => (m ? `${m.slice(5, 7)}/${m.slice(0, 4)}` : '');
  return (
    <>
      <div className="ficha-elevor bancos-form">{linha('Saldo no fim de:', <input type="month" className="campo curto" aria-label="Saldo no fim de" value={mes} onChange={(e) => setMes(e.target.value)} />)}</div>
      {erro && <div className="mensagem erro">{erro}</div>}
      <table className="grade compacta bancos-saldos">
        <thead><tr><th>Conta</th><th>Empresa</th><th>Último mês com movimento</th><th className="num">Saldo</th></tr></thead>
        <tbody>
          {lista.map((c) => (
            <tr key={c.codigo}>
              <td>{c.codigo} - {c.descricao}{!c.ativo && <span className="muted small"> (inativa)</span>}</td>
              <td>{empresas.find((e) => e.codigo === c.empresa)?.descricao ?? ''}</td><td>{mesTexto(c.ultimoMes)}</td>
              <td className={`num${c.saldo < 0 ? ' negativo' : ''}`}>{moeda(c.saldo)}</td>
            </tr>
          ))}
          {carregando && <tr><td colSpan={4} className="vazio">Carregando…</td></tr>}
          <tr className="linha-total"><td colSpan={3}>Total</td><td className="num">{moeda(total)}</td></tr>
        </tbody>
      </table>
      <p className="muted small">O saldo de cada conta é o do fim do mês: o ERP o atualiza a cada baixa, lançamento e transferência.</p>
    </>
  );
}
