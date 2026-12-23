import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { excluirCheque, gravarCheque, mudarStatusCheque, useCheque } from './chequesErp';
import { chequeDaFicha, formDoCheque, formVazio, movimentou, nomeStatus, TROCAS, type ChequeErp, type FormCheque, type StatusCheque } from './chequesRegras';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/cheques/:id: Inclusão de Cheques (FN_Cheques do Elevor) com dados reais (Módulo 2 — Financeiro, parte 5, 2026-12-11): Tipo,
// Empresa, Cliente/Forn., Número, Banco, Titular e CPF/CNPJ, Data Lançamento, Valor, Vencimento e OBS; o cheque novo nasce Aberto.
// No cheque gravado, o status e as movimentações: Compensado (escolhendo a conta) lança o valor no banco e liquida; Devolvido depois de
// compensado lança o estorno; Aberto de novo reapresenta. O cheque que já lançou no banco não muda de dados nem se exclui. Gravar,
// status e Excluir vão às Functions erpChequeGravar, erpChequeStatus e erpChequeExcluir. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const linha = (rotulo: string, campo: ReactNode) => <div className="form-linha"><div className="form-rotulo">{rotulo}</div><div className="form-controle">{campo}</div></div>;

type Aviso = { texto: string; erro?: boolean } | null;

