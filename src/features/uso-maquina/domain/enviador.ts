// Fila dos usos de máquina, no molde da Saída/Chegada (domain/enviador.ts de saida-chegada): cada uso fica no aparelho
// até o que falta chegar ao servidor. Começar grava o documento aberto; Parar grava a parada nele. Começar e parar sem
// internet vão juntos, num documento já fechado. Um uso aberto e já enviado continua guardado aqui até a parada, para a
// tela mostrar "em uso" mesmo sem internet. Armazenamento e destino injetados (IndexedDB e Firebase na tela, falsos nos
// testes).
import { esperaApos, mensagemDeErro } from '../../saida-chegada/domain/enviador';
import { quemEnvia, temEnvio, type UsoLocal } from './uso';

export interface ArmazenamentoUsos {
  listar(): Promise<UsoLocal[]>;
  salvar(uso: UsoLocal): Promise<void>;
  remover(id: string): Promise<void>;
}

export interface DestinoUsos {
  /** Cria `atividades/{id}` (aberto, ou já fechado) e sobe o horímetro da máquina; se já existe (reenvio), nada muda. */
  gravarInicio(uso: UsoLocal): Promise<void>;
  /** Grava a parada no documento aberto e sobe o horímetro; se outra pessoa já parou, nada muda. */
  gravarParada(uso: UsoLocal): Promise<void>;
}

export type EstadoUsos = {
  /** Usos deste aparelho guardados aqui (com envio pendente ou abertos), de quem está logado. */
  locais: UsoLocal[];
  enviando: boolean;
};

type Relogio = { agora: () => Date; agendar: (acao: () => void, ms: number) => unknown; cancelar: (id: unknown) => void };
const relogioReal: Relogio = {
  agora: () => new Date(),
  agendar: (acao, ms) => setTimeout(acao, ms),
  cancelar: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
};

export class EnviadorUsos {
  private estado: EstadoUsos = { locais: [], enviando: false };
  private ouvintes = new Set<() => void>();
  private repetir = false;
  private repetirForcado = false;
  private rodada: Promise<void> | null = null;
  private proxima: unknown = null;
  private readonly armazenamento: ArmazenamentoUsos;
  private readonly destino: DestinoUsos;
  private readonly uidAtual: () => string | null;
  private readonly relogio: Relogio;

  constructor(opcoes: { armazenamento: ArmazenamentoUsos; destino: DestinoUsos; uidAtual: () => string | null; relogio?: Partial<Relogio> }) {
    this.armazenamento = opcoes.armazenamento;
    this.destino = opcoes.destino;
    this.uidAtual = opcoes.uidAtual;
    this.relogio = { ...relogioReal, ...opcoes.relogio };
  }

  obterEstado = (): EstadoUsos => this.estado;

  assinar = (ouvinte: () => void): (() => void) => {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  };

  private mudar(parcial: Partial<EstadoUsos>) {
    this.estado = { ...this.estado, ...parcial };
    for (const ouvinte of this.ouvintes) ouvinte();
  }

  /** As Rules só aceitam de quem envia (quem começou, ou quem parou): os de outra pessoa esperam ela entrar. */
  async doUsuario(): Promise<UsoLocal[]> {
    const uid = this.uidAtual();
    if (!uid) return [];
    return (await this.armazenamento.listar())
      .filter((u) => quemEnvia(u) === uid)
      .sort((a, b) => a.inicio.iniciadoEm.getTime() - b.inicio.iniciadoEm.getTime());
  }

  /** Começar: guarda o uso e dispara o envio. Só falha se o aparelho não conseguir guardar. */
  async comecar(uso: UsoLocal): Promise<void> {
    await this.armazenamento.salvar(uso);
    this.mudar({ locais: await this.doUsuario() });
    void this.enviarPendentes({ forcar: true });
  }

