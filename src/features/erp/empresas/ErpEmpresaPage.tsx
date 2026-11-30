import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { cols, ehLista, montar, type Campo, type Item, type Lista } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { LinhaFicha, ListaFicha } from '../FichaCampos';
import { CONTAS_BANCARIAS_EXEMPLO } from '../financeiro/contasBancariasExemplo';
import { NATUREZAS } from '../notas/notasExemplo';
import { PESSOAS_EXEMPLO, UFS } from '../pessoas/pessoasExemplo';
import { AVISO_EMPRESAS, conferirEmpresa, empresaCadastro, type EmpresaCadastro } from './empresasExemplo';

// /erp/empresas/:id: Cadastro de Empresas (CD_Empresas do Elevor), como a ficha do cadastro "empresas" do ERP do Samuel (rótulos
// em negrito): Código e Tipo no alto e as 8 abas dele — Principal, Setores, Responsável, NFe | NFSe (com os CPFs/CNPJs
// autorizados para o XML), Fiscal (com as Inscrições Estaduais ST), Parâmetros, Naturezas (as de operação a bloquear) e
// Integrações. Como no ERP do Samuel, as abas "só guardam o valor" e senhas, CSC, usuário da prefeitura e certificado digital não
// ficam no ERP; EFD/ECD/ECF/LCDPR, o logo e os uploads do Elevor ficaram de fora. `novo` abre vazio (Jurídica). Gravar confere
// como o ERP (Tipo e Descrição) e só avisa; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const t = (rotulo: string, largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => ({ rotulo, largura, ...extra });
const op = (rotulo: string, opcoes: string[], largura: Campo['largura'] = 'medio', extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'opcoes', opcoes, largura, ...extra });
const cx = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'caixa', ...extra });
const pc = (rotulo: string, extra: Partial<Campo> = {}): Campo => ({ rotulo, tipo: 'percentual', largura: 'curto', ...extra });
const SIM_NAO = ['Sim', 'Não'];
const CIDADES = [...new Set(PESSOAS_EXEMPLO.map((p) => p.cidade && `${p.cidade} - ${p.uf}`).filter(Boolean))].sort();
const CONTAS = CONTAS_BANCARIAS_EXEMPLO.map((c) => c.descricao);
const NOMES_EMPRESAS = EMPRESAS.map((e) => e.nome);