/** A ficha recomeça quando o cheque muda no banco (status, movimentações); o aviso fica na página, que continua a mesma. */
function Ficha({ c, mensagem, setMensagem }: { c: ChequeErp | null; mensagem: Aviso; setMensagem: (a: Aviso) => void }) {
  const navigate = useNavigate();
  const [f, setF] = useState<FormCheque>(() => (c ? formDoCheque(c) : formVazio(hoje())));
  const [ocupado, setOcupado] = useState(false);
  const [troca, setTroca] = useState<{ status: StatusCheque; data: string; conta: string; observacao: string } | null>(null);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const pessoas = useIndicePessoas().entradas;
  const pessoa = pessoas.find((p) => p.codigo === f.pessoa);
  const ro = Boolean(c && movimentou(c));
  useTituloPagina(c ? `Cheque ${c.numero}` : 'Inclusão de Cheques');
  const set = (k: keyof FormCheque) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const nomeConta = (codigo: string) => contas.find((x) => x.codigo === codigo)?.descricao ?? codigo;

  const executar = async (acao: () => Promise<void>) => {
    setOcupado(true);
    setMensagem(null);
    try { await acao(); } catch (e) { setMensagem({ texto: mensagemDoErro(e), erro: true }); } finally { setOcupado(false); }
  };
  const gravar = () => {
    const cheque = chequeDaFicha(f, hoje());
    if (typeof cheque === 'string') return setMensagem({ texto: cheque, erro: true });
    return executar(async () => {
      const r = await gravarCheque(c?.codigo ?? null, cheque);
      if (c) setMensagem({ texto: 'Cheque gravado.' });
      else {
        navigate(`/erp/cheques/${r.codigo}`);
        setMensagem({ texto: `Cheque gravado com o código ${r.codigo}, no status Aberto.` });
      }
    });
  };
  const confirmarTroca = () => troca && executar(async () => {
    const r = await mudarStatusCheque(c!.codigo, troca.status, troca);
    const conta = troca.status === 'compensado' ? troca.conta : c!.conta;
    setTroca(null);
    setMensagem({ texto: `Status: ${nomeStatus(troca.status)}.${r.movimento ? ` Lançamento ${r.movimento} em ${nomeConta(conta)}.` : ''}` });
  });
  const excluir = () => executar(async () => {
    await excluirCheque(c!.codigo);
    navigate('/erp/cheques');
  });

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="ficha-elevor largo">
        {linha('Tipo:', <Opcoes nome="tipo-cheque" valor={f.tipo} onChange={(v) => !ro && setF((x) => ({ ...x, tipo: v }))}
          opcoes={[{ valor: 'E' as const, rotulo: 'Emitido' }, { valor: 'R' as const, rotulo: 'Recebido' }]} />)}
        {linha('Empresa:', (
          <select className="campo medio" aria-label="Empresa" value={f.empresa} disabled={ro} onChange={set('empresa')}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        ))}
        {linha('Cliente/Forn.:', <>
          <input className="campo cheio" aria-label="Cliente/Fornecedor" list="cheque-pessoas" disabled={ro} placeholder="código ou nome"
            value={pessoa ? `${pessoa.codigo} - ${pessoa.nome}` : f.pessoa ? (c?.pessoa === f.pessoa ? `${c.pessoa} - ${c.nomePessoa}` : f.pessoa) : ''}
            onChange={(e) => setF((x) => ({ ...x, pessoa: e.target.value.split(' - ')[0].trim() }))} />
          <datalist id="cheque-pessoas">{pessoas.filter((p) => p.ativo).map((p) => <option key={p.codigo} value={`${p.codigo} - ${p.nome}`} />)}</datalist>
        </>)}
        {linha('Número:', <input className="campo curto" aria-label="Número" maxLength={20} disabled={ro} value={f.numero} onChange={set('numero')} />)}
        {linha('Banco:', <input className="campo medio" aria-label="Banco" maxLength={60} disabled={ro} placeholder="banco e agência do cheque" value={f.banco} onChange={set('banco')} />)}
        {linha('Titular:', <input className="campo medio" aria-label="Titular" maxLength={80} disabled={ro} value={f.titular} onChange={set('titular')} />)}
        {linha('CPF/CNPJ:', <input className="campo curto" aria-label="CPF/CNPJ do titular" maxLength={18} disabled={ro} value={f.documentoTitular} onChange={set('documentoTitular')} />)}
        {linha('Data Lançamento:', <input type="date" className="campo curto" aria-label="Data Lançamento" max={hoje()} disabled={ro} value={f.data} onChange={set('data')} />)}
        {linha('Valor:', <input className="campo curto num" aria-label="Valor" disabled={ro} value={f.valor} onChange={set('valor')} />)}
        {linha('Vencimento:', <input type="date" className="campo curto" aria-label="Vencimento" disabled={ro} value={f.vencimento} onChange={set('vencimento')} />)}
        {linha('OBS:', <textarea className="campo cheio" aria-label="OBS" maxLength={500} rows={3} disabled={ro} value={f.observacao} onChange={set('observacao')} />)}
        {c && linha('Status:', <>
          <b>{nomeStatus(c.status)}</b>{c.liquidado && <span className="muted"> · liquidado em {data(c.dataLiquidacao)}{c.conta ? ` (${nomeConta(c.conta)})` : ''}</span>}
          {TROCAS[c.status].map((s) => (
            <button data-grava key={s} type="button" className="btn" disabled={ocupado} onClick={() => setTroca({ status: s, data: hoje(), conta: '', observacao: '' })}>
              {s === 'aberto' ? 'Reapresentar (Aberto)' : s === 'compensado' ? 'Compensar' : 'Devolver'}
            </button>
          ))}
        </>)}
        {troca && (
          <div className="mensagem">
            <b>{nomeStatus(troca.status)}</b>
            {troca.status === 'compensado' && ` — lança ${moeda(c!.valor)} ${c!.tipo === 'R' ? 'de entrada' : 'de saída'} na conta escolhida.`}
            {troca.status === 'devolvido' && c!.status === 'compensado' && ` — lança o estorno de ${moeda(c!.valor)} em ${nomeConta(c!.conta)}.`}
            {linha('Data:', <input type="date" className="campo curto" aria-label="Data do status" max={hoje()} value={troca.data} onChange={(e) => setTroca((x) => x && ({ ...x, data: e.target.value }))} />)}
            {troca.status === 'compensado' && linha('Conta:', (
              <select className="campo medio" aria-label="Conta da compensação" value={troca.conta} onChange={(e) => setTroca((x) => x && ({ ...x, conta: e.target.value }))}>
                <option value="">Escolha a conta</option>
                {contas.filter((x) => x.ativo === '1').map((x) => <option key={x.codigo} value={x.codigo}>{opcao(x)}</option>)}
              </select>
            ))}
            {linha('Observação:', <input className="campo cheio" aria-label="Observação do status" maxLength={200} value={troca.observacao} onChange={(e) => setTroca((x) => x && ({ ...x, observacao: e.target.value }))} />)}
            <div className="botoes">
              <button data-grava type="button" className="btn primario" disabled={ocupado || (troca.status === 'compensado' && !troca.conta)} onClick={() => void confirmarTroca()}>Confirmar</button>
              <button type="button" className="btn" onClick={() => setTroca(null)}>Voltar</button>
            </div>
          </div>
        )}
        {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
        <div className="botoes">
          <button data-grava type="button" className="btn primario" disabled={ro || ocupado} title={ro ? 'O cheque já lançou no banco: os dados não mudam.' : undefined} onClick={() => void gravar()}>{ocupado ? 'Gravando…' : 'Gravar'}</button>
          <button data-grava type="button" className="btn" onClick={() => { setMensagem(null); navigate('/erp/cheques/novo'); }}>Novo</button>
          <button data-grava type="button" className="btn" disabled={!c || ro || ocupado} title={ro ? 'O cheque já lançou no banco: devolva-o.' : undefined} onClick={() => void excluir()}>Excluir</button>
          <button type="button" className="btn" onClick={() => navigate('/erp/cheques')}>Consultar</button>
        </div>
      </div>
      {c && c.movimentacoes.length > 0 && (
        <div className="ficha-elevor-corpo">
          <div className="secao-titulo">Movimentações</div>
          <table className="grade compacta">
            <thead><tr><th>Data</th><th>Status</th><th>Conta</th><th className="num">Lançamento</th><th>Observação</th></tr></thead>
            <tbody>
              {c.movimentacoes.map((m, i) => (
                <tr key={i}>
                  <td>{data(m.data)}</td><td>{nomeStatus(m.status)}</td><td>{m.conta ? nomeConta(m.conta) : ''}</td>
                  <td className="num">{m.movimento ? <Link className="linha-link" to={`/erp/bancos?aba=extrato`} title="Ver em Bancos/Caixa">{m.movimento}</Link> : ''}</td>
                  <td>{m.observacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function ErpChequePage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const { cheque, carregando, erro } = useCheque(novo ? null : id);
  const [mensagem, setMensagem] = useState<Aviso>(null);
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !cheque) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Cheque não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/cheques')}>Consulta de Cheques</button></div>
      </div>
    );
  }
  // key: trocar de cheque (ou Novo) recomeça a ficha; o status trocado também (os campos voltam a ser os gravados).
  return <Ficha key={`${id}-${cheque?.status ?? ''}-${cheque?.movimentacoes.length ?? 0}`} c={cheque} mensagem={mensagem} setMensagem={setMensagem} />;
}
