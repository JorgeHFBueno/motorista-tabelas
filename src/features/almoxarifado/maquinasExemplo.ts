// Dados de exemplo do esqueleto de Almoxarifado › Máquinas (2026-12-11). Nada disto existe no Firestore: as máquinas e as
// pessoas virão do ERP por consulta. As retiradas são montadas a partir da hora de abrir a tela.
import type { Estado, Maquina, Retirada } from './maquinasDominio';

const MAQUINAS: Maquina[] = [
  { id: 'ex-1', numero: 'EX-001', nome: 'Furadeira de impacto (exemplo)', fim: null },
  { id: 'ex-2', numero: 'EX-002', nome: 'Martelete rompedor (exemplo)', fim: null },
  { id: 'ex-3', numero: 'EX-003', nome: 'Serra circular (exemplo)', fim: null },
  { id: 'ex-4', numero: 'EX-004', nome: 'Esmerilhadeira angular (exemplo)', fim: null },
  { id: 'ex-5', numero: 'EX-005', nome: 'Compactador de solo (exemplo)', fim: null },
  { id: 'ex-6', numero: 'EX-006', nome: 'Gerador a gasolina (exemplo)', fim: null },
  { id: 'ex-7', numero: 'EX-007', nome: 'Máquina de solda (exemplo)', fim: null },
  {
    id: 'ex-8', numero: 'EX-008', nome: 'Betoneira 400 L (exemplo)',
    fim: { destino: 'Ferro-velho', descricao: 'Motor queimado e tambor furado; vendida como sucata (exemplo).', data: '2026-11-20', por: null },
  },
];

const horasAtras = (agora: Date, h: number) => new Date(agora.getTime() - h * 3_600_000);

function retiradas(agora: Date): Retirada[] {
  const r = (id: string, maquinaId: string, nome: string, finalidade: string, saiu: number, voltou: number | null, observacao = ''): Retirada => ({
    id, maquinaId, pessoa: { id: '', nome }, finalidade, retiradaEm: horasAtras(agora, saiu), retiradaPor: null,
    devolvidaEm: voltou === null ? null : horasAtras(agora, voltou), devolucaoPor: null, observacao,
  });
  return [
    r('rx-1', 'ex-1', 'Pessoa de exemplo A', 'Furos para chumbadores na obra (exemplo)', 2, null),
    r('rx-2', 'ex-5', 'Pessoa de exemplo B', 'Compactar a base do piso (exemplo)', 26, null),
    r('rx-3', 'ex-1', 'Pessoa de exemplo C', 'Montagem de formas (exemplo)', 50, 46),
    r('rx-4', 'ex-3', 'Pessoa de exemplo A', 'Cortar compensado (exemplo)', 30, 27, 'Disco gasto (exemplo).'),
    r('rx-5', 'ex-7', 'Pessoa de exemplo D', 'Solda de inserts (exemplo)', 75, 70),
  ];
}

export const estadoExemplo = (agora = new Date()): Estado => ({ maquinas: MAQUINAS.map((m) => ({ ...m })), retiradas: retiradas(agora) });
