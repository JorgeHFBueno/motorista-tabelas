import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_SITUACOES, conferirSituacao, situacaoTituloExemplo } from './situacoesTituloExemplo';

// /erp/situacoes-titulo/:id: Cadastro de Situação de Títulos, como a ficha do cadastro "situacoes_titulo" do ERP do Samuel:
// Código, Descrição, Abreviatura, "Situação padrão do título novo" (o título novo nasce com ela) e Ativo. `novo` abre vazio
// (ativo). Gravar confere como o ERP (Descrição obrigatória, Abreviatura até 6) e só avisa; Excluir só avisa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Abreviatura', largura: 'curto' },
  { rotulo: 'Situação padrão do título novo', tipo: 'caixa' },
  { rotulo: 'Ativo', tipo: 'caixa' },
];

export default function ErpSituacaoTituloPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const s = novo ? null : situacaoTituloExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Situação de Títulos');
  if (!novo && !s) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Situação não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = s
    ? { Código: String(s.id), Descrição: s.descricao, Abreviatura: s.abreviatura, 'Situação padrão do título novo': s.padrao ? 'Sim' : '', Ativo: s.ativo ? 'Sim' : '' }
    : { Ativo: 'Sim' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirSituacao({ descricao: campo('Descrição'), abreviatura: campo('Abreviatura') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a situação nova entraria' : 'a situação seria gravada'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_SITUACOES}</div>
      {/* key: trocar de situação (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/situacoes-titulo/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/situacoes-titulo')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
