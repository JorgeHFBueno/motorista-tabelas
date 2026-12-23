import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AccountBalanceOutlinedIcon from '@mui/icons-material/AccountBalanceOutlined';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import CheckIcon from '@mui/icons-material/Check';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import LoginIcon from '@mui/icons-material/Login';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import RestoreIcon from '@mui/icons-material/Restore';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { buscarMovimentos, lerSaldos } from './bancosErp';
import { comSinal, mesAnterior, saldoNoFimDe, type MovimentoErp } from './bancosRegras';
import { buscarExtratos, conciliar, conciliarLancando, desconciliar, ignorarExtrato, importarExtrato } from './conciliacaoErp';
import { lancamentoDaRegra, lerArquivoOfx, lerOfx, montarGrade, paraImportar, situacaoDoDia, type LinhaExtratoErp, type LinhaGrade } from './conciliacaoRegras';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/financeiro/conciliacao: Conciliação Bancária (FN_ConciliacaoBancaria do Elevor) com dados reais (Módulo 2 — Financeiro, parte 4,
// 2026-12-11), como a do ERP do Samuel: o extrato do banco (erp-extratos, do OFX) e o do sistema (erp-movimentos) lado a lado, dia a
// dia, com as cores do Elevor. Aceitar (sugestão: mesmo valor, até 3 dias; no recibo de vários títulos, uma linha do banco por título), Vincular Selecionados (N para N, as somas iguais),
// Lançar a partir de uma linha do banco (já conciliando), Ignorar a linha, desfazer (✓) e Arquivo (o OFX é lido no navegador; só as
// transações vão à Function, e o mesmo arquivo de novo não duplica). Conciliação Resumida: ✓/✗ por conta e dia. Regras de
// lançamento automático (2026-12-14, erp-catalogos/regras-conciliacao): a linha do banco que casa com uma ganha a proposta, e Lançar (ou
// Lançar todas) cria o lançamento e já concilia; nada se lança sozinho. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const POR_PAGINA = 50;
const DIAS_RESUMO = 10;
const ABAS = [{ id: 'detalhada', rotulo: 'Conciliação Detalhada' }, { id: 'resumida', rotulo: 'Conciliação Resumida' }, { id: 'config', rotulo: 'Configurações para Lançamentos Automáticos' }];
const maisDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
type Item = Record<string, string>;
type Dados = { conta: string; de: string; ate: string; extrato: LinhaExtratoErp[]; movs: MovimentoErp[]; saldoAnterior: number };

/** ?aba= escolhe a aba de entrada (o menu abre as Regras e as Pendências); trocar pelo menu recomeça a tela nela. */
export default function ErpConciliacaoPage() {
  const [params] = useSearchParams();
  const aba = params.get('aba') ?? 'detalhada';
  return <Conciliacao key={aba} abaInicial={aba} />;
}

/** Lê o que a grade de uma conta precisa: o extrato do período, os movimentos do mês do começo até o fim e o saldo anterior. */
async function carregar(conta: string, de: string, ate: string): Promise<Dados> {
  const [extrato, movsDoMes, meses] = await Promise.all([buscarExtratos({ conta, de, ate }), buscarMovimentos({ conta, de: `${de.slice(0, 8)}01`, ate }), lerSaldos(conta)]);
  const antes = movsDoMes.filter((m) => m.data < de).reduce((s, m) => s + comSinal(m), 0);
  const saldoAnterior = Math.round((saldoNoFimDe(meses, mesAnterior(de.slice(0, 7))) + antes) * 100) / 100;
  return { conta, de, ate, extrato, movs: movsDoMes.filter((m) => m.data >= de), saldoAnterior };
}

function Conciliacao({ abaInicial }: { abaInicial: string }) {
  useTituloPagina('Conciliação Bancária');
  const [aba, setAba] = useState(abaInicial);
  const [empresa, setEmpresa] = useState('');
  const [filtro, setFiltro] = useState({ conta: '', de: `${hoje().slice(0, 8)}01`, ate: hoje() });
  const [dados, setDados] = useState<Dados | null>(null);
  const [selEx, setSelEx] = useState<Set<string>>(new Set());
  const [selMv, setSelMv] = useState<Set<string>>(new Set());
  const [pagina, setPagina] = useState(0);
  const [todos, setTodos] = useState(false);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [lancando, setLancando] = useState<LinhaExtratoErp | null>(null);
  const [arquivo, setArquivo] = useState(false);
  const empresas = useItensCatalogo('empresas').itens;
  const todasContas = useItensCatalogo('contas-bancarias').itens;
  const contas = todasContas.filter((c) => c.ativo === '1' && (!empresa || c.empresa === empresa || (c.empresas ?? '').split('/').includes(empresa)));
  const nomeConta = (c: string) => todasContas.find((x) => x.codigo === c)?.descricao ?? c;
  const planos = useItensCatalogo('plano-contas').itens;
  const nomePlano = (c: string) => { const p = planos.find((x) => x.codigo === c); return p ? `${p.conta ?? ''} ${p.descricao}`.trim() : c; };

  const regrasLancar = useItensCatalogo('regras-conciliacao').itens;
  const regrasIgnorar = useItensCatalogo('regras-conciliacao-ignorar').itens;
  const [confirmarRegras, setConfirmarRegras] = useState(false);

  const linhas = useMemo(() => (dados
    ? montarGrade(dados.de, dados.ate, hoje(), dados.extrato, dados.movs, dados.saldoAnterior, { lancar: regrasLancar, ignorar: regrasIgnorar }) : []), [dados, regrasLancar, regrasIgnorar]);
  const comRegra = linhas.filter((l) => l.tipo === 'regra');
  const paginas = Math.max(1, Math.ceil(linhas.length / POR_PAGINA));
  const visiveis = todos ? linhas : linhas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
  const somaEx = (dados?.extrato ?? []).filter((x) => selEx.has(x.codigo)).reduce((s, x) => s + x.valor, 0);
  const somaMv = (dados?.movs ?? []).filter((m) => selMv.has(m.codigo)).reduce((s, m) => s + comSinal(m), 0);
  const algum = selEx.size > 0 || selMv.size > 0;
  const bate = selEx.size > 0 && selMv.size > 0 && Math.abs(somaEx - somaMv) < 0.005;
  const soltosMv = linhas.filter((l) => l.tipo === 'mv' && l.mv).map((l) => l.mv!);
  const todosMv = soltosMv.length > 0 && soltosMv.every((m) => selMv.has(m.codigo));

  /** Recarrega a conta e o período (os de `alvo`, ou os já carregados) e mostra o aviso. */
  const recarregar = async (alvo = dados ? { conta: dados.conta, de: dados.de, ate: dados.ate } : filtro, aviso: { texto: string; erro?: boolean } | null = null) => {
    setOcupado(true);
    try {
      setDados(await carregar(alvo.conta, alvo.de, alvo.ate));
      setSelEx(new Set()); setSelMv(new Set());
      setMensagem(aviso);
    } catch {
      setMensagem({ texto: 'Não foi possível ler o extrato e os lançamentos.', erro: true });
    } finally {
      setOcupado(false);
    }
  };
  /** Roda uma ação na Function e recarrega com o aviso; o erro dela vira a mensagem. */
  const fazer = async (acao: () => Promise<unknown>, aviso: string) => {
    setOcupado(true);
    try {
      await acao();
      await recarregar(undefined, { texto: aviso });
    } catch (e) {
      setMensagem({ texto: mensagemDoErro(e), erro: true });
      setOcupado(false);
    }
  };
  /** Lança todas as linhas que casam com uma regra, uma a uma; para no primeiro erro e diz quantas foram. */
  const lancarRegras = async () => {
    setConfirmarRegras(false);
    setOcupado(true);
    let feitas = 0;
    try {
      for (const l of comRegra) {
        setMensagem({ texto: `Lançando ${feitas + 1} de ${comRegra.length}…` });
        await conciliarLancando(l.ex!.codigo, lancamentoDaRegra(l.ex!, l.regra!));
        feitas += 1;
      }
      await recarregar(undefined, { texto: `${feitas} linha(s) do banco lançada(s) e conciliada(s) pelas regras.` });
    } catch (e) {
      await recarregar(undefined, { texto: `${mensagemDoErro(e)} Foram lançadas ${feitas} de ${comRegra.length} linhas.`, erro: true });
    }
  };
  const importar = async (arq: File) => {
    if (!dados) return;
    setOcupado(true);
    try {
      const transacoes = paraImportar(lerOfx(await lerArquivoOfx(arq)));
      const r = await importarExtrato(dados.conta, transacoes);
      setArquivo(false);
      const alvo = { conta: dados.conta, de: r.de < dados.de ? r.de : dados.de, ate: r.ate > dados.ate ? r.ate : dados.ate };
      setFiltro(alvo);
      await recarregar(alvo, { texto: `Extrato importado: ${r.novas} linha(s) nova(s)${r.existentes ? `, ${r.existentes} já estavam` : ''}.` });
    } catch (e) {
      setMensagem({ texto: e instanceof Error && !('code' in e) ? e.message : mensagemDoErro(e), erro: true });
      setOcupado(false);
    }
  };
  const alternar = (s: Set<string>, set: (x: Set<string>) => void, id: string) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); set(n); };

  const marcaEx = (x: LinhaExtratoErp) => <input type="checkbox" aria-label={`Selecionar a linha do banco de ${data(x.data)}`} checked={selEx.has(x.codigo)} onChange={() => alternar(selEx, setSelEx, x.codigo)} />;
  const marcaMv = (m: MovimentoErp) => <input type="checkbox" aria-label={`Selecionar o lançamento de ${data(m.data)}`} checked={selMv.has(m.codigo)} onChange={() => alternar(selMv, setSelMv, m.codigo)} />;
  const botaoOk = (cid: string) => (
    <button data-grava type="button" className="conc-ok" title="Desfazer a conciliação" aria-label="Desfazer a conciliação" disabled={ocupado}
      onClick={() => void fazer(() => desconciliar(cid), 'Conciliação desfeita.')}><CheckIcon /></button>
  );

  const ladoBanco = (l: LinhaGrade) => {
    if (l.tipo === 'saldo') return <><td /><td /><td className="conc-saldo-rot">Saldo do Dia {data(l.dia!)}</td><td className="num conc-saldo-val">{moeda(l.saldoEx!)}</td><td /></>;
    const x = l.ex;
    if (!x) return <><td /><td /><td /><td /><td /></>;
    return <>
      <td>{data(x.data)}</td><td>{x.documento}</td><td>{x.historico}</td><td className="num">{moeda(x.valor)}</td>
      <td className="conc-acoes">
        {l.tipo === 'ig' && (
          <button data-grava type="button" className="conc-icone" title="Voltar a linha para a conciliação" aria-label="Restaurar a linha do extrato" disabled={ocupado}
            onClick={() => void fazer(() => ignorarExtrato(x.codigo, false), 'Linha do extrato restaurada.')}><RestoreIcon /></button>
        )}
        {!x.conciliacao && !x.ignorado && <>
          <button data-grava type="button" className="conc-icone" title="Lançar no sistema a partir desta linha" aria-label="Lançar a partir desta linha" disabled={ocupado} onClick={() => setLancando(x)}><LoginIcon /></button>
          <button data-grava type="button" className="conc-icone" title="Ignorar a linha (não entra na conciliação)" aria-label="Ignorar a linha do extrato" disabled={ocupado}
            onClick={() => void fazer(() => ignorarExtrato(x.codigo, true), 'Linha do extrato ignorada.')}><VisibilityOffOutlinedIcon /></button>
          {marcaEx(x)}
        </>}
      </td>
    </>;
  };
  const ladoSistema = (l: LinhaGrade) => {
    if (l.tipo === 'saldo') return <><td /><td className="conc-saldo-rot">Saldo do Dia {data(l.dia!)}</td><td /><td /><td className="num conc-saldo-val">{moeda(l.saldoMv!)}</td><td /></>;
    if (l.tipo === 'regra') {
      const p = lancamentoDaRegra(l.ex!, l.regra!);
      return <>
        <td>{data(l.ex!.data)}</td><td>{p.historico}</td><td className="muted small">Regra {l.regra!.codigo}</td><td className="small">{nomePlano(p.plano)}</td><td className="num">{moeda(l.ex!.valor)}</td>
        <td className="conc-fim"><button data-grava type="button" className="btn conc-aceitar" title="Criar este lançamento e conciliar com a linha do banco" disabled={ocupado}
          onClick={() => void fazer(() => conciliarLancando(l.ex!.codigo, p), 'Lançamento criado e conciliado.')}>Lançar</button></td>
      </>;
    }
    const m = l.mv;
    if (!m) return <><td /><td /><td /><td /><td /><td className="conc-fim">{l.tipo === 'conc' && l.cid && botaoOk(l.cid)}</td></>;
    return <>
      <td>{data(m.data)}</td><td>{m.historico}</td><td>{m.origem.tipo === 'recibo' ? `Recibo ${m.origem.codigo}` : m.documento}</td>
      <td className="small">{m.rateio.length === 1 ? nomePlano(m.rateio[0].plano) : m.rateio.length ? `${m.rateio.length} contas` : ''}</td>
      <td className="num">{moeda(comSinal(m))}</td>
      <td className="conc-fim">
        {l.tipo === 'conc' && l.cid && botaoOk(l.cid)}
        {l.tipo === 'sug' && l.grupo && <button data-grava type="button" className="btn conc-aceitar" disabled={ocupado}
          title={l.grupo.length > 1 ? `Conciliar com as ${l.grupo.length} linhas do banco, uma por título` : 'Conciliar este par'}
          onClick={() => void fazer(() => conciliar(l.grupo!, [m.codigo]), l.grupo!.length > 1 ? `Conciliado com ${l.grupo!.length} linhas do banco.` : 'Conciliado.')}>
          Aceitar{l.grupo.length > 1 ? ` (${l.grupo.length})` : ''}</button>}
        {(l.tipo === 'mv' || l.tipo === 'sug') && marcaMv(m)}
      </td>
    </>;
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="conciliacao-cabeca" onSubmit={(e) => { e.preventDefault(); setPagina(0); setTodos(false); void recarregar(filtro); }}>
        <div className="conc-cabeca-linha">
          <span>Empresa:</span>
          <select className="campo conc-empresa" aria-label="Empresa" value={empresa} onChange={(e) => { setEmpresa(e.target.value); setFiltro((f) => ({ ...f, conta: '' })); }}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
          <span>Banco:</span>
          <select className="campo conc-banco" aria-label="Banco" value={filtro.conta} onChange={(e) => setFiltro((f) => ({ ...f, conta: e.target.value }))}>
            <option value="" />{contas.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
          </select>
        </div>
        <div className="conc-cabeca-linha">
          <span>Período:</span>
          <input type="date" className="campo" aria-label="Período: de" value={filtro.de} onChange={(e) => setFiltro((f) => ({ ...f, de: e.target.value }))} /> a{' '}
          <input type="date" className="campo" aria-label="Período: até" value={filtro.ate} onChange={(e) => setFiltro((f) => ({ ...f, ate: e.target.value }))} />
          <button className="btn primario" type="submit" disabled={!filtro.conta || !filtro.de || !filtro.ate || filtro.de > filtro.ate || ocupado}>Carregar</button>
          <button data-grava className="btn" type="button" disabled={!dados || ocupado} title={dados ? `Importar o OFX de ${nomeConta(dados.conta)}` : 'Carregue a conta antes'}
            onClick={() => setArquivo(true)}><FileUploadOutlinedIcon /> Arquivo</button>
        </div>
      </form>
      <div className="abas" role="tablist">
        {ABAS.map((a) => <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} className={`aba${aba === a.id ? ' ativa' : ''}`} onClick={() => setAba(a.id)}>{a.rotulo}</button>)}
      </div>
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      {aba === 'resumida' && <Resumida contas={contas} de={filtro.de} ate={filtro.ate} />}
      {aba === 'config' && <Configuracoes />}
      {aba === 'detalhada' && !dados && <p className="muted">Escolha o banco e o período e clique em Carregar.</p>}
      {aba === 'detalhada' && dados && (
        <div className="conc-quadro">
          <div className="conc-titulos">
            <div className="conc-titulo">Extrato do Banco · {nomeConta(dados.conta)}</div>
            <div className="conc-titulo">Extrato do Sistema</div>
            <button type="button" className="btn" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
          </div>
          {algum && (
            <div className="conc-selecionados">
              <div>Valores Selecionados: <b>{moeda(somaEx)}</b></div>
              <div>Valores Selecionados: <b>{moeda(somaMv)}</b>{!bate && <span className="negativo small"> as somas precisam ser iguais</span>}</div>
              <button data-grava className="btn primario" type="button" disabled={!bate || ocupado} onClick={() => void fazer(() => conciliar([...selEx], [...selMv]), 'Conciliado.')}>Vincular Selecionados</button>
            </div>
          )}
          {comRegra.length > 1 && (
            <div className="conc-regras">
              {confirmarRegras ? <>
                <span>Criar {comRegra.length} lançamentos pelas regras, somando <b>{moeda(comRegra.reduce((s, l) => s + l.ex!.valor, 0))}</b>, e conciliar com o banco?</span>
                <button data-grava type="button" className="btn primario" disabled={ocupado} onClick={() => void lancarRegras()}>Lançar {comRegra.length}</button>
                <button data-grava type="button" className="btn" disabled={ocupado} onClick={() => setConfirmarRegras(false)}>Cancelar</button>
              </> : <>
                <span>{comRegra.length} linhas do banco casam com uma regra de lançamento automático.</span>
                <button data-grava type="button" className="btn" disabled={ocupado} onClick={() => setConfirmarRegras(true)}>Lançar todas</button>
              </>}
            </div>
          )}
          <div className="conc-rolagem">
            <table className="conc-grade">
              <thead>
                <tr>
                  <th>Data</th><th>Documento</th><th>Histórico</th><th className="num">Valor</th><th />
                  <th className="conc-vao" />
                  <th>Data</th><th>Histórico</th><th>Documento</th><th>Plano Contas</th><th className="num">Valor</th>
                  <th className="conc-fim">
                    <input type="checkbox" aria-label="Marcar todos os lançamentos sem par" disabled={!soltosMv.length} checked={todosMv}
                      onChange={() => setSelMv(todosMv ? new Set() : new Set(soltosMv.map((m) => m.codigo)))} />
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((l, i) => <tr key={i} className={`conc-${l.tipo}`}>{ladoBanco(l)}<td className="conc-vao" />{ladoSistema(l)}</tr>)}
                {!linhas.length && <tr><td colSpan={12} className="vazio">Nada no período. Use "Arquivo" para importar o OFX.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="conc-legenda">
            <span className="conc-conc">conciliado</span><span className="conc-sug">sugestão ou regra de lançamento</span>
            <span className="conc-ex">só no banco</span><span className="conc-ig">ignorada</span><span className="conc-mv">só no sistema</span><span className="conc-saldo">saldo do dia</span>
          </div>
          {!todos && paginas > 1 && (
            <div className="conc-rodape">
              <button type="button" className="link-botao" onClick={() => setTodos(true)}>Mostrar Todos</button>
              <div className="conc-paginas">
                {Array.from({ length: paginas }, (_, p) => <button key={p} type="button" className={`btn${p === pagina ? ' primario' : ''}`} onClick={() => setPagina(p)}>{p + 1}</button>)}
              </div>
            </div>
          )}
        </div>
      )}
      {arquivo && <ModalArquivo ocupado={ocupado} fechar={() => setArquivo(false)} carregar={(a) => void importar(a)} />}
      {lancando && <LancarDoExtrato linha={lancando} ocupado={ocupado} fechar={() => setLancando(null)}
        lancar={(l) => { const x = lancando; setLancando(null); void fazer(() => conciliarLancando(x.codigo, l), 'Lançamento criado e conciliado.'); }} />}
    </div>
  );
}

