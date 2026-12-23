import { useMemo, type ReactNode } from 'react';
import { TIPOS, type EntradaProduto } from '../produtos/produtosRegras';
import { largura, num } from './estoquesExemplo';
import { produtosDoTexto, rotuloProduto } from './estoquesRegras';

// Peças de formulário das telas de Estoques, como as do ERP do Samuel (web/src/ui/ui.tsx): linha "rótulo | controle",
// grupo de opções (radio) e, com dados reais (2026-12-23), a escolha do produto no índice.

export function Linha({ rotulo, children, id }: { rotulo: string; children: ReactNode; id?: string }) {
  return (
    <div className="form-linha">
      {id ? <label className="form-rotulo" htmlFor={id}>{rotulo}</label> : <div className="form-rotulo">{rotulo}</div>}
      <div className="form-controle">{children}</div>
    </div>
  );
}

export function Opcoes<T extends string>({ nome, valor, opcoes, onChange }: {
  nome: string; valor: T; opcoes: ReadonlyArray<{ valor: T; rotulo: string; semDado?: string }>; onChange: (v: T) => void;
}) {
  return (
    <div className="opcoes" role="radiogroup">
      {opcoes.map((o) => (
        <label key={o.valor} className="opcao" title={o.semDado}>
          <input type="radio" name={nome} checked={valor === o.valor} disabled={Boolean(o.semDado)} onChange={() => onChange(o.valor)} /> {o.rotulo}
        </label>
      ))}
    </div>
  );
}

export const EtiquetaTipo = ({ produto }: { produto: Pick<EntradaProduto, 'tipo'> }) => (
  <span className={`etiqueta ${produto.tipo}`}>{TIPOS[produto.tipo]}</span>
);

/** O campo do produto com as sugestões do índice (até 30, pelo código ou por parte da descrição); o valor é o texto digitado. */
export function EscolhaProduto({ id, valor, produtos, onChange, dica }: {
  id: string; valor: string; produtos: EntradaProduto[]; onChange: (v: string) => void; dica?: string;
}) {
  const sugestoes = useMemo(() => {
    const t = valor.trim();
    if (t.length < 2) return [];
    const comeca = /^\d+$/.test(t) ? produtos.filter((p) => p.codigo.startsWith(t)) : [];
    return [...new Set([...comeca, ...produtosDoTexto(produtos, t)])].slice(0, 30);
  }, [produtos, valor]);
  return (
    <>
      <input id={id} className="campo" style={largura(448)} list={`${id}-lista`} autoComplete="off" placeholder={dica ?? 'código ou descrição'} value={valor} onChange={(e) => onChange(e.target.value)} />
      <datalist id={`${id}-lista`}>{sugestoes.map((p) => <option key={p.codigo} value={rotuloProduto(p)} />)}</datalist>
    </>
  );
}

export type LinhaDivergencia = { contagem?: number | string; produto: number | string; quantidade: number; sistema: number; diferenca: number };

// "Listar Divergentes" / "Listar não Divergentes" das contagens (CL_Volumes e CD_Volumes): contado × o saldo do sistema que a tela
// passa. `nome` dá a descrição e a unidade do produto (do índice real, ou dos exemplos na demonstração).
export function TabelaDivergencias({ titulo, linhas, nome, comContagem = false }: {
  titulo: string; linhas: LinhaDivergencia[]; nome: (produto: number | string) => { descricao: string; unidade: string } | undefined; comContagem?: boolean;
}) {
  const colunas = comContagem ? 7 : 6;
  return (
    <>
      <div className="grade-titulo">{titulo}</div>
      <table className="grade compacta">
        <thead>
          <tr>
            {comContagem && <th className="num">Contagem</th>}
            <th className="num">Cod</th><th>Produto</th><th>UN</th><th className="num">Estoque</th><th className="num">Contado</th><th className="num">Diferença</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => {
            const p = nome(l.produto);
            return (
              <tr key={`${l.contagem ?? ''}-${l.produto}`}>
                {comContagem && <td className="num">{l.contagem}</td>}
                <td className="num">{l.produto}</td><td>{p?.descricao}</td><td>{p?.unidade}</td>
                <td className={`num${l.sistema < 0 ? ' negativo' : ''}`}>{num(l.sistema)}</td>
                <td className="num">{num(l.quantidade)}</td>
                <td className={`num${l.diferenca < 0 ? ' negativo' : ''}`}>{l.diferenca > 0 ? '+' : ''}{num(l.diferenca)}</td>
              </tr>
            );
          })}
          {!linhas.length && <tr><td colSpan={colunas} className="vazio">Nenhum produto.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
