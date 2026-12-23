import { Link } from 'react-router-dom';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import { useAuth } from '../../../contexts/AuthContext';
import { acessoDaTela } from '../acessoErp';
import '../erpElevor.css';
import { RELATORIOS_ESTOQUE } from '../estoques/relatoriosEstoque';
import { RELATORIOS_CONTABILIDADE } from '../contabilidade/contabilidadeErp';
import { RELATORIOS_FINANCEIRO } from '../financeiro/relatoriosFinanceiroErp';
import { RELATORIOS_COMERCIAL } from '../pedidos/relatoriosComercial';
import { RELATORIOS_PRODUCAO } from '../producao/relatoriosProducao';

// /erp/relatorios: Todos os relatórios, como o índice do ERP do Samuel (web/src/erp/relatorios/IndiceRelatorios.tsx): os relatórios por
// módulo, na ordem dele (Comercial, Estoque, Financeiro, Produção), cada um abrindo a tela de relatório. A Relação de Notas fica no
// Comercial, como lá, embora a rota seja a dos relatórios de Estoques. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

type ItemIndice = { titulo: string; para: string };
const item = (base: string) => (r: { id: string; titulo: string }): ItemIndice => ({ titulo: r.titulo, para: `${base}/${r.id}` });
const INDICE_RELATORIOS: Array<[string, ItemIndice[]]> = [
  ['Comercial', [...RELATORIOS_COMERCIAL.map(item('/erp/comercial/relatorios')), ...RELATORIOS_ESTOQUE.filter((r) => r.id === 'notas').map(item('/erp/estoques/relatorios'))]],
  ['Estoque', RELATORIOS_ESTOQUE.filter((r) => r.id !== 'notas').map(item('/erp/estoques/relatorios'))],
  ['Financeiro', RELATORIOS_FINANCEIRO.map(item('/erp/financeiro/relatorios'))],
  ['Contabilidade', RELATORIOS_CONTABILIDADE.map(item('/erp/contabilidade/relatorios'))],
  ['Produção', RELATORIOS_PRODUCAO.map(item('/erp/producao/relatorios'))],
];

export default function ErpIndiceRelatoriosPage() {
  useTituloPagina('Relatórios');
  const { authorizationProfile } = useAuth();
  const grupos = INDICE_RELATORIOS.map(([grupo, itens]) => [grupo, itens.filter((i) => acessoDaTela(authorizationProfile, i.para).abre)] as const).filter(([, itens]) => itens.length);
  return (
    <div className="erp-elevor indice-relatorios">
      {!grupos.length && <p className="muted">Os relatórios aparecem aqui conforme os módulos do ERP que você vê.</p>}
      {grupos.map(([grupo, itens]) => (
        <section key={grupo}>
          <h3>{grupo}</h3>
          <ul>
            {itens.map((i) => <li key={i.para}><Link to={i.para}><AssessmentOutlinedIcon /> {i.titulo}</Link></li>)}
          </ul>
        </section>
      ))}
    </div>
  );
}
