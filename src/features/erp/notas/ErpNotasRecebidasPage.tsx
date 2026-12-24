import { useEffect, useState } from 'react';
import SearchIcon from '@mui/icons-material/Search';
import { where } from 'firebase/firestore';
import { useTituloPagina } from '../../../components/cabecalhoPagina';
import '../erpElevor.css';
import { mensagemDoErro, useItensCatalogo } from '../cadastros/catalogosErp';
import { Linha } from '../estoques/campos';
import { data, moeda, num } from '../estoques/estoquesExemplo';
import { nomesDeEmpresas } from '../estoques/estoquesRegras';
import { AVISO_REAL, avisoCheio, buscarErp, buscarPorPeriodo, DIA_DOS_DADOS, usePesquisa } from '../leituraErp';
import { formatarDoc } from '../financeiro/chequesRegras';
import { lerNfe, soDigitos, type Nfe } from './nfeXml';
import { baixarXml, lerXmlRecebida } from './notaXml';

// /erp/notas/recebidas: as notas emitidas contra a Ledur que a SEFAZ entregou ao Elevor (erp-notas-destinadas), só para o adm2 (2026-12-24).
// O XML está cifrado: Abrir e Baixar o pedem à Function erpNotaXml, e cada abertura fica na Auditoria. O XML baixado serve para a Entrada
// de Fornecedor. Cada nota lida traz o XML cifrado junto (uns 7 KB), por isso o limite menor da pesquisa.
// The Manuscript, 01_FIRESTORE/COLECOES/erp-comercial.md#erp-notas-destinadas.

const NOTAS = 'erp-notas-destinadas';
const LIMITE = 300;
type Recebida = { chave: string; numero?: string; emissao?: string; situacao?: string; empresa?: string; valorTotal?: number; emitente?: { nome?: string; documento?: string }; xmlCifrado?: string };
type Filtro = { documento: string; de: string; ate: string };
const PADRAO: Filtro = { documento: '', de: `${DIA_DOS_DADOS.slice(0, 7)}-01`, ate: DIA_DOS_DADOS };

/** O número ou a chave, quando informado; senão, o período. */
async function ler({ documento, de, ate }: Filtro) {
  const n = soDigitos(documento);
  const r = n ? await buscarErp<Recebida>(NOTAS, [where(n.length === 44 ? 'chave' : 'numero', '==', n)], LIMITE) : await buscarPorPeriodo<Recebida>(NOTAS, 'emissao', de, ate, LIMITE);
  return { lista: r.lista, aviso: avisoCheio(r.cheio, LIMITE) };
}