  /** Parar: o uso (deste aparelho ou lido do servidor) passa a ter a parada e vai para o envio. */
  async parar(uso: UsoLocal): Promise<void> {
    await this.armazenamento.salvar({ ...uso, tentativas: 0, proximaTentativa: null, ultimoErro: null });
    this.mudar({ locais: await this.doUsuario() });
    void this.enviarPendentes({ forcar: true });
  }

  /**
   * Com a lista de abertos vinda do servidor (não do cache): um uso aberto e já enviado deste aparelho que não está mais
   * aberto lá foi parado em outro lugar, e sai daqui.
   */
  async esquecerParadosEmOutroLugar(abertosNoServidor: ReadonlySet<string>): Promise<void> {
    for (const u of await this.armazenamento.listar()) {
      if (u.inicioEnviado && !u.parada && !abertosNoServidor.has(u.inicio.id)) await this.armazenamento.remover(u.inicio.id);
    }
    await this.atualizar();
  }

  async atualizar(): Promise<void> {
    if (!this.estado.enviando) this.mudar({ locais: await this.doUsuario() });
  }

  enviarPendentes({ forcar = false } = {}): Promise<void> {
    if (this.rodada) {
      this.repetir = true;
      if (forcar) this.repetirForcado = true;
      return this.rodada;
    }
    this.rodada = this.rodar(forcar).finally(() => { this.rodada = null; });
    return this.rodada;
  }

  private async rodar(forcar: boolean): Promise<void> {
    if (this.proxima != null) this.relogio.cancelar(this.proxima);
    this.proxima = null;
    this.mudar({ enviando: true });
    try {
      do {
        this.repetir = false;
        forcar = forcar || this.repetirForcado;
        this.repetirForcado = false;
        const lista = await this.doUsuario();
        this.mudar({ locais: lista });
        for (const uso of lista) {
          if (!temEnvio(uso)) continue;
          if (!forcar && uso.proximaTentativa && uso.proximaTentativa > this.relogio.agora()) continue;
          await this.enviar(uso);
        }
        forcar = false;
      } while (this.repetir);
    } finally {
      this.mudar({ enviando: false });
      await this.agendarProxima();
    }
  }

  private async enviar(uso: UsoLocal): Promise<void> {
    try {
      if (!uso.inicioEnviado) {
        await this.destino.gravarInicio(uso);
      } else {
        await this.destino.gravarParada(uso);
      }
      // Parado: acabou. Aberto e enviado: fica aqui sem envio, para a tela mostrar "em uso" até a parada.
      if (uso.parada) await this.armazenamento.remover(uso.inicio.id);
      else await this.armazenamento.salvar({ ...uso, inicioEnviado: true, tentativas: 0, proximaTentativa: null, ultimoErro: null });
    } catch (error) {
      console.warn(`Uso de máquina ${uso.inicio.id}: envio falhou`, error);
      const tentativas = uso.tentativas + 1;
      await this.armazenamento.salvar({
        ...uso, tentativas, proximaTentativa: new Date(this.relogio.agora().getTime() + esperaApos(tentativas)), ultimoErro: mensagemDeErro(error),
      });
    }
    this.mudar({ locais: await this.doUsuario() });
  }

  private async agendarProxima(): Promise<void> {
    const lista = (await this.doUsuario());
    this.mudar({ locais: lista });
    const aEnviar = lista.filter(temEnvio);
    if (aEnviar.length === 0) return;
    const agora = this.relogio.agora().getTime();
    const primeira = Math.min(...aEnviar.map((u) => (u.proximaTentativa ?? this.relogio.agora()).getTime()));
    this.proxima = this.relogio.agendar(() => {
      this.proxima = null;
      void this.enviarPendentes();
    }, Math.max(0, primeira - agora));
  }
}

/** Os que faltam enviar (para o aviso "aguardando envio"). */
export const aguardandoEnvio = (locais: readonly UsoLocal[]) => locais.filter(temEnvio);
