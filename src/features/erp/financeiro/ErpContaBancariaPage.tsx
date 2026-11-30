import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { EMPRESAS, moeda } from '../estoques/estoquesExemplo';
import { LinhaFicha } from '../FichaCampos';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';
import {
  AVISO_CONTAS_BANCARIAS, conferirContaBancaria, contaBancariaExemplo, CONTAS_BANCARIAS_EXEMPLO, saldoContaBancaria, TIPOS_CONTA_BANCARIA,
} from './contasBancariasExemplo';
import { PLANO_CONTAS_EXEMPLO } from './planoContasExemplo';

// /erp/contas-bancarias/:id: Cadastro de Bancos/Caixa (CD_Bancos do Elevor), como a ficha do cadastro "bancos" do ERP do Samuel:
// Código, Descrição, Empresa Padrão, Nro.Banco/Agência/Conta com os dígitos, Saldo (só leitura: a soma dos movimentos), Plano
// Contas, Período Limite Lançamentos, Texto, Mensagem Recibo, Tipo, Seq. Nosso Nro., Convênio Febraban, as marcas, Dados para
// Conciliação Bancária e Ativo, e as seções de cobrança, Opções Emissão e Opções Impressão de Cheques (no Elevor as duas últimas
// abrem por botão; aqui ficam abertas). `novo` abre com os padrões do ERP (Banco(Conta Corrente), Ambos, ativo, layout 040/020).
// Gravar confere como o ERP (Descrição e Tipo) e só avisa; Excluir só avisa. Fora, como no ERP do Samuel: as seções de certificado,
// CSR, webhook e upload do Elevor (API do banco). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CONTAS = CONTAS_BANCARIAS_EXEMPLO.map((c) => c.descricao);
const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Empresa Padrão', tipo: 'opcoes', opcoes: EMPRESAS.map((e) => e.nome), largura: 'medio', ajuda: 'vazio = livre para as três' },
  { rotulo: 'Nro.Banco', largura: 'curto' },
  { rotulo: 'Dígito do banco', largura: 50, anexo: '-' },
  { rotulo: 'Agência', largura: 'curto' },
  { rotulo: 'Dígito da agência', largura: 50, anexo: '-' },
  { rotulo: 'Conta', largura: 'curto', junto: true },
  { rotulo: 'Dígito da conta', largura: 50, anexo: '-' },
  { rotulo: 'Saldo', largura: 'curto', desabilitado: true },
  { rotulo: 'Plano Contas', tipo: 'opcoes', opcoes: PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`), largura: 'medio' },
  { rotulo: 'Período Limite Lançamentos', tipo: 'data', ajuda: 'fora deste período a conta não aceita lançamento (mês fechado)' },
  { rotulo: 'Lançamentos até', tipo: 'data', anexo: 'à' },
  { rotulo: 'Texto', tipo: 'longo' },
  { rotulo: 'Mensagem Recibo', tipo: 'longo' },
  { rotulo: 'Tipo', tipo: 'radio', opcoes: TIPOS_CONTA_BANCARIA },
  { rotulo: 'Seq. Nosso Nro.', largura: 'curto' },
  { rotulo: 'Nro. Convênio Febraban', largura: 'curto', junto: true },
  { rotulo: 'Integrar PDV', tipo: 'caixa' },
  { rotulo: 'Plano Contas Integração', largura: 'curto', junto: true },
  { rotulo: 'Emite Boleto', tipo: 'caixa' },
  { rotulo: 'Controlar Fechamento de Caixa', tipo: 'caixa' },
  { rotulo: 'Dados para Conciliação Bancária', tipo: 'radio', opcoes: ['Ambos', 'Arquivo', 'Buscar Extrato Via API'] },
  { rotulo: 'Utilizar Pix', tipo: 'caixa' },
  { rotulo: 'Ativo', tipo: 'caixa' },
  { rotulo: 'Descrição Cedente', largura: 'medio', secao: 'Campos Específicos - Cobrança/Pagamento' },
  { rotulo: 'CNPJ Cedente', largura: 'curto', junto: true },
  { rotulo: 'Endereço Cedente', largura: 'medio' },
  { rotulo: 'Banco p/ Liquidação de Retornos', tipo: 'opcoes', opcoes: CONTAS, largura: 'medio', ajuda: 'Conta onde caem as liquidações do arquivo de retorno (vazio = esta conta).' },
  { rotulo: 'Tipo Comunicação', tipo: 'radio', opcoes: ['Arquivo CNAB', 'API'], secao: 'Campos Específicos - Cobrança' },
  { rotulo: 'Habilitar download XML NFE ao gerar arquivo de remessa', tipo: 'caixa' },
  { rotulo: 'Aceite', largura: 50 },
  { rotulo: 'Código Cedente', largura: 'curto', junto: true },
  { rotulo: 'Código Desconto', largura: 50 },
  { rotulo: 'Desconto %', tipo: 'percentual', largura: 'curto', junto: true },
  { rotulo: 'Código Juros Mora', largura: 50 },
  { rotulo: 'Valor Juros Mora Dia', tipo: 'moeda', junto: true },
  { rotulo: 'Multa', tipo: 'percentual', largura: 'curto' },
  { rotulo: 'Código Protesto', largura: 50 },
  { rotulo: 'Número Dias Protesto', largura: 'curto', junto: true },
  { rotulo: 'Carteira', largura: 'curto' },
  { rotulo: 'Convênio', largura: 'curto' },
  { rotulo: 'Sequência Arquivo', largura: 'curto' },
  { rotulo: 'Versão Layout', tipo: 'opcoes', opcoes: ['040', '103'], largura: 'curto' },
  { rotulo: 'Versão Layout Lote', tipo: 'opcoes', opcoes: ['020', '060'], largura: 'curto' },
  { rotulo: 'Código Liquidação', largura: 'curto', ajuda: 'Código de ocorrência do retorno que conta como liquidação.' },
  { rotulo: 'Taxa Boleto', tipo: 'moeda', secao: 'Opções Emissão' },
  { rotulo: 'Emissor Boleto', tipo: 'opcoes', opcoes: ['Seleciona na Emissão', 'Banco Emite', 'Cedente Emite'], largura: 'medio' },
  { rotulo: 'Extensão do Arquivo', tipo: 'opcoes', opcoes: ['CRM', 'REM', 'TXT'], largura: 'curto', ajuda: 'Extensão do arquivo de remessa.' },
  { rotulo: 'Emissão Protesto/Negativação', tipo: 'caixa' },
  { rotulo: 'Avalista', tipo: 'opcoes', opcoes: [...PESSOAS_EXEMPLO].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => p.nome), largura: 'medio' },
  { rotulo: 'Layout Cheque', tipo: 'opcoes', opcoes: ['Banco do Brasil', 'Sicredi', 'Bematech DP-20'], largura: 'curto', secao: 'Opções Impressão de Cheques' },
];
/** Os padrões do ERP para os campos de escolha (os do novo e os que a conta de exemplo não tem). */
const PADROES: Record<string, string> = {
  Tipo: 'Banco(Conta Corrente)', 'Dados para Conciliação Bancária': 'Ambos', Ativo: 'Sim', 'Tipo Comunicação': 'Arquivo CNAB', 'Versão Layout': '040',
  'Versão Layout Lote': '020', 'Emissor Boleto': 'Seleciona na Emissão', 'Extensão do Arquivo': 'CRM',
};

export default function ErpContaBancariaPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const c = novo ? null : contaBancariaExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Bancos/Caixa');
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Conta de Bancos/Caixa não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = c ? {
    ...PADROES, Código: String(c.id), Descrição: c.descricao, 'Empresa Padrão': EMPRESAS.find((e) => e.id === c.empresa)?.nome ?? '',
    'Nro.Banco': c.banco, 'Dígito do banco': c.bancoDigito, Agência: c.agencia, 'Dígito da agência': c.agenciaDigito, Conta: c.conta, 'Dígito da conta': c.contaDigito,
    Saldo: moeda(saldoContaBancaria(c.descricao)), 'Período Limite Lançamentos': c.lancamentosDe, 'Lançamentos até': c.lancamentosAte, Texto: c.texto,
    'Mensagem Recibo': c.mensagemRecibo, Tipo: c.tipo, 'Dados para Conciliação Bancária': c.dadosConciliacao, Ativo: c.ativo ? 'Sim' : '',
    ...Object.fromEntries(c.marcas.map((m) => [m, 'Sim'])),
  } : { ...PADROES, Saldo: moeda(0) };
  const gravar = (form: HTMLFormElement) => {
    const descricao = (form.querySelector('[aria-label="Descrição"]') as HTMLInputElement | null)?.value ?? '';
    const indice = [...form.querySelectorAll<HTMLInputElement>('input[name="Tipo"]')].findIndex((i) => i.checked);
    const problema = conferirContaBancaria({ descricao, tipo: TIPOS_CONTA_BANCARIA[indice] ?? '' });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a conta nova entraria' : 'a conta seria gravada'} no cadastro de Bancos/Caixa.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONTAS_BANCARIAS}</div>
      {/* key: trocar de conta (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad conta-bancaria-ficha" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/contas-bancarias/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