function Conteudo({ nfe }: { nfe: Nfe }) {
  return (
    <>
      <p className="small">
        Natureza: <b>{nfe.natureza}</b> · Produtos: <b>{moeda(nfe.totais.produtos)}</b> · Total: <b>{moeda(nfe.totais.total)}</b>
        {nfe.duplicatas.map((d) => <span key={d.numero}> · Parcela {d.numero}: <b>{moeda(d.valor)}</b> em {data(d.vencimento)}</span>)}
      </p>
      <table className="grade compacta">
        <thead><tr><th>Código</th><th>Descrição</th><th>NCM</th><th>CFOP</th><th className="num">Quantidade</th><th>Un.</th><th className="num">Unitário</th><th className="num">Total</th></tr></thead>
        <tbody>
          {nfe.itens.map((i) => (
            <tr key={i.item}>
              <td>{i.codigo}</td><td>{i.descricao}</td><td>{i.ncm}</td><td>{i.cfop}</td><td className="num">{num(i.quantidade)}</td><td>{i.unidade}</td>
              <td className="num">{num(i.valorUnitario)}</td><td className="num">{moeda(i.valorTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {nfe.informacoes && <p className="small">{nfe.informacoes}</p>}
    </>
  );
}

export default function ErpNotasRecebidasPage() {
  useTituloPagina('Notas Recebidas');
  const [f, setF] = useState<Filtro>(PADRAO);
  const { resultado, carregando, erro, pesquisar } = usePesquisa(ler);
  const empresas = nomesDeEmpresas(useItensCatalogo('empresas').itens);
  const [ocupada, setOcupada] = useState('');
  const [problema, setProblema] = useState('');
  const [aberta, setAberta] = useState<{ chave: string; nfe: Nfe } | null>(null);
  useEffect(() => { pesquisar(PADRAO); }, [pesquisar]);

  const comXml = async (chave: string, fazer: (xml: string) => void) => {
    setOcupada(chave); setProblema('');
    let xml = '';
    try { xml = await lerXmlRecebida(chave); } catch (e) { setProblema(mensagemDoErro(e)); }
    try { if (xml) fazer(xml); } catch (e) { setProblema(`${(e as Error).message} Use Baixar XML.`); }
    setOcupada('');
  };
  const abrir = (chave: string) => (aberta?.chave === chave ? setAberta(null) : void comXml(chave, (xml) => setAberta({ chave, nfe: lerNfe(xml) })));
  const lista = resultado?.lista ?? [];

  return (
    <div className="erp-elevor">
      <div className="erp-aviso">{AVISO_REAL} Notas emitidas contra a Ledur; cada XML aberto ou baixado fica registrado na Auditoria.</div>
      <form className="relatorio-elevor" onSubmit={(e) => { e.preventDefault(); setAberta(null); setProblema(''); pesquisar(f); }}>
        <Linha rotulo="Número ou chave:" id="recebidas-documento">
          <input id="recebidas-documento" className="campo cheio" inputMode="numeric" value={f.documento} onChange={(e) => setF({ ...f, documento: e.target.value })} />
        </Linha>
        <Linha rotulo="Emissão:" id="recebidas-de">
          <input id="recebidas-de" type="date" className="campo" value={f.de} onChange={(e) => setF({ ...f, de: e.target.value })} /> a{' '}
          <input type="date" className="campo" aria-label="Emissão: até" value={f.ate} onChange={(e) => setF({ ...f, ate: e.target.value })} />
        </Linha>
        <div className="botoes"><button className="btn primario" type="submit" disabled={carregando}><SearchIcon /> Pesquisar</button></div>
      </form>
      <div className="consulta-cad">
        {resultado?.aviso && <div className="mensagem">{resultado.aviso}</div>}
        {problema && <div className="mensagem erro">{problema}</div>}
        <table className="grade">
          <thead><tr><th>Número</th><th>Emissão</th><th>Fornecedor</th><th>Empresa</th><th className="num">Valor</th><th>XML</th></tr></thead>
          <tbody>
            {lista.flatMap((n) => [
              <tr key={n.chave}>
                <td title={n.chave}>{n.numero}</td><td>{data(n.emissao ?? '')}</td>
                <td>{n.emitente?.nome}{n.emitente?.documento && <span className="small"> {formatarDoc(n.emitente.documento)}</span>}</td>
                <td>{empresas.get(n.empresa ?? '') ?? n.empresa}</td><td className="num">{moeda(n.valorTotal ?? 0)}</td>
                <td>
                  {n.xmlCifrado ? (
                    <>
                      <button className="btn" type="button" disabled={Boolean(ocupada)} onClick={() => abrir(n.chave)}>{ocupada === n.chave ? 'Abrindo…' : aberta?.chave === n.chave ? 'Fechar' : 'Abrir'}</button>{' '}
                      <button className="btn" type="button" disabled={Boolean(ocupada)} onClick={() => void comXml(n.chave, (xml) => baixarXml(n.chave, xml))}>Baixar XML</button>
                    </>
                  ) : 'sem XML'}
                </td>
              </tr>,
              ...(aberta?.chave === n.chave ? [<tr key={`${n.chave}-xml`}><td colSpan={6}><Conteudo nfe={aberta.nfe} /></td></tr>] : []),
            ])}
            {!lista.length && <tr><td colSpan={6} className="vazio">{erro || (carregando || !resultado ? 'Carregando…' : 'Nenhuma nota encontrada.')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
