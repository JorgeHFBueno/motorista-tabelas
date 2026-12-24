import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import AssignmentOutlinedIcon from '@mui/icons-material/AssignmentOutlined';
import SearchIcon from '@mui/icons-material/Search';
import '../erpElevor.css';
import { useItensCatalogo } from '../cadastros/catalogosErp';
import { AVISO_GRAVA, lerPosicaoEstoque, usePesquisa, useProdutosPorCodigo } from '../leituraErp';
import { useAcessoErp } from '../useAcessoErp';
import { TIPOS_ESTOQUE } from '../produtos/produtosRegras';
import { Linha, TabelaDivergencias } from './campos';
import { data } from './estoquesExemplo';
import { buscarContagens } from './estoquesErp';
import {
  AJUDA_STATUS, compararContagem, filtrarContagens, nomesDeEmpresas, SEM_POSICAO, statusDaContagem, TITULO_COMPARACAO, type ContagemErp, type FiltrosContagens,
} from './estoquesRegras';

// /erp/estoques/contagens: Consulta Contagem de Produtos/Volumes (CL_Volumes do Elevor) com dados reais (erp-contagens, 17 documentos) desde
// 2026-12-23, só consulta: Empresa, Código, Período e Usuário; grade Código, Data e Status com a caixa para marcar. "Listar
// Divergentes"/"não Divergentes" comparam o contado com a posição de estoque atual (e não com a do dia da contagem, e a tela diz isso).
// "Faturar Selecionados" (2026-12-24) abre a Emissão de Nota com o que foi contado, para quem grava notas. The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md.

const PADRAO: FiltrosContagens = { empresa: '', codigo: '', de: '', ate: '', usuario: '' };
const comparar = async ({ contagens, divergentes }: { contagens: ContagemErp[]; divergentes: boolean }) => {
  const posicao = await lerPosicaoEstoque();
  return { divergentes, semPosicao: !posicao.length, linhas: contagens.flatMap((c) => compararContagem(c, posicao)).filter((l) => (l.diferenca !== 0) === divergentes) };
};

