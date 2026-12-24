import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Campo } from '../camposFicha';
import { lerCampos } from '../cadastros/cadastroSimples';
import BotaoExcluir from '../cadastros/BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { LinhaFicha } from '../FichaCampos';
import { TIPOS_CONTA_BANCARIA } from './contasBancariasExemplo';
import {
  AVISO_CONTAS_REAL, CATALOGO_CONTAS, CATALOGO_PLANO_CONTAS, COMUNICACOES, conferirContaReal, DADOS_CONCILIACAO, EMISSORES_BOLETO, EXTENSOES_ARQUIVO,
  itemDaConta, opcoesComAtual, opcoesContas, opcoesPlanoContas, ROTULOS_CONTA as R, valoresConta, type ItemConta,
} from './contasBancariasReal';

// /erp/contas-bancarias/:id: Cadastro de Bancos/Caixa (CD_Bancos do Elevor), como a ficha do cadastro "bancos" do ERP do Samuel, com
// os dados reais do catálogo erp-catalogos/contas-bancarias (contasBancariasReal.ts): Código (o do Elevor; a conta nova recebe o
// seguinte ao gravar), Descrição, Empresa Padrão e Empresas (os códigos do Elevor), Nro.Banco/Agência/Conta com os dígitos, Saldo
// (não é do cadastro: vem dos movimentos), Plano Contas (as contas analíticas do erp-catalogos/plano-contas), Período Limite
// Lançamentos, Texto, Mensagem Recibo, Tipo, Seq. Nosso Nro., Convênio Febraban, as marcas, Dados para Conciliação Bancária e
// Ativo, e as seções de cobrança (com o Posto, do Sicredi) e Opções Emissão. A cobrança é a da família que o Elevor usa na conta
// (genérica ou a do banco). Saíram o Layout Cheque (0 em todas as contas, sem de-para) e, como no ERP do Samuel, as seções de
// certificado, CSR, webhook e upload do Elevor (API do banco): as credenciais de API e Pix ficam fora do ERP (decisão do
// responsável em 2026-12-08). `novo` abre com os padrões do ERP (Banco(Conta Corrente), Arquivo CNAB, Ambos, ativa, layout
// 040/020). Gravar vai para a Function erpCatalogoGravar; Excluir vale para o que nada usa (BotaoExcluir). The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function campos(plano: string[], contas: string[]): Campo[] {
  return [
    { rotulo: R.codigo, largura: 'curto', desabilitado: true },
    { rotulo: R.descricao, largura: 'medio' },
    { rotulo: R.empresa, largura: 'curto', ajuda: 'O código da empresa no Elevor (vazio = nenhuma).' },
    { rotulo: R.empresas, largura: 'curto', junto: true, ajuda: 'As empresas que usam a conta, pelos códigos do Elevor separados por / (ex.: 1/3); vazio = todas.' },
    { rotulo: R.banco, largura: 'curto' },
    { rotulo: R.bancoDigito, largura: 50, anexo: '-' },
    { rotulo: R.agencia, largura: 'curto' },
    { rotulo: R.agenciaDigito, largura: 50, anexo: '-' },
    { rotulo: R.conta, largura: 'curto', junto: true },
    { rotulo: R.contaDigito, largura: 50, anexo: '-' },
    { rotulo: R.saldo, largura: 'medio', desabilitado: true },
    { rotulo: R.planoContas, tipo: 'opcoes', opcoes: plano, largura: 'medio' },
    { rotulo: R.lancamentosDe, tipo: 'data', ajuda: 'fora deste período a conta não aceita lançamento (mês fechado)' },
    { rotulo: R.lancamentosAte, tipo: 'data', anexo: 'à' },
    { rotulo: R.texto, tipo: 'longo' },
    { rotulo: R.mensagemRecibo, tipo: 'longo' },
    { rotulo: R.tipo, tipo: 'radio', opcoes: TIPOS_CONTA_BANCARIA },
    { rotulo: R.nossoNumero, largura: 'curto' },
    { rotulo: R.convenioFebraban, largura: 'curto', junto: true },
    { rotulo: R.integrarPdv, tipo: 'caixa' },
    { rotulo: R.planoContasIntegracao, tipo: 'opcoes', opcoes: plano, largura: 'medio', junto: true },
    { rotulo: R.emiteBoleto, tipo: 'caixa' },
    { rotulo: R.controlarFechamentoCaixa, tipo: 'caixa' },
    { rotulo: R.dadosConciliacao, tipo: 'radio', opcoes: Object.values(DADOS_CONCILIACAO) },
    { rotulo: R.utilizarPix, tipo: 'caixa' },
    { rotulo: R.ativo, tipo: 'caixa' },
    { rotulo: R.descricaoCedente, largura: 'medio', secao: 'Campos Específicos - Cobrança/Pagamento' },
    { rotulo: R.cnpjCedente, largura: 'curto', junto: true },
    { rotulo: R.enderecoCedente, largura: 'medio' },
    { rotulo: R.bancoLiquidacao, tipo: 'opcoes', opcoes: contas, largura: 'medio', ajuda: 'Conta onde caem as liquidações do arquivo de retorno (vazio = esta conta).' },
    { rotulo: R.comunicacao, tipo: 'radio', opcoes: Object.values(COMUNICACOES), secao: 'Campos Específicos - Cobrança' },
    { rotulo: R.downloadXmlNfe, tipo: 'caixa' },
    { rotulo: R.aceite, largura: 50, ajuda: 'S ou N.' },
    { rotulo: R.codigoCedente, largura: 'curto', junto: true },
    { rotulo: R.posto, largura: 'curto', ajuda: 'O posto da cooperativa (Sicredi).' },
    { rotulo: R.codigoDesconto, largura: 50 },
    { rotulo: R.desconto, tipo: 'percentual', largura: 'curto', junto: true },
    { rotulo: R.codigoJurosMora, largura: 50 },
    { rotulo: R.jurosMoraDia, tipo: 'moeda', junto: true },
    { rotulo: R.multa, tipo: 'percentual', largura: 'curto' },
    { rotulo: R.codigoProtesto, largura: 50 },
    { rotulo: R.diasProtesto, largura: 'curto', junto: true },
    { rotulo: R.carteira, largura: 'curto' },
    { rotulo: R.convenio, largura: 'curto' },
    { rotulo: R.sequenciaArquivo, largura: 'curto' },
    { rotulo: R.versaoLayout, largura: 'curto', ajuda: 'A versão do layout do arquivo (ex.: 040 ou 103).' },
    { rotulo: R.versaoLayoutLote, largura: 'curto', ajuda: 'A versão do layout do lote (ex.: 020 ou 060).' },
    { rotulo: R.codigoLiquidacao, largura: 'curto', ajuda: 'Código de ocorrência do retorno que conta como liquidação.' },
    { rotulo: R.taxaBoleto, tipo: 'moeda', secao: 'Opções Emissão' },
    { rotulo: R.emissorBoleto, tipo: 'opcoes', opcoes: Object.values(EMISSORES_BOLETO), largura: 'medio' },
    { rotulo: R.extensaoArquivo, tipo: 'opcoes', opcoes: Object.values(EXTENSOES_ARQUIVO), largura: 'curto', ajuda: 'Extensão do arquivo de remessa.' },
    { rotulo: R.emissaoProtesto, tipo: 'caixa' },
    { rotulo: R.avalista, largura: 'curto', ajuda: 'O código do avalista em Clientes e Fornecedores.' },
  ];
}