const PRINCIPAL: Item[] = [
  t('Descrição', 'cheio', { ajuda: 'nome curto que aparece nas telas' }), t('Abrev. Empresa', 'medio', { junto: true }),
  t('Razão Social', 'cheio'), t('CNPJ', 'medio', { junto: true }),
  t('Insc. Estadual', 'cheio'), t('Insc. Municipal', 'medio', { junto: true }),
  op('Cidade', CIDADES, 'cheio'),
  t('Bairro', 'cheio'), t('CEP', 'medio', { junto: true }),
  t('Endereço', 'cheio'), t('Nº', 'curto', { junto: true }),
  t('Telefone', 'cheio'), t('Email', 'medio', { junto: true }),
  t('Site'),
];
const RESPONSAVEL: Item[] = [
  op('Responsável Legal', ['Não', 'Sim'], 'curto', { secao: 'Responsável Societário' }),
  t('Nome'), t('CPF', 'medio', { junto: true }),
  t('Nome do Contador', 'cheio', { secao: 'Responsável Fiscal/Contábil' }),
  t('CPF do Contador'), t('CNPJ do Contador', 'medio', { junto: true }),
  t('CRC'), op('UF Expedidor CRC', UFS, 'curto', { junto: true }),
  t('Sequêncial CRC'), { rotulo: 'Data Validade CRC', tipo: 'data', junto: true },
  t('Telefone do Contador'), t('Email do Contador', 'medio', { junto: true }),
  op('Cidade do Contador', CIDADES, 'cheio'), t('Bairro do Contador'),
];
const NFE: Item[] = [
  { rotulo: 'Ambiente NF-e', tipo: 'radio', opcoes: ['Não Utiliza', 'Produção', 'Homologação'], secao: 'NF-e' },
  t('Série Nota', 'curto'), op('Tipo de Emissão', ['Normal', 'Contingência SVC-AN', 'Contingência SVC-RS'], 'medio', { junto: true }),
  { rotulo: 'Bloquear a Transmissão de NF-e acima do Valor', tipo: 'moeda' },
  cx('Utiliza Envio Assíncrono NFe'),
  { rotulo: 'Ambiente NFS-e', tipo: 'radio', opcoes: ['Não Utiliza NFS-e', 'Produção', 'Homologação'], secao: 'NFS-e' },
  t('Série NFS-e', 'curto'),
  cx('Bloquear Emissão de NFe Conjugada'), cx('Utiliza NFSe Ambiente Nacional', { junto: true }),
  { lista: 'CPFs/CNPJs autorizados para o download de documentos eletrônicos', colunas: cols('CPF/CNPJ', 'Nome') },
];
const FISCAL: Item[] = [
  op('Regime Tributário', ['Simples Nacional', 'Simples Nacional – excesso de sublimite de receita bruta', 'Regime Normal', 'MEI - Micro Empreendedor Individual']),
  t('CNAE', 'medio', { junto: true }),
  { lista: 'Inscrição Estadual ST', colunas: [{ rotulo: 'UF', opcoes: UFS }, { rotulo: 'Inscrição Estadual' }] },
  pc('Alíquota ISSQN', { secao: 'Alíquotas Diversas' }), pc('Alíquota IRRF', { junto: true }),
  pc('Alíquota INSS'), pc('Alíquota PIS', { junto: true }),
  pc('Alíquota COFINS'), pc('Alíquota Retenção CSLL', { junto: true }),
  pc('Alíquota PIS Retenção'), pc('Alíquota COFINS Retenção', { junto: true }),
  pc('Alíquota Simples Nacional'),
  t('Lista de Serv.LC 116/03', 'medio', { secao: 'Dados para NFE de Serviço' }), t('Código Tributação Município', 'medio', { junto: true }),
  t('NBS'), t('Código Tributação Nacional', 'medio', { junto: true }),
  t('Natureza Operação Dentro Município'), t('Natureza Operação Fora Município', 'medio', { junto: true }),
  t('Descrição Natureza Operação Dentro Município'), t('Descrição Natureza Operação Fora Município', 'medio', { junto: true }),
  op('Regime Especial de Tributação', ['Microempresa Municipal', 'Estimativa', 'Sociedade de Profissionais', 'Cooperativa', 'Microempresário Individual (MEI)',
    'Microempresário e Empresa de Pequeno Porte (ME EPP)']),
  { rotulo: 'Valor IR Dispensado de Retenção', tipo: 'moeda' }, { rotulo: 'Valor PIS/COFINS/CSLL Dispensado de Retenção', tipo: 'moeda', junto: true },
  { rotulo: 'Contribuinte IPI', tipo: 'radio', opcoes: SIM_NAO, secao: 'Outros Dados' },
  { rotulo: 'Optante ROT ST', tipo: 'radio', opcoes: SIM_NAO }, t('MIRC', 'medio', { junto: true }),
  cx('Diminuir ICMS Próprio NF Entrada do Custo dos Produtos'), cx('Diminuir ICMS Próprio NF Entrada do Custo dos Produtos - Transferência', { junto: true }),
  cx('Incluir Despesas Acessórias na Base de Cálculo de ICMS'), cx('Utilizar Controle Crédito IPI Entrada Fornecedor', { junto: true }),
  cx('Não Somar ICMS ST no Custo do Produto'), cx('Não Somar e Diminuir ICMS ST no Custo do Produto', { junto: true }),
  cx('Não Somar IPI no Custo do Produto'), cx('Não Incluir Valor Frete Base ICMS (Nfe)', { junto: true }),
  cx('Enviar hash do responsável técnico'),
  t('CST CBS/IBS', 'medio', { secao: 'Reforma Tributária' }), t('Classificação Tributária CBS/IBS', 'medio', { junto: true }),
  cx('Regime Específicos'), cx('Regime Favorecido (ZFM e ALC)', { junto: true }),
  cx('Não Enviar Dados da Reforma Tributária'),
];
const PARAMETROS: Item[] = [
  op('Empresa Matriz', NOMES_EMPRESAS, 'medio', { secao: 'Configurações Gerais da Empresa' }), op('Fuso Horário', ['-02:00 (Verão)', '-03:00 (Normal)', '-04:00'], 'medio', { junto: true }),
  t('Horas Variação', 'curto'), op('Empresa Transferência', NOMES_EMPRESAS, 'medio', { junto: true }),
  op('Banco Referência', CONTAS), t('NIRE', 'medio', { junto: true }),
  t('Plano Contabilidade', 'medio', { secao: 'Configurações Contábeis e Financeiras' }),
  op('Banco Cheques Pré-datados (Emitidos)', CONTAS), op('Banco Cheques Pré-datados (Emitidos - Compensação)', CONTAS, 'medio', { junto: true }),
  op('Banco Cheques Pré-datados (Recebidos)', CONTAS), op('Banco Cheques Pré-datados (Recebidos - Compensação)', CONTAS, 'medio', { junto: true }),
  cx('Integração Contábil por Associados'),
  t('Preço Mínimo', 'medio', { secao: 'Configurações Comerciais', desabilitado: true, ajuda: 'As tabelas de preço ainda não estão no ERP (campo só leitura).' }),
  t('Tabela de Preço Padrão', 'medio', { junto: true, desabilitado: true, ajuda: 'As tabelas de preço ainda não estão no ERP (campo só leitura).' }),
  op('Código Cliente Consumidor Final', [...PESSOAS_EXEMPLO].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => p.nome)),
  op('Tipo Comissão', ['Regras de Faturamento', 'Regras de Faturamento Intervalo Valor', 'Regras de Faturamento Margem Tabela Preço', 'Regras de Pagamento',
    'Regras de Pagamento Intervalo Valor', 'Regras de Pagamento Margem Tabela Preço'], 'medio', { junto: true }),
  t('Número de Sequência Recibo', 'curto'), t('Espécie Padrão Transportador', 'medio', { junto: true }),
  t('Mensagem NF', 'cheio'),
  cx('Bloquear Notas com Formas de Pagamento Diferente'), cx('Calcular Redução Impostos NF', { junto: true }),
  cx('Bloquear Estoque Negativo', { secao: 'Configurações de Estoque' }), cx('Bloquear Estoque Disponível Pedido', { junto: true }),
  cx('Bloquear Estoque Disponível'), cx('Bloquear Estoque Negativo Pré-Venda', { junto: true }),
  cx('Bloquear Estoque Negativo Pedido'), cx('Bloquear Estoque Disponível Pré-Venda', { junto: true }),
  cx('Bloquear Estoque Negativo O.S.'), cx('Bloquear Estoque Disponível O.S.', { junto: true }),
  t('Descrição da Empresa', 'cheio', { secao: 'Dados para Impressão de Carta de Cobrança' }),
  t('Telefone da Carta'), t('E-mail da Carta', 'medio', { junto: true }),
  { rotulo: 'Mensagem Ordem de Entrega', tipo: 'longo', secao: 'Ordem de Entrega' },
];
const INTEGRACOES: Item[] = [
  t('Código no BMA Ponto', 'curto', { secao: 'Outros sistemas (do ERP)', ajuda: 'ver acervo, Empresas' }), t('Código na folha (SCI/Planacon)', 'curto', { junto: true }),
];
const ABAS: Array<[string, Item[]]> = [
  ['Principal', PRINCIPAL], ['Setores', [{ lista: 'Setores', colunas: cols('Descrição'), inicial: 'setores' }]], ['Responsável', RESPONSAVEL],
  ['NFe | NFSe', NFE], ['Fiscal', FISCAL], ['Parâmetros', PARAMETROS], ['Naturezas', []], ['Integrações', INTEGRACOES],
];

