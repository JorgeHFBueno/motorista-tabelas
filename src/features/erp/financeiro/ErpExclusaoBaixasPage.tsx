import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { buscaDaExclusao, FILTRO_EXCLUSAO, linhasDaExclusao, type FiltroExclusao, type LinhaExclusao } from './baixasRegras';
import { buscarRecibos, excluirBaixa } from './titulosErp';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/exclusao-baixas: Exclusão de Baixas (FN_LancamentosBaixas do Elevor) com dados reais (Módulo 2 — Financeiro, parte 2, 2026-12-10),
// como a do ERP do Samuel: Tipo, Empresa, Cliente/Fornecedor (código), Número/Seq, Data pgto, Pagamento (nº do recibo) e Banco Baixa.
// Pesquisar busca os recibos (erp-recibos) pelo pagamento, pela data ou pela pessoa, e mostra uma linha por título baixado; a escolhida
// mostra os dados dela, só leitura. Excluir chama a Function erpBaixaExcluir, que desfaz o recibo inteiro (todas as baixas dele, o
// lançamento no banco e o saldo da conta); pagamento conciliado não sai. ?pagamento=<recibo> já abre pesquisado. Fora, como no ERP do
// Samuel: "Solicitar Liberação"/"Liberar" com login e senha do Elevor. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const TIPOS = [{ valor: 'P' as const, rotulo: 'Pagar' }, { valor: 'R' as const, rotulo: 'Receber' }];
const linha = (rotulo: string, campo: ReactNode, classe = '') => <div className={`eb-linha ${classe}`}><span className="eb-rotulo">{rotulo}</span>{campo}</div>;

/** Dados da baixa escolhida, na disposição do Elevor (rótulo à esquerda, dois pares por linha), só leitura. */
function DadosBaixa({ b }: { b: LinhaExclusao | null }) {
  const v = (x: number | undefined) => (b ? moeda(x ?? 0) : '');
  const caixa = (valor: string) => <input className="campo eb-valor num" readOnly disabled value={valor} />;
  return (
    <div className="eb-dados">
      {linha('Título:', <input className="campo eb-historico" readOnly disabled value={b ? `${b.numero}/${b.sequencia}${b.parcelas > 1 ? ` de ${b.parcelas}` : ''} - ${b.nomePessoa}` : ''} />)}
      {linha('Data Vencimento:', <><input className="campo eb-dt" readOnly disabled value={b ? data(b.vencimento) : ''} /><span className="eb-rotulo">Data:</span>
        <input className="campo eb-dt" readOnly disabled value={b ? data(b.data) : ''} /></>, 'eb-par')}
      {linha('Valor:', <>{caixa(v(b?.valor))}<span className="eb-rotulo">Multa (+):</span>{caixa(v(b?.multa))}</>, 'eb-par')}
      {linha('Juros (+):', <>{caixa(v(b?.juros))}<span className="eb-rotulo">Descontos (-):</span>{caixa(v(b?.desconto))}</>, 'eb-par')}
      {linha('Valor Líq.:', caixa(v(b?.liquido)))}
      {linha('Histórico:', <input className="campo eb-historico" readOnly disabled value={b?.historico ?? ''} />)}
    </div>
  );
}

