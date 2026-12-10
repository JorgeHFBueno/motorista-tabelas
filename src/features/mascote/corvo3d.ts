import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import glbUrl from './corvo.glb?url';

// O corvo 3D low-poly (mascote; modelo e animações aprovados no visor "Corvo 3D low-poly", feitos no Blender por script
// fora deste repositório, em Projetos/Mascote-Corvo). Aqui vêm o modelo (corvo.glb, exportado de lá) e as ações que cabem
// num canto da tela: Grasnar, Bater asas, Curioso (com o Procurando no fim) e Cochilar. As do Negado, da Placa e do
// Teclando ficam no visor, porque usam objetos grandes (placa, computador). O código das ações é o do visor, só tipado.
// Parado, ele respira, pisca e olha para o mouse; de tempos em tempos faz uma ação sozinho; clicar nele faz uma na hora.

type Pose = {
  asas: number; abre: number; ponta: number; bico: number; cx: number; cy: number; cz: number; cf: number; cup: number;
  inc: number; sobe: number; pisca: number; olho: number; achata: number; curva: number; perna: number; pernaDif: number;
  voo: number; gira: number; rola: number; asaDif: number; infla: number; duvida: number; dx: number; penas: number;
  penasO: number[] | null; penasChao: number; poeira: number; poX: number; poZ: number; px: number; pz: number; incQ: number;
};
const novaPose = (): Pose => ({
  asas: 0, abre: 0, ponta: 0, bico: 0, cx: 0, cy: 0, cz: 0, cf: 0, cup: 0, inc: 0, sobe: 0, pisca: 0, olho: 1, achata: 0,
  curva: 0, perna: 0, pernaDif: 0, voo: 0, gira: 0, rola: 0, asaDif: 0, infla: 0, duvida: 0, dx: 0, penas: -1, penasO: null,
  penasChao: 0, poeira: -1, poX: 0, poZ: 0, px: 0, pz: 0, incQ: 0,
});
type Acao = { dur: number; f: (u: number, p: Pose) => void };
export type NomeAcao = 'grasnar' | 'bater' | 'curioso' | 'cochilar';

const PI = Math.PI;
const S = THREE.MathUtils.smoothstep;
const fr = (x: number) => x - Math.floor(x);
const env = (u: number, a: number, b: number) => S(u, 0, a) * (1 - S(u, 1 - b, 1));
const janela = (tt: number, a: number, b: number) => (tt < a || tt > b ? -1 : (tt - a) / (b - a));
const passa = (g: number) => 1 + 2.02 * (g - 1) ** 3 + 1.02 * (g - 1) ** 2; // salto com um leve passar do ponto
const CHAO_INC = 1.35, CHAO_CX = 0.6, CHAO_PX = 0, CHAO_PZ = 0.74;
function poe(p: Pose, q: number, x: number, z: number) { p.poeira = q; p.poX = x; p.poZ = z; }
// travas: [tempo, valores...]; salta para cada chave em T segundos
function chaves(K: number[][], tt: number, T: number, ease: (g: number) => number) {
  let i = 0; while (i < K.length - 1 && K[i + 1][0] <= tt) i++;
  const k = K[i], a = i ? K[i - 1] : k, e = ease(Math.min(1, (tt - k[0]) / T));
  return k.slice(1).map((v, j) => a[j + 1] + (v - a[j + 1]) * e);
}
// travas do curioso: [tempo em s, acena (cx), vira (cy), tomba (cz)]
const CURIOSO = [[0, 0, 0, 0], [0.25, -0.05, 0.85, 0.25], [1.0, -0.02, 0.72, 0.42], [1.45, 0, -0.85, -0.3], [2.1, 0.08, -0.72, -0.45], [2.55, 0, 0, 0]];
function poseCurioso(tt: number, T: number, ease: (g: number) => number): [number, number, number, number, number] {
  let i = 0; while (i < CURIOSO.length - 1 && CURIOSO[i + 1][0] <= tt) i++;
  const k = CURIOSO[i], a = i ? CURIOSO[i - 1] : k, e = ease(Math.min(1, (tt - k[0]) / T));
  return [a[1] + (k[1] - a[1]) * e, a[2] + (k[2] - a[2]) * e, a[3] + (k[3] - a[3]) * e, i, k[0]];
}
const croc = (q: number) => (q < 0.22 ? Math.sin(PI / 2 * q / 0.22) : (1 - (q - 0.22) / 0.78) ** 2);

