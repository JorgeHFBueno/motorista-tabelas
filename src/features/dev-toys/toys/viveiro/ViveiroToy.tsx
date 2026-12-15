import { useEffect, useRef, useState } from 'react';
import { ESCALA } from '../../escala';
import {
  EVENTO_VIVEIRO, FAMINTO, MAX_CRIATURAS, aprenderSkill, atualizar, chocar, estagio, fomeAgora, gravarViveiro, lerViveiro, nomeDe,
  novaSemente, soltar, type Criatura, type Viveiro,
} from '../crawler/criaturas';
import { SKILL, SKILLS, XP_POR_NIVEL, nivelDe, pontosLivres, type Skill } from '../crawler/habilidades';
import { NOME_ESTAGIO, NOME_PLANO, paramsDe, proximoEstagio, raiosDe, visualDe } from '../crawler/genoma';
import { desenharCrawler, desenharOvo } from '../crawler/render';
import { criarCrawler } from '../crawler/sim';
import { CUSTO_SKILL, alterarCarteira, lerCarteira, mover, podePagarSkill } from '../fichas/carteira';
import { anotar } from '../fichas/historico';
import { useCarteira } from '../fichas/hooks';

const RL = 170; // retrato, px a 100%
const RA = 95;

// Retrato parado do Crawler (ou o ovo), desenhado conforme o genoma e o estágio.
function Retrato({ c }: { c: Criatura }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const px = Math.min(window.devicePixelRatio || 1, 2) * ESCALA;
    canvas.width = Math.round(RL * px);
    canvas.height = Math.round(RA * px);
    ctx.setTransform(px, 0, 0, px, 0, 0);
    ctx.clearRect(0, 0, RL, RA);
    const est = estagio(c);
    if (est === 'ovo') {
      desenharOvo(ctx, RL / 2, RA / 2, 0);
      return;
    }
    // cabe o corpo inteiro com as pernas abertas (aranhas e polvos têm pernas bem maiores que o corpo)
    const p = paramsDe(c.genoma, est, c.skills);
    const v = visualDe(c.genoma, est, c.skills);
    const comprimento = (p.segmentos - 1) * p.dist;
    const perna = (p.coxa + p.canela) * 0.85 + p.quadril;
    const raio = Math.max(...raiosDe(v.plano, v.espessura, p.segmentos, v.aparencia.barriga)) + 14 * v.aparencia.expansao;
    const k = Math.min(1, (RL - 8) / (comprimento + 2 * Math.max(perna, raio) + 16), (RA - 6) / (2 * Math.max(perna, raio) + 8));
    ctx.translate(RL / 2, RA / 2);
    ctx.scale(k, k);
    desenharCrawler(ctx, criarCrawler(p, comprimento / 2, 0, c.seed), v);
  }, [c]);
  return <canvas ref={ref} style={{ width: RL * ESCALA, height: RA * ESCALA }} />;
}

