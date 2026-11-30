import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { LinhaFicha } from '../FichaCampos';
import { AVISO_CENTROS, centroExemplo, conferirCentro, SITUACOES_CENTRO } from './centrosCustoExemplo';

// /erp/centros-custo/:id: Cadastro de Centro de Custo (CD_CentrosCusto do Elevor), como a ficha do cadastro "centros_custo" do
// ERP do Samuel: Código, Empresa Padrão, Descrição e Situação (os três estados do Elevor). `novo` abre em Ativo. Gravar confere
// como o ERP e só avisa; Excluir só avisa. A lista de subcentros ligados (">> Adicionar" do Elevor) ficou de fora, como no ERP
// do Samuel. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Empresa Padrão', tipo: 'opcoes', opcoes: EMPRESAS.map((e) => e.nome), largura: 'medio' },
  { rotulo: 'Descrição', largura: 'medio' },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: SITUACOES_CENTRO, largura: 'medio' },
];

export default function ErpCentroCustoPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const c = novo ? null : centroExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Centro de Custo');
  if (!novo && !c) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Centro de custo não encontrado.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/centros-custo')}>Consultar</button></div>
      </div>
    );
  }
  const valores: Record<string, string> = c
    ? { Código: String(c.id), 'Empresa Padrão': EMPRESAS.find((e) => e.id === c.empresa)?.nome ?? '', Descrição: c.descricao, Situação: c.situacao }
    : { Situação: 'Ativo' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirCentro({ descricao: campo('Descrição'), situacao: campo('Situação') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'o centro de custo novo entraria' : 'o centro de custo seria gravado'} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_CENTROS}</div>
      {/* key: trocar de centro (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/centros-custo/novo'); }}>Novo</button>
          <button className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/centros-custo')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
