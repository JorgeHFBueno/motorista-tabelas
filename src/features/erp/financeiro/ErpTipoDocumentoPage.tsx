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
  AVISO_REAL, codigoDe, conferirAbreviaturaTipo, DEBITO_CREDITO, ITENS_CONTABEIS_REAIS, rotuloTipoDocumentoReal, type ItemReal,
} from './cadastrosFinanceiroReal';
import { conferirTipoDocumento, ITENS_CONTABEIS } from './tiposDocumentoExemplo';

// /erp/tipos-documento/:id: Cadastro de Tipo de Documento (FN_LancamentosTipoDocumentos do Elevor), como a ficha do cadastro
// "tipos_documento" do ERP do Samuel (rótulos em negrito): Código e Ativo, Tipo (Pagar/Receber) e Abreviatura, Descrição; a
// seção Integração Contabilidade com o código da conta (plano de contas), o código do histórico e Débito/Crédito de cada valor do
// título (os 11 do Elevor, na ordem da demonstração), mais a conta "1CP" do Título Emitente; as duas marcas "Não Gerar
// Contabilidade…" e o Tipo de Doc. para Adiant. Dados reais (2026-12-08): lê erp-catalogos/tipos-documento e grava pela Function
// erpCatalogoGravar (o código do tipo novo vem dela). Conta e histórico ficam pelo código até o plano de contas e os históricos
// estarem no ERP. Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const NUMEROS = Array.from({ length: ITENS_CONTABEIS_REAIS }, (_, k) => k + 1);
const rotuloItem = (n: number) => ITENS_CONTABEIS[n - 1] ?? `Valor ${n}`;
const CP = 'Título Emitente (CP)';

function campos(adiantamento: string[]): Campo[] {
  return [
    { rotulo: 'Código', largura: 'curto', desabilitado: true },
    { rotulo: 'Ativo', tipo: 'caixa', junto: true },
    { rotulo: 'Tipo', tipo: 'radio', opcoes: ['Pagar', 'Receber'] },
    { rotulo: 'Abreviatura', largura: 'curto', junto: true },
    { rotulo: 'Descrição', largura: 'cheio' },
    ...NUMEROS.flatMap((n): Campo[] => [
      { rotulo: rotuloItem(n), largura: 'curto', ...(n === 1 ? { secao: 'Integração Contabilidade', ajuda: 'código da conta no plano de contas e do histórico, como no Elevor' } : {}) },
      { rotulo: `Histórico (${rotuloItem(n)})`, largura: 'curto', anexo: 'Histórico:' },
      { rotulo: `Débito/Crédito (${rotuloItem(n)})`, tipo: 'opcoes', opcoes: Object.values(DEBITO_CREDITO), largura: 120, anexo: 'Tipo:' },
      ...(n === 1 ? [
        { rotulo: CP, largura: 'curto', ajuda: 'a conta CodPlanoContas1CP do Elevor (o sentido do "CP" ainda será conferido na tela do Elevor)' },
        { rotulo: `Histórico (${CP})`, largura: 'curto', anexo: 'Histórico:' },
      ] as Campo[] : []),
    ]),
    { rotulo: 'Não Gerar Contabilidade na Apropriação do Título', tipo: 'caixa' },
    { rotulo: 'Não Gerar Contabilidade no Recebimento/Pagamento do Título', tipo: 'caixa' },
    { rotulo: 'Tipo de Doc. para Adiant.', tipo: 'opcoes', opcoes: adiantamento, largura: 'medio',
      ajuda: 'tipo de documento usado quando a baixa deste título gera adiantamento' },
  ];
}

