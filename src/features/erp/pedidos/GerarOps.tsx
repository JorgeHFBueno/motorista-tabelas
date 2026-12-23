import { useEffect, useState } from 'react';
import { mensagemDoErro } from '../cadastros/catalogosErp';
import { num } from '../estoques/estoquesExemplo';
import { usePesquisa } from '../leituraErp';
import { gravarOp } from '../producao/producaoGravacao';
import type { ProducaoErp } from '../producao/producaoRegras';
import { useIndiceFormulacoes } from '../produtos/produtosErp';
import type { PedidoErp } from './pedidosErp';
import { doCampo, paraCampo, semOpPorItem } from './pedidosForm';
import { lerPorCodigos } from './pedidosLeitura';

// Gerar OPs do pedido, como o do ERP do Samuel: uma ordem de produção por item escolhido, com o que ainda não tem OP. A Function
// erpProducaoGravar monta os componentes pela formulação do item (ou pela padrão). Cada OP é uma gravação: se uma falhar, as de antes ficam.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-producao.md.

const lerOps = (codigos: string) => lerPorCodigos<ProducaoErp>('erp-producoes', codigos ? codigos.split(',') : []);

export default function GerarOps({ pedido: p, ops, descricao, aoFechar, aoGerar }: {
  pedido: PedidoErp; ops: string[]; descricao: (produto: string) => string; aoFechar: () => void; aoGerar: (mensagem: string) => void;
}) {
  const { resultado, erro: erroLeitura, pesquisar } = usePesquisa(lerOps);
  const { formulacoes } = useIndiceFormulacoes();
  const [escolha, setEscolha] = useState<Record<number, { sim: boolean; quantidade: string }>>({});
  const [previsao, setPrevisao] = useState('');
  const [erro, setErro] = useState('');
  const [andamento, setAndamento] = useState('');
  const chave = ops.join(',');
  useEffect(() => { pesquisar(chave); }, [chave, pesquisar]);
  const comFormula = new Set(formulacoes.map((f) => f.produto));
  const falta = resultado ? semOpPorItem(p.codigo, p.itens ?? [], resultado) : null;
  const linhas = (p.itens ?? []).map((i) => {
    const resta = falta?.get(i.item) ?? 0;
    return { i, resta, ...(escolha[i.item] ?? { sim: resta > 0 && comFormula.has(i.produto), quantidade: paraCampo(resta) }) };
  });
  const escolhidas = linhas.filter((l) => l.sim);
  const mudar = (item: number, x: { sim: boolean; quantidade: string }) => setEscolha((e) => ({ ...e, [item]: x }));

  const gerar = async () => {
    const ruim = escolhidas.find((l) => !(doCampo(l.quantidade) > 0));
    if (ruim) { setErro(`Item ${ruim.i.item}: informe a quantidade.`); return; }
    setErro('');
    const criadas: string[] = [];
    try {
      for (const [k, { i, quantidade }] of escolhidas.entries()) {
        setAndamento(`Gerando ${k + 1} de ${escolhidas.length}…`);
        const { codigo } = await gravarOp({
          empresa: p.empresa ?? '', cliente: p.cliente ?? '', produto: i.produto, formulacao: i.formulacao ?? '', quantidade: doCampo(quantidade), previsao: previsao || i.dataEntrega || p.dataEntrega || '',
          observacao: `Pedido ${p.numero || p.codigo}, item ${i.item}`, pedidos: [{ pedido: p.codigo, item: i.item }],
        });
        criadas.push(codigo);
      }
      aoGerar(`${criadas.length === 1 ? 'OP gerada' : `${criadas.length} OPs geradas`}: ${criadas.join(', ')}.`);
    } catch (e) {
      setErro(`${criadas.length ? `Geradas antes do erro: ${criadas.join(', ')}. ` : ''}Item ${escolhidas[criadas.length].i.item}: ${mensagemDoErro(e)}`);
      setEscolha({});
    } finally { setAndamento(''); }
  };

  return (
    <div className="nao-imprimir">
      <div className="secao-titulo">Gerar OPs</div>
      {erroLeitura && <div className="mensagem erro">{erroLeitura}</div>}
      {!erroLeitura && !resultado && <div className="mensagem">Carregando…</div>}
      {resultado && (
        <table className="grade compacta">
          <thead><tr><th /><th className="num">Item</th><th className="num">Código</th><th>Produto</th><th className="num">Pedido</th><th className="num">Sem OP</th><th className="num">Quantidade da OP</th></tr></thead>
          <tbody>
            {linhas.map(({ i, resta, sim, quantidade }) => (
              <tr key={i.item}>
                <td><input type="checkbox" aria-label={`Gerar OP do item ${i.item}`} checked={sim} disabled={Boolean(andamento)} onChange={(e) => mudar(i.item, { sim: e.target.checked, quantidade })} /></td>
                <td className="num">{i.item}</td><td className="num">{i.produto}</td>
                <td>{descricao(i.produto)}{!comFormula.has(i.produto) && <span className="muted small"> sem formulação: a OP sai sem componentes</span>}</td>
                <td className="num">{num(i.quantidade)}</td><td className="num">{num(resta)}</td>
                <td className="num"><input className="campo mini num" inputMode="decimal" aria-label={`Quantidade da OP do item ${i.item}`} value={quantidade} disabled={Boolean(andamento)}
                  onChange={(e) => mudar(i.item, { sim, quantidade: e.target.value })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {erro && <div className="mensagem erro">{erro}</div>}
      <div className="botoes">
        <label className="opcao">Data Previsão: <input type="date" className="campo curto" aria-label="Data Previsão das OPs" title="Vazia: a data de entrega do item ou do pedido" value={previsao} onChange={(e) => setPrevisao(e.target.value)} /></label>
        <button data-grava type="button" className="btn primario" disabled={!escolhidas.length || !resultado || Boolean(andamento)} onClick={() => void gerar()}>{andamento || `Gerar ${escolhidas.length} OP${escolhidas.length === 1 ? '' : 's'}`}</button>
        <button type="button" className="btn" disabled={Boolean(andamento)} onClick={aoFechar}>Fechar</button>
      </div>
    </div>
  );
}
