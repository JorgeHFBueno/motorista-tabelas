import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { ehLista, montar, type Item } from '../camposFicha';
import { LinhaFicha, ListaFicha } from '../FichaCampos';
import { conferirCadastro, itemDaFicha, lerFicha, type DefCadastro, type Registro } from './cadastroSimples';
import BotaoExcluir from './BotaoExcluir';
import { gravarItemCatalogo, mensagemDoErro, useCadastro } from './catalogosErp';
import { cadastroSimples } from './definicoesCadastros';

// /erp/cad/:cadastro/:id: a ficha de um cadastro simples (cadastroSimples.ts), como a FichaCadastro do ERP do Samuel: Código e os
// campos da definição (com abas quando houver), rótulos em negrito quando a definição pede. `novo` abre com os padrões do ERP.
// Gravar confere como o ERP (obrigatórios, tamanhos e faixas) e só avisa; Excluir só avisa. Cadastro com `real` (catalogosErp.ts):
// a chave fica no lugar do Código e não muda depois de gravada, o Gravar vai para a Function erpCatalogoGravar e Excluir vale para o que nada usa.
// The Manuscript, 03_APLICACAO_WEB/01_ROTAS_E_NAVEGACAO.md#erp.

function Ficha({ def, registro: r }: { def: DefCadastro; registro: Registro | null }) {
  const navigate = useNavigate();
  const real = def.real;
  // No catálogo real, a chave de um registro gravado não muda.
  const travarChave = (itens: Item[]) => (real && r ? itens.map((i) => (!ehLista(i) && i.rotulo === real.chave ? { ...i, desabilitado: true as const } : i)) : itens);
  const abas: Array<[string, Item[]]> = (def.abas ?? [['', def.campos ?? []]]).map(([nome, itens]) => [nome, travarChave(itens)]);
  const [gravando, setGravando] = useState(false);
  const [aba, setAba] = useState(abas[0][0]);
  // A ficha de um item recém-criado no catálogo real abre com a mensagem do Gravar (vinda pelo state da navegação).
  const vindo = useLocation().state as { mensagem?: string } | null;
  const [mensagem, setMensagem] = useState(vindo?.mensagem ?? '');
  const [erro, setErro] = useState('');
  useTituloPagina(def.tituloFicha);
  const valores = r ? { ...r.valores, Código: String(r.id) } : def.novo;
  const gravar = async (form: HTMLFormElement) => {
    const lidos = lerFicha(form, def);
    const problema = conferirCadastro(def, lidos);
    setErro(problema);
    const [o, gravado] = def.feminino ? ['a', 'gravada'] : ['o', 'gravado'];
    if (real) {
      setMensagem('');
      if (problema) return;
      setGravando(true);
      try {
        const item = await gravarItemCatalogo(real.catalogo, !r, itemDaFicha(def, lidos));
        const aviso = `${def.singular[0].toUpperCase()}${def.singular.slice(1)} ${gravado}.`;
        if (r) setMensagem(aviso);
        else navigate(`/erp/cad/${def.id}/${encodeURIComponent(item[real.campos[real.chave]])}`, { state: { mensagem: aviso } });
      } catch (e) {
        setErro(mensagemDoErro(e));
      } finally {
        setGravando(false);
      }
      return;
    }
    setMensagem(problema ? '' : `Demonstração: nada foi gravado. No ERP, ${r ? `${o} ${def.singular} seria ${gravado}` : `${o} ${def.singular} nov${o} entraria`} no cadastro.`);
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{def.aviso}</div>
      <form className={`ficha-cad${def.negrito ? ' negrito' : ''}`} onSubmit={(e) => { e.preventDefault(); if (!real?.soConsulta) void gravar(e.currentTarget); }}>
        {!real && <LinhaFicha linha={[[{ rotulo: 'Código', largura: 'curto', desabilitado: true }]]} valores={valores} especiais={{}} />}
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
          {!real?.soConsulta && (
            <>
              <button data-grava className="btn primario" type="submit" disabled={gravando}>{gravando ? 'Gravando…' : 'Gravar'}</button>
              <button data-grava className="btn" type="button" onClick={() => navigate(`/erp/cad/${def.id}/novo`)}>Novo</button>
              {real
                ? <BotaoExcluir catalogo={real.catalogo} chave={r ? String(r.id) : undefined} nome={`${def.feminino ? 'a' : 'o'} ${def.singular} ${r?.id}`} consulta={def.consulta ?? `/erp/cad/${def.id}`} ocupado={gravando} onErro={(x) => { setMensagem(''); setErro(x); }} />
                : <button data-grava className="btn" type="button" disabled={!r} onClick={() => { setErro(''); setMensagem('Demonstração: nada foi excluído.'); }}>Excluir</button>}
            </>
          )}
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
  const estado = useCadastro(cadastroSimples(cadastro));
  const def = estado?.def;
  if (estado && (estado.carregando || estado.erro)) {
    return <div className="erp-elevor"><div className="mensagem">{estado.erro || 'Carregando…'}</div></div>;
  }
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
