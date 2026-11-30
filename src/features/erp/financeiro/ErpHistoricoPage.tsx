import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_HISTORICOS, conferirHistorico, historicoExemplo } from './historicosExemplo';

// /erp/historicos/:id: Cadastro de Históricos (CD_Historicos do Elevor), como a ficha do cadastro "historicos" do ERP do Samuel:
// Código, Descrição e Ativo (o Ativo é do ERP; o Elevor só mostra Cod e Descrição). `novo` abre ativo. Gravar confere como o ERP
// (Descrição obrigatória, até 200 letras) e só avisa; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'cheio' },
  { rotulo: 'Ativo', tipo: 'caixa' },
];

export default function ErpHistoricoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const h = novo ? null : historicoExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Históricos');
  if (!novo && !h) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Histórico não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/historicos')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = h ? { Código: String(h.id), Descrição: h.descricao, Ativo: h.ativo ? 'Sim' : '' } : { Ativo: 'Sim' };
  const gravar = (form: HTMLFormElement) => {
    const problema = conferirHistorico((form.querySelector('[aria-label="Descrição"]') as HTMLInputElement | null)?.value ?? '');
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'o histórico novo entraria' : 'o histórico seria gravado'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_HISTORICOS}</div>
      {/* key: trocar de histórico (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/historicos/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/historicos')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
