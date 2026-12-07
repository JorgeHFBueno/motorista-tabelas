import assert from "node:assert/strict";
import test from "node:test";
import { buildWorkloads, filterObras } from "../src/features/cronograma-obras/domain/cronograma";
import { addDays, janelaCalendario } from "../src/features/cronograma-obras/domain/temporal";
import type { CronogramaFilters, ObraCronograma } from "../src/features/cronograma-obras/domain/models";

const obra = (id: string, status: string, inicioPlanejado: string | null = "2026-10-05") =>
  ({ id, status, codObra: id, siglaObra: "", nomeObra: id, local: "", empresa: "LEDUR", mestreInicial: null, descricao: null, inicioPlanejado, tempoPlanejado: inicioPlanejado ? 10 : null, mestresPlanejados: [] }) as unknown as ObraCronograma;
const sem: CronogramaFilters = { search: "", status: [], empresa: "", mestre: "" };
const obras = [obra("a", "Em andamento"), obra("b", "Parada"), obra("c", "Próxima a Iniciar"), obra("d", "Em andamento", null)];
const ids = (filters: CronogramaFilters) => filterObras(obras, filters).map((item) => item.id);

test("status filter keeps any of the checked statuses; none checked shows all", () => {
  assert.deepEqual(ids(sem), ["a", "b", "c"]);
  assert.deepEqual(ids({ ...sem, status: ["Parada"] }), ["b"]);
  assert.deepEqual(ids({ ...sem, status: ["Em andamento", "Próxima a Iniciar"] }), ["a", "c"]);
});

test("only works planned inside the calendar stay; null ignores the period (section lists)", () => {
  const lista = [obra("x", "Parada", "2026-09-01"), obra("y", "Parada", "2026-09-25"), obra("z", "Parada", "2027-02-01"), obra("w", "Parada", null)];
  const janela = janelaCalendario("2026-11-30");
  assert.deepEqual(filterObras(lista, sem, janela).map((item) => item.id), ["y"]);
  assert.deepEqual(filterObras(lista, sem, null).map((item) => item.id), ["x", "y", "z", "w"]);
});

test("the calendar goes from 01/10/26 to the last day of the second month after today", () => {
  const fim = (hoje: string) => { const janela = janelaCalendario(hoje); return [janela.inicio, addDays(janela.inicio, janela.dias - 1)]; };
  assert.deepEqual(fim("2026-11-30"), ["2026-10-01", "2027-01-31"]);
  assert.deepEqual(fim("2026-12-01"), ["2026-10-01", "2027-02-28"]);
  assert.deepEqual(fim("2027-11-15"), ["2026-10-01", "2028-01-31"]);
});

test("the mestres' load counts only the days of the calendar", () => {
  const lote = (id: string, inicio: string, dias: number) => ({ ...obra(id, "Em andamento", inicio), tempoPlanejado: dias, mestresPlanejados: [{ localId: id, nome: "DINE", inicio, tempoPlanejado: dias }] }) as unknown as ObraCronograma;
  const [carga] = buildWorkloads([lote("a", "2026-09-21", 20), lote("b", "2027-01-30", 5)], janelaCalendario("2026-11-30"));
  assert.equal(carga.daily[0].date, "2026-10-01");
  assert.equal(carga.daily.at(-1)!.date, "2027-01-31");
  assert.equal(carga.diasProgramados, 10 + 2);
  assert.equal(carga.weekly[0].start, "2026-09-28");
});

test("the search also finds the contract name shown under the LOTE (SINIMBU 029/2025)", () => {
  const lote = { ...obra("l1", "Parada", "2025-06-10"), nomeObra: "LOTE 1 - ALTO RIO PEQUENO 01", contratoNome: "SINIMBU 029/2025" } as ObraCronograma;
  assert.deepEqual(filterObras([lote, obra("x", "Parada")], { ...sem, search: "sini" }, null).map((item) => item.id), ["l1"]);
  assert.deepEqual(filterObras([lote], { ...sem, search: "029/2025" }, null).map((item) => item.id), ["l1"]);
});