export default function ErpExclusaoBaixasPage() {
  useTituloPagina('Exclusão de Baixas');
  const [params] = useSearchParams();
  const [f, setF] = useState<FiltroExclusao>(() => ({ ...FILTRO_EXCLUSAO, pagamento: params.get('pagamento') ?? '' }));
  const [lista, setLista] = useState<LinhaExclusao[] | null>(null);
  const [escolhida, setEscolhida] = useState<LinhaExclusao | null>(null);
  const [confirmar, setConfirmar] = useState<LinhaExclusao | null>(null);
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const pessoas = useIndicePessoas().entradas;
  const nomePessoa = pessoas.find((p) => p.codigo === f.pessoa)?.nome ?? '';
  const nomeConta = (c: string) => opcao(contas.find((x) => x.codigo === c)) || c;
  const nomeEmpresa = (c: string) => empresas.find((x) => x.codigo === c)?.descricao ?? c;
  const mudar = (k: keyof FiltroExclusao) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const pesquisar = async (filtro = f, aviso: { texto: string; erro?: boolean } | null = null) => {
    const busca = buscaDaExclusao(filtro);
    if (typeof busca === 'string') return setMensagem({ texto: busca, erro: true });
    setOcupado(true);
    setMensagem(aviso);
    try {
      const r = linhasDaExclusao(await buscarRecibos(busca), filtro);
      setLista(r);
      setEscolhida((x) => r.find((b) => b.recibo === x?.recibo && b.titulo === x?.titulo) ?? (r.length === 1 ? r[0] : null));
    } catch {
      setMensagem({ texto: 'Não foi possível buscar as baixas.', erro: true });
    } finally {
      setOcupado(false);
    }
  };
  // Aberta com ?pagamento=<recibo> (o link do recibo recém-gravado): já pesquisa, no tipo do recibo.
  const inicial = params.get('pagamento');
  useEffect(() => {
    if (!inicial || !/^\d+$/.test(inicial)) return;
    void buscarRecibos({ por: 'recibo', valor: inicial }).then((r) => {
      const filtro = { ...FILTRO_EXCLUSAO, pagamento: inicial, tipo: r[0]?.tipo ?? 'P' };
      setF(filtro);
      const linhas = linhasDaExclusao(r, filtro);
      setLista(linhas);
      setEscolhida(linhas.length === 1 ? linhas[0] : null);
    }).catch(() => setMensagem({ texto: 'Não foi possível buscar as baixas.', erro: true }));
  }, [inicial]);

  const excluir = async (b: LinhaExclusao) => {
    setOcupado(true);
    try {
      await excluirBaixa(b.recibo);
      setConfirmar(null);
      await pesquisar(f, { texto: `Pagamento nº ${b.recibo} excluído: ${b.outras ? `${b.outras + 1} títulos voltaram` : 'o título voltou'} a ficar em aberto e o lançamento saiu de ${nomeConta(b.conta)}.` });
    } catch (e) {
      setConfirmar(null);
      setMensagem({ texto: mensagemDoErro(e), erro: true });
      setOcupado(false);
    }
  };

  return (
    <div className="erp-elevor exclusao-baixas">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <div className="eb-titulo">Exclusão de baixas.</div>
      <form className="eb-filtros" onSubmit={(e) => { e.preventDefault(); void pesquisar(); }}>
        {linha('Tipo:', <Opcoes nome="tipo-baixa" valor={f.tipo} opcoes={TIPOS} onChange={(v) => setF((x) => ({ ...x, tipo: v }))} />)}
        {linha('Empresa:', (
          <select className="campo eb-empresa" aria-label="Empresa" value={f.empresa} onChange={mudar('empresa')}>
            <option value="" />{empresas.map((e) => <option key={e.codigo} value={e.codigo}>{opcao(e)}</option>)}
          </select>
        ))}
        {linha('Cliente/Fornecedor:', (
          <>
            <input className="campo eb-codigo" aria-label="Código do cliente/fornecedor" inputMode="numeric" title="Código" value={f.pessoa}
              onChange={(e) => setF((x) => ({ ...x, pessoa: e.target.value.replace(/\D/g, '') }))} />
            <input className="campo eb-pessoa" aria-label="Cliente/Fornecedor" readOnly tabIndex={-1} value={f.pessoa ? nomePessoa || 'código não encontrado' : ''} />
          </>
        ))}
        {linha('Número/Seq:', (
          <>
            <input className="campo eb-numero" aria-label="Número" maxLength={20} value={f.numero} onChange={mudar('numero')} />
            <input className="campo eb-seq" aria-label="Sequência" inputMode="numeric" title="Sequência (parcela)" value={f.sequencia} onChange={mudar('sequencia')} />
          </>
        ))}
        {linha('Data pgto:', <input type="date" className="campo eb-data" aria-label="Data pgto" value={f.data} onChange={mudar('data')} />)}
        {linha('Pagamento:', <input className="campo eb-pgto" aria-label="Pagamento" inputMode="numeric" title="Número do pagamento (recibo)" value={f.pagamento} onChange={mudar('pagamento')} />)}
        {linha('Banco Baixa:', (
          <select className="campo eb-banco" aria-label="Banco Baixa" value={f.conta} onChange={mudar('conta')}>
            <option value="" />{contas.map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
          </select>
        ))}
        <div className="eb-botoes"><button className="btn primario" type="submit" disabled={ocupado}><SearchIcon /> Pesquisar</button></div>
      </form>
      <p className="muted small">Pesquise pelo pagamento (nº do recibo), pela data ou pelo cliente/fornecedor; os outros campos filtram o resultado.</p>
      <hr className="eb-divisa" />
      <DadosBaixa b={escolhida} />
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      {confirmar && (
        <div className="mensagem erro">
          Excluir o pagamento nº {confirmar.recibo} de {data(confirmar.data)} ({moeda(confirmar.totalRecibo)}){confirmar.outras ? `, junto com as baixas de mais ${confirmar.outras} título(s) do mesmo pagamento` : ''}?
          {' '}O{confirmar.outras ? 's títulos voltam' : ' título volta'} a ficar em aberto e o lançamento sai de {nomeConta(confirmar.conta)}.
          <div className="botoes">
            <button data-grava type="button" className="btn primario" disabled={ocupado} onClick={() => void excluir(confirmar)}>Confirmar exclusão</button>
            <button type="button" className="btn" onClick={() => setConfirmar(null)}>Voltar</button>
          </div>
        </div>
      )}
      {lista && (
        <div className="eb-resultado">
          <table className="grade compacta">
            <thead>
              <tr>
                <th /><th className="num">Pagamento</th><th>Data pgto</th><th>Número/Seq</th><th>Vencimento</th><th className="num">Cod</th>
                <th>{f.tipo === 'R' ? 'Cliente' : 'Fornecedor'}</th><th>Empresa</th><th>Banco Baixa</th><th className="num">Valor</th><th className="num">Juros</th>
                <th className="num">Multa</th><th className="num">Desc</th><th className="num">Líquido</th><th>Excluir</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((b) => (
                <tr key={`${b.recibo}-${b.titulo}`} className={`eb-escolher${escolhida?.recibo === b.recibo && escolhida.titulo === b.titulo ? ' escolhida' : ''}`}
                  onClick={() => setEscolhida(b)} title="Ver os dados desta baixa">
                  <td><span className={`selo-tipo ${b.tipo === 'R' ? 'receber' : 'pagar'}`} title={b.tipo === 'R' ? 'Receber' : 'Pagar'}>{b.tipo}</span></td>
                  <td className="num">{b.recibo}</td>
                  <td>{data(b.data)}</td>
                  <td><Link className="linha-link" to={`/erp/titulos/${b.titulo}`} title="Abrir o título" onClick={(e) => e.stopPropagation()}>{b.numero}/{b.sequencia}{b.parcelas > 1 ? ` de ${b.parcelas}` : ''}</Link></td>
                  <td>{data(b.vencimento)}</td><td className="num">{b.pessoa}</td><td>{b.nomePessoa}</td><td>{nomeEmpresa(b.empresa)}</td><td>{nomeConta(b.conta)}</td>
                  <td className="num">{moeda(b.valor)}</td><td className="num">{moeda(b.juros)}</td><td className="num">{moeda(b.multa)}</td>
                  <td className="num">{moeda(b.desconto)}</td><td className="num">{moeda(b.liquido)}</td>
                  <td>
                    <button data-grava type="button" className="link-botao" disabled={ocupado} onClick={(e) => { e.stopPropagation(); setEscolhida(b); setConfirmar(b); setMensagem(null); }}
                      title={b.outras ? `Exclui o pagamento nº ${b.recibo} inteiro (mais ${b.outras} título(s))` : 'Excluir a baixa'}><DeleteOutlineIcon /> Excluir</button>
                  </td>
                </tr>
              ))}
              {!lista.length && <tr><td colSpan={15} className="vazio">Nenhuma baixa encontrada.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