const valoresDe = (e: EmpresaCadastro | null): Record<string, string> => (e ? {
  Tipo: e.tipo === 'F' ? 'Física' : 'Jurídica', Descrição: e.nome, 'Abrev. Empresa': e.abreviatura, 'Razão Social': e.razaoSocial, CNPJ: e.cnpj,
  Cidade: e.cidade, 'Banco Referência': e.bancoReferencia,
} : { Tipo: 'Jurídica' });

/** Aba Naturezas: as naturezas de operação, para marcar as que ficam bloqueadas para esta empresa. */
function AbaNaturezas() {
  return (
    <div className="fc-linha">
      <div className="fc-controle largo" style={{ gridColumn: '1 / -1', display: 'block' }}>
        <p>Selecione as Naturezas que deseja BLOQUEAR para esta empresa:</p>
        <table className="grade compacta">
          <thead><tr><th className="marcar" /><th className="num">Código</th><th>Naturezas de Operação</th></tr></thead>
          <tbody>
            {NATUREZAS.map((n) => (
              <tr key={n.codigo}><td className="marcar"><input type="checkbox" aria-label={`Bloquear ${n.descricao}`} /></td><td className="num">{n.codigo}</td><td>{n.descricao}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Ficha({ empresa: e }: { empresa: EmpresaCadastro | null }) {
  const navigate = useNavigate();
  const [aba, setAba] = useState(ABAS[0][0]);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  const valores = valoresDe(e);
  const iniciais: Record<string, string[][]> = { setores: (e?.setores ?? []).map((s) => [s]) };
  const listaInicial = (l: Lista) => (l.inicial ? iniciais[l.inicial] : undefined);
  const gravar = (form: HTMLFormElement) => {
    const indice = [...form.querySelectorAll<HTMLInputElement>('input[name="Tipo"]')].findIndex((i) => i.checked);
    const problema = conferirEmpresa({ tipo: ['F', 'J'][indice] ?? '', nome: (form.querySelector('[aria-label="Descrição"]') as HTMLInputElement | null)?.value ?? '' });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${e ? 'a empresa seria gravada' : 'a empresa nova entraria'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_EMPRESAS}</div>
      {e && <div className="ficha-titulo">{e.id} - {e.nome}</div>}
      <form className="ficha-cad negrito" onSubmit={(ev) => { ev.preventDefault(); gravar(ev.currentTarget); }}>
        <div className="fc-linha">
          <div className="fc-rotulo">Código:</div>
          <div className="fc-controle"><input className="campo medio" aria-label="Código" value={e ? String(e.id) : ''} readOnly /></div>
          <div className="fc-rotulo par">Tipo:</div>
          <div className="fc-controle">
            <div className="opcoes">
              {['Física', 'Jurídica'].map((o) => <label key={o} className="opcao"><input type="radio" name="Tipo" defaultChecked={valores.Tipo === o} /> {o}</label>)}
            </div>
          </div>
        </div>
        <div className="abas empresa-abas" role="tablist" aria-label="Abas do cadastro">
          {ABAS.map(([nome]) => (
            <button key={nome} type="button" role="tab" aria-selected={aba === nome} className={`aba${aba === nome ? ' ativa' : ''}`} onClick={() => setAba(nome)}>{nome}</button>
          ))}
        </div>
        {/* Todas as abas ficam montadas (só escondidas), para o que foi digitado não sumir ao trocar de aba. */}
        {ABAS.map(([nome, itens]) => (
          <div key={nome} className="fc-aba" hidden={aba !== nome} role="tabpanel">
            {montar(itens).map((linha, n) => (ehLista(linha)
              ? <ListaFicha key={linha.lista} lista={linha} inicial={listaInicial(linha)} />
              : <LinhaFicha key={linha[0][0].rotulo + n} linha={linha} valores={valores} especiais={{}} />))}
            {nome === 'Naturezas' && <AbaNaturezas />}
          </div>
        ))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/empresas/novo')}>Novo</button>
          <button className="btn" type="button" disabled={!e} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/empresas')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}

export default function ErpEmpresaPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const empresa = id === 'novo' ? null : empresaCadastro(id);
  useTituloPagina('Cadastro de Empresas');
  if (id !== 'novo' && !empresa) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Empresa não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/empresas')}>Consultar</button></div>
      </div>
    );
  }
  // key: trocar de empresa (ou Novo) recomeça a ficha.
  return <Ficha key={id} empresa={empresa} />;
}
