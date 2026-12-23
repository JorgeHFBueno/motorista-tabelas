import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import BusinessOutlinedIcon from '@mui/icons-material/BusinessOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { formatarDocumento } from '../../portal-cliente/portalDominio';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { useCidades } from '../pessoas/pessoasErp';
import { AVISO_EMPRESAS_REAL, CATALOGO_EMPRESAS, filtrarEmpresasReais } from './empresasReal';

// /erp/empresas: Consulta de Empresas (CL_Empresas do Elevor), como a consulta do cadastro "empresas" do ERP do Samuel: Pesquisa
// (nome, razão social ou CNPJ), Tipo (Todos, Física ou Jurídica), Situação (Todos, Ativos ou Inativos; abre em Todos), Pesquisar
// e Novo, e a grade com o prédio, Código e Nome (em negrito), CPF/CNPJ e Cidade; o prédio, o Código e o Nome abrem o cadastro.
// Dados reais (2026-12-08): lê erp-catalogos/empresas e, para o nome da cidade, erp-catalogos/cidades (empresasReal.ts).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const TIPOS = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'F' as const, rotulo: 'Física' }, { valor: 'J' as const, rotulo: 'Jurídica' }];
const SITUACOES = [{ valor: '' as const, rotulo: 'Todos' }, { valor: 'sim' as const, rotulo: 'Ativos' }, { valor: 'nao' as const, rotulo: 'Inativos' }];

export default function ErpEmpresasPage() {
  useTituloPagina('Consulta de Empresas');
  const navigate = useNavigate();
  const [texto, setTexto] = useState('');
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<'' | 'F' | 'J'>('');
  const [situacao, setSituacao] = useState<'' | 'sim' | 'nao'>('');
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_EMPRESAS);
  const { cidades } = useCidades();
  const lista = useMemo(() => filtrarEmpresasReais(itens, { texto: busca, tipo, situacao }), [itens, busca, tipo, situacao]);

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_EMPRESAS_REAL}</div>
      <div className="consulta-cad">
        <form className="consulta-cad-filtros" onSubmit={(e) => { e.preventDefault(); setBusca(texto); }}>
          <label className="cc-rotulo" htmlFor="empresas-pesquisa">Pesquisa:</label>
          <div className="cc-controle"><input id="empresas-pesquisa" className="campo cheio" value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus /></div>
          <div className="cc-botoes">
            <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/empresas/novo')}><AddCircleOutlineIcon /> Novo</button>
          </div>
          <span className="cc-rotulo">Tipo:</span>
          <div className="cc-controle"><Opcoes nome="tipo-empresa" valor={tipo} opcoes={TIPOS} onChange={setTipo} /></div>
          <div />
          <span className="cc-rotulo">Situação:</span>
          <div className="cc-controle"><Opcoes nome="situacao-empresa" valor={situacao} opcoes={SITUACOES} onChange={setSituacao} /></div>
          <div />
        </form>
        <table className="grade compacta">
          <thead><tr><th className="icone-linha" /><th className="num">Código</th><th>Nome</th><th>CPF/CNPJ</th><th>Cidade</th></tr></thead>
          <tbody>
            {lista.map((e) => {
              const cidade = cidades.get(e.cidade);
              return (
                <tr key={e.codigo}>
                  <td className="icone-linha"><Link to={`/erp/empresas/${e.codigo}`} title="Abrir"><BusinessOutlinedIcon /></Link></td>
                  <td className="num"><Link className="linha-link" to={`/erp/empresas/${e.codigo}`}><b>{e.codigo}</b></Link></td>
                  <td><Link className="linha-link" to={`/erp/empresas/${e.codigo}`}><b>{e.descricao}</b></Link></td>
                  <td>{formatarDocumento(e.cnpj ?? '')}</td><td>{cidade ? `${cidade.nome} - ${cidade.uf}` : ''}</td>
                </tr>
              );
            })}
            {!lista.length && <tr><td colSpan={5} className="vazio">{erro || (carregando ? 'Carregando…' : 'Nenhum registro encontrado.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
