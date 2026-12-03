import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha, ListaFicha } from '../FichaCampos';
import { conferirCadastro, lerFicha, type DefCadastro, type Registro } from './cadastroSimples';
import { cadastroSimples } from './definicoesCadastros';

// /erp/cad/:cadastro/:id: a ficha de um cadastro simples (cadastroSimples.ts), como a FichaCadastro do ERP do Samuel: Código e os
// campos da definição (com abas quando houver), rótulos em negrito quando a definição pede. `novo` abre com os padrões do ERP.
// Gravar confere como o ERP (obrigatórios, tamanhos e faixas) e só avisa; Excluir só avisa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function Ficha({ def, registro: r }: { def: DefCadastro; registro: Registro | null }) {
  const navigate = useNavigate();
  const abas: Array<[string, Item[]]> = def.abas ?? [['', def.campos ?? []]];
  const [aba, setAba] = useState(abas[0][0]);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');
  useTituloPagina(def.tituloFicha);
  const valores = r ? { ...r.valores, Código: String(r.id) } : def.novo;
  const gravar = (form: HTMLFormElement) => {
    const problema = conferirCadastro(def, lerFicha(form, def));
    setErro(problema);
    const [o, gravado] = def.feminino ? ['a', 'gravada'] : ['o', 'gravado'];
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${r ? `${o} ${def.singular} seria ${gravado}` : `${o} ${def.singular} nov${o} entraria`} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{def.aviso}</div>
      <form className={`ficha-cad${def.negrito ? ' negrito' : ''}`} onSubmit={(e) => { e.preventDefault(); gravar(e.currentTarget); }}>
        <LinhaFicha linha={[[{ rotulo: 'Código', largura: 'curto', desabilitado: true }]]} valores={valores} especiais={{}} />
        {montar(def.topo ?? []).map((linha, n) => (ehLista(linha) ? null : <LinhaFicha key={`topo-${n}`} linha={linha} valores={valores} especiais={{}} />))}
        {def.abas && (
          <div className="abas cadastro-abas" role="tablist" aria-label="Abas do cadastro">
            {abas.map(([nome]) => (
              <button key={nome} type="button" role="tab" aria-selected={aba === nome} className={`aba${aba === nome ? ' ativa' : ''}`} onClick={() => setAba(nome)}>{nome}</button>
            ))}
          </div>
        )}
        {/* Todas as abas ficam montadas (só escondidas), para o que foi digitado não sumir ao trocar de aba. */}
        {abas.map(([nome, itens]) => (
          <div key={nome || 'campos'} className="fc-aba" hidden={aba !== nome} role={def.abas ? 'tabpanel' : undefined}>
            {montar(itens).map((linha, n) => (ehLista(linha)
              ? <ListaFicha key={linha.lista} lista={linha} inicial={linha.inicial ? r?.listas?.[linha.inicial] : undefined} />
              : <LinhaFicha key={linha[0][0].rotulo + n} linha={linha} valores={valores} especiais={{}} />))}
          </div>
        ))}
        {erro && <div className="mensagem erro">{erro}</div>}
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <div className="botoes">
          <button className="btn primario" type="submit">Gravar</button>
          <button className="btn" type="button" onClick={() => navigate(`/erp/cad/${def.id}/novo`)}>Novo</button>
          <button className="btn" type="button" disabled={!r} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>
          <button className="btn" type="button" onClick={() => navigate(def.consulta ?? `/erp/cad/${def.id}`)}>Consultar</button>
          {r && def.acoes?.filter((a) => !a.esconder?.(r)).map((a) => (
            <button key={a.rotulo} className="btn" type="button" onClick={() => { setErro(''); setMensagem(a.aviso); }}>{a.rotulo}</button>
          ))}
        </div>
      </form>
    </div>
  );
}

export default function ErpCadastroFichaPage() {
  const { cadastro = '', id = 'novo' } = useParams();
  const navigate = useNavigate();
  const def = cadastroSimples(cadastro);
  const registro = def && id !== 'novo' ? def.registros.find((x) => String(x.id) === id) ?? null : null;
  if (!def || (id !== 'novo' && !registro)) {
    return (
      <div className="erp-elevor">
        <div className="mensagem">{def ? 'Registro não encontrado.' : 'Cadastro não encontrado.'}</div>
        {def && <div className="botoes"><button className="btn" type="button" onClick={() => navigate(def.consulta ?? `/erp/cad/${def.id}`)}>Consultar</button></div>}
      </div>
    );
  }
  // key: trocar de cadastro ou de registro (ou Novo) recomeça a ficha.
  return <Ficha key={`${def.id}-${id}`} def={def} registro={registro} />;
}