function ModalArquivo({ fechar, carregar, ocupado }: { fechar: () => void; carregar: (a: File) => void; ocupado: boolean }) {
  const [arq, setArq] = useState<File | null>(null);
  return (
    <div className="modal-fundo" onClick={fechar}>
      <div className="modal" role="dialog" aria-label="Arquivo" onClick={(e) => e.stopPropagation()}>
        <h3>Arquivo</h3>
        <label className="btn"><FileUploadOutlinedIcon /> Selecionar arquivo
          <input type="file" accept=".ofx,.OFX" hidden onChange={(e) => setArq(e.target.files?.[0] ?? null)} />
        </label>
        <p className="small">{arq ? arq.name : 'Extrato OFX do banco. O arquivo é lido aqui; só as transações (data, valor, número e histórico) são gravadas.'}</p>
        <div className="botoes">
          <button data-grava className="btn primario" type="button" disabled={!arq || ocupado} onClick={() => arq && carregar(arq)}>{ocupado ? 'Importando…' : 'Carregar'}</button>
          <button className="btn" type="button" onClick={fechar}>Fechar</button>
        </div>
      </div>
    </div>
  );
}

function Resumida({ contas, de, ate }: { contas: Item[]; de: string; ate: string }) {
  const [inicio, setInicio] = useState(0);
  const [lido, setLido] = useState<{ chave: string; extrato: LinhaExtratoErp[]; movs: MovimentoErp[]; erro: string } | null>(null);
  const chave = `${de}|${ate}`;
  const longo = Date.parse(ate) - Date.parse(de) > 62 * 86400000;
  const ler = async () => {
    try {
      const [extrato, movs] = await Promise.all([buscarExtratos({ conta: '', de, ate }), buscarMovimentos({ conta: '', de, ate })]);
      setLido({ chave, extrato, movs, erro: '' });
    } catch {
      setLido({ chave, extrato: [], movs: [], erro: 'Não foi possível ler o período.' });
    }
  };
  if (longo) return <p className="muted">A Conciliação Resumida mostra até 2 meses: diminua o período.</p>;
  if (lido?.chave !== chave) return <div className="botoes"><button type="button" className="btn primario" onClick={() => void ler()}>Ver de {data(de)} a {data(ate)}</button></div>;
  const dias: string[] = [];
  for (let d = de; d <= ate && dias.length < 400; d = maisDias(d, 1)) dias.push(d);
  const vista = dias.slice(inicio, inicio + DIAS_RESUMO);
  const comMovimento = contas.filter((c) => lido.extrato.some((x) => x.conta === c.codigo) || lido.movs.some((m) => m.conta === c.codigo));
  return (
    <>
      {lido.erro && <div className="mensagem erro">{lido.erro}</div>}
      <table className="conc-resumo">
        <thead>
          <tr>
            <th className="conc-resumo-seta"><button type="button" aria-label="Dias anteriores" disabled={inicio === 0} onClick={() => setInicio(Math.max(0, inicio - DIAS_RESUMO))}><ChevronLeftIcon /></button></th>
            {vista.map((dia) => <th key={dia}>{data(dia).slice(0, 5)}</th>)}
            <th className="conc-resumo-seta"><button type="button" aria-label="Próximos dias" disabled={inicio + DIAS_RESUMO >= dias.length} onClick={() => setInicio(inicio + DIAS_RESUMO)}><ChevronRightIcon /></button></th>
          </tr>
        </thead>
        <tbody>
          {comMovimento.map((c) => (
            <tr key={c.codigo}>
              <td className="conc-resumo-conta"><AccountBalanceOutlinedIcon /> {c.descricao}</td>
              {vista.map((dia) => {
                const s = situacaoDoDia(c.codigo, dia, lido.extrato, lido.movs);
                return <td key={dia} className="centro">{s === 'ok' && <CheckIcon className="texto-ok" />}{s === 'pendente' && <CloseIcon className="negativo" />}</td>;
              })}
              <td />
            </tr>
          ))}
          {!comMovimento.length && <tr><td colSpan={vista.length + 2} className="vazio">Nenhuma conta com extrato ou lançamento no período.</td></tr>}
        </tbody>
      </table>
    </>
  );
}

