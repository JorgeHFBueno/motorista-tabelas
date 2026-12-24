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
  AVISO_PAGAMENTOS_REAL, CASAS_TAXA_REAL, CATALOGO_BANDEIRAS, conferirBandeiraReal, CONTAS_RECEBER_REAL, itemDaBandeira, ROTULOS_BANDEIRA as R,
  SITUACOES_BANDEIRA_REAL, TRANSACOES_REAL, valoresBandeira, type ItemCatalogo,
} from './pagamentosReal';

// /erp/bandeiras-cartao/:id: Cadastro de Bandeiras de Cartão (CD_BandeirasCartao do Elevor), com os dados reais do catálogo
// erp-catalogos/bandeiras-cartao (pagamentosReal.ts), rótulos em negrito: Código (o do Elevor; a bandeira nova recebe o seguinte
// ao gravar) e Situação, Nome do Cartão, Empresas, Administradora (o código do cliente), as marcas, Tipo de Contas a Receber,
// Tipo de Transação Permitida, Banco Vinculado e Plano de Contas das Taxas (os códigos do Elevor) e as seções Débito e Crédito;
// no Crédito, a taxa é por parcela, como no Elevor (no lugar do % único da demonstração). O Integrador saiu (nenhuma bandeira
// do Elevor usa). `novo` abre com os padrões do ERP (Ativo, Gerar Financeiro, Todos, Truncar). Gravar vai para a Function
// erpCatalogoGravar; Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Campo[] = [
  { rotulo: R.codigo, largura: 'curto', desabilitado: true },
  { rotulo: R.situacao, tipo: 'opcoes', opcoes: Object.values(SITUACOES_BANDEIRA_REAL), largura: 'medio', junto: true },
  { rotulo: R.descricao, largura: 'cheio' },
  { rotulo: R.empresas, largura: 'curto', ajuda: 'Os códigos das empresas no Elevor, separados por / (ex.: 1/3).' },
  { rotulo: R.administradora, largura: 'curto', ajuda: 'O código da administradora em Clientes e Fornecedores.' },
  { rotulo: R.gerarFinanceiroAdministradora, tipo: 'caixa' },
  { rotulo: R.obrigarIdTransacao, tipo: 'caixa', junto: true },
  { rotulo: R.formaPix, tipo: 'caixa' },
  { rotulo: R.contasReceber, tipo: 'radio', opcoes: Object.values(CONTAS_RECEBER_REAL) },
  { rotulo: R.transacao, tipo: 'radio', opcoes: Object.values(TRANSACOES_REAL) },
  { rotulo: R.naoConsiderarDiasUteis, tipo: 'caixa' },
  { rotulo: R.banco, largura: 'curto', ajuda: 'O código da conta em Bancos/Caixa.' },
  { rotulo: R.planoContasTaxas, largura: 'curto', ajuda: 'O código da conta no Plano de Contas.' },
  { rotulo: R.diasDebito, largura: 'curto', secao: 'Débito' },
  { rotulo: R.taxaDebito, tipo: 'percentual', largura: 'curto' },
  { rotulo: R.diasCredito, largura: 'curto', secao: 'Crédito' },
  { rotulo: R.naoConsiderarPrazoMedio, tipo: 'caixa' },
  { rotulo: R.casasTaxa, tipo: 'radio', opcoes: Object.values(CASAS_TAXA_REAL) },
  {
    rotulo: R.taxasCredito, largura: 'cheio',
    ajuda: 'A % da taxa de cada parcela, como no Elevor: parcela:taxa, e :dias quando a faixa tem dias próprios para o recebimento; separadas por ; e em ordem de parcela (ex.: 1:1,49:30;2:1,8).',
  },
];

function Ficha({ bandeira: b }: { bandeira: ItemCatalogo | null }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const valores = valoresBandeira(b);
  const gravar = async (form: HTMLFormElement) => {
    const item = itemDaBandeira(lerCampos(form, CAMPOS));
    const problema = conferirBandeiraReal(item);
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const gravado = await gravarItemCatalogo(CATALOGO_BANDEIRAS, !b, item);
      if (b) setMensagem('Bandeira gravada.');
      else navigate(`/erp/bandeiras-cartao/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: 'Bandeira gravada.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad negrito bandeira-ficha" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao/novo')}>Novo</button>
        <BotaoExcluir catalogo={CATALOGO_BANDEIRAS} chave={b?.codigo} nome={`a bandeira ${b?.codigo}`} consulta="/erp/bandeiras-cartao" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpBandeiraCartaoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo(CATALOGO_BANDEIRAS);
  useTituloPagina('Cadastro de Bandeiras de Cartão');
  const novo = id === 'novo';
  const b = novo ? null : itens.find((i) => i.codigo === id) ?? null;
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !b) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Bandeira não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PAGAMENTOS_REAL}</div>
      {/* key: trocar de bandeira (ou Novo) recomeça os campos. */}
      <Ficha key={id} bandeira={b} />
    </div>
  );
}