const grasnar: Acao = { dur: 1.6, f(u, p) {
  const ant = S(u, 0, 0.1) * (1 - S(u, 0.1, 0.18)), v = (u - 0.14) / 0.8, k = v > 0 && v < 1 ? croc(fr(v * 3)) : 0;
  p.inc += k * 0.18 - ant * 0.08; p.cx += -k * 0.44 + ant * 0.1; p.cf += k * 0.14 - ant * 0.06; p.bico += k * 0.62;
  p.asas += k * 0.32 + ant * 0.05; p.olho *= 1 - 0.55 * k; p.achata += k; p.curva += k * 0.22 - ant * 0.05;
} };
const bater: Acao = { dur: 2.4, f(u, p) {
  const e = env(u, 0.12, 0.15), v = S(u, 0.1, 0.9) * 4;
  const ombro = (q: number) => { const w = q < 0.4 ? q / 0.8 : 0.5 + (q - 0.4) / 1.2; return 0.15 + 0.55 * Math.cos(2 * PI * w); };
  const q = fr(v), w = q < 0.4 ? q / 0.8 : 0.5 + (q - 0.4) / 1.2, c = Math.cos(2 * PI * (w - 0.08));
  p.abre += e; p.asas += e * ombro(q); p.ponta += e * 1.1 * (ombro(fr(v - 0.12)) - ombro(q));
  const ar = S(u, 0.12, 0.4) * (1 - S(u, 0.72, 0.95)), b = 2 * PI * (w - 0.3);
  p.sobe += ar * 0.45 - e * 0.16 * c; p.achata += e * 0.5 * c; p.cx += e * (-0.12 - 0.08 * c); p.inc += e * (-0.06 + 0.05 * c);
  p.voo = ar; p.perna += ar * (0.35 + 0.15 * Math.sin(b)); p.pernaDif += ar * 0.07 * Math.sin(b + 1.2);
  p.curva += e * (-0.04 + 0.14 * Math.cos(2 * PI * (w - 0.2)));
} };
const curiosoSo: Acao = { dur: 2.8, f(u, p) {
  const tt = u * 2.8, [cx, cy, cz, i, k0] = poseCurioso(tt, 0.09, passa);
  const ss = (g: number) => g * g * (3 - 2 * g), [bx, by, bz] = poseCurioso(tt, 0.45, ss);
  const vel = Math.abs(by - poseCurioso(Math.max(0, tt - 0.06), 0.45, ss)[1]) / 0.06;
  const e = env(u, 0.1, 0.12), imp = i ? Math.exp(-(tt - k0) * 7) : 0;
  p.cx += cx; p.cy += cy; p.cz += cz; if (i && tt - k0 < 0.14 && (i === 1 || i === 3)) p.pisca = 1;
  p.gira += by * 0.3; p.rola += bz * 0.12; p.inc += e * 0.08 + bx * 0.3; p.achata += imp * 0.25;
  p.asas += e * (0.05 + 0.03 * Math.sin(tt * 4.5)) + vel * 0.035; p.asaDif += bz * 0.15; p.curva += imp * 0.1 + e * 0.03;
} };
const procurando: Acao = { dur: 4.8, f(u, p) {
  const tt = u * 4.8;
  const [o] = chaves([[0, 0], [0.12, 0.55], [0.55, -0.45], [0.95, 0]], tt, 0.09, passa); p.cy += o; p.gira += o * 0.15; p.asaDif += o * 0.05;
  for (const [a, b] of [[1.05, 1.45], [1.55, 1.95]]) {
    const q = janela(tt, a, b); if (q < 0) continue; const d = Math.sin(PI * q);
    p.incQ += CHAO_INC * d; p.cx += CHAO_CX * d ** 0.6; p.cf += 0.1 * d; p.curva += 0.22 * d; p.asas += 0.08 * d; p.abre += 0.05 * d;
    p.achata += 0.12 * d; if (q > 0.45) poe(p, (q - 0.45) / 0.55, CHAO_PX, CHAO_PZ);
  }
  const e3 = S(tt, 2.0, 2.2) * (1 - S(tt, 2.7, 2.9)); p.cf += 0.3 * e3; p.cup += 0.1 * e3; p.cx -= 0.22 * e3; p.achata -= 0.3 * e3;
  const e4 = S(tt, 2.7, 2.85) * (1 - S(tt, 3.3, 3.5)); p.cy += 2.2 * e4; p.gira += 0.5 * e4; p.cz -= 0.15 * e4; p.asaDif -= 0.1 * e4; p.curva -= 0.05 * e4;
  p.duvida = S(tt, 2.05, 2.2) * (1 - S(tt, 3.3, 3.5)); p.dx = -0.6 * e4;
  const q5 = janela(tt, 3.55, 4.15);
  if (q5 >= 0) {
    const k = Math.max(0, Math.sin(2 * PI * 2 * q5)), d = Math.sin(PI * q5);
    p.perna += 0.35 * k; p.pernaDif += 0.35 * k; p.inc += 0.15 * d; p.cx += 0.3 * d; p.curva += 0.08 * k; p.rola -= 0.04 * k; poe(p, fr(q5 * 2), 0.35, -0.75);
  }
  const q6 = janela(tt, 4.15, 4.8);
  if (q6 >= 0) {
    const d = Math.sin(PI * q6); p.asas += -0.04 * d + 0.07 * d * Math.sin(2 * PI * 7 * q6); p.infla += 0.03 * d;
    p.rola += 0.04 * d * Math.sin(2 * PI * 6 * q6); p.cz += 0.1 * d; p.olho *= 1 - 0.4 * d;
  }
  p.curva += 0.03 * Math.sin(tt * 3);
} };
// Curioso + Procurando numa ação só: o Curioso inteiro e, quando a cabeça volta ao centro, o Procurando a partir das
// bicadas; no fim solta umas penas e fica olhando elas caírem
const DC = 2.8, EMENDA = 2.6, PULA = 1.0, CAI = 1.0;
const curioso: Acao = { dur: EMENDA + procurando.dur - PULA + CAI, f(u, p) {
  const tt = u * this.dur, t2 = tt - EMENDA + PULA;
  if (tt < DC) curiosoSo.f(tt / DC, p);
  if (t2 >= PULA) procurando.f(Math.min(t2, procurando.dur) / procurando.dur, p);
  if (t2 > 4.25) p.penas = Math.min(1, (t2 - 4.25) / 1.45);
  const olha = S(t2, 4.6, 4.95) * (1 - S(t2, 5.45, 5.8));
  p.cx += 0.3 * olha; p.cy += 0.25 * Math.sin(t2 * 2.2) * olha; p.cz += 0.12 * olha; p.inc += 0.06 * olha;
  p.gira += 0.06 * olha; p.asas += 0.03 * olha; p.curva += 0.04 * olha; p.olho *= 1 - 0.2 * olha;
} };
const ACOES: Record<Exclude<NomeAcao, 'cochilar'>, Acao> = { grasnar, bater, curioso };
const SOZINHO: NomeAcao[] = ['grasnar', 'bater', 'curioso', 'cochilar'];

