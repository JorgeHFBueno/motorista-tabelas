import type { EntradaPessoa } from '../pessoas/pessoasRegras';

/** O cliente do filtro: o código, a escolha da lista ("código - nome") ou só uma parte do nome (codigoDaPessoa, em notasRegras.ts). */
export default function CampoPessoa({ valor, onChange, pessoas, classe = 'campo cheio', rotulo = 'Cliente' }: {
  valor: string; onChange: (v: string) => void; pessoas: Map<string, EntradaPessoa>; classe?: string; rotulo?: string;
}) {
  return (
    <>
      <input className={classe} aria-label={rotulo} list="notas-pessoas" placeholder="código ou nome" value={valor} onChange={(e) => onChange(e.target.value)} />
      <datalist id="notas-pessoas">{[...pessoas.values()].map((p) => <option key={p.codigo} value={`${p.codigo} - ${p.nome}`} />)}</datalist>
    </>
  );
}
