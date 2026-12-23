export type Opcao = { codigo: string; nome: string };

/** Uma escolha de catálogo; o código que saiu do catálogo (ou foi desativado) continua escolhido. */
export default function Escolha({ rotulo, valor, opcoes, onChange, classe, vazio = true }: { rotulo: string; valor: string; opcoes: Opcao[]; onChange: (v: string) => void; classe: string; vazio?: boolean }) {
  return (
    <select className={`campo ${classe}`} aria-label={rotulo} value={valor} onChange={(e) => onChange(e.target.value)}>
      {(vazio || !valor) && <option value="" />}
      {valor && !opcoes.some((o) => o.codigo === valor) && <option value={valor}>{valor}</option>}
      {opcoes.map((o) => <option key={o.codigo} value={o.codigo}>{o.nome}</option>)}
    </select>
  );
}
