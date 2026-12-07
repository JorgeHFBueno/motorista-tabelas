import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { MestreDetalhe } from "../src/features/cronograma-obras/components/MestreDetalhe";
import type { ContratoCronograma, ObraCronograma } from "../src/features/cronograma-obras/domain/models";
import { LinkContrato } from "../src/features/cronograma-obras/quadro/LinkContrato";
import { lotesParaMostrar } from "../src/features/cronograma-obras/domain/mostrarLotes";
import { rotuloUltimaAlteracao } from "../src/features/cronograma-obras/domain/ultimaAlteracao";
import { reconcileAlocacoes } from "../src/features/cronograma-obras/data/alocacaoReconciliation";
import type { LoteComPreFabricados } from "../src/features/obras/ListaLotes";
import type { PreFabricado } from "../src/features/obras/preFabricados";

const lote = (id: string, mestres: Array<{ localId: string; nome: string; inicio: string; dias: number; apoio?: boolean }>) => ({
  id, nomeObra: `LOTE ${id}`, status: "Em andamento", contratoId: "c-1", empresa: "LEDUR", inicioPlanejado: "2026-11-02", tempoPlanejado: 30,
  mestresPlanejados: mestres.map((m) => ({ localId: m.localId, nome: m.nome, inicio: m.inicio, tempoPlanejado: m.dias, ...(m.apoio ? { apoio: { alocacaoId: "x", contratoId: "c-2" } } : {}) })),
}) as unknown as ObraCronograma;
const html = (node: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>);

test("the contract name links to the work page /engenharia/obras/:id", () => {
  const contrato = { id: "c 1/A", nome: "SINIMBU 029/2025" } as ContratoCronograma;
  const markup = html(<LinkContrato contrato={contrato} />);
  assert.match(markup, /<a [^>]*href="\/engenharia\/obras\/c%201%2FA"/);
  assert.match(markup, />SINIMBU 029\/2025<\/a>/);
  assert.equal(html(<LinkContrato contrato={undefined} rotulo="Sem contrato" />).includes("<a "), false);
});