type Morph = THREE.Mesh & { morphTargetDictionary: Record<string, number>; morphTargetInfluences: number[] };
const comMorph = (o: THREE.Object3D, lista: Morph[]) =>
  o.traverse((m) => { const x = m as Morph; if (x.morphTargetInfluences && x.morphTargetDictionary) lista.push(x); });
const eixoLocal = (o: THREE.Object3D, x: number, y: number, z: number) =>
  new THREE.Vector3(x, y, z).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize();

/** Monta o corvo dentro de `el` (que dá o tamanho) e devolve a função que desmonta tudo. */
export function montarCorvo(el: HTMLElement, opcoes: { movimentoReduzido: boolean }): () => void {
  let vivo = true;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  r.setClearColor(0x000000, 0);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.domElement.style.display = 'block';
  el.appendChild(r.domElement);
  const sc = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  cam.position.set(0, 3.1, 17); cam.lookAt(0, 2.15, 0);   // cabe com as asas abertas (Bater asas)
  sc.add(new THREE.HemisphereLight(0xdfe6f2, 0x6b6660, 1.1));
  const k = new THREE.DirectionalLight(0xfff2e2, 2.6); k.position.set(3, 6, 5); k.castShadow = true; k.shadow.mapSize.set(1024, 1024);
  Object.assign(k.shadow.camera, { left: -4, right: 4, top: 5, bottom: -2 }); k.shadow.bias = -0.0005; sc.add(k);
  const rim = new THREE.DirectionalLight(0x86b4ff, 3.0); rim.position.set(-4, 3, -4); sc.add(rim);
  // chão invisível: só a sombra dele aparece, sobre a página
  const chao = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.ShadowMaterial({ opacity: 0.22 }));
  chao.rotation.x = -PI / 2; chao.receiveShadow = true; sc.add(chao);

  // hierarquia: base (nos pés, gira para olhar) > lean (inclina e pula a partir dos pés) > corvo
  const base = new THREE.Group(), lean = new THREE.Group(); sc.add(base); base.add(lean);
  const qa = new THREE.Quaternion();
  let corvo: THREE.Object3D | null = null;
  let pivot!: THREE.Group, pivot0!: THREE.Vector3, bico!: THREE.Object3D, bico0!: { q: THREE.Quaternion; eixo: THREE.Vector3 };
  let asaE!: THREE.Object3D, asaD!: THREE.Object3D, quadril!: THREE.Group, pernaE!: THREE.Object3D, pernaD!: THREE.Object3D;
  let olhos: THREE.Object3D[] = [];
  const asaMorph: { E: Morph[]; D: Morph[] } = { E: [], D: [] }, corpoMorph: Morph[] = [], pernaMorph: Morph[] = [];
  const HQ = new THREE.Vector3(), pes0 = new THREE.Vector3();

  // "?" de dúvida que flutua sobre a cabeça (no Procurando)
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  { const g = cv.getContext('2d'); if (g) { g.fillStyle = '#c9781e'; g.font = '900 112px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 64, 72); } }
  const qTx = new THREE.CanvasTexture(cv); qTx.colorSpace = THREE.SRGBColorSpace;
  const duvida = new THREE.Sprite(new THREE.SpriteMaterial({ map: qTx, transparent: true, depthWrite: false })); duvida.scale.set(0.75, 0.75, 1); duvida.visible = false;
  // penas soltas ao ajeitar a asa (no fim do Curioso)
  const penaGeo = new THREE.SphereGeometry(1, 8, 4);
  const penas = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(penaGeo, new THREE.MeshStandardMaterial({ color: 0x4f5b6d, roughness: 0.7, transparent: true }));
    m.scale.set(0.09, 0.3, 0.025); m.castShadow = true; m.visible = false; base.add(m); return { m, i };
  });
  // poeira das bicadas e da ciscada
  const poeira = Array.from({ length: 7 }, (_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), new THREE.MeshBasicMaterial({ color: 0xb9b2a3, transparent: true, depthWrite: false }));
    m.visible = false; base.add(m); const a = i / 7 * 2 * PI; return { m, d: new THREE.Vector3(Math.cos(a), 0, Math.sin(a) * 0.7) };
  });

  new GLTFLoader().loadAsync(glbUrl).then((g) => {
    if (!vivo) return;
    const c = g.scene;
    c.traverse((o) => {
      const m = o as Morph;
      if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      if (m.morphTargetInfluences) m.morphTargetInfluences.fill(0);   // mãos e asas começam na pose de descanso
    });
    pernaE = c.getObjectByName('PernaE')!; pernaD = c.getObjectByName('PernaD')!;
    const pes = new THREE.Box3().setFromObject(pernaE).union(new THREE.Box3().setFromObject(pernaD)).getCenter(new THREE.Vector3());
    pes0.copy(pes); base.position.set(pes.x, 0, pes.z); lean.add(c); c.position.set(-pes.x, 0, -pes.z); c.updateMatrixWorld(true);
    // a cabeça (crânio, bico de baixo e olhos) gira em torno do marcador do pescoço
    const pesc = c.getObjectByName('Pescoco')!;
    pivot = new THREE.Group(); pesc.parent!.add(pivot); pivot.position.copy(pesc.position); pivot.updateMatrixWorld(true); pivot0 = pivot.position.clone();
    olhos = ['OlhoE', 'OlhoD'].map((n) => c.getObjectByName(n)!); bico = c.getObjectByName('BicoInf')!;
    for (const o of [c.getObjectByName('Cranio')!, bico, ...olhos]) pivot.attach(o);
    // as pernas giram no quadril e, no ar, acompanham a curva do tronco
    const qm = c.getObjectByName('Quadril')!;
    quadril = new THREE.Group(); qm.parent!.add(quadril); quadril.position.copy(qm.position); quadril.updateMatrixWorld(true);
    quadril.attach(pernaE); quadril.attach(pernaD);
    HQ.copy(lean.worldToLocal(quadril.getWorldPosition(new THREE.Vector3())));   // o tronco inclina em volta do quadril (bicadas)
    comMorph(pernaE, pernaMorph); comMorph(pernaD, pernaMorph);
    comMorph(c.getObjectByName('Corpo')!, corpoMorph);
    asaE = c.getObjectByName('AsaE')!; asaD = c.getObjectByName('AsaD')!;
    comMorph(asaE, asaMorph.E); comMorph(asaD, asaMorph.D);
    bico0 = { q: bico.quaternion.clone(), eixo: eixoLocal(bico, 1, 0, 0) };
    olhos.forEach((o) => o.traverse((m) => { const x = m as THREE.Mesh; if (x.isMesh) { x.material = new THREE.MeshBasicMaterial({ color: 0xffffff }); x.castShadow = false; } }));
    pivot.add(duvida);
    corvo = c;
  }).catch(() => { /* sem o modelo, o canto fica vazio */ });

  // ação atual, cochilo e a próxima ação sozinho
  let acao: { a: Acao; t: number } | null = null, dormir = 0, dormirAlvo = 0, acordar = 0;
  let proxima = 8 + Math.random() * 8;
  const fazer = (n: NomeAcao) => {
    if (n === 'cochilar') { acao = null; dormirAlvo = 1; acordar = 9 + Math.random() * 6; return; }
    dormirAlvo = 0; acao = { a: ACOES[n], t: 0 };
  };

  // olha para o mouse (em qualquer lugar da janela, em relação a ele); clicar nele faz uma ação
  let ax = 0, ay = 0, mouse = false, look = 0, pisc = 0, prox = 2.5;
  const mover = (e: PointerEvent) => {
    const b = el.getBoundingClientRect();
    ax = Math.max(-1, Math.min(1, (e.clientX - (b.left + b.width / 2)) / (window.innerWidth / 2)));
    ay = Math.max(-1, Math.min(1, (e.clientY - (b.top + b.height * 0.3)) / (window.innerHeight / 2)));
    mouse = true;
  };
  const saiu = () => { mouse = false; };
  const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
  const clicar = (e: MouseEvent) => {
    if (!corvo) return;
    const b = r.domElement.getBoundingClientRect();
    ptr.set((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(ptr, cam);
    if (!ray.intersectObject(corvo, true).length) return;
    const opcoes = SOZINHO.filter((n) => n !== 'cochilar');
    fazer(opcoes[Math.floor(Math.random() * opcoes.length)]);
    proxima = 15 + Math.random() * 15;
  };
  window.addEventListener('pointermove', mover);
  document.addEventListener('pointerleave', saiu);
  r.domElement.addEventListener('click', clicar);

  const tamanho = () => {
    const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
    r.setSize(w, h, false); r.domElement.style.width = '100%'; r.domElement.style.height = '100%';
    cam.aspect = w / h; cam.updateProjectionMatrix();
  };
  tamanho();
  const ro = new ResizeObserver(tamanho); ro.observe(el);

  const aplicar = (p: Pose, t: number) => {
    duvida.visible = p.duvida > 0.01; duvida.material.opacity = p.duvida; duvida.position.set(0.45 + p.dx, 1.05 + 0.06 * Math.sin(t * 5), 0.35);
    penas.forEach(({ m, i }) => {
      const q = (p.penas - i * 0.12) / 0.76; m.visible = p.penas >= 0 && q >= 0 && q <= 1; if (!m.visible) return;
      const c = Math.min(1, q / 0.8), sx = i === 1 ? -1 : 1, f = i * 2.1, o = p.penasO || [p.px, p.pz], chaoY = p.penasChao || 0.04;
      m.position.set(sx * (0.95 + 0.25 * Math.sin(q * 8 + f) + q * 0.5) + o[0] - p.px, 1.9 - (1.9 - chaoY) * c, 0.1 - 0.3 * i + q * 0.3 + o[1] - p.pz);
      m.rotation.set(c * PI / 2, f, 0.6 * Math.sin(q * 8 + f) * (1 - c));
      (m.material as THREE.MeshStandardMaterial).opacity = q > 0.85 ? 1 - (q - 0.85) / 0.15 : 1;
    });
    poeira.forEach(({ m, d }, i) => {
      const v = p.poeira >= 0; m.visible = v;
      if (v) { const a = p.poeira; m.position.set(p.poX + d.x * a * 0.55, 0.07 + Math.sin(PI * a) * (0.25 + 0.1 * (i % 3)), p.poZ + d.z * a * 0.55); (m.material as THREE.MeshBasicMaterial).opacity = 1 - a; }
    });
  };

  const clk = new THREE.Clock();
  let t = 0, quadro = 0;
  const loop = () => {
    if (!vivo) return;
    quadro = requestAnimationFrame(loop);
    const dt = Math.min(clk.getDelta(), 0.05); t += dt;
    if (corvo) {
      if (!opcoes.movimentoReduzido && !acao && dormirAlvo === 0) {
        proxima -= dt;
        if (proxima < 0) { fazer(SOZINHO[Math.floor(Math.random() * SOZINHO.length)]); proxima = 15 + Math.random() * 15; }
      }
      if (dormirAlvo === 1) { acordar -= dt; if (acordar < 0) dormirAlvo = 0; }
      dormir += (dormirAlvo - dormir) * Math.min(1, dt * 3); const acordado = 1 - dormir;
      let tx = ax, ty = ay; if (!mouse) { tx = Math.sin(t * 0.5) * 0.55; ty = Math.sin(t * 0.8) * 0.12; }
      look += (tx * 0.6 * acordado - look) * 0.06; corvo.rotation.x += (ty * 0.07 * acordado - corvo.rotation.x) * 0.06;
      const p = novaPose();
      p.sobe += Math.sin(t * (dormir > 0.5 ? 1.2 : 2)) * 0.015; p.curva += Math.sin(t * (dormir > 0.5 ? 1.2 : 2) - 0.6) * 0.015;   // respiração
      // cochilo: estufa as penas, a cabeça cai de lado, o rabo e as asas cedem, balança devagar e cabeceia de tempos em tempos
      { const br = Math.sin(t * 1.2), f = fr(t / 7), cai = S(f, 0.1, 0.85) * (1 - S(f, 0.85, 0.9)), susto = f > 0.85 ? Math.exp(-(f - 0.85) * 7 * 9) : 0;
        p.cx += dormir * (0.5 + 0.04 * br + 0.14 * cai - 0.05 * susto); p.cz += dormir * (0.12 + 0.03 * Math.sin(t * 0.45)); p.inc += dormir * (0.06 + 0.03 * cai);
        p.curva += dormir * (-0.06 + 0.02 * br + 0.06 * susto); p.infla += dormir * (0.035 + 0.012 * br); p.asas += dormir * (-0.03 + 0.025 * br + 0.08 * susto);
        p.rola += dormir * 0.03 * Math.sin(t * 0.45); p.achata -= dormir * 0.15 * br; }
      if (acao) { acao.t += dt; const u = Math.min(1, acao.t / acao.a.dur); acao.a.f(u, p); if (u >= 1) acao = null; }
      base.position.x = pes0.x + p.px; base.position.z = pes0.z + p.pz; base.rotation.y = look + p.gira;
      lean.rotation.x = p.inc + p.incQ;
      const c = Math.cos(p.incQ), sn = Math.sin(p.incQ);
      lean.position.z = HQ.z - (HQ.y * sn + HQ.z * c);
      lean.rotation.z = p.rola; lean.position.y = p.sobe + HQ.y - (HQ.y * c - HQ.z * sn);
      lean.scale.set(1 + 0.025 * p.achata, 1 - 0.05 * p.achata, 1 + 0.025 * p.achata).multiplyScalar(1 + p.infla);
      pivot.rotation.set(p.cx, p.cy, p.cz); pivot.position.set(pivot0.x, pivot0.y + p.cup, pivot0.z + p.cf);
      bico.quaternion.copy(bico0.q).multiply(qa.setFromAxisAngle(bico0.eixo, p.bico));
      asaD.rotation.z = p.asas + p.asaDif + Math.sin(t * 2) * 0.015; asaE.rotation.z = -p.asas + p.asaDif - Math.sin(t * 2) * 0.015;
      aplicar(p, t);
      for (const lado of ['E', 'D'] as const) asaMorph[lado].forEach((m) => {
        const d = m.morphTargetDictionary, f = m.morphTargetInfluences;
        if (d.Aberta !== undefined) f[d.Aberta] = Math.min(1, p.abre);
        if (d.PontaCima !== undefined) f[d.PontaCima] = Math.max(0, p.ponta) / 0.6;
        if (d.PontaBaixo !== undefined) f[d.PontaBaixo] = Math.max(0, -p.ponta) / 0.6;
      });
      corpoMorph.forEach((m) => { const d = m.morphTargetDictionary, f = m.morphTargetInfluences; f[d.CurvaCima] = Math.max(0, p.curva) / 0.3; f[d.CurvaBaixo] = Math.max(0, -p.curva) / 0.3; });
      quadril.rotation.x = p.curva * p.voo - p.incQ;
      pernaMorph.forEach((m) => { const i = m.morphTargetDictionary.Fechado; if (i !== undefined) m.morphTargetInfluences[i] = Math.min(1, p.voo * 1.6); });
      pernaD.rotation.x = p.perna + p.pernaDif; pernaE.rotation.x = p.perna - p.pernaDif;
      prox -= dt; if (prox < 0 && pisc <= 0) { pisc = 0.14; prox = 2 + Math.random() * 3; } if (pisc > 0) pisc -= dt;
      const olho = dormir > 0.3 ? 0.08 : (pisc > 0 || p.pisca ? 0.1 : p.olho); olhos.forEach((o) => { o.scale.y += (olho - o.scale.y) * 0.5; });
    }
    r.render(sc, cam);
  };
  loop();

  return () => {
    vivo = false;
    cancelAnimationFrame(quadro);
    ro.disconnect();
    window.removeEventListener('pointermove', mover);
    document.removeEventListener('pointerleave', saiu);
    r.domElement.removeEventListener('click', clicar);
    sc.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material; if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
    });
    qTx.dispose();
    r.dispose(); r.forceContextLoss(); r.domElement.remove();
  };
}
