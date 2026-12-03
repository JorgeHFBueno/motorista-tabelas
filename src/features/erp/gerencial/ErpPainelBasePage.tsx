import { Link } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { num, PRODUTOS_EXEMPLO, TIPOS_PRODUTO, GRUPOS } from '../estoques/estoquesExemplo';
import { CENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { NATUREZAS } from '../notas/notasExemplo';
import { OBRAS_EXEMPLO } from '../obras/obrasExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';

// /erp/painel-base: Painel da Base, como o do ERP do Samuel (web/src/erp/Resumo.tsx): quantos registros a base do ERP tem (produtos,
// formulações e itens, obras, clientes e fornecedores, grupos, centros de custo e naturezas) e os produtos por tipo. No ERP do Samuel é o
// que veio da Importação do Elevor; aqui ainda não há importação (os dados reais virão do Elevor pela API, no fim do projeto) e a conta
// roda sobre os cadastros de exemplo. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const formulados = PRODUTOS_EXEMPLO.filter((p) => p.componentes?.length);
const CARTOES: Array<{ rotulo: string; n: number; link?: string }> = [
  { rotulo: 'Produtos', n: PRODUTOS_EXEMPLO.length, link: '/erp/produtos' },
  { rotulo: 'Formulações', n: formulados.length },
  { rotulo: 'Itens de formulação', n: formulados.reduce((s, p) => s + (p.componentes?.length ?? 0), 0) },
  { rotulo: 'Obras', n: OBRAS_EXEMPLO.length, link: '/erp/obras' },
  { rotulo: 'Clientes e fornecedores', n: PESSOAS_EXEMPLO.length, link: '/erp/pessoas' },
  { rotulo: 'Grupos de produto', n: GRUPOS.filter(Boolean).length, link: '/erp/cad/grupos-produtos' },
  { rotulo: 'Centros de custo', n: CENTROS_EXEMPLO.length, link: '/erp/centros-custo' },
  { rotulo: 'Naturezas de operação', n: NATUREZAS.length, link: '/erp/cad/naturezas-operacao' },
];
const POR_TIPO = (Object.keys(TIPOS_PRODUTO) as Array<keyof typeof TIPOS_PRODUTO>)
  .map((tipo) => ({ tipo, n: PRODUTOS_EXEMPLO.filter((p) => p.tipo === tipo).length })).filter((t) => t.n > 0).sort((a, b) => b.n - a.n);

export default function ErpPainelBasePage() {
  useTituloPagina('Painel da Base');
  return (
    <div className="erp-elevor painel-base">
      <div className="erp-aviso">Demonstração: os números são os dos cadastros de exemplo. Os dados reais virão do Elevor.</div>
      <p className="muted">Nenhuma importação ainda: no painel, os dados do Elevor chegam pela API no fim do projeto.</p>
      <div className="cartoes-base">
        {CARTOES.map((c) => {
          const corpo = <><div className="cartao-num">{num(c.n)}</div><div className="cartao-rot">{c.rotulo}</div></>;
          return c.link ? <Link key={c.rotulo} to={c.link} className="cartao-base">{corpo}</Link> : <div key={c.rotulo} className="cartao-base">{corpo}</div>;
        })}
      </div>
      <div className="secao-titulo">Produtos por tipo</div>
      <div className="barras-base" role="table" aria-label="Produtos por tipo">
        {POR_TIPO.map((t) => (
          <div key={t.tipo} className="barra-linha" role="row">
            <span role="cell">{TIPOS_PRODUTO[t.tipo]}</span>
            <span className="barra-trilho" role="cell"><span className="barra" style={{ width: `${Math.max((t.n / PRODUTOS_EXEMPLO.length) * 100, 0.8)}%` }} /></span>
            <span className="num" role="cell">{num(t.n)}</span>
          </div>
        ))}
      </div>
      <p className="muted small">O tipo do produto não existe no Elevor: no ERP do Samuel ele é deduzido dos dados (fórmula, uso como componente, grupo).</p>
    </div>
  );
}