function Ficha({ conta: c, contas, plano }: { conta: ItemConta | null; contas: ItemConta[]; plano: ItemConta[] }) {
  const navigate = useNavigate();
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  const [gravando, setGravando] = useState(false);
  const opcoes = { plano: opcoesPlanoContas(plano), contas: opcoesContas(contas, c?.codigo) };
  const valores = valoresConta(c, opcoes);
  // O valor atual entra nas opções (conta sintética ou fora do catálogo), para a escolha não se perder ao gravar.
  const lista = campos(opcoesComAtual(opcoesComAtual(opcoes.plano, valores[R.planoContas]), valores[R.planoContasIntegracao]),
    opcoesComAtual(opcoes.contas, valores[R.bancoLiquidacao]));
  const gravar = async (form: HTMLFormElement) => {
    const item = itemDaConta(lerCampos(form, lista));
    const problema = conferirContaReal(item);
    setErro(problema);
    setMensagem('');
    if (problema) return;
    setGravando(true);
    try {
      const gravado = await gravarItemCatalogo(CATALOGO_CONTAS, !c, item);
      if (c) setMensagem('Conta gravada.');
      else navigate(`/erp/contas-bancarias/${encodeURIComponent(gravado.codigo)}`, { state: { mensagem: 'Conta gravada.' } });
    } catch (e) {
      setErro(mensagemDoErro(e));
    } finally {
      setGravando(false);
    }
  };

  return (
    <form className="ficha-cad conta-bancaria-ficha" onSubmit={(e) => { e.preventDefault(); void gravar(e.currentTarget); }}>
      {montar(lista).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className="mensagem">{mensagem}</div>}
      <div className="botoes">
        <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
        <button data-grava className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias/novo')}>Novo</button>
        <BotaoExcluir catalogo={CATALOGO_CONTAS} chave={c?.codigo} nome={`a conta ${c?.codigo}`} consulta="/erp/contas-bancarias" ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
        <button className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias')}>Consultar</button>
      </div>
    </form>
  );
}

export default function ErpContaBancariaPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const contas = useItensCatalogo(CATALOGO_CONTAS);
  const plano = useItensCatalogo(CATALOGO_PLANO_CONTAS);
  useTituloPagina('Cadastro de Bancos/Caixa');
  const novo = id === 'novo';
  const c = novo ? null : contas.itens.find((i) => i.codigo === id) ?? null;
  const erro = contas.erro || plano.erro;
  if (contas.carregando || plano.carregando || erro) return <div className="erp-elevor"><div className="mensagem">{erro || 'Carregando…'}</div></div>;
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Conta de Bancos/Caixa não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/contas-bancarias')}>Consultar</button></div>
      </div>
    );
  }
  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONTAS_REAL}</div>
      {/* key: trocar de conta (ou Novo) recomeça os campos. */}
      <Ficha key={id} conta={c} contas={contas.itens} plano={plano.itens} />
    </div>
  );
}