test("Mestres tab: the clicked mestre, or the first one, chosen in the chips; apoios listed with the mestre", () => {
  const obra = lote("a", [
    { localId: "d1", nome: "DINE", inicio: "2026-11-02", dias: 5 },
    { localId: "j1", nome: "JEFE", inicio: "2026-11-10", dias: 5 },
    { localId: "t1", nome: "TIAGO", inicio: "2026-11-20", dias: 2, apoio: true },
  ]);
  const props = { obra, obras: [obra], selectedLocalId: null, allKeys: [], onSelecionarMestre: () => undefined };
  const chips = (markup: string) => [...markup.matchAll(/class="co-painel-mestre[^"]*"[^>]*aria-pressed="(true|false)"[^>]*>([^<]+)</g)].map((m) => `${m[2]}:${m[1]}`);
  assert.deepEqual(chips(html(<MestreDetalhe {...props} masterKey={null} />)), ["DINE:true", "JEFE:false", "TIAGO:false"]);
  const jefe = html(<MestreDetalhe {...props} masterKey={"jefe"} />);
  assert.deepEqual(chips(jefe), ["DINE:false", "JEFE:true", "TIAGO:false"]);
  assert.match(jefe, /10\/11\/26 → 14\/11\/26/);
  assert.match(html(<MestreDetalhe {...props} masterKey={"tiago"} />), /Apoio/);
  assert.match(html(<MestreDetalhe {...props} obra={lote("b", [])} masterKey={null} />), /Sem mestre planejado/);
});

test("the production grids have no hover menu (⋮ $): the balance is the Saldo tab of the LOTE panel", () => {
  const fonte = (arquivo: string) => readFileSync(resolve(process.cwd(), "src/features/cronograma-obras", arquivo), "utf8");
  for (const arquivo of ["quadro/QuadroGantt.tsx", "quadro/QuadroLista.tsx"]) assert.equal(/WorkHover/.test(fonte(arquivo)), false, arquivo);
  const painel = fonte("components/PainelObra.tsx");
  assert.match(painel, /verSaldo && <Tab value="saldo"/);
  assert.match(painel, /<Tab value="lotes" label="LOTEs" \/>/);
  assert.match(fonte("CronogramaObrasPage.tsx"), /verSaldo=\{temCredencial\(authorizationProfile, "adm2"\)\}/);
});

test("LOTE panel tabs in the order LOTEs | Planejamento | Mestres | Saldo | Obra; Friday centers the contract row", () => {
  const raiz = process.cwd();
  const painel = readFileSync(resolve(raiz, "src/features/cronograma-obras/components/PainelObra.tsx"), "utf8");
  assert.deepEqual([...painel.matchAll(/<Tab value="(\w+)"/g)].map((m) => m[1]), ["lotes", "planejamento", "mestres", "saldo", "obra"]);
  const link = readFileSync(resolve(raiz, "src/features/cronograma-obras/data/itemNoFriday.ts"), "utf8");
  assert.match(link, /\?destaque=\$\{itemId\}/);
  const quadro = readFileSync(resolve(raiz, "src/features/friday-gestao-interna/quadro/QuadroPage.tsx"), "utf8");
  assert.match(quadro, /params\.get\('destaque'\)/);
  assert.match(quadro, /scrollIntoView\(\{ block: 'center'/);
  assert.match(readFileSync(resolve(raiz, "src/features/friday-gestao-interna/quadro/Tabela.tsx"), "utf8"), /<tr key=\{i\.id\} data-item-id=\{i\.id\}/);
  // The click on the LOTE opens the panel on LOTEs (never on Obra).
  const pagina = readFileSync(resolve(raiz, "src/features/cronograma-obras/CronogramaObrasPage.tsx"), "utf8");
  assert.equal((pagina.match(/abrirPainel\(obra\.id, "lotes"\)/g) ?? []).length, 4);
  assert.equal(/abrirPainel\(obra\.id, "obra"\)/.test(pagina), false);
});

test("LOTEs tab, Mostrar: Este (the clicked LOTE), Geral (the contract added up), Corrido (every LOTE) or one LOTE", () => {
  const peca = (nome: string) => ({ nome }) as unknown as PreFabricado;
  const lotes = [
    { chave: "l1", nome: "LOTE 1", status: "", coordenada: null, itens: [peca("a"), peca("b")] },
    { chave: "l2", nome: "LOTE 2", status: "", coordenada: null, itens: null, aviso: "Pedido 894 sem obra no Plannix" },
    { chave: "l3", nome: "LOTE 3", status: "", coordenada: null, itens: [peca("c")] },
  ] as LoteComPreFabricados[];
  const chaves = (lista: LoteComPreFabricados[]) => lista.map((lote) => lote.chave);
  assert.deepEqual(chaves(lotesParaMostrar(lotes, "este", "l3", "PASSA SETE")), ["l3"]);
  assert.deepEqual(chaves(lotesParaMostrar(lotes, "corrido", "l3", "PASSA SETE")), ["l1", "l2", "l3"]);
  assert.deepEqual(chaves(lotesParaMostrar(lotes, "lote:l2", "l3", "PASSA SETE")), ["l2"]);
  const [geral] = lotesParaMostrar(lotes, "geral", "l3", "PASSA SETE");
  assert.equal(geral.nome, "PASSA SETE");
  assert.equal(geral.itens?.length, 3);
  // A row that is not a LOTE (Analisar Contrato) shows every LOTE.
  assert.deepEqual(chaves(lotesParaMostrar(lotes, "este", "contrato:x", "PASSA SETE")), ["l1", "l2", "l3"]);
});

test("last editor: read from the allocation and shown as 'Última alteração: Nome, dd/mm/aa hh:mm' (Brasília)", () => {
  const ts = (iso: string) => ({ toDate: () => new Date(iso) });
  const [lida] = reconcileAlocacoes([], [{ type: "added", id: "a1", data: { contratoId: "c", mestreId: "m", inicio: "2026-12-01", tempoPlanejado: 3, criadoPorFuncionarioId: "u1", atualizadoPorFuncionarioId: "u2", atualizadoPorNome: " Jorge B ", atualizadoEm: ts("2026-12-07T18:22:00Z") } }]);
  assert.equal(lida.atualizadoPorNome, "Jorge B");
  assert.equal(lida.atualizadoEm, "2026-12-07T18:22:00.000Z");
  assert.equal(rotuloUltimaAlteracao({ nome: "Jorge B", em: lida.atualizadoEm ?? null }), "Última alteração: Jorge B, 07/12/26 15:22");
  // Changed before the field existed: only the time; nothing at all, no line.
  assert.equal(rotuloUltimaAlteracao({ nome: null, em: "2026-12-01T12:00:00Z" }), "Última alteração: 01/12/26 09:00");
  assert.equal(rotuloUltimaAlteracao({ nome: null, em: null }), null);
  // A new editor on the same planning fields is a new record (the panel refreshes).
  const [depois] = reconcileAlocacoes([lida], [{ type: "modified", id: "a1", data: { contratoId: "c", mestreId: "m", inicio: "2026-12-01", tempoPlanejado: 3, criadoPorFuncionarioId: "u1", atualizadoPorFuncionarioId: "u3", atualizadoPorNome: "Outro", atualizadoEm: ts("2026-12-07T19:00:00Z") } }]);
  assert.notEqual(depois, lida);
  assert.equal(depois.atualizadoPorNome, "Outro");
});
