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
  AVISO_PAGAMENTOS_REAL, CATALOGO_MEIOS, conferirMeioReal, itemDoMeio, OPCOES_FORMA, ROTULOS_MEIO as R, valoresMeio, type ItemCatalogo,
} from './pagamentosReal';

// /erp/meios-pagamento/:id: Cadastro de Meios de Pagamento (CD_MeiosPagamento do Elevor), com os dados reais do catálogo
// erp-catalogos/meios-pagamento (pagamentosReal.ts), rótulos em negrito: Código (o do Elevor; o meio novo recebe o seguinte ao
// gravar), Ativo, Descrição, Abreviatura e Forma de Pagamento (as cinco formas do Elevor, pelo código; PIX, Transferência/TED,
// Depósito e Débito em conta da demonstração não têm código no Elevor). `novo` abre com Boleto e ativo. Gravar vai para a
// Function erpCatalogoGravar; Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: R.codigo, largura: 'curto', desabilitado: true },
  { rotulo: R.ativo, tipo: 'caixa' },
  { rotulo: R.descricao, largura: 'cheio' },
  { rotulo: R.abreviatura, largura: 'cheio' },
  { rotulo: R.forma, tipo: 'opcoes', opcoes: OPCOES_FORMA, largura: 'cheio' },
];

function Ficha({ meio: m }: { meio: ItemCatalogo | null }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores = valoresMeio(m);
  const gravar = async (form: HTMLFormElement) => {
    const item = itemDoMeio(lerCampos(form, CAMPOS));
    const problema = conferirMeioReal(item);
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const gravado = await gravarItemCatalogo(CATALOGO_MEIOS, !m, item);
      if (m) setMensagem('Meio de pagamento gravado.');
      else navigate(`/erp/meios-pagamento/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: 'Meio de pagamento gravado.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad negrito meio-pagamento-ficha" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento/novo')}>Novo</button>
        <BotaoExcluir catalogo={CATALOGO_MEIOS} chave={m?.codigo} nome={`o meio de pagamento ${m?.codigo}`} consulta="/erp/meios-pagamento" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpMeioPagamentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_MEIOS);
  useTituloPagina('Cadastro de Meios de Pagamento');
  const novo = id === 'novo';
  const m = novo ? null : itens.find((i) => i.codigo === id) ?? null;
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !m) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Meio de pagamento não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PAGAMENTOS_REAL}</div>
      {/* key: trocar de meio (ou Novo) recomeça os campos. */}
      <Ficha key={id} meio={m} />
    </div>
  );
}
