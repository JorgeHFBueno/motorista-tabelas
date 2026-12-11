import { Suspense, useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../../contexts/AuthContext';
import { veArea } from '../../../services/credenciais';
import CassinoInterior from '../hub/cassino/CassinoInterior';
import HubDev from '../hub/HubDev';
import MindsetInterior from '../hub/mindset/MindsetInterior';
import ZooInterior from '../hub/zoo/ZooInterior';
import type { PredioId } from '../hub/mapaHub';
import PrisaoRetro from '../hub/prisao/PrisaoRetro';
import { pedirOnline } from '../toys/online/pedidoOnline';
import { INTENSIDADES, type IntensidadeCrt } from '../crt/parametros';
import type { PrefsDev } from '../prefs';
import { ESCALA } from '../escala';
import { DEV_TOYS } from '../registry';
import Window from './Window';

type Aberta = { id: string; x: number; y: number };

const ROTULO_INTENSIDADE: Record<IntensidadeCrt, string> = { baixa: 'Baixa', media: 'Media', alta: 'Alta' };

const horaAgora =() => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** No menu Setores: todos os jogos (o Sobre fica no menu Ledur e na placa do HUB). */
const NO_MENU = DEV_TOYS.filter((t) => t.id !== 'sobre');

type Props = { ligando: boolean; prefs: PrefsDev; onPrefs: (prefs: PrefsDev) => void; onReiniciar: () => void };

// Desktop da área DEV: barra de menus, o mapa (o HUB ou a Prisão, desde o MKII, 2026-12-11; antes, ícones como no
// Finder) e as janelas dos jogos por cima (a última da lista fica na frente). O botão de regras de uma janela abre as
// Regras na aba do jogo dela.
export default function Desktop({ ligando, prefs, onPrefs, onReiniciar }: Props) {
  const navigate = useNavigate();
  const [janelas, setJanelas] = useState<Aberta[]>([]);
  // A Prisão é a Central dos robôs: só entra quem também vê a área automacoes.
  const { authorizationProfile } = useAuth();
  const podePrisao = veArea(authorizationProfile, 'automacoes');
  // A praça (HUB) ou o prédio em que o guarda entrou.
  const [cena, setCena] = useState<'hub' | PredioId>('hub');
  const [vindoDe, setVindoDe] = useState<PredioId | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  // a aba que o botão de regras pediu; `n` remonta as Regras para ela abrir nessa aba
  const [pedidoRegras, setPedidoRegras] = useState({ aba: undefined as string | undefined, n: 0 });
  const [hora, setHora] = useState(horaAgora);

  useEffect(() => {
    const t = window.setInterval(() => setHora(horaAgora()), 15_000);
    return () => window.clearInterval(t);
  }, []);

  // Esc, nesta ordem: fecha o menu aberto, depois a janela da frente (na captura, antes do mapa); depois o mapa usa o
  // dele (fecha a fala, sai do prédio); se ninguém usou, volta para a Home.
  useEffect(() => {
    const antes = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (!menu && !janelas.length)) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // nem o mapa nem a saída do DEV veem este Esc
      if (menu) setMenu(null);
      else setJanelas((js) => js.slice(0, -1));
    };
    const depois = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) navigate('/'); };
    window.addEventListener('keydown', antes, true);
    window.addEventListener('keydown', depois);
    return () => { window.removeEventListener('keydown', antes, true); window.removeEventListener('keydown', depois); };
  }, [menu, janelas.length, navigate]);

  const abrir = useCallback((id: string) => {
    setMenu(null);
    setJanelas((js) => {
      const aberta = js.find((j) => j.id === id);
      if (aberta) return [...js.filter((j) => j.id !== id), aberta];
      // em cascata, mas puxada para a esquerda o bastante para caber inteira na largura da tela
      const largura = Math.min((DEV_TOYS.find((t) => t.id === id)?.largura ?? 0) * ESCALA, window.innerWidth - 16);
      const x = Math.max(8, Math.min((64 + js.length * 24) * ESCALA, window.innerWidth - largura - 8));
      return [...js, { id, x, y: (40 + js.length * 24) * ESCALA }];
    });
  }, []);

  // Um brinquedo pode pedir para abrir outro (o Viveiro abre o Crawler e vice-versa): evento `ledur:dev-abrir`.
  useEffect(() => {
    const pedir = (e: Event) => {
      const id = (e as CustomEvent<unknown>).detail;
      if (typeof id === 'string' && DEV_TOYS.some((t) => t.id === id)) abrir(id);
    };
    window.addEventListener('ledur:dev-abrir', pedir);
    return () => window.removeEventListener('ledur:dev-abrir', pedir);
  }, [abrir]);

  // Aviso de convite ou "JOGUE" (/dev?jogo=xadrez&sala=<id>): abre o jogo, online, já na sala; os parâmetros saem do
  // endereço (o ?aviso= é do sino, que marca como lido e tira o dele).
  const local = useLocation();
  const pedidoFeito = useRef('');
  useEffect(() => {
    const params = new URLSearchParams(local.search);
    // ?local=prisao (o Retro da Central dos robôs): entra direto na Prisão
    if (params.get('local') === 'prisao') {
      if (podePrisao) setCena('prisao');
      params.delete('local');
      const resto = params.toString();
      navigate({ pathname: local.pathname, search: resto ? `?${resto}` : '', hash: local.hash }, { replace: true });
      return;
    }
    const jogo = params.get('jogo');
    if (jogo !== 'xadrez' && jogo !== 'neo') return;
    const chave = `${jogo}|${params.get('sala') ?? ''}`;
    if (pedidoFeito.current !== chave) {
      pedidoFeito.current = chave;
      pedirOnline(jogo, params.get('sala'));
      abrir(jogo);
    }
    params.delete('jogo');
    params.delete('sala');
    const resto = params.toString();
    navigate({ pathname: local.pathname, search: resto ? `?${resto}` : '', hash: local.hash }, { replace: true });
  }, [local.search, local.pathname, local.hash, abrir, navigate, podePrisao]);
  const voltarAoHub = (de: PredioId) => { setVindoDe(de); setCena('hub'); };
  const abrirRegras = (aba: string) => {
    setPedidoRegras((r) => ({ aba, n: r.n + 1 }));
    abrir('regras');
  };
  const focar = (id: string) => setJanelas((js) => (js.at(-1)?.id === id ? js : [...js.filter((j) => j.id !== id), js.find((j) => j.id === id)!]));
  const fechar = (id: string) => setJanelas((js) => js.filter((j) => j.id !== id));
  const mover = (id: string, x: number, y: number) => setJanelas((js) => js.map((j) => (j.id === id ? { ...j, x, y } : j)));

  const fundo = (e: PointerEvent<HTMLDivElement>) => {
    if (!(e.target as Element).closest('.dt-menubar')) setMenu(null);
  };

  const menus: Array<{ id: string; rotulo: string; itens: Array<{ rotulo: string; acao: () => void } | null> }> = [
    {
      id: 'ledur',
      rotulo: 'Ledur',
      itens: [
        { rotulo: 'Sobre o DEV', acao: () => abrir('sobre') },
        { rotulo: 'Reiniciar', acao: onReiniciar },
        { rotulo: `[${prefs.bootSempre ? 'x' : ' '}] Boot sempre`, acao: () => onPrefs({ ...prefs, bootSempre: !prefs.bootSempre }) },
        null,
        { rotulo: 'Sair do DEV', acao: () => navigate('/') },
      ],
    },
    { id: 'brinquedos', rotulo: 'Setores', itens: NO_MENU.map((t) => ({ rotulo: t.nome, acao: () => abrir(t.id) })) },
    {
      id: 'crt',
      rotulo: 'CRT',
      itens: [
        { rotulo: `[${prefs.crt ? 'x' : ' '}] Ligado`, acao: () => onPrefs({ ...prefs, crt: !prefs.crt }) },
        null,
        ...INTENSIDADES.map((i) => ({
          rotulo: `(${prefs.crtIntensidade === i ? '*' : ' '}) ${ROTULO_INTENSIDADE[i]}`,
          acao: () => onPrefs({ ...prefs, crt: true, crtIntensidade: i }),
        })),
      ],
    },
  ];

  return (
    <div className={`dt-desktop${ligando ? ' dt-ligando' : ''}`} onPointerDown={fundo}>
      <nav className="dt-menubar" aria-label="Menu do DEV">
        {menus.map((m) => (
          <div key={m.id} className="dt-menu">
            <button
              type="button"
              className={`dt-menu-titulo${menu === m.id ? ' dt-aberto' : ''}`}
              aria-expanded={menu === m.id}
              onClick={() => setMenu((atual) => (atual === m.id ? null : m.id))}
              onPointerEnter={() => setMenu((atual) => (atual ? m.id : atual))}
            >
              {m.rotulo}
            </button>
            {menu === m.id && (
              <ul className="dt-menu-lista" role="menu">
                {m.itens.map((item, i) => item
                  ? <li key={item.rotulo} role="none"><button type="button" role="menuitem" onClick={() => { setMenu(null); item.acao(); }}>{item.rotulo}</button></li>
                  : <li key={`sep-${i}`} role="separator" className="dt-separador" />)}
              </ul>
            )}
          </div>
        ))}
        <span className="dt-relogio">{hora}</span>
      </nav>

      {cena === 'prisao' && <PrisaoRetro onSair={() => voltarAoHub('prisao')} />}
      {cena === 'cassino' && <CassinoInterior onAbrir={abrir} onRegras={abrirRegras} onSair={() => voltarAoHub('cassino')} />}
      {cena === 'mindset' && <MindsetInterior onAbrir={abrir} onRegras={abrirRegras} onSair={() => voltarAoHub('mindset')} />}
      {cena === 'zoo' && <ZooInterior onAbrir={abrir} onSair={() => voltarAoHub('zoo')} />}
      {cena === 'hub' && (
        <HubDev onAbrir={abrir} onEntrar={setCena} podePrisao={podePrisao} vindoDe={vindoDe} />
      )}

      {janelas.map((j, i) => {
        const toy = DEV_TOYS.find((t) => t.id === j.id);
        if (!toy) return null;
        const Brinquedo = toy.componente;
        const { regras } = toy;
        return (
          <Window
            key={j.id}
            titulo={toy.nome}
            x={j.x}
            y={j.y}
            largura={toy.largura}
            z={10 + i}
            ativa={i === janelas.length - 1}
            onMover={(x, y) => mover(j.id, x, y)}
            onFechar={() => fechar(j.id)}
            onFocar={() => focar(j.id)}
            onRegras={regras ? () => abrirRegras(regras) : undefined}
            tema={toy.tema}
          >
            <Suspense fallback={<p>Carregando...</p>}>
              {j.id === 'regras' ? <Brinquedo key={pedidoRegras.n} aba={pedidoRegras.aba} /> : <Brinquedo />}
            </Suspense>
          </Window>
        );
      })}
    </div>
  );
}
