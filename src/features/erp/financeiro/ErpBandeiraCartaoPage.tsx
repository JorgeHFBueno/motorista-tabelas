import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { LinhaFicha } from '../FichaCampos';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';
import {
  AVISO_BANDEIRAS, bandeiraExemplo, CASAS_TAXA, conferirBandeira, MARCAS_BANDEIRA, SITUACOES_BANDEIRA, TIPOS_CONTAS_RECEBER, TIPOS_TRANSACAO,
} from './bandeirasCartaoExemplo';
import { PLANO_CONTAS_EXEMPLO } from './planoContasExemplo';
import { BANCOS } from './titulosExemplo';

// /erp/bandeiras-cartao/:id: Cadastro de Bandeiras de Cartão (CD_BandeirasCartao do Elevor), como a ficha do cadastro
// "bandeiras_cartao" do ERP do Samuel (rótulos em negrito): Código e Situação, Nome do Cartão, Integrador, Empresa,
// Administradora, as marcas, Tipo de Contas a Receber, Tipo de Transação Permitida, Banco Vinculado, Plano de Contas das Taxas
// e as seções Débito e Crédito. `novo` abre com os padrões do ERP (Ativo, Gerar Financeiro, Todos, Truncar). Gravar confere
// como o ERP e só avisa; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const fmt = (v: number | null) => (v === null ? '' : v.toLocaleString('pt-BR', { maximumFractionDigits: 4 }));
const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: SITUACOES_BANDEIRA, largura: 'medio', junto: true },
  { rotulo: 'Nome do Cartão', largura: 'cheio' },
  { rotulo: 'Integrador', tipo: 'opcoes', opcoes: ['Pix'], largura: 'cheio' },
  { rotulo: 'Empresa', tipo: 'opcoes', opcoes: EMPRESAS.map((e) => e.nome), largura: 'cheio' },
  { rotulo: 'Administradora do Cartão', tipo: 'opcoes', opcoes: [...PESSOAS_EXEMPLO].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => p.nome), largura: 'cheio' },
  { rotulo: MARCAS_BANDEIRA[0], tipo: 'caixa' },
  { rotulo: MARCAS_BANDEIRA[1], tipo: 'caixa', junto: true },
  { rotulo: MARCAS_BANDEIRA[2], tipo: 'caixa' },
  { rotulo: 'Tipo de Contas a Receber', tipo: 'radio', opcoes: TIPOS_CONTAS_RECEBER },
  { rotulo: 'Tipo de Transação Permitida', tipo: 'radio', opcoes: TIPOS_TRANSACAO },
  { rotulo: MARCAS_BANDEIRA[3], tipo: 'caixa' },
  { rotulo: 'Banco Vinculado', tipo: 'opcoes', opcoes: BANCOS, largura: 'cheio' },
  { rotulo: 'Plano de Contas das Taxas', tipo: 'opcoes', opcoes: PLANO_CONTAS_EXEMPLO.filter((c) => c.analitica).map((c) => `${c.classificacao} - ${c.descricao}`), largura: 'cheio' },
  { rotulo: 'Dias para Recebimento', largura: 'cheio', secao: 'Débito' },
  { rotulo: '% Taxa Adm.', tipo: 'percentual', largura: 'curto' },
  { rotulo: 'Dias para Recebimento (Intervalo Parcelas)', largura: 'cheio', secao: 'Crédito' },
  { rotulo: MARCAS_BANDEIRA[4], tipo: 'caixa' },
  { rotulo: 'Método para Limitação de Casas Decimais da Taxa', tipo: 'radio', opcoes: CASAS_TAXA },
  { rotulo: '% Taxa Adm. Crédito', tipo: 'percentual', largura: 'curto' },
];

export default function ErpBandeiraCartaoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const b = novo ? null : bandeiraExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Bandeiras de Cartão');
  if (!novo && !b) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Bandeira não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = b ? {
    Código: String(b.id), Situação: b.situacao, 'Nome do Cartão': b.descricao, Integrador: b.integrador, Empresa: EMPRESAS.find((e) => e.id === b.empresa)?.nome ?? '',
    'Administradora do Cartão': b.administradora, ...Object.fromEntries(b.marcas.map((m) => [m, 'Sim'])), 'Tipo de Contas a Receber': b.contasReceber,
    'Tipo de Transação Permitida': b.transacao, 'Banco Vinculado': b.banco, 'Plano de Contas das Taxas': b.planoTaxas,
    'Dias para Recebimento': b.diasDebito === null ? '' : String(b.diasDebito), '% Taxa Adm.': fmt(b.taxaDebito),
    'Dias para Recebimento (Intervalo Parcelas)': b.diasCredito === null ? '' : String(b.diasCredito), '% Taxa Adm. Crédito': fmt(b.taxaCredito),
    'Método para Limitação de Casas Decimais da Taxa': b.casasTaxa,
  } : {
    Situação: 'Ativo', 'Tipo de Contas a Receber': 'Gerar Financeiro', 'Tipo de Transação Permitida': 'Todos',
    'Método para Limitação de Casas Decimais da Taxa': 'Truncar no segundo dígito decimal',
  };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirBandeira({
      descricao: campo('Nome do Cartão'), diasDebito: campo('Dias para Recebimento'), taxaDebito: campo('% Taxa Adm.'),
      diasCredito: campo('Dias para Recebimento (Intervalo Parcelas)'), taxaCredito: campo('% Taxa Adm. Crédito'),
    });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a bandeira nova entraria' : 'a bandeira seria gravada'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_BANDEIRAS}</div>
      {/* key: trocar de bandeira (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad negrito bandeira-ficha" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/bandeiras-cartao/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/bandeiras-cartao')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
