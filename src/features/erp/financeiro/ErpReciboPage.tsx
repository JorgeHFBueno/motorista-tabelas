import { Link, useNavigate, useParams } from 'react-router-dom';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import { formatarDocumento } from '../../portal-cliente/portalDominio';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { data, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { numeroDoRecibo, pessoasDoRecibo } from './baixasRegras';
import { useRecibo } from './titulosErp';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/recibos/:numero (o código do recibo): o Recibo para imprimir com dados reais (erp-recibos, 2026-12-15), como o do ERP do Samuel: empresa, número e
// valor; "Recebemos de"/"Pagamos a" com o CPF/CNPJ do cadastro (do índice de pessoas, sem ler a ficha); os títulos da baixa (ou o
// adiantamento), a conta, a data e a assinatura. O cancelado mostra o selo e o motivo. The Manuscript, 01_FIRESTORE/COLECOES/erp-financeiro.md.

const juntar = (nomes: string[]) => (nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : nomes[0] ?? '');

export default function ErpReciboPage() {
  const { numero: codigo } = useParams(); // a rota se chama :numero (uso do sistema e títulos de página); leva o código do recibo
  const navigate = useNavigate();
  const { recibo: r, carregando, erro } = useRecibo(codigo ?? null);
  const empresas = useItensCatalogo('empresas').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const indice = useIndicePessoas().entradas;
  useTituloPagina(r ? `Recibo ${numeroDoRecibo(r)}` : 'Recibo');
  const voltar = <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/recibos')}>Consulta de Recibos</button></div>;
  if (carregando) return <div className="erp-elevor"><p className="muted">Carregando o recibo…</p></div>;
  if (!r) return <div className="erp-elevor"><div className="mensagem erro">{erro || `Recibo ${codigo} não encontrado.`}</div>{voltar}</div>;

  const pessoas = pessoasDoRecibo(r, (c) => indice.find((p) => p.codigo === c)?.nome ?? '');
  const documento = pessoas.length === 1 ? indice.find((p) => p.codigo === pessoas[0].codigo)?.documento : '';
  const empresa = empresas.find((x) => x.codigo === r.empresa)?.descricao ?? r.empresa;
  const nomes = juntar(pessoas.map((p) => p.nome || `cadastro ${p.codigo}`));
  return (
    <div className="erp-elevor">
      <div className="erp-aviso nao-imprimir">{AVISO_TITULOS_REAL}</div>
      <div className="recibo">
        {r.situacao === 'C' && <div className="recibo-cancelado">RECIBO CANCELADO{r.motivoCancelamento ? `: ${r.motivoCancelamento}` : ''}</div>}
        <div className="recibo-cabeca">
          <div><b>{empresa}</b></div>
          <div className="recibo-numero">RECIBO Nº {numeroDoRecibo(r)}<br /><span className="destaque">R$ {moeda(r.total)}</span></div>
        </div>
        <p>
          {r.tipo === 'R' ? 'Recebemos de ' : 'Pagamos a '}<b>{nomes}</b>{documento ? ` (${formatarDocumento(documento)})` : ''} a importância de <b>R$ {moeda(r.total)}</b>
          {r.baixas.length ? ', referente aos títulos abaixo.' : r.adiantamento ? `, referente ao adiantamento nº ${r.adiantamento}.` : '.'}
        </p>
        {r.baixas.length > 0 && (
          <table className="grade compacta">
            <thead>
              <tr>
                <th>Título</th>{pessoas.length > 1 && <th>{r.tipo === 'R' ? 'Cliente' : 'Fornecedor'}</th>}<th>Vencimento</th><th className="num">Principal</th>
                <th className="num">Juros</th><th className="num">Multa</th><th className="num">Desconto</th><th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {r.baixas.map((b) => (
                <tr key={b.titulo}>
                  <td><Link className="linha-link" to={`/erp/titulos/${b.titulo}`}>{b.numero}/{b.sequencia}{b.parcelas > 1 ? ` de ${b.parcelas}` : ''}</Link></td>
                  {pessoas.length > 1 && <td>{b.nomePessoa}</td>}
                  <td>{data(b.vencimento)}</td><td className="num">{moeda(b.valor)}</td><td className="num">{moeda(b.juros)}</td><td className="num">{moeda(b.multa)}</td>
                  <td className="num">{moeda(b.desconto)}</td><td className="num">{moeda(b.liquido)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(r.conta || r.historico) && <p>{[r.conta && (opcao(contas.find((x) => x.codigo === r.conta)) || r.conta), r.historico].filter(Boolean).join(' · ')}</p>}
        <p className="recibo-data">{data(r.data)}</p>
        <div className="recibo-assinatura">____________________________________<br />{r.tipo === 'R' ? empresa : nomes}</div>
        <div className="botoes nao-imprimir">
          <button className="btn primario" type="button" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/recibos')}>Consulta de Recibos</button>
        </div>
      </div>
    </div>
  );
}
