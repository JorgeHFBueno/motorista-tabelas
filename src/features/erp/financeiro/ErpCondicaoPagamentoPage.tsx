import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { LinhaFicha } from '../FichaCampos';
import { AJUDA_CONDICOES, AVISO_CONDICOES, condicaoExemplo, conferirCondicao } from './condicoesPagamentoExemplo';

// /erp/condicoes-pagamento/:id: Cadastro de Condições de Pagamento (CD_Condicoes do Elevor), como a ficha do cadastro
// "condicoes_pagamento" do ERP do Samuel: Código e Ativo, Descrição, Empresa (vazio = vale para as três), Parcelas, Intervalo de
// Dias e Primeira Parcela (dias; campo do ERP). `novo` abre com os padrões do ERP (1 parcela, 30 e 30 dias, ativo). Gravar
// confere como o ERP e só avisa; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Ativo', tipo: 'caixa', junto: true },
  { rotulo: 'Descrição', largura: 'medio', ajuda: 'ex.: 30/60/90' },
  { rotulo: 'Empresa', tipo: 'opcoes', opcoes: EMPRESAS.map((e) => e.nome), largura: 'medio', ajuda: 'vazio = vale para as três' },
  { rotulo: 'Parcelas', largura: 'curto', ajuda: AJUDA_CONDICOES },
  { rotulo: 'Intervalo de Dias', largura: 'medio' },
  { rotulo: 'Primeira Parcela (dias)', largura: 'curto', ajuda: 'campo do ERP (no Elevor a primeira parcela vence no intervalo)' },
];

export default function ErpCondicaoPagamentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const c = novo ? null : condicaoExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Condições de Pagamento');
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Condição de pagamento não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = c ? {
    Código: String(c.id), Ativo: c.ativo ? 'Sim' : '', Descrição: c.descricao, Empresa: EMPRESAS.find((e) => e.id === c.empresa)?.nome ?? '',
    Parcelas: String(c.parcelas), 'Intervalo de Dias': String(c.intervalo), 'Primeira Parcela (dias)': String(c.primeira),
  } : { Ativo: 'Sim', Parcelas: '1', 'Intervalo de Dias': '30', 'Primeira Parcela (dias)': '30' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirCondicao({ descricao: campo('Descrição'), parcelas: campo('Parcelas'), intervalo: campo('Intervalo de Dias'), primeira: campo('Primeira Parcela (dias)') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a condição nova entraria' : 'a condição seria gravada'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CONDICOES}</div>
      {/* key: trocar de condição (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/condicoes-pagamento/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/condicoes-pagamento')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