/** "Configurações para Lançamentos Automáticos": as regras do catálogo real; Adicionar e cada linha abrem a ficha (/erp/cad/…). */
function Configuracoes() {
  const regras = useItensCatalogo('regras-conciliacao');
  const ignorar = useItensCatalogo('regras-conciliacao-ignorar');
  const contas = useItensCatalogo('contas-bancarias').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const ficha = (cadastro: string, id: string) => `/erp/cad/${cadastro}/${id}`;
  const nome = (itens: Item[], c: string) => itens.find((i) => i.codigo === c)?.descricao ?? c;
  const entre = (de: string, ate: string, f: (x: string) => string) => (de && de === ate ? f(de) : [de && `de ${f(de)}`, ate && `até ${f(ate)}`].filter(Boolean).join(' '));
  const filtro = (cadastro: string, r: Item) => <>
    <td><Link to={ficha(cadastro, r.codigo)}>{r.codigo}</Link></td><td>{r.conta ? nome(contas, r.conta) : 'Todas'}</td><td><Link to={ficha(cadastro, r.codigo)}>{r.texto || '—'}</Link></td>
    <td>{r.documento}</td><td>{entre(r.dataDe, r.dataAte, data)}</td><td>{entre(r.valorDe, r.valorAte, (x) => moeda(Number(x)))}</td>
  </>;
  const quadro = (cadastro: string, lido: typeof regras, colunas: string[], resto: (r: Item) => ReactNode) => (
    <table className="grade compacta">
      <thead><tr>{['Código', 'Conta', 'Histórico Extrato', 'Documento', 'Data', 'Valor', ...colunas].map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>
        {lido.itens.map((r) => <tr key={r.codigo} className={r.ativo === '1' ? '' : 'muted'}>{filtro(cadastro, r)}{resto(r)}</tr>)}
        {!lido.itens.length && <tr><td colSpan={6 + colunas.length} className="vazio">{lido.carregando ? 'Carregando…' : lido.erro || 'Nenhuma regra.'}</td></tr>}
      </tbody>
    </table>
  );
  return (
    <div className="conc-config">
      <div className="secao-titulo">Lançamentos Automáticos</div>
      <p className="muted small">A linha do extrato que casa com a regra ganha, na grade, a proposta de lançamento com o plano de contas, o centro de custo e o histórico dela. Nada é lançado sem clicar em Lançar.</p>
      <div className="conc-config-botao"><Link data-grava className="btn" to={ficha('regras-conciliacao', 'novo')}><AddCircleOutlineIcon /> Adicionar</Link></div>
      {quadro('regras-conciliacao', regras, ['Plano de Contas', 'Centro de Custo', 'Histórico', 'Situação'], (r) => <>
        <td>{nome(planos, r.plano)}</td><td>{r.centro && nome(centros, r.centro)}</td><td>{r.historico || 'o do extrato'}</td><td>{r.ativo === '1' ? 'Ativa' : 'Inativa'}</td>
      </>)}
      <div className="secao-titulo">Ignorar Lançamentos Automáticos</div>
      <div className="conc-config-botao"><Link data-grava className="btn" to={ficha('regras-conciliacao-ignorar', 'novo')}><AddCircleOutlineIcon /> Adicionar</Link></div>
      {quadro('regras-conciliacao-ignorar', ignorar, ['Situação'], (r) => <td>{r.ativo === '1' ? 'Ativa' : 'Inativa'}</td>)}
    </div>
  );
}

function LancarDoExtrato({ linha, fechar, lancar, ocupado }: {
  linha: LinhaExtratoErp; fechar: () => void; ocupado: boolean; lancar: (l: { plano: string; centro: string; subcentro: string; historico: string }) => void;
}) {
  const [f, setF] = useState({ plano: '', centro: '', subcentro: '', historico: linha.historico });
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const subcentros = useItensCatalogo('subcentros-custo').itens;
  const analiticas = useMemo(() => planos.filter((p) => p.analitica === '1'), [planos]);
  const doCentro = (centros.find((c) => c.codigo === f.centro)?.subcentros ?? '').split(',').filter(Boolean);
  return (
    <div className="modal-fundo" onClick={fechar}>
      <div className="modal" role="dialog" aria-label="Lançar a partir do extrato" onClick={(e) => e.stopPropagation()}>
        <h3>Lançar a partir do extrato</h3>
        <p>{data(linha.data)} · {linha.historico} · <b>{moeda(linha.valor)}</b> ({linha.valor > 0 ? 'entrada' : 'saída'})</p>
        <div className="form-linha"><div className="form-rotulo">Plano de contas:</div><div className="form-controle">
          <select className="campo cheio" aria-label="Plano de contas" value={f.plano} onChange={(e) => setF((x) => ({ ...x, plano: e.target.value }))} autoFocus>
            <option value="" />{analiticas.map((p) => <option key={p.codigo} value={p.codigo}>{p.conta} {p.descricao}</option>)}
          </select>
        </div></div>
        <div className="form-linha"><div className="form-rotulo">Centro de custo:</div><div className="form-controle">
          <select className="campo cheio" aria-label="Centro de custo" value={f.centro} onChange={(e) => setF((x) => ({ ...x, centro: e.target.value, subcentro: '' }))}>
            <option value="" />{centros.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
          </select>
        </div></div>
        <div className="form-linha"><div className="form-rotulo">Subcentro (obra):</div><div className="form-controle">
          <select className="campo cheio" aria-label="Subcentro" value={f.subcentro} disabled={!doCentro.length} onChange={(e) => setF((x) => ({ ...x, subcentro: e.target.value }))}>
            <option value="" />{subcentros.filter((s) => doCentro.includes(s.codigo)).map((s) => <option key={s.codigo} value={s.codigo}>{opcao(s)}</option>)}
          </select>
        </div></div>
        <div className="form-linha"><div className="form-rotulo">Histórico:</div><div className="form-controle">
          <input className="campo cheio" aria-label="Histórico" maxLength={200} value={f.historico} onChange={(e) => setF((x) => ({ ...x, historico: e.target.value }))} />
        </div></div>
        <div className="botoes">
          <button data-grava className="btn primario" type="button" disabled={!f.plano || !f.historico.trim() || ocupado} onClick={() => lancar(f)}>Lançar e conciliar</button>
          <button className="btn" type="button" onClick={fechar}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
