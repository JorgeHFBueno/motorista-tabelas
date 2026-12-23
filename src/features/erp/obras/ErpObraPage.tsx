import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { EMPRESAS } from '../estoques/estoquesExemplo';
import { LinhaFicha } from '../FichaCampos';
import { SUBCENTROS_EXEMPLO } from '../financeiro/centrosCustoExemplo';
import { PESSOAS_EXEMPLO } from '../pessoas/pessoasExemplo';
import { AVISO_OBRAS, conferirObra, obraExemplo } from './obrasExemplo';

// /erp/obras/:id: Cadastro de Obras do ERP do Samuel (cadastro "obras"; tela só do ERP): Código, Nome, Situação, Empresa, Cliente,
// Subcentro de custo, Sigla e Código da obra no Plannix e o Item no Friday (GESTÃO DE OBRAS; no ERP do Samuel, no monday). `novo`
// abre em Ativa. Gravar confere como o ERP (Nome e Situação obrigatórios, sigla até 20, código numérico) e só avisa — no painel a
// obra nasce no Friday; Excluir só avisa. The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

const CAMPOS: Item[] = [
  { rotulo: 'Código', largura: 'curto', desabilitado: true },
  { rotulo: 'Nome', largura: 'cheio' },
  { rotulo: 'Situação', tipo: 'opcoes', opcoes: ['Ativa', 'Inativa'], largura: 'curto' },
  { rotulo: 'Empresa', tipo: 'opcoes', opcoes: EMPRESAS.map((e) => e.nome), largura: 'medio' },
  { rotulo: 'Cliente', tipo: 'opcoes', opcoes: [...PESSOAS_EXEMPLO].sort((a, b) => a.nome.localeCompare(b.nome)).map((p) => `${p.nome} (${p.codigo})`), largura: 'cheio' },
  { rotulo: 'Subcentro de custo', tipo: 'opcoes', opcoes: SUBCENTROS_EXEMPLO.map((s) => s.descricao), largura: 'medio' },
  { rotulo: 'Sigla no Plannix', largura: 'medio' },
  { rotulo: 'Código da obra no Plannix', largura: 'curto' },
  { rotulo: 'Item no Friday (GESTÃO DE OBRAS)', largura: 'medio', ajuda: 'No ERP do Samuel era o item no monday; o monday foi aposentado e a obra nasce no Friday.' },
];

export default function ErpObraPage() {
  const { id = 'novo' } = useParams();
  const navigate = useNavigate();
  const novo = id === 'novo';
  const o = novo ? null : obraExemplo(id);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina('Cadastro de Obras');
  if (!novo && !o) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">Obra não encontrada.</div>
        <div className="botoes"><button className="btn" type="button" onClick={() => navigate('/erp/obras')}>Consultar</button></div>
      </div>
    );
  }
  const cliente = PESSOAS_EXEMPLO.find((p) => p.nome === o?.cliente);
  const valores: Record<string, string> = o ? {
    Código: String(o.id), Nome: o.nome, Situação: o.situacao === 'ativa' ? 'Ativa' : 'Inativa', Empresa: EMPRESAS.find((e) => e.id === o.empresa)?.nome ?? '',
    Cliente: cliente ? `${cliente.nome} (${cliente.codigo})` : '', 'Subcentro de custo': SUBCENTROS_EXEMPLO.find((s) => s.id === o.subcentro)?.descricao ?? '',
    'Sigla no Plannix': o.plannixSigla, 'Código da obra no Plannix': o.plannixCodigo === null ? '' : String(o.plannixCodigo), 'Item no Friday (GESTÃO DE OBRAS)': o.itemFriday,
  } : { Situação: 'Ativa' };
  const gravar = (form: HTMLFormElement) => {
    const campo = (rotulo: string) => (form.querySelector(`[aria-label="${rotulo}"]`) as HTMLInputElement | null)?.value ?? '';
    const problema = conferirObra({ nome: campo('Nome'), situacao: campo('Situação'), sigla: campo('Sigla no Plannix'), codigo: campo('Código da obra no Plannix') });
    setErro(problema);
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${novo ? 'a obra nova entraria' : 'a obra seria gravada'} no cadastro; no painel, a obra nasce no Friday (GESTÃO DE OBRAS).`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_OBRAS}</div>
      {/* key: trocar de obra (ou Novo) recomeça os campos. */}
      <form key={id} className="ficha-cad" onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        {montar(CAMPOS).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={n} linha={linha} valores={valores} especiais={{}} />))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button data-grava className="btn primario" type="submit">Gravar</button>
          <button data-grava className="btn" type="button" onClick={() => { setMensagem(''); setErro(''); navigate('/erp/obras/novo'); }}>Novo</button>
          <button data-grava className="btn" type="button" disabled={novo} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate('/erp/obras')}>Consultar</button>
        </div>
      </form>
    </div>
  );
}
