import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_REAL, centrosDoSubcentro, codigoSituacaoCentro, rotuloSituacaoCentro, type ItemReal } from './cadastrosFinanceiroReal';
import { conferirCentro, SITUACOES_CENTRO } from './centrosCustoExemplo';

// /erp/subcentros-custo/:id: Cadastro de Sub Centro de Custo (CD_SubCentrosCusto do Elevor), como a ficha do cadastro "subcentros_custo" do
// ERP do Samuel: Código, Descrição e Situação (os três estados do Elevor). Dados reais (2026-12-08): lê erp-catalogos/subcentros-custo
// e grava pela Function erpCatalogoGravar (o código do subcentro novo vem dela); mostra os centros a que o subcentro pertence
// (erp-catalogos/centros-custo), só para ver: o vínculo se muda na ficha do centro. Excluir vale para o que nada usa (BotaoExcluir).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: SITUACOES_CENTRO, largura: 'medio' },
];

function Ficha({ subcentro, centros }: { subcentro: ItemReal | null; centros: ItemReal[] }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const ligados = subcentro ? centrosDoSubcentro(centros, subcentro.codigo) : [];
  const valores: Record<string, string> = subcentro
    ? { Código: subcentro.codigo, Descrição: subcentro.descricao, Situação: rotuloSituacaoCentro(subcentro.situacao) }
    : { Situação: SITUACOES_CENTRO[0] };
  const gravar = async (form: HTMLFormElement) => {
    const v = lerCampos(form, CAMPOS);
    const problema = conferirCentro({ descricao: v.Descrição, situacao: v.Situação });
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const item = await gravarItemCatalogo('subcentros-custo', !subcentro, {
        codigo: subcentro?.codigo ?? '', descricao: v.Descrição, situacao: codigoSituacaoCentro(v.Situação),
      });
      if (subcentro) setMensagem('Subcentro de custo gravado.');
      else navigate(`/erp/subcentros-custo/${item.codigo}`, { state: { mensagem: 'Subcentro de custo gravado. Para ligá-lo a um centro, use a ficha do centro.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {subcentro && (
        <>
          <div className="fc-secao">Centros de Custo</div>
          <div className="fc-lista">
            <table className="grade compacta">
              <thead><tr><th className="num">Cod</th><th>Descrição</th><th>No centro</th></tr></thead>
              <tbody>
                {ligados.map(({ centro, ativo }) => (
                  <tr key={centro.codigo}>
                    <td className="num"><Link className="linha-link" to={`/erp/centros-custo/${centro.codigo}`}>{centro.codigo}</Link></td>
                    <td><Link className="linha-link" to={`/erp/centros-custo/${centro.codigo}`}>{centro.descricao}</Link></td>
                    <td>{ativo ? 'Ativo' : 'Desativado'}</td>
                  </tr>
                ))}
                {!ligados.length && <tr><td colSpan={3} className="vazio">Em nenhum centro. O vínculo se faz na ficha do centro.</td></tr>}
              </tbody>
            </table>
          </div>
        </>
      )}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo/novo')}>Novo</button>
        <BotaoExcluir catalogo="subcentros-custo" chave={subcentro?.codigo} nome={`o subcentro de custo ${subcentro?.codigo}`} consulta="/erp/subcentros-custo" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpSubcentroCustoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const recemCriado = Boolean((useLocation().state as { mensagem?: string } | null)?.mensagem);
  const subcentros = useItensCatalogo('subcentros-custo');
  const centros = useItensCatalogo('centros-custo');
  useTituloPagina('Cadastro de Sub Centro de Custo');
  const novo = id === 'novo';
  const subcentro = novo ? null : subcentros.itens.find((s) => s.codigo === id) ?? null;
  const erro = subcentros.erro || centros.erro;
  // O subcentro recém-criado pode chegar à lista um instante depois da Function responder.
  if (subcentros.carregando || centros.carregando || erro || (!novo && !subcentro && recemCriado)) {
    return <div className="erp-elevor"><div className="erp-aviso">{AVISO_REAL}</div><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !subcentro) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Subcentro de custo não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      {/* key: trocar de subcentro (ou Novo) recomeça a ficha. */}
      <Ficha key={id} subcentro={subcentro} centros={centros.itens} />
    </div>
  );
}
