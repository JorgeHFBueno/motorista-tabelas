import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_REAL, conferirTipoSituacao, rotuloTipoSituacao, TIPOS_SITUACAO_TITULO, type ItemReal } from './cadastrosFinanceiroReal';
import { conferirSituacao } from './situacoesTituloExemplo';

// /erp/situacoes-titulo/:id: Cadastro de Situação de Títulos (FN_SituacaoTitulos do Elevor), como a ficha do cadastro
// "situacoes_titulo" do ERP do Samuel: Código, Descrição, Abreviatura, Tipo (o comportamento especial do Elevor: Normal, Liquidação
// duvidosa, Título descontado ou Crédito/adiantamento; cada especial numa situação só) e Ativo. Dados reais (2026-12-08): lê
// erp-catalogos/situacoes-titulo e grava pela Function erpCatalogoGravar (o código da situação nova vem dela). A "Situação padrão
// do título novo" da demonstração saiu (o Elevor não tem). Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Abreviatura', largura: 'curto' },
  { rotulo: 'Tipo', tipo: 'opcoes', opcoes: TIPOS_SITUACAO_TITULO.map((t) => t.rotulo), largura: 'medio' },
  { rotulo: 'Ativo', tipo: 'caixa' },
];

function Ficha({ situacao: s, itens }: { situacao: ItemReal | null; itens: ItemReal[] }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores: Record<string, string> = s
    ? { Código: s.codigo, Descrição: s.descricao, Abreviatura: s.abreviatura, Tipo: rotuloTipoSituacao(s.tipo), Ativo: s.ativo ? 'Sim' : '' }
    : { Tipo: rotuloTipoSituacao('0'), Ativo: 'Sim' };
  const gravar = async (form: HTMLFormElement) => {
    const v = lerCampos(form, CAMPOS);
    const tipo = TIPOS_SITUACAO_TITULO.find((t) => t.rotulo === v.Tipo)?.codigo ?? '';
    const problema = conferirSituacao({ descricao: v.Descrição, abreviatura: v.Abreviatura })
      || (tipo ? conferirTipoSituacao(itens, s?.codigo ?? '', tipo) : 'Escolha o Tipo.');
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const item = await gravarItemCatalogo('situacoes-titulo', !s, {
        codigo: s?.codigo ?? '', descricao: v.Descrição, abreviatura: v.Abreviatura, tipo, ativo: v.Ativo ? '1' : '',
      });
      if (s) setMensagem('Situação gravada.');
      else navigate(`/erp/situacoes-titulo/${item.codigo}`, { state: { mensagem: 'Situação gravada.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo/novo')}>Novo</button>
        <BotaoExcluir catalogo="situacoes-titulo" chave={s?.codigo} nome={`a situação ${s?.codigo}`} consulta="/erp/situacoes-titulo" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpSituacaoTituloPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const recemCriado = Boolean((useLocation().state as { mensagem?: string } | null)?.mensagem);
  const { itens, carregando, erro } = useItensCatalogo('situacoes-titulo');
  useTituloPagina('Cadastro de Situação de Títulos');
  const novo = id === 'novo';
  const s = novo ? null : itens.find((x) => x.codigo === id) ?? null;
  // A situação recém-criada pode chegar à lista um instante depois da Function responder.
  if (carregando || erro || (!novo && !s && recemCriado)) {
    return <div className="erp-elevor"><div className="erp-aviso">{AVISO_REAL}</div><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !s) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Situação não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      {/* key: trocar de situação (ou Novo) recomeça a ficha. */}
      <Ficha key={id} situacao={s} itens={itens} />
    </div>
  );
}