export default function ErpContagensPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FiltrosContagens>(PADRAO);
  const [aplicado, setAplicado] = useState<FiltrosContagens>(PADRAO);
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [mostrarLista, setMostrarLista] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const { produtos } = useProdutosPorCodigo();
  const { resultado: contagens, carregando, erro, pesquisar: ler } = usePesquisa(buscarContagens);
  const comparacao = usePesquisa(comparar);
  useEffect(() => { ler(undefined); }, [ler]);
  const podeFaturar = useAcessoErp('/erp/notas/emissao').grava;
  const campo = (chave: keyof FiltrosContagens) => ({ value: form[chave], onChange: (e: { target: { value: string } }) => setForm((f) => ({ ...f, [chave]: e.target.value })) });

  const linhas = useMemo(() => filtrarContagens(contagens ?? [], aplicado), [contagens, aplicado]);
  const selecionadas = linhas.filter((c) => marcadas.includes(c.codigo));
  const todas = linhas.length > 0 && selecionadas.length === linhas.length;

  const faturar = () => {
    const problema = !selecionadas.length ? 'Marque as contagens na grade.' : new Set(selecionadas.map((c) => c.empresa)).size > 1 ? 'Marque contagens de uma empresa só: a nota é de uma empresa.' : '';
    if (problema) setMensagem(problema);
    else navigate(`/erp/notas/emissao?contagens=${selecionadas.map((c) => c.codigo).join(',')}`);
  };
  const listar = (divergentes: boolean) => {
    setMensagem(selecionadas.length ? '' : 'Marque as contagens na grade.');
    setMostrarLista(selecionadas.length > 0);
    if (selecionadas.length) comparacao.pesquisar({ contagens: selecionadas, divergentes });
  };
  const lista = mostrarLista && !comparacao.carregando ? comparacao.resultado : null;

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_GRAVA}</div>
      <form className="relatorio-elevor" onSubmit={(e) => { e.preventDefault(); setAplicado(form); setMarcadas([]); setMostrarLista(false); setMensagem(''); }}>
        <Linha rotulo="Empresa:" id="contagens-empresa">
          <select id="contagens-empresa" className="campo cheio" {...campo('empresa')}>
            <option value="">Todas</option>{[...empresas].map(([codigo, nome]) => <option key={codigo} value={codigo}>{nome}</option>)}
          </select>
        </Linha>
        <Linha rotulo="Código:" id="contagens-codigo"><input id="contagens-codigo" className="campo curto" inputMode="numeric" {...campo('codigo')} /></Linha>
        <Linha rotulo="Período:" id="contagens-de">
          <input id="contagens-de" type="date" className="campo" {...campo('de')} /> a <input type="date" className="campo" aria-label="Período: até" {...campo('ate')} />
        </Linha>
        <Linha rotulo="Usuário:" id="contagens-usuario">
          <input id="contagens-usuario" className="campo curto" inputMode="numeric" title="O código do usuário no Elevor (os usuários não foram importados)" {...campo('usuario')} />
        </Linha>
        <div className="botoes">
          <button className="btn primario" type="submit"><SearchIcon /> Pesquisar</button>
          <button data-grava className="btn" type="button" onClick={() => navigate('/erp/estoques/contagens/nova')}><AddCircleOutlineIcon /> Novo</button>
          <button className="btn" type="button" disabled={comparacao.carregando} title="Compara com a posição de estoque atual" onClick={() => listar(false)}>Listar não Divergentes</button>
          <button className="btn" type="button" disabled={comparacao.carregando} title="Compara com a posição de estoque atual" onClick={() => listar(true)}>Listar Divergentes</button>
          <button data-grava className="btn" type="button" disabled title="Abra a contagem: o estoque se atualiza nela, uma de cada vez.">Atualizar Estoque</button>
          {podeFaturar && <button className="btn" type="button" title="Abre a Emissão de Nota com os produtos contados" onClick={faturar}>Faturar Selecionados</button>}
        </div>
      </form>

      <div className="consulta-cad">
        {mensagem && <div className="mensagem">{mensagem}</div>}
        <table className="grade">
          <thead>
            <tr>
              <th className="marcar">
                <input type="checkbox" aria-label="Marcar todas" checked={todas} onChange={(e) => setMarcadas(e.target.checked ? linhas.map((c) => c.codigo) : [])} />
              </th>
              <th>Código</th><th>Data</th><th>Empresa</th><th>Estoque</th><th className="num">Itens</th><th title={AJUDA_STATUS}>Status</th><th className="icone-linha" />
            </tr>
          </thead>
          <tbody>
            {linhas.map((c) => (
              <tr key={c.codigo}>
                <td className="marcar">
                  <input type="checkbox" aria-label={`Marcar contagem ${c.codigo}`} checked={marcadas.includes(c.codigo)}
                    onChange={(e) => setMarcadas((m) => (e.target.checked ? [...m, c.codigo] : m.filter((x) => x !== c.codigo)))} />
                </td>
                <td><Link className="linha-link" to={`/erp/estoques/contagens/${c.codigo}`}>{c.codigo}</Link></td>
                <td>{data(c.data)}</td>
                <td>{empresas.get(c.empresa) ?? c.empresa}</td>
                <td>{TIPOS_ESTOQUE[c.tipoEstoque] ?? c.tipoEstoque}</td>
                <td className="num">{c.itens?.length ?? 0}</td>
                <td title={AJUDA_STATUS}>{statusDaContagem(c.status, c.codigo)}</td>
                <td className="icone-linha"><Link to={`/erp/estoques/contagens/${c.codigo}`} title="Abrir"><AssignmentOutlinedIcon /></Link></td>
              </tr>
            ))}
            {!linhas.length && <tr><td colSpan={8} className="vazio">{erro || (carregando || !contagens ? 'Carregando…' : 'Nenhuma contagem encontrada.')}</td></tr>}
          </tbody>
        </table>
        {mostrarLista && comparacao.carregando && <div className="mensagem">Lendo a posição de estoque…</div>}
        {mostrarLista && comparacao.erro && <div className="mensagem erro">{comparacao.erro}</div>}
        {lista?.semPosicao && <div className="mensagem erro">{SEM_POSICAO}</div>}
        {lista && !lista.semPosicao && (
          <TabelaDivergencias titulo={`Produtos ${lista.divergentes ? 'divergentes' : 'não divergentes'}, ${TITULO_COMPARACAO}`} linhas={lista.linhas} nome={(c) => produtos.get(String(c))} comContagem />
        )}
      </div>
    </div>
  );
}
