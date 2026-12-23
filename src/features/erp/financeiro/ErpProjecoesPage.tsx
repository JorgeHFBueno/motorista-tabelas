import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { excluirItemCatalogo, gravarItemCatalogo, mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { Opcoes } from '../estoques/campos';
import { data, hoje, moeda } from '../estoques/estoquesExemplo';
import { useIndicePessoas } from '../pessoas/pessoasErp';
import { gravarMovimento } from './bancosErp';
import { efetivada, FILTRO_PROJECOES, filtrarProjecoes, movimentoDaProjecao, tituloDaProjecao, type FiltroProjecoes, type Projecao } from './projecoesRegras';
import { gravarTitulo } from './titulosErp';
import { AVISO_TITULOS_REAL, opcao } from './titulosRegras';

// /erp/financeiro/projecoes: Projeções Fluxo de Caixa (FN_Projecoes do Elevor) com dados reais (erp-catalogos/projecoes, 2026-12-15;
// começa vazia: no Elevor a Ledur usou uma vez), como a consulta do ERP do Samuel: o que se espera pagar ou receber sem título lançado.
// Pendentes e Efetivados (as que já geraram título ou lançamento). Novo e a grade abrem a ficha (Lançamento de Projeções,
// /erp/cad/projecoes/:id). Gerar Títulos pede o tipo de documento e a situação e cria um título por projeção (erpTituloGravar);
// Gerar Bancos/Caixa pede a conta e lança cada uma na data dela (erpMovimentoGravar; só as já vencidas); as duas gravam o código do
// que geraram na projeção. Excluir Projeções apaga as pendentes marcadas. The Manuscript, 01_FIRESTORE/COLECOES/erp-catalogos.md.

type Painel = null | 'titulos' | 'bancos';

export default function ErpProjecoesPage() {
  useTituloPagina('Projeções Fluxo de Caixa');
  const navigate = useNavigate();
  const { itens, carregando, erro } = useItensCatalogo('projecoes');
  const empresas = useItensCatalogo('empresas').itens;
  const planos = useItensCatalogo('plano-contas').itens;
  const centros = useItensCatalogo('centros-custo').itens;
  const contas = useItensCatalogo('contas-bancarias').itens;
  const tiposDoc = useItensCatalogo('tipos-documento').itens;
  const situacoes = useItensCatalogo('situacoes-titulo').itens;
  const pessoas = useIndicePessoas().entradas;
  const [form, setForm] = useState<FiltroProjecoes>(FILTRO_PROJECOES);
  const [f, setF] = useState<FiltroProjecoes>(FILTRO_PROJECOES);
  const [mais, setMais] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [mensagem, setMensagem] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [painel, setPainel] = useState<Painel>(null);
  const [escolha, setEscolha] = useState({ tipoDocumento: '', situacao: '', conta: '' });
  const [ocupado, setOcupado] = useState(false);
  const projecoes = itens as Projecao[];
  const lista = useMemo(() => filtrarProjecoes(projecoes, f), [projecoes, f]);
  const selecionadas = lista.filter((p) => marcados.has(p.codigo));
  const pendentes = selecionadas.filter((p) => !efetivada(p));
  const tiposSelecionados = [...new Set(pendentes.map((p) => p.tipo))];
  const nomePessoa = (c: string) => pessoas.find((p) => p.codigo === c)?.nome ?? (c ? `cadastro ${c}` : '');
  const nomePlano = (c: string) => opcao(planos.find((x) => x.codigo === c)) || c;
  const total = (l: Projecao[]) => moeda(l.reduce((s, p) => s + Number(p.valor), 0));
  const mudar = (k: keyof FiltroProjecoes) => (v: string) => setForm((x) => ({ ...x, [k]: v }));
  const marcar = (c: string, sim: boolean) => setMarcados((m) => { const n = new Set(m); if (sim) n.add(c); else n.delete(c); return n; });
  const pesquisar = () => { setF(form); setMarcados(new Set()); setMensagem(null); setPainel(null); };
  const select = (k: keyof FiltroProjecoes, rotulo: string, opcoes: Array<Record<string, string>>, classe: string) => (
    <select className={`campo ${classe}`} aria-label={rotulo} value={form[k]} onChange={(e) => mudar(k)(e.target.value)}>
      <option value="" />{opcoes.map((o) => <option key={o.codigo} value={o.codigo}>{opcao(o)}</option>)}
    </select>
  );

  /** Grava, uma a uma, o que cada projeção gera; para no primeiro problema e diz o que já foi feito. */
  const gerar = async (tipo: 'titulos' | 'bancos') => {
    const dia = hoje();
    const pedidos = pendentes.map((p) => ({ p, pedido: tipo === 'titulos' ? tituloDaProjecao(p, escolha, dia) : movimentoDaProjecao(p, escolha.conta, dia) }));
    const problema = pedidos.find((x) => typeof x.pedido === 'string');
    if (problema) return setMensagem({ texto: problema.pedido as string, erro: true });
    setOcupado(true);
    const feitos: string[] = [];
    try {
      for (const { p, pedido } of pedidos) {
        const codigos = tipo === 'titulos' ? await gravarTitulo(null, pedido as Record<string, unknown>) : await gravarMovimento(pedido as Record<string, unknown>);
        await gravarItemCatalogo('projecoes', false, { ...p, [tipo === 'titulos' ? 'titulo' : 'movimento']: codigos[0] });
        feitos.push(`${p.codigo} → ${codigos[0]}`);
      }
      setMensagem({ texto: `${tipo === 'titulos' ? 'Títulos gerados' : 'Lançamentos no banco gerados'} (projeção → código): ${feitos.join(', ')}.` });
      setMarcados(new Set());
      setPainel(null);
    } catch (e) {
      setMensagem({ texto: `${feitos.length ? `Feitos antes do problema: ${feitos.join(', ')}. ` : ''}${mensagemDoErro(e)}`, erro: true });
    } finally {
      setOcupado(false);
    }
  };
  const excluir = async () => {
    setOcupado(true);
    const feitas: string[] = [];
    try {
      for (const p of pendentes) { await excluirItemCatalogo('projecoes', p.codigo); feitas.push(p.codigo); }
      setMensagem({ texto: `Projeções excluídas: ${feitas.join(', ')}.` });
      setMarcados(new Set());
    } catch (e) {
      setMensagem({ texto: `${feitas.length ? `Excluídas antes do problema: ${feitas.join(', ')}. ` : ''}${mensagemDoErro(e)}`, erro: true });
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_TITULOS_REAL}</div>
      <form className="prj-filtros" onSubmit={(e) => { e.preventDefault(); pesquisar(); }}>
        <div className="prj-linha">
          <span className="prj-rotulo">Empresa:</span>{select('empresa', 'Empresa', empresas, 'prj-empresa')}
          <span className="prj-rotulo">Período:</span>
          <input type="date" className="campo" aria-label="Período: de" value={form.de} onChange={(e) => mudar('de')(e.target.value)} /> à{' '}
          <input type="date" className="campo" aria-label="Período: até" value={form.ate} onChange={(e) => mudar('ate')(e.target.value)} />
          <Opcoes nome="efetivada" valor={form.efetivada} onChange={mudar('efetivada')} opcoes={[{ valor: 'nao', rotulo: 'Pendentes' }, { valor: 'sim', rotulo: 'Efetivados' }]} />
          <div className="prj-botoes">
            <button className="btn primario" type="submit">Pesquisar</button>
            <button data-grava className="btn" type="button" onClick={() => navigate('/erp/cad/projecoes/novo')}>Novo</button>
            <button className="btn" type="button" onClick={() => window.print()}><PrintOutlinedIcon /> Imprimir</button>
          </div>
        </div>
        <button type="button" className="link-botao" aria-expanded={mais} onClick={() => setMais((m) => !m)}>Mais Opções: {mais ? <ExpandLessIcon /> : <ExpandMoreIcon />}</button>
        {mais && (
          <div className="prj-mais">
            <div className="prj-linha"><span className="prj-rotulo">Tipo:</span>
              <Opcoes nome="tipo-projecao" valor={form.tipo} onChange={mudar('tipo')} opcoes={[{ valor: '', rotulo: 'Todos' }, { valor: 'P', rotulo: 'Pagar' }, { valor: 'R', rotulo: 'Receber' }]} />
            </div>
            <div className="prj-linha"><span className="prj-rotulo">Cliente:</span>
              <input className="campo prj-valor" aria-label="Código do cliente" inputMode="numeric" value={form.pessoa} onChange={(e) => mudar('pessoa')(e.target.value.replace(/\D/g, ''))} />
              <span className="muted small">{form.pessoa ? nomePessoa(form.pessoa) : ''}</span>
            </div>
            <div className="prj-linha"><span className="prj-rotulo">Conta:</span>{select('plano', 'Conta', planos.filter((x) => x.analitica === '1'), 'prj-w448')}</div>
            <div className="prj-linha"><span className="prj-rotulo">Centro de Custo:</span>{select('centro', 'Centro de Custo', centros, 'prj-w185')}</div>
            <div className="prj-linha"><span className="prj-rotulo">Valor:</span>
              <input className="campo prj-valor num" aria-label="Valor de" inputMode="decimal" value={form.valorDe} onChange={(e) => mudar('valorDe')(e.target.value)} /> a{' '}
              <input className="campo prj-valor num" aria-label="Valor até" inputMode="decimal" value={form.valorAte} onChange={(e) => mudar('valorAte')(e.target.value)} />
            </div>
          </div>
        )}
      </form>
      {erro && <div className="mensagem erro">{erro}</div>}
      {mensagem && <div className={`mensagem${mensagem.erro ? ' erro' : ''}`}>{mensagem.texto}</div>}
      <table className="grade prj-grade">
        <thead>
          <tr>
            <th className="prj-icone" /><th>Cod</th><th>Cliente</th><th>Número</th><th>Seq.</th><th>Data</th><th>Conta</th><th>Histórico</th><th className="num">Valor</th>
            {f.efetivada === 'sim' && <th>Gerou</th>}
            <th className="prj-marca">
              <input type="checkbox" aria-label="Marcar todas" checked={lista.length > 0 && lista.every((p) => marcados.has(p.codigo))}
                onChange={(e) => setMarcados(e.target.checked ? new Set(lista.map((p) => p.codigo)) : new Set())} />
            </th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.codigo}>
              <td className="prj-icone"><span className={`prj-tipo ${p.tipo === 'R' ? 'receber' : 'pagar'}`} title={p.tipo === 'R' ? 'Receber' : 'Pagar'}>{p.tipo}</span></td>
              <td><Link className="linha-link" to={`/erp/cad/projecoes/${p.codigo}`}>{p.codigo}</Link></td>
              <td><Link className="linha-link" to={`/erp/cad/projecoes/${p.codigo}`}>{nomePessoa(p.pessoa)}</Link></td>
              <td>{p.numero}</td><td>{p.sequencia}</td><td>{data(p.vencimento)}</td><td>{nomePlano(p.plano)}</td><td>{p.historico}</td>
              <td className="num">{moeda(Number(p.valor))}</td>
              {f.efetivada === 'sim' && <td>{p.titulo ? <Link className="linha-link" to={`/erp/titulos/${p.titulo}`}>Título {p.titulo}</Link> : `Lançamento ${p.movimento}`}</td>}
              <td className="prj-marca"><input type="checkbox" aria-label={`Marcar a projeção ${p.codigo}`} checked={marcados.has(p.codigo)} onChange={(e) => marcar(p.codigo, e.target.checked)} /></td>
            </tr>
          ))}
          {!lista.length && <tr><td colSpan={11} className="vazio">{carregando ? 'Carregando…' : 'Nenhuma projeção encontrada.'}</td></tr>}
        </tbody>
        {lista.length > 0 && (
          <tfoot><tr className="linha-total"><td colSpan={8}>Total ({lista.length})</td><td className="num">{total(lista)}</td><td colSpan={f.efetivada === 'sim' ? 2 : 1} /></tr></tfoot>
        )}
      </table>
      <div className="prj-acoes">
        <button data-grava className="btn" type="button" disabled={!pendentes.length || ocupado}
          onClick={() => (tiposSelecionados.length > 1 ? setMensagem({ texto: 'Para gerar títulos, marque só projeções a pagar ou só a receber.', erro: true }) : setPainel('titulos'))}>
          Gerar Títulos
        </button>
        <button data-grava className="btn" type="button" disabled={!pendentes.length || ocupado} onClick={() => setPainel('bancos')}>Gerar Bancos/Caixa</button>
        <button data-grava className="btn" type="button" disabled={!pendentes.length || ocupado} onClick={() => void excluir()}
          title="Exclui as pendentes marcadas (a efetivada não sai)">Excluir Projeções</button>
      </div>
      {painel && (
        <div className="mensagem prj-painel">
          {painel === 'titulos' ? (
            <>
              Gerar {pendentes.length} título(s) a {tiposSelecionados[0] === 'R' ? 'receber' : 'pagar'} ({total(pendentes)}), um por projeção, com o vencimento, o valor, a conta e o
              centro dela.{' '}
              <select className="campo" aria-label="Tipo de documento" value={escolha.tipoDocumento} onChange={(e) => setEscolha((x) => ({ ...x, tipoDocumento: e.target.value }))}>
                <option value="">Tipo de documento…</option>
                {tiposDoc.filter((d) => !d.tipo || d.tipo === tiposSelecionados[0]).map((d) => <option key={d.codigo} value={d.codigo}>{opcao(d)}</option>)}
              </select>{' '}
              <select className="campo" aria-label="Situação" value={escolha.situacao} onChange={(e) => setEscolha((x) => ({ ...x, situacao: e.target.value }))}>
                <option value="">Situação…</option>{situacoes.map((s) => <option key={s.codigo} value={s.codigo}>{opcao(s)}</option>)}
              </select>
            </>
          ) : (
            <>
              Lançar {pendentes.length} projeção(ões) ({total(pendentes)}) direto no banco, cada uma na data dela (só as que já venceram).{' '}
              <select className="campo" aria-label="Conta do banco ou caixa" value={escolha.conta} onChange={(e) => setEscolha((x) => ({ ...x, conta: e.target.value }))}>
                <option value="">Conta…</option>{contas.filter((c) => c.ativo === '1').map((c) => <option key={c.codigo} value={c.codigo}>{opcao(c)}</option>)}
              </select>
            </>
          )}
          <div className="botoes">
            <button data-grava type="button" className="btn primario" disabled={ocupado} onClick={() => void gerar(painel)}>Confirmar</button>
            <button type="button" className="btn" onClick={() => setPainel(null)}>Voltar</button>
          </div>
        </div>
      )}
    </div>
  );
}
