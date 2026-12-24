import { useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_DADOS_REAIS, camposDaConta, conferirContaNoPlano, contaDaFicha, valoresDaConta, type Conta } from './planoContasReal';

// /erp/plano-contas/:id: Cadastro de Plano de Contas (CD_ContabilidadePlanoContas do Elevor), como a ficha do cadastro
// "plano_contas" do ERP do Samuel: Código, Conta (a classificação), Descrição, Graus e Conta Acima (saem da classificação), Destino
// (Resultado), Tipo Despesa, Tipo Conta, Plano Conta (Devedora/Credora), Análise (Sintética/Analítica), Específico e as marcas do
// Elevor. Dados reais desde 2026-12-08 (erp-catalogos/plano-contas, planoContasReal.ts): Gravar confere com o plano e grava pela
// Function erpCatalogoGravar (o código da conta nova vem dela); Excluir vale para o que nada usa (BotaoExcluir). `novo` abre com os padrões; Copiar abre
// um novo com os valores desta conta. Saíram os campos vazios em todas as contas do Elevor (referenciais, Agrupamento Financeiro e
// Conta Integração) e as marcas nunca ligadas. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function Ficha({ conta, modelo, contas, mensagemInicial }: { conta: Conta | null; modelo: Conta | null; contas: Conta[]; mensagemInicial: string }) {
  const navigate = useNavigate();
  const [mensagem, setMensagem] = useState(mensagemInicial);
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const campos = useMemo(() => camposDaConta(contas), [contas]);
  const valores = valoresDaConta(modelo, contas, !conta);
  const gravar = async (form: HTMLFormElement) => {
    const item = { ...contaDaFicha(lerCampos(form, campos.filter((c): c is Campo => !ehLista(c)))), codigo: conta?.codigo ?? '' };
    setMensagem('');
    const problema = conferirContaNoPlano(item, contas);
    setErro(problema);
    if (problema) return;
    setGravando(true);
    try {
      const gravada = await gravarItemCatalogo('plano-contas', !conta, item);
      if (conta) setMensagem('Conta gravada.');
      else navigate(`/erp/plano-contas/${encodeURIComponent(gravada.codigo)}`, { state: { mensagem: 'Conta gravada.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad plano-conta-ficha" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(campos).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/plano-contas/novo'); }}>Novo</button>
        <BotaoExcluir catalogo="plano-contas" chave={conta?.codigo} nome={`a conta ${conta?.codigo}`} consulta="/erp/plano-contas" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/plano-contas')}>Consultar</button>
        {conta && <button data-grava className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/plano-contas/novo', { state: { copia: conta.codigo } }); }}>Copiar</button>}
      </div>
    </form>
  );
}

export default function ErpContaPlanoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  // Copiar manda o código da conta modelo; a conta recém-criada abre com a mensagem do Gravar.
  const vindo = useLocation().state as { copia?: string; mensagem?: string } | null;
  const { itens, carregando, erro } = useItensCatalogo('plano-contas');
  useTituloPagina('Cadastro de Plano de Contas');
  if (carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  const novo = id === 'novo';
  const conta = novo ? null : itens.find((c) => c.codigo === id) ?? null;
  if (!novo && !conta) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Conta não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/plano-contas')}>Consultar</button></div>
      </div>
    );
  }
  const modelo = novo ? itens.find((c) => c.codigo === vindo?.copia) ?? null : conta;
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_DADOS_REAIS}</div>
      {/* key: trocar de conta (ou Novo/Copiar) recomeça os campos. */}
      <Ficha key={`${id}-${vindo?.copia ?? ''}`} conta={conta} modelo={modelo} contas={itens} mensagemInicial={vindo?.mensagem ?? ''} />
    </div>
  );
}
