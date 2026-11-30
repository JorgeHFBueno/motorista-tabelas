import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_MEIOS, conferirMeio, FORMAS_PAGAMENTO, meioExemplo } from './meiosPagamentoExemplo';

// /erp/meios-pagamento/:id: Cadastro de Meios de Pagamento (CD_MeiosPagamento do Elevor), como a ficha do cadastro
// "meios_pagamento" do ERP do Samuel (rótulos em negrito): Ativo, Descrição, Abreviatura e Forma de Pagamento. `novo` abre com
// Boleto e ativo, os padrões do ERP. Gravar confere como o ERP e só avisa; Excluir só avisa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Ativo', tipo: 'caixa' },
  { rotulo: 'Descrição', largura: 'cheio' },
  { rotulo: 'Abreviatura', largura: 'cheio' },
  { rotulo: 'Forma de Pagamento', tipo: 'opcoes', opcoes: FORMAS_PAGAMENTO, largura: 'cheio' },
];

export default function ErpMeioPagamentoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const m = novo ? null : meioExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Meios de Pagamento');
  if (!novo && !m) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Meio de pagamento não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = m
    ? { Ativo: m.ativo ? 'Sim' : '', Descrição: m.descricao, Abreviatura: m.abreviatura, 'Forma de Pagamento': m.forma }
    : { Ativo: 'Sim', 'Forma de Pagamento': 'Boleto' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirMeio({ descricao: campo('Descrição'), abreviatura: campo('Abreviatura'), forma: campo('Forma de Pagamento') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'o meio de pagamento novo entraria' : 'o meio de pagamento seria gravado'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_MEIOS}</div>
      {/* key: trocar de meio (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad negrito meio-pagamento-ficha" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/meios-pagamento/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/meios-pagamento')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
