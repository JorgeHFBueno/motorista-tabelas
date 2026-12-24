import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import {
  AVISO_PAGAMENTOS_REAL, CATALOGO_CONDICOES, conferirCondicaoReal, itemDaCondicao, ROTULOS_CONDICAO as R, valoresCondicao, type ItemCatalogo,
} from './pagamentosReal';

// /erp/condicoes-pagamento/:id: Cadastro de Condições de Pagamento (CD_Condicoes do Elevor), com os dados reais do catálogo
// erp-catalogos/condicoes-pagamento (pagamentosReal.ts): Código (o do Elevor; a condição nova recebe o seguinte ao gravar) e
// Ativo, Descrição, Empresas (os códigos; vazio = Geral, vale para todas), Parcelas e Intervalo de Dias (um número, ou os dias de
// cada parcela separados por /) e os Vencimentos que saem deles. A "Primeira Parcela" da demonstração saiu: no Elevor a primeira
// vence no intervalo. Gravar vai para a Function erpCatalogoGravar; Excluir vale para o que nada usa (BotaoExcluir).
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: R.codigo, largura: 'curto', desabilitado: true },
  { rotulo: R.ativo, tipo: 'caixa', junto: true },
  { rotulo: R.descricao, largura: 'medio', ajuda: 'ex.: Boleto 28 Dias' },
  { rotulo: R.empresas, largura: 'curto', ajuda: 'Os códigos das empresas no Elevor, separados por / (ex.: 1/3). Vazio = Geral, vale para todas.' },
  { rotulo: R.parcelas, largura: 'curto' },
  { rotulo: R.intervalo, largura: 'medio', ajuda: 'Um número (a primeira parcela vence nele e as outras a cada tanto: 30 em 3 parcelas = 30/60/90) ou os dias de cada parcela, separados por / e em ordem (7/15/21).' },
  { rotulo: R.vencimentos, largura: 'medio', desabilitado: true, ajuda: 'Os dias de vencimento de cada parcela, contados da emissão (sai de Parcelas e Intervalo de Dias gravados).' },
];

function Ficha({ condicao: c }: { condicao: ItemCatalogo | null }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores = valoresCondicao(c);
  const gravar = async (form: HTMLFormElement) => {
    const item = itemDaCondicao(lerCampos(form, CAMPOS));
    const problema = conferirCondicaoReal(item);
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const gravado = await gravarItemCatalogo(CATALOGO_CONDICOES, !c, item);
      if (c) setMensagem('Condição gravada.');
      else navigate(`/erp/condicoes-pagamento/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: 'Condição gravada.' } });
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
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento/novo')}>Novo</button>
        <BotaoExcluir catalogo={CATALOGO_CONDICOES} chave={c?.codigo} nome={`a condição de pagamento ${c?.codigo}`} consulta="/erp/condicoes-pagamento" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpCondicaoPagamentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_CONDICOES);
  useTituloPagina('Cadastro de Condições de Pagamento');
  const novo = id === 'novo';
  const c = novo ? null : itens.find((i) => i.codigo === id) ?? null;
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Condição de pagamento não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PAGAMENTOS_REAL}</div>
      {/* key: trocar de condição (ou Novo) recomeça os campos. */}
      <Ficha key={id} condicao={c} />
    </div>
  );
}
