import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_SUBCENTROS, conferirCentro, SITUACOES_CENTRO, subcentroExemplo } from './centrosCustoExemplo';

// /erp/subcentros-custo/:id: Cadastro de Sub Centro de Custo (CD_SubCentrosCusto do Elevor), como a ficha do cadastro "subcentros_custo" do
// ERP do Samuel: Código, Descrição e Situação (os três estados do Elevor). `novo` abre em Ativo. Gravar confere
// como o ERP (o mesmo do centro: Descrição e Situação obrigatórias) e só avisa; Excluir só avisa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: SITUACOES_CENTRO, largura: 'medio' },
];

export default function ErpSubcentroCustoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const c = novo ? null : subcentroExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Sub Centro de Custo');
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Subcentro de custo não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = c
    ? { Código: String(c.id), Descrição: c.descricao, Situação: c.situacao }
    : { Situação: 'Ativo' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirCentro({ descricao: campo('Descrição'), situacao: campo('Situação') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'o subcentro de custo novo entraria' : 'o subcentro de custo seria gravado'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_SUBCENTROS}</div>
      {/* key: trocar de subcentro (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/subcentros-custo/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/subcentros-custo')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
