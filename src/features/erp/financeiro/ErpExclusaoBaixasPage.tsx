import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { Opcoes } from '../estoques/campos';
import { data, EMPRESAS, moeda } from '../estoques/estoquesExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';
import { AVISO_TITULOS, nomeEmpresa } from './titulosExemplo';
import { BAIXAS_EXCLUSAO, CONTAS_BAIXA, FILTRO_BAIXAS, filtrarBaixas, type BaixaDaExclusao, type FiltroBaixas } from './recibosExemplo';

// /erp/exclusao-baixas: Exclusão de Baixas (FN_LancamentosBaixas do Elevor), como a do ERP do Samuel (web/src/erp/financeiro/
// ExclusaoBaixas.tsx): Tipo, Empresa, Cliente/Fornecedor (código + nome), Número/Seq, Data pgto, Pagamento (nº do recibo) e
// Banco Baixa; Pesquisar traz as baixas e cada uma tem Excluir. A baixa escolhida (a única achada ou a clicada) mostra os dados
// dela, só leitura, como no Elevor. No ERP, excluir apaga o pagamento (recibo) inteiro, devolve o saldo aos títulos e tira o
// lançamento do banco; pagamento conciliado não sai. Demonstração: Excluir só avisa. Fora, como no ERP do Samuel: "Solicitar
// Liberação"/"Liberar" com login e senha do Elevor. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const TIPOS = [{ valor: 'P' as const, rotulo: 'Pagar' }, { valor: 'R' as const, rotulo: 'Receber' }];
const PESSOAS = [...new Set(BAIXAS_EXCLUSAO.map((b) => b.pessoa))].sort();
const linha = (rotulo: string, campo: ReactNode, classe = '') => <div className={`eb-linha ${classe}`}><span className="eb-rotulo">{rotulo}</span>{campo}</div>;

/** Dados da baixa escolhida, na disposição do Elevor (rótulo à esquerda, dois pares por linha), só leitura. */
function DadosBaixa({ b }: { b: BaixaDaExclusao | null }) {
  const v = (x: number | undefined) => (b ? moeda(x ?? 0) : '');
  const sem = b ? '0,00' : '';
  const dica = 'A baixa do ERP não tem este valor separado';
  const caixa = (valor: string, title?: string) => <input className="campo eb-valor num" readOnly disabled value={valor} title={title} />;
  return (
    <div className="eb-dados">
      {linha('Valor Documento:', caixa(v(b?.valorDocumento)))}
      {linha('Data Emissão:', <><input className="campo eb-dt" readOnly disabled value={b ? data(b.emissao) : ''} /><span className="eb-rotulo">Data Vencimento:</span>
        <input className="campo eb-dt" readOnly disabled value={b ? data(b.vencimento) : ''} /></>, 'eb-par')}
      {linha('Forma Pagamento:', (
        <span className="opcoes">
          <label className="opcao"><input type="radio" disabled readOnly checked={b?.forma === 'P'} /> Parcial</label>
          <label className="opcao"><input type="radio" disabled readOnly checked={b?.forma === 'T'} /> Total</label>
        </span>
      ))}
      {linha('Data:', <><input className="campo eb-dt" readOnly disabled value={b ? data(b.data) : ''} /><span className="eb-rotulo">Valor:</span>{caixa(v(b?.valor))}</>, 'eb-par')}
      {linha('Multa (+):', <>{caixa(v(b?.multa))}<span className="eb-rotulo">Juros (+):</span>{caixa(v(b?.juros))}</>, 'eb-par')}
      {linha('Juros Empr. (+):', <>{caixa(sem, dica)}<span className="eb-rotulo">Descontos (-):</span>{caixa(v(b?.desconto))}</>, 'eb-par')}
      {linha('Correção (+):', <>{caixa(sem, dica)}<span className="eb-rotulo">Variação (-):</span>{caixa(sem, dica)}</>, 'eb-par')}
      {linha('Tarifas:', caixa(sem, dica))}
      {linha('Histórico:', <input className="campo eb-historico" readOnly disabled value={b?.historico ?? ''} />)}
      <label className="opcao eb-recibo" title={b ? `No ERP toda baixa gera recibo (pagamento nº ${b.recibo})` : 'No ERP toda baixa gera recibo'}>
        <input type="checkbox" disabled readOnly checked={!!b} /> Emitir Recibo
      </label>
    </div>
  );
}

