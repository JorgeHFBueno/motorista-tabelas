import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import {
  AVISO_REAL, codigoSituacaoCentro, rotuloSituacaoCentro, textoDosVinculos, vinculosDoCentro, type ItemReal, type VinculoSubcentro,
} from './cadastrosFinanceiroReal';
import { conferirCentro, SITUACOES_CENTRO } from './centrosCustoExemplo';

// /erp/centros-custo/:id: Cadastro de Centro de Custo (CD_CentrosCusto do Elevor), como a ficha do cadastro "centros_custo" do
// ERP do Samuel: Código, Descrição e Situação (os três estados do Elevor), e os Sub Centros de Custo ligados (">> Adicionar" do
// Elevor), cada um ativo ou desativado no centro. Dados reais (2026-12-08): lê erp-catalogos/centros-custo e subcentros-custo e grava
// pela Function erpCatalogoGravar; o código do centro novo vem dela. A Empresa Padrão da demonstração saiu (o Elevor não tem).
// Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: SITUACOES_CENTRO, largura: 'medio' },
];

function Ficha({ centro, subcentros }: { centro: ItemReal | null; subcentros: ItemReal[] }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const [vinculos, setVinculos] = useState<VinculoSubcentro[]>(() => vinculosDoCentro(centro));
  const [escolhido, setEscolhido] = useState('');
  const porCodigo = new Map(subcentros.map((s) => [s.codigo, s]));
  const livres = subcentros.filter((s) => !vinculos.some((v) => v.codigo === s.codigo));
  const valores: Record<string, string> = centro
    ? { Código: centro.codigo, Descrição: centro.descricao, Situação: rotuloSituacaoCentro(centro.situacao) }
    : { Situação: SITUACOES_CENTRO[0] };
  const adicionar = () => {
    if (!escolhido) return;
    setVinculos((vs) => [...vs, { codigo: escolhido, ativo: true }].sort((a, b) => Number(a.codigo) - Number(b.codigo)));
    setEscolhido('');
  };
  const gravar = async (form: HTMLFormElement) => {
    const v = lerCampos(form, CAMPOS);
    const problema = conferirCentro({ descricao: v.Descrição, situacao: v.Situação });
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const item = await gravarItemCatalogo('centros-custo', !centro, {
        codigo: centro?.codigo ?? '', descricao: v.Descrição, situacao: codigoSituacaoCentro(v.Situação), ...textoDosVinculos(vinculos),
      });
      if (centro) setMensagem('Centro de custo gravado.');
      else navigate(`/erp/centros-custo/${item.codigo}`, { state: { mensagem: 'Centro de custo gravado.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      <div className="fc-secao">Sub Centros de Custo</div>
      <div className="fc-lista">
        <div className="lista-itens">
          <div className="botoes-direita">
            <select className="campo medio" aria-label="Subcentro a adicionar" value={escolhido} onChange={(e) => setEscolhido(e.target.value)}>
              <option value="" />
              {livres.map((s) => <option key={s.codigo} value={s.codigo}>{s.codigo} - {s.descricao}</option>)}
            </select>
            <button data-grava type="button" className="btn" disabled={!escolhido} onClick={adicionar}><AddCircleOutlineIcon /> Adicionar</button>
          </div>
          <table className="grade compacta">
            <thead><tr><th className="num">Cod</th><th>Descrição</th><th>Situação do subcentro</th><th>No centro</th><th /></tr></thead>
            <tbody>
              {vinculos.map((v) => (
                <tr key={v.codigo}>
                  <td className="num">{v.codigo}</td>
                  <td>{porCodigo.get(v.codigo)?.descricao ?? '(subcentro não encontrado)'}</td>
                  <td>{rotuloSituacaoCentro(porCodigo.get(v.codigo)?.situacao ?? '')}</td>
                  <td>
                    <select className="campo curto" aria-label={`No centro (${v.codigo})`} value={v.ativo ? 'sim' : 'nao'}
                      onChange={(e) => setVinculos((vs) => vs.map((x) => (x.codigo === v.codigo ? { ...x, ativo: e.target.value === 'sim' } : x)))}>
                      <option value="sim">Ativo</option>
                      <option value="nao">Desativado</option>
                    </select>
                  </td>
                  <td className="acoes-linha">
                    <button data-grava type="button" className="link-botao" title="Tirar" aria-label="Tirar"
                      onClick={() => setVinculos((vs) => vs.filter((x) => x.codigo !== v.codigo))}><DeleteOutlineIcon /></button>
                  </td>
                </tr>
              ))}
              {!vinculos.length && <tr><td colSpan={5} className="vazio">Nenhum subcentro.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/centros-custo/novo')}>Novo</button>
        <BotaoExcluir catalogo="centros-custo" chave={centro?.codigo} nome={`o centro de custo ${centro?.codigo}`} consulta="/erp/centros-custo" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/centros-custo')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpCentroCustoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const recemCriado = Boolean((useLocation().state as { mensagem?: string } | null)?.mensagem);
  const centros = useItensCatalogo('centros-custo');
  const subcentros = useItensCatalogo('subcentros-custo');
  useTituloPagina('Cadastro de Centro de Custo');
  const novo = id === 'novo';
  const centro = novo ? null : centros.itens.find((c) => c.codigo === id) ?? null;
  const carregando = centros.carregando || subcentros.carregando;
  const erro = centros.erro || subcentros.erro;
  // O centro recém-criado pode chegar à lista um instante depois da Function responder.
  if (carregando || erro || (!novo && !centro && recemCriado)) {
    return <div className="erp-elevor"><div className="erp-aviso">{AVISO_REAL}</div><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !centro) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Centro de custo não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/centros-custo')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      {/* key: trocar de centro (ou Novo) recomeça a ficha. */}
      <Ficha key={id} centro={centro} subcentros={subcentros.itens} />
    </div>
  );
}
