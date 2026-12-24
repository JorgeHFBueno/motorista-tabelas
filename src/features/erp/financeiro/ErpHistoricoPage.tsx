import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { conferirHistoricoReal, type HistoricoReal } from './historicosReal';
import { AVISO_DADOS_REAIS } from './planoContasReal';

// /erp/historicos/:id: Cadastro de Históricos (CD_Historicos do Elevor), como a ficha do cadastro "historicos" do ERP do Samuel:
// Código, Descrição e Ativo (o Ativo é do ERP; o Elevor só mostra Cod e Descrição, e todos vieram ativos). `novo` abre ativo. Dados
// reais desde 2026-12-08 (erp-catalogos/historicos, historicosReal.ts): Gravar confere (Descrição obrigatória, até 200 letras) e grava
// pela Function erpCatalogoGravar (o código do histórico novo vem dela); Excluir vale para o que nada usa (BotaoExcluir).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'cheio' },
  { rotulo: 'Ativo', tipo: 'caixa' },
];

function Ficha({ h, mensagemInicial }: { h: HistoricoReal | null; mensagemInicial: string }) {
  const navigate = useNavigate();
  const [mensagem, setMensagem] = useState(mensagemInicial);
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores: Record<string, string> = h ? { Código: h.codigo, Descrição: h.descricao, Ativo: h.ativo === '1' ? 'Sim' : '' } : { Ativo: 'Sim' };
  const gravar = async (form: HTMLFormElement) => {
    const lidos = lerCampos(form, CAMPOS);
    setMensagem('');
    const problema = conferirHistoricoReal(lidos.Descrição ?? '');
    setErro(problema);
    if (problema) return;
    setGravando(true);
    try {
      const item = { codigo: h?.codigo ?? '', descricao: (lidos.Descrição ?? '').trim(), ativo: lidos.Ativo === 'Sim' ? '1' : '' };
      const gravado = await gravarItemCatalogo('historicos', !h, item);
      if (h) setMensagem('Histórico gravado.');
      else navigate(`/erp/historicos/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: 'Histórico gravado.' } });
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
        <button data-grava className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/historicos/novo'); }}>Novo</button>
        <BotaoExcluir catalogo="historicos" chave={h?.codigo} nome={`o histórico ${h?.codigo}`} consulta="/erp/historicos" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/historicos')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpHistoricoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  // O histórico recém-criado abre com a mensagem do Gravar.
  const vindo = useLocation().state as { mensagem?: string } | null;
  const { itens, carregando, erro } = useItensCatalogo('historicos');
  useTituloPagina('Cadastro de Históricos');
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  const novo = id === 'novo';
  const h = novo ? null : itens.find((x) => x.codigo === id) ?? null;
  if (!novo && !h) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Histórico não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/historicos')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_DADOS_REAIS}</div>
      {/* key: trocar de histórico (ou Novo) recomeça os campos. */}
      <Ficha key={id} h={h} mensagemInicial={vindo?.mensagem ?? ''} />
    </div>
  );
}