// Skill tree de um Crawler: cada nível dá um ponto; [+] gasta (para sempre) um ponto e CUSTO_SKILL fichas da carteira
// numa skill que ainda não está no máximo.
function Skills({ c }: { c: Criatura }) {
  const carteira = useCarteira();
  const pontos = pontosLivres(c.xp, c.skills);
  const nivel = nivelDe(c.xp);
  const gastar = (k: Skill) => {
    if (!podePagarSkill(lerCarteira())) return;
    const v = lerViveiro();
    const salva = v.criaturas.find((x) => x.id === c.id);
    const nova = salva && aprenderSkill(salva, k);
    if (!salva || !nova || nova === salva) return;
    alterarCarteira((cart) => mover(cart, -CUSTO_SKILL));
    anotar('SKILL', -CUSTO_SKILL, `${SKILL[k].nome} . ${nomeDe(salva)}`);
    gravarViveiro(atualizar(v, nova));
  };
  const semDinheiro = !podePagarSkill(carteira);
  return (
    <div className="dt-skills">
      <p>
        {pontos ? `${pontos} ${pontos === 1 ? 'PONTO' : 'PONTOS'} PARA GASTAR` : 'SEM PONTOS'} . PROXIMO NIVEL EM {nivel * XP_POR_NIVEL - Math.floor(c.xp)} XP
      </p>
      <p>CADA PONTO CUSTA {CUSTO_SKILL} FICHAS . VOCE TEM {carteira.fichas}{pontos > 0 && semDinheiro ? ' (GANHE FICHAS NOS JOGOS)' : ''}</p>
      {SKILLS.map((k) => {
        const n = c.skills[k];
        const { nome, max, efeito } = SKILL[k];
        return (
          <div key={k} className="dt-skill">
            <span>{nome}</span>
            <span>{barra(n / max, max)} {n}/{max}</span>
            <span className="dt-skill-efeito">{n ? efeito(n) : '-'}</span>
            {pontos > 0 && n < max && (
              <button type="button" onClick={() => gastar(k)} disabled={semDinheiro} aria-label={`Aprender ${nome} por ${CUSTO_SKILL} fichas`}>
                <span className="dt-rotulo">+</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

const barra = (valor: number, total = 10) => {
  const cheio = Math.round(Math.min(1, Math.max(0, valor)) * total);
  return `[${'#'.repeat(cheio)}${'.'.repeat(total - cheio)}]`;
};

// Medidor colorido da ficha (0 a 1); a cor vem de quem chama (a fome vai do verde ao vermelho).
const Medidor = ({ valor, cor }: { valor: number; cor: string }) => (
  <span className="dt-medidor" aria-hidden="true">
    <span style={{ width: `${Math.round(Math.min(1, Math.max(0, valor)) * 100)}%`, background: cor }} />
  </span>
);

// Viveiro: os Crawlers deste navegador (até 6). Mostra estágio, experiência, fome e o último xerox; escolhe quem
// alimenta no Crawler, choca ovos e solta.
export default function ViveiroToy() {
  const [viveiro, setViveiro] = useState<Viveiro>(() => lerViveiro());
  const [agora, setAgora] = useState(() => Date.now());
  const [soltando, setSoltando] = useState<string | null>(null);
  const [vendoSkills, setVendoSkills] = useState<string | null>(null);

  useEffect(() => {
    const atualizar = () => { setViveiro(lerViveiro()); setAgora(Date.now()); };
    window.addEventListener(EVENTO_VIVEIRO, atualizar);
    const t = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => { window.removeEventListener(EVENTO_VIVEIRO, atualizar); window.clearInterval(t); };
  }, []);

  const mudar = (v: Viveiro) => gravarViveiro(v); // o evento atualiza esta janela e a do Crawler
  const alimentar = (id: string) => {
    mudar({ ...lerViveiro(), ativa: id });
    window.dispatchEvent(new CustomEvent('ledur:dev-abrir', { detail: 'crawler' }));
  };

  const vagas = MAX_CRIATURAS - viveiro.criaturas.length;
  return (
    <div className="dt-viveiro">
      {viveiro.criaturas.map((c) => {
        const est = estagio(c);
        const fome = fomeAgora(c, agora);
        const prox = proximoEstagio(c.xp);
        const ativa = c.id === viveiro.ativa;
        const pontos = pontosLivres(c.xp, c.skills);
        const faminta = fome >= FAMINTO;
        return (
          <section key={c.id} className={`dt-ficha${ativa ? ' dt-ficha-ativa' : ''}${faminta ? ' dt-ficha-faminta' : ''}`}>
            <p className="dt-ficha-nome">
              <span>{nomeDe(c)}</span>
              {ativa && <span className="dt-ficha-etiqueta">ALIMENTANDO</span>}
              {faminta && <span className="dt-ficha-etiqueta dt-ficha-etiqueta-faminta">FAMINTA</span>}
            </p>
            <Retrato c={c} />
            <p>{est === 'ovo' ? 'OVO' : `${NOME_PLANO[c.genoma.plano]} ${NOME_ESTAGIO[est]}`} . NV {nivelDe(c.xp)}</p>
            <p className="dt-ficha-medida">
              XP <Medidor valor={prox ? c.xp / prox.xp : 1} cor="#5a9ad0" /> {Math.round(c.xp)}{prox ? `/${prox.xp}` : ' MAX'}
            </p>
            <p className="dt-ficha-medida">
              FOME <Medidor valor={fome / 100} cor={`hsl(${Math.round(120 - 1.2 * Math.min(100, fome))} 62% 46%)`} /> {Math.round(fome)}
            </p>
            <p>XEROX {c.xeroxes} . MELHOR NOTA {c.melhorNota} . LEU {c.corpus.length} PALAVRAS</p>
            {c.ultimo && (
              <p className="dt-ficha-xerox">
                &quot;{c.ultimo.texto.split(' ').slice(0, 14).join(' ')}...&quot; NOTA {c.ultimo.nota}{c.ultimo.gostei ? ' . GOSTEI' : ''}
              </p>
            )}
            {vendoSkills === c.id && <Skills c={c} />}
            <div className="dt-ficha-botoes">
              {!ativa && <button type="button" onClick={() => alimentar(c.id)}><span className="dt-rotulo">Alimentar</span></button>}
              <button type="button" onClick={() => setVendoSkills(vendoSkills === c.id ? null : c.id)} aria-expanded={vendoSkills === c.id}>
                <span className="dt-rotulo">Skills{pontos ? ` +${pontos}` : ''}</span>
              </button>
              {soltando === c.id ? (
                <>
                  <span>Soltar?</span>
                  <button type="button" onClick={() => { setSoltando(null); mudar(soltar(lerViveiro(), c.id)); }}>
                    <span className="dt-rotulo">Sim</span>
                  </button>
                  <button type="button" onClick={() => setSoltando(null)}><span className="dt-rotulo">Nao</span></button>
                </>
              ) : (
                <button type="button" onClick={() => setSoltando(c.id)}><span className="dt-rotulo">Soltar</span></button>
              )}
            </div>
          </section>
        );
      })}
      {vagas > 0 && (
        <section className="dt-ficha dt-ficha-vazia">
          <p>{vagas} {vagas === 1 ? 'VAGA' : 'VAGAS'}</p>
          <button type="button" onClick={() => mudar(chocar(lerViveiro(), novaSemente(), Date.now()))}><span className="dt-rotulo">Chocar ovo</span></button>
        </section>
      )}
    </div>
  );
}