export default function ErpExclusaoBaixasPage() {
  useTituloPagina('Exclusão de Baixas');
  const [f, setF] = useState<FiltroBaixas>(FILTRO_BAIXAS);
  const [codigo, setCodigo] = useState('');
  const [lista, setLista] = useState<BaixaDaExclusao[] | null>(null);
  const [escolhida, setEscolhida] = useState<BaixaDaExclusao | null>(null);
  const [erro, setErro] = useState('');
  const [mensagem, setMensagem] = useState('');
  const mudar = (k: keyof FiltroBaixas) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const escolherPessoa = (nome: string) => {
    setF((x) => ({ ...x, pessoa: nome }));
    setCodigo(String(PESSOAS_EXEMPLO.find((p) => p.nome === nome)?.codigo ?? ''));
  };
  // Código do cliente/fornecedor digitado na caixinha: acha a pessoa com esse código.
  const porCodigo = () => {
    const cod = codigo.trim();
    if (!cod) { setF((x) => ({ ...x, pessoa: '' })); return; }
    const achada = PESSOAS_EXEMPLO.find((p) => String(p.codigo) === cod);
    if (achada) { setErro(''); setF((x) => ({ ...x, pessoa: achada.nome })); } else { setF((x) => ({ ...x, pessoa: '' })); setErro(`Nenhum cliente/fornecedor com o código ${cod}.`); }
  };
  const pesquisar = () => {
    const r = filtrarBaixas(f);
    setLista(r); setErro(''); setMensagem('');
    setEscolhida((x) => r.find((b) => b.id === x?.id) ?? (r.length === 1 ? r[0] : null));
  };
  const excluir = (b: BaixaDaExclusao) => setMensagem(`Demonstração: nada foi excluído. No ERP, excluir a baixa do título ${b.numero}/${b.sequencia} (${b.pessoa}) apaga o pagamento nº ${b.recibo} de ${data(b.data)} (${moeda(b.liquido)})`
    + `${b.outras ? `, junto com as baixas de mais ${b.outras} título(s) do mesmo pagamento` : ''}: o título volta a ficar em aberto e o lançamento sai de ${b.conta}. Isso não pode ser desfeito.`);

  return (
    <div className="erp-elevor exclusao-baixas">
      <div className="erp-aviso">{AVISO_TITULOS}</div>
      <div className="eb-titulo">Exclusão de baixas.</div>
      <form className="eb-filtros" onSubmit={(e) => { e.preventDefault(); pesquisar(); }}>
        {linha('Tipo:', <Opcoes nome="tipo-baixa" valor={f.tipo} opcoes={TIPOS} onChange={(v) => setF((x) => ({ ...x, tipo: v }))} />)}
        {linha('Empresa:', (
          <select className="campo eb-empresa" aria-label="Empresa" value={f.empresa} onChange={mudar('empresa')}>
            <option value="" />{EMPRESAS.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}
          </select>
        ))}
        {linha('Cliente/Fornecedor:', (
          <>
            <input className="campo eb-codigo" aria-label="Código do cliente/fornecedor" inputMode="numeric" title="Código" value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ''))} onBlur={porCodigo}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); porCodigo(); } }} />
            <select className="campo eb-pessoa" aria-label="Cliente/Fornecedor" value={f.pessoa} onChange={(e) => escolherPessoa(e.target.value)}>
              <option value="" />{PESSOAS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </>
        ))}
        {linha('Número/Seq:', (
          <>
            <input className="campo eb-numero" aria-label="Número" maxLength={16} value={f.numero} onChange={mudar('numero')} />
            <input className="campo eb-seq" aria-label="Sequência" inputMode="numeric" title="Sequência (parcela)" value={f.sequencia} onChange={mudar('sequencia')} />
          </>
        ))}
        {linha('Data pgto:', <input type="date" className="campo eb-data" aria-label="Data pgto" value={f.data} onChange={mudar('data')} />)}
        {linha('Pagamento:', <input className="campo eb-pgto" aria-label="Pagamento" inputMode="numeric" title="Número do pagamento (recibo)" value={f.pagamento} onChange={mudar('pagamento')} />)}
        {linha('Banco Baixa:', (
          <select className="campo eb-banco" aria-label="Banco Baixa" value={f.conta} onChange={mudar('conta')}>
            <option value="" />{CONTAS_BAIXA.map((c) => <option key={c}>{c}</option>)}
          </select>
        ))}
        <div className="eb-botoes"><button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button></div>
      </form>
      <hr className="eb-divisa" />
      <DadosBaixa b={escolhida} />
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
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
                <tr key={b.id} className={`eb-escolher${escolhida?.id === b.id ? ' escolhida' : ''}`} onClick={() => setEscolhida(b)} title="Ver os dados desta baixa">
                  <td><span className={`selo-tipo ${b.tipo === 'R' ? 'receber' : 'pagar'}`} title={b.tipo === 'R' ? 'Receber' : 'Pagar'}>{b.tipo}</span></td>
                  <td className="num"><Link className="linha-link" to={`/erp/recibos/${b.recibo}`} title="Ver o recibo" onClick={(e) => e.stopPropagation()}>{b.recibo}</Link></td>
                  <td>{data(b.data)}</td>
                  <td><Link className="linha-link" to={`/erp/titulos/${b.tituloId}`} title="Abrir o título" onClick={(e) => e.stopPropagation()}>{b.numero}/{b.sequencia}{b.parcelas > 1 ? ` de ${b.parcelas}` : ''}</Link></td>
                  <td>{data(b.vencimento)}</td><td className="num">{b.pessoaCodigo ?? ''}</td><td>{b.pessoa}</td><td>{nomeEmpresa(b.empresa)}</td><td>{b.conta}</td>
                  <td className="num">{moeda(b.valor)}</td><td className="num">{moeda(b.juros)}</td><td className="num">{moeda(b.multa)}</td>
                  <td className="num">{moeda(b.desconto)}</td><td className="num">{moeda(b.liquido)}</td>
                  <td>{b.conciliado
                    ? <span className="etiqueta ok" title="Conciliado: para excluir, desfaça a conciliação">conciliado</span>
                    : <button type="button" className="link-botao" onClick={(e) => { e.stopPropagation(); excluir(b); }}
                        title={b.outras ? `Exclui o pagamento nº ${b.recibo} inteiro (mais ${b.outras} título(s))` : 'Excluir a baixa'}><DeleteOutlineIcon /> Excluir</button>}</td>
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
