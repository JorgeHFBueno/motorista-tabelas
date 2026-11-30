import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_OBRAS, conferirFase, faseExemplo, TIPOS_FASE } from './obrasExemplo';

// /erp/fases-obra/:id: ficha do cadastro "fases_obra" do ERP do Samuel: Código, Descrição, Tipo (Pavimento, Fase ou SubFase) e
// Ativo. `novo` abre ativo. Gravar confere a Descrição e só avisa; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Tipo', tipo: 'radio', opcoes: TIPOS_FASE },
  { rotulo: 'Ativo', tipo: 'caixa' },
];

export default function ErpFaseObraPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const f = novo ? null : faseExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Fases da Obra');
  if (!novo && !f) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Fase não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/fases-obra')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = f ? { Código: String(f.id), Descrição: f.descricao, Tipo: f.tipo, Ativo: f.ativo ? 'Sim' : '' } : { Ativo: 'Sim' };
  const gravar = (form: HTMLFormElement) => {
    const problema = conferirFase((form.querySelector('[aria-label="Descrição"]') as HTMLInputElement | null)?.value ?? '');
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a fase nova entraria' : 'a fase seria gravada'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_OBRAS}</div>
      {/* key: trocar de fase (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/fases-obra/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/fases-obra')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
