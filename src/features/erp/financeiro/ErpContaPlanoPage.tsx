import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_PLANO, conferirConta, contaPlanoExemplo, ESPECIFICOS, MARCAS_PLANO, TIPOS_CONTA, TIPOS_DESPESA, type ContaPlano } from './planoContasExemplo';

// /erp/plano-contas/:id: Cadastro de Plano de Contas (CD_ContabilidadePlanoContas do Elevor), como a ficha do cadastro
// "plano_contas" do ERP do Samuel: Código, Conta (a classificação), Descrição, Referenciais, Graus, Destino, Tipo Despesa,
// Tipo Conta, Plano Conta (Devedora/Credora), Análise (Sintética/Analítica), Específico, Agrupamento, Conta Integração e as
// dez marcas do Elevor. `novo` abre vazia; Copiar abre um novo com os valores desta conta. Gravar confere como o ERP (Conta e
// Descrição obrigatórias, classificação sem repetir) e só avisa; Excluir só avisa. Fora, como no ERP do Samuel: "Mostrar
// Centros de Custo". The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Conta', largura: 'medio' },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Plano Contas Referencial', largura: 'medio' },
  { rotulo: 'Plano Contas Referencial ECD', largura: 'medio' },
  { rotulo: 'Graus', largura: 60 },
  { rotulo: 'Destino (Resultado)', largura: 'curto' },
  { rotulo: 'Tipo Despesa', tipo: 'radio', opcoes: TIPOS_DESPESA },
  { rotulo: 'Tipo Conta', tipo: 'opcoes', opcoes: TIPOS_CONTA, largura: 'medio' },
  { rotulo: 'Plano Conta', tipo: 'radio', opcoes: ['Devedora', 'Credora'] },
  { rotulo: 'Análise', tipo: 'radio', opcoes: ['Sintética', 'Analítica'] },
  { rotulo: 'Específico', tipo: 'radio', opcoes: ESPECIFICOS },
  { rotulo: 'Agrupamento Financeiro', largura: 'medio' },
  { rotulo: 'Conta Integração', largura: 'curto', ajuda: 'código da conta na contabilidade (Planacon)' },
  ...MARCAS_PLANO.map((rotulo): Item => ({ rotulo, tipo: 'caixa' })),
];

const valoresDe = (c: ContaPlano | null, copia: boolean): Record<string, string> => (c ? {
  Código: copia ? '' : String(c.id), Conta: c.classificacao, Descrição: c.descricao, 'Plano Contas Referencial': c.referencial,
  'Plano Contas Referencial ECD': c.referencialEcd, Graus: String(c.grau), 'Destino (Resultado)': c.destino, 'Tipo Despesa': c.tipoDespesa,
  'Tipo Conta': c.tipoConta, 'Plano Conta': c.natureza, Análise: c.analitica ? 'Analítica' : 'Sintética', Específico: c.especifico,
  'Agrupamento Financeiro': c.agrupamento, 'Conta Integração': c.contaIntegracao, ...Object.fromEntries(c.marcas.map((m) => [m, 'Sim'])),
} : { 'Tipo Despesa': 'Nenhum', 'Tipo Conta': 'Conta de Resultado', 'Plano Conta': 'Devedora', Análise: 'Analítica', Específico: 'N/D' });

export default function ErpContaPlanoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const copiaDe = (useLocation().state as { copia?: number } | null)?.copia;
  const novo = id === 'novo';
  const conta = novo ? contaPlanoExemplo(copiaDe) : contaPlanoExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Plano de Contas');
  if (!novo && !conta) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Conta não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/plano-contas')}>Consultar</button></div>
      </div>
    );
  }
  const valores = valoresDe(conta, novo);
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirConta({ id: novo ? null : conta!.id, classificacao: campo('Conta'), descricao: campo('Descrição') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a conta nova entraria' : 'a conta seria gravada'} no plano de contas.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_PLANO}</div>
      {/* key: trocar de conta (ou Novo/Copiar) recomeça os campos. */}
      <form key={`${id}-${copiaDe ?? ''}`} className="ficha-cad plano-conta-ficha" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/plano-contas/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/plano-contas')}>Consultar</button>
          {!novo && <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/plano-contas/novo', { state: { copia: conta!.id } }); }}>Copiar</button>}
        </div>
      </form>
    </div>
  );
}
