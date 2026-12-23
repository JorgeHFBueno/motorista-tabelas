import { useMemo } from 'react';
import type { EntradaProduto } from './produtos/produtosRegras';

const semAcento = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Escolha de um produto real: digita o código ou parte da descrição, e a lista mostra os 30 primeiros ativos que casam (são 7 mil no total). */
export default function CampoProduto({ id, valor, onChange, produtos, classe = 'campo cheio', rotulo = 'Produto', desabilitado = false, soComFormula }: {
  id: string; valor: string; onChange: (v: string) => void; produtos: Map<string, EntradaProduto>; classe?: string; rotulo?: string; desabilitado?: boolean; soComFormula?: Set<string>;
}) {
  const opcoes = useMemo(() => {
    const busca = semAcento(valor.trim());
    if (!busca || desabilitado) return [];
    const achados: EntradaProduto[] = [];
    for (const p of produtos.values()) {
      if (!p.ativo || (soComFormula && !soComFormula.has(p.codigo))) continue;
      if (p.codigo.startsWith(busca) || semAcento(`${p.codigo} - ${p.descricao}`).includes(busca)) achados.push(p);
      if (achados.length >= 30) break;
    }
    return achados;
  }, [valor, produtos, desabilitado, soComFormula]);
  return (
    <>
      <input id={id} className={classe} aria-label={rotulo} list={`${id}-lista`} placeholder="código ou descrição" autoComplete="off" value={valor} disabled={desabilitado}
        onChange={(e) => onChange(e.target.value)} />
      <datalist id={`${id}-lista`}>{opcoes.map((p) => <option key={p.codigo} value={`${p.codigo} - ${p.descricao}`} />)}</datalist>
    </>
  );
}