function Ficha({ doc, itens }: { doc: ItemReal | null; itens: ItemReal[] }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const outros = itens.filter((t) => t.codigo !== doc?.codigo);
  const CAMPOS = campos(outros.map(rotuloTipoDocumentoReal));
  const adiantamento = doc?.tipoAdiantamento ? itens.find((t) => t.codigo === doc.tipoAdiantamento) : undefined;
  const valores: Record<string, string> = doc ? {
    Código: doc.codigo, Ativo: doc.ativo ? 'Sim' : '', Tipo: doc.tipo === 'P' ? 'Pagar' : 'Receber', Abreviatura: doc.abreviatura, Descrição: doc.descricao,
    ...Object.fromEntries(NUMEROS.flatMap((n) => [
      [rotuloItem(n), doc[`conta${n}`] ?? ''], [`Histórico (${rotuloItem(n)})`, doc[`historico${n}`] ?? ''],
      [`Débito/Crédito (${rotuloItem(n)})`, DEBITO_CREDITO[doc[`dc${n}`] ?? ''] ?? ''],
    ])),
    [CP]: doc.conta1CP ?? '', [`Histórico (${CP})`]: doc.historico1CP ?? '',
    'Não Gerar Contabilidade na Apropriação do Título': doc.naoGerarApropriacao ? 'Sim' : '',
    'Não Gerar Contabilidade no Recebimento/Pagamento do Título': doc.naoGerarBaixa ? 'Sim' : '',
    'Tipo de Doc. para Adiant.': adiantamento ? rotuloTipoDocumentoReal(adiantamento) : '',
  } : { Ativo: 'Sim', Tipo: 'Pagar' };
  const gravar = async (form: HTMLFormElement) => {
    const v = lerCampos(form, CAMPOS);
    const tipo = v.Tipo === 'Pagar' ? 'P' : v.Tipo === 'Receber' ? 'R' : '';
    const contabil: Record<string, string> = { conta1CP: v[CP].trim(), historico1CP: v[`Histórico (${CP})`].trim() };
    for (const n of NUMEROS) {
      contabil[`conta${n}`] = v[rotuloItem(n)].trim();
      contabil[`historico${n}`] = v[`Histórico (${rotuloItem(n)})`].trim();
      contabil[`dc${n}`] = Object.keys(DEBITO_CREDITO).find((k) => DEBITO_CREDITO[k] === v[`Débito/Crédito (${rotuloItem(n)})`]) ?? '';
    }
    const semCodigo = Object.entries(contabil).find(([campo, valor]) => !campo.startsWith('dc') && valor && !/^\d+$/.test(valor));
    const problema = conferirTipoDocumento({ tipo, abreviatura: v.Abreviatura, descricao: v.Descrição })
      || conferirAbreviaturaTipo(itens, doc?.codigo ?? '', tipo, v.Abreviatura)
      || (semCodigo ? 'Na Integração Contabilidade, conta e histórico vão pelo código (só números).' : '');
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const item = await gravarItemCatalogo('tipos-documento', !doc, {
        codigo: doc?.codigo ?? '', tipo, abreviatura: v.Abreviatura, descricao: v.Descrição, ativo: v.Ativo ? '1' : '', ...contabil,
        naoGerarApropriacao: v['Não Gerar Contabilidade na Apropriação do Título'] ? '1' : '',
        naoGerarBaixa: v['Não Gerar Contabilidade no Recebimento/Pagamento do Título'] ? '1' : '',
        tipoAdiantamento: v['Tipo de Doc. para Adiant.'] ? codigoDe(v['Tipo de Doc. para Adiant.']) : '',
      });
      if (doc) setMensagem('Tipo de documento gravado.');
      else navigate(`/erp/tipos-documento/${item.codigo}`, { state: { mensagem: 'Tipo de documento gravado.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad negrito tipo-documento-ficha" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/tipos-documento/novo')}>Novo</button>
        <BotaoExcluir catalogo="tipos-documento" chave={doc?.codigo} nome={`o tipo de documento ${doc?.codigo}`} consulta="/erp/tipos-documento" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/tipos-documento')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpTipoDocumentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const recemCriado = Boolean((useLocation().state as { mensagem?: string } | null)?.mensagem);
  const { itens, carregando, erro } = useItensCatalogo('tipos-documento');
  useTituloPagina('Cadastro de Tipo de Documento');
  const novo = id === 'novo';
  const doc = novo ? null : itens.find((t) => t.codigo === id) ?? null;
  // O tipo recém-criado pode chegar à lista um instante depois da Function responder.
  if (carregando || erro || (!novo && !doc && recemCriado)) {
    return <div className="erp-elevor"><div className="erp-aviso">{AVISO_REAL}</div><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  }
  if (!novo && !doc) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Tipo de documento não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/tipos-documento')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL}</div>
      {/* key: trocar de tipo (ou Novo) recomeça a ficha. */}
      <Ficha key={id} doc={doc} itens={itens} />
    </div>
  );
}
