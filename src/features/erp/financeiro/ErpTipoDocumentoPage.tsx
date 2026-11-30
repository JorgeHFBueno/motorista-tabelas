import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { HISTORICOS_PADRAO } from './fluxoExemplo';
import { PLANO_CONTAS_EXEMPLO } from './planoContasExemplo';
import {
  AVISO_TIPOS_DOCUMENTO, conferirTipoDocumento, ITENS_CONTABEIS, rotuloTipoDocumento, TIPOS_DOCUMENTO_EXEMPLO, tipoDocumentoExemplo,
} from './tiposDocumentoExemplo';

// /erp/tipos-documento/:id: Cadastro de Tipo de Documento (FN_LancamentosTipoDocumentos do Elevor), como a ficha do cadastro
// "tipos_documento" do ERP do Samuel (rótulos em negrito): Código e Ativo, Tipo (Pagar/Receber) e Abreviatura, Descrição; a
// seção Integração Contabilidade com conta (analítica do plano de contas), histórico e Débito/Crédito de cada valor do título;
// as duas marcas "Não Gerar Contabilidade…" e o Tipo de Doc. para Adiant. `novo` abre vazio (Pagar, ativo). Gravar confere
// como o ERP (Tipo, Abreviatura até 6 e Descrição obrigatórios) e só avisa; Excluir só avisa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CONTAS = PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`);
const HISTORICOS = HISTORICOS_PADRAO.map((h, i) => `${i + 1} - ${h}`);
const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Ativo', tipo: 'caixa', junto: true },
  { rotulo: 'Tipo', tipo: 'radio', opcoes: ['Pagar', 'Receber'] },
  { rotulo: 'Abreviatura', largura: 'curto', junto: true },
  { rotulo: 'Descrição', largura: 'cheio' },
  ...ITENS_CONTABEIS.flatMap((item, k): Item[] => [
    { rotulo: item, tipo: 'opcoes', opcoes: CONTAS, largura: 'medio', ...(k === 0 ? { secao: 'Integração Contabilidade' } : {}) },
    { rotulo: `Histórico (${item})`, tipo: 'opcoes', opcoes: HISTORICOS, largura: 'medio', anexo: 'Histórico:' },
    { rotulo: `Débito/Crédito (${item})`, tipo: 'opcoes', opcoes: ['Débito', 'Crédito'], largura: 120, anexo: 'Tipo:' },
  ]),
  { rotulo: 'Não Gerar Contabilidade na Apropriação do Título', tipo: 'caixa' },
  { rotulo: 'Não Gerar Contabilidade no Recebimento/Pagamento do Título', tipo: 'caixa' },
  { rotulo: 'Tipo de Doc. para Adiant.', tipo: 'opcoes', opcoes: TIPOS_DOCUMENTO_EXEMPLO.map(rotuloTipoDocumento), largura: 'medio',
    ajuda: 'tipo de documento usado quando a baixa deste título gera adiantamento' },
];

export default function ErpTipoDocumentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const doc = novo ? null : tipoDocumentoExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Tipo de Documento');
  if (!novo && !doc) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Tipo de documento não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/tipos-documento')}>Consultar</button></div>
      </div>
    );
  }
  const adiantamento = doc?.tipoAdiantamento ? tipoDocumentoExemplo(doc.tipoAdiantamento) : null;
  const valores: Record<string, string> = doc ? {
    Código: String(doc.id), Ativo: doc.ativo ? 'Sim' : '', Tipo: doc.tipo === 'P' ? 'Pagar' : 'Receber', Abreviatura: doc.abreviatura, Descrição: doc.descricao,
    ...Object.fromEntries(Object.entries(doc.contabil).flatMap(([item, c]) => [[item, c.conta], [`Histórico (${item})`, c.historico], [`Débito/Crédito (${item})`, c.dc]])),
    'Não Gerar Contabilidade na Apropriação do Título': doc.naoGerarApropriacao ? 'Sim' : '',
    'Não Gerar Contabilidade no Recebimento/Pagamento do Título': doc.naoGerarBaixa ? 'Sim' : '',
    'Tipo de Doc. para Adiant.': adiantamento ? rotuloTipoDocumento(adiantamento) : '',
  } : { Ativo: 'Sim', Tipo: 'Pagar' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const indice = [...form.querySelectorAll<HTMLInputElement>('input[name="Tipo"]')].findIndex((i) => i.checked);
    const problema = conferirTipoDocumento({ tipo: ['P', 'R'][indice] ?? '', abreviatura: campo('Abreviatura'), descricao: campo('Descrição') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'o tipo de documento novo entraria' : 'o tipo de documento seria gravado'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TIPOS_DOCUMENTO}</div>
      {/* key: trocar de tipo (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad negrito tipo-documento-ficha" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/tipos-documento/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/tipos-documento')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
