// Prazos próximos do Friday na Home: os itens do Meu trabalho (em que a pessoa é responsável) ainda não concluídos,
// atrasados ou com data até 7 dias à frente, do mais antigo para o mais novo. Regra pura; teste em tests/home-novidades.test.ts.
export type Prazo = { id: string; nome: string; data: string; quadro: string; rota: string; atrasado: boolean; hoje: boolean; diasAtraso: number };

const DIA = 86_400_000;
const hojeLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const somar = (iso: string, dias: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + dias * DIA).toISOString().slice(0, 10);

export function prazosProximos(itens: Array<Record<string, unknown>>, hoje = hojeLocal()): Prazo[] {
  const limite = somar(hoje, 7);
  return itens
    .filter((i) => !i.concluido && typeof i.data === 'string' && i.data.slice(0, 10) <= limite)
    .map((i) => {
      const data = (i.data as string).slice(0, 10);
      return {
        id: `${i.quadro_id}-${i.id}`,
        nome: String(i.nome ?? '') || 'Sem nome',
        data,
        quadro: String(i.quadro_nome ?? ''),
        rota: `/friday/quadros/${i.quadro_id}?item=${i.abrir_item_id ?? i.id}`,
        atrasado: data < hoje,
        hoje: data === hoje,
        diasAtraso: data < hoje ? Math.round((Date.parse(`${hoje}T12:00:00Z`) - Date.parse(`${data}T12:00:00Z`)) / DIA) : 0,
      };
    })
    .sort((a, b) => a.data.localeCompare(b.data));
}
