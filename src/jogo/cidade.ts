import type { Desenho } from './desenhos.ts';

/** Cidade vista de cima, em perspectiva isométrica. Tudo aqui é só desenho. */
export const MAPA = { largura: 1600, altura: 900 };
const T = 32;
const ORIGEM = { x: 800, y: 40 };

type P = [number, number];
const iso = (gx: number, gy: number, z = 0): P => [(gx - gy) * T, ((gx + gy) * T) / 2 - z * T];

export const noMapa = (gx: number, gy: number) => {
  const [x, y] = iso(gx, gy);
  return { x: x + ORIGEM.x, y: y + ORIGEM.y };
};

export const LUGARES: Record<string, { gx: number; gy: number }> = {
  casa: { gx: 9, gy: 27.6 },
  padaria: { gx: 21, gy: 24 },
  oficina: { gx: 16, gy: 13.6 },
  fabrica: { gx: 27.4, gy: 14.4 },
  usina: { gx: 21, gy: 5.6 },
};

/** Lotes de cada bairro. O oitavo lote em diante repete a sequência mais para o lado. */
const LOTES_DA_CASA: P[] = [[5, 18], [9, 18], [13, 18], [5, 24], [9, 24], [13, 24], [1, 18], [1, 24]];
export const loteDaCasa = (i: number): P => LOTES_DA_CASA[i % LOTES_DA_CASA.length]!;

const pts = (lista: P[]) => lista.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const poli = (lista: P[], cor: string, extra = '') => `<polygon points="${pts(lista)}" fill="${cor}" ${extra}/>`;

const canais = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const misturar = (hex: string, fator: number[]) =>
  `rgb(${canais(hex).map((c, i) => Math.round(Math.min(255, c * fator[i]!))).join(',')})`;
const LUA = [0.27, 0.39, 0.45];
const LAMPADA = [0.98, 0.84, 0.66];

interface Luz {
  aceso: boolean;
}
const tom = (hex: string, l: Luz, face: number) => misturar(hex, (l.aceso ? LAMPADA : LUA).map((c) => c * face));

/** Caixa com as duas faces visíveis e o topo. */
function caixa(x: number, y: number, w: number, d: number, h: number, cor: string, l: Luz, topo = cor, z = 0): string {
  const a = iso(x, y + d, z);
  const b = iso(x + w, y + d, z);
  const c = iso(x + w, y, z);
  const A = iso(x, y + d, z + h);
  const B = iso(x + w, y + d, z + h);
  const C = iso(x + w, y, z + h);
  const D = iso(x, y, z + h);
  return poli([a, b, B, A], tom(cor, l, 0.78)) + poli([b, c, C, B], tom(cor, l, 1)) + poli([A, B, C, D], tom(topo, l, 1.25));
}

/** Retângulo em uma das faces: `y` é a da esquerda, `x` a da direita. */
function naFace(face: 'x' | 'y', fixo: number, u0: number, u1: number, z0: number, z1: number, cor: string, extra = ''): string {
  const p = (u: number, z: number) => (face === 'y' ? iso(u, fixo, z) : iso(fixo, u, z));
  return poli([p(u0, z0), p(u1, z0), p(u1, z1), p(u0, z1)], cor, extra);
}

const janela = (l: Luz) => (l.aceso ? '#ffe09a' : '#0c1f25');

function casa(variante: number, l: Luz): string {
  const paredes = ['#e9dcc0', '#d98f6b', '#a9c9b8', '#e2bd62', '#c9d3dc', '#d7a7a0'][variante % 6]!;
  const telha = '#b4573a';
  const [w, d, h] = [3, 2.7, 1.45];
  const x = -w / 2;
  const y = -d / 2;
  const beiral = 0.28;
  const topo = h + 1.05;
  const y1 = y + d;
  const x1 = x + w;
  return [
    poli([iso(x - 0.5, y1 + 0.7), iso(x1 + 0.9, y1 + 0.7), iso(x1 + 0.9, y - 0.4), iso(x - 0.5, y - 0.4)], l.aceso ? '#3d5a3f' : '#14322f'),
    caixa(x, y, w, d, h, paredes, l),
    poli([iso(x1, y1, h), iso(x1, y, h), iso(x1, 0, topo - 0.05)], tom(paredes, l, 1)),
    // telhado de duas águas, com a cumeeira no sentido da rua
    poli([iso(x - beiral, 0, topo), iso(x1 + beiral, 0, topo), iso(x1 + beiral, y - beiral, h - 0.16), iso(x - beiral, y - beiral, h - 0.16)], tom(telha, l, 0.8)),
    poli([iso(x - beiral, y1 + beiral, h - 0.16), iso(x1 + beiral, y1 + beiral, h - 0.16), iso(x1 + beiral, 0, topo), iso(x - beiral, 0, topo)], tom(telha, l, 1.2)),
    ...[0.25, 0.5, 0.75].map((k) => {
      const a = iso(x - beiral, (y1 + beiral) * (1 - k), h - 0.16 + (topo - h + 0.16) * k);
      const b = iso(x1 + beiral, (y1 + beiral) * (1 - k), h - 0.16 + (topo - h + 0.16) * k);
      return `<path d="M${a}L${b}" stroke="${tom('#7d3a26', l, 1)}" stroke-width="1.6"/>`;
    }),
    naFace('y', y1, x + 0.35, x + 1.05, 0.55, 1.12, janela(l)),
    naFace('y', y1, x + 1.35, x + 1.85, 0, 1.12, tom('#7a4a2c', l, 1)),
    naFace('y', y1, x + 2.12, x + 2.72, 0.55, 1.12, janela(l)),
    naFace('x', x1, -0.95, -0.25, 0.55, 1.15, janela(l)),
    naFace('x', x1, 0.25, 0.95, 0.55, 1.15, janela(l)),
  ].join('');
}

function padaria(l: Luz): string {
  const toldo = Array.from({ length: 8 }, (_, i) => {
    const u = -2.2 + i * 0.55;
    return poli([iso(u, 1.5, 1.35), iso(u + 0.55, 1.5, 1.35), iso(u + 0.55, 2.25, 0.95), iso(u, 2.25, 0.95)], tom(i % 2 ? '#f3ead6' : '#c8442f', l, 1.1));
  }).join('');
  return (
    caixa(-2.2, -1.5, 4.4, 3, 2.3, '#e6cfa3', l, '#a78f6c') +
    naFace('y', 1.5, -1.9, 0.6, 0.15, 1.2, janela(l)) + naFace('y', 1.5, 0.95, 1.7, 0, 1.2, tom('#6b3f24', l, 1)) +
    naFace('y', 1.5, -1.7, 1.7, 1.55, 2.1, tom('#8a3b28', l, 1.1)) + naFace('x', 2.2, -1, 0.8, 0.7, 1.6, janela(l)) +
    toldo + caixa(-1.5, -1, 0.7, 0.7, 1.3, '#9d6b52', l, '#9d6b52', 2.3)
  );
}

function oficina(l: Luz): string {
  return (
    caixa(-2.4, -1.9, 4.8, 3.8, 2, '#8fa3a8', l, '#66787d') +
    naFace('y', 1.9, -2, -0.2, 0, 1.55, tom('#4b5a5f', l, 1)) + naFace('y', 1.9, 0.3, 2, 0, 1.55, tom('#4b5a5f', l, 1)) +
    [0.35, 0.7, 1.05].map((z) => naFace('y', 1.9, -2, -0.2, z, z + 0.05, tom('#2c383c', l, 1)) + naFace('y', 1.9, 0.3, 2, z, z + 0.05, tom('#2c383c', l, 1))).join('') +
    naFace('x', 2.4, -1.5, 1.5, 1.1, 1.65, janela(l)) + caixa(-1.4, -1, 1.2, 1.2, 0.5, '#7b8c90', l, '#55666b', 2)
  );
}

function fabrica(l: Luz): string {
  const dentes = [0, 1, 2].map((i) => {
    const x = -3.6 + i * 2.4;
    return (
      poli([iso(x, 2.2, 2), iso(x + 2.4, 2.2, 2), iso(x + 2.4, 2.2, 3)], tom('#a07a63', l, 0.78)) +
      poli([iso(x, 2.2, 2), iso(x + 2.4, 2.2, 3), iso(x + 2.4, -2.2, 3), iso(x, -2.2, 2)], tom('#6f7f80', l, 1.2)) +
      (i === 2 ? naFace('x', x + 2.4, -2.2, 2.2, 2, 3, janela(l)) : '')
    );
  });
  return (
    caixa(-3, -3.6, 0.8, 0.8, 5, '#a8604a', l) + caixa(-1.4, -3.6, 0.8, 0.8, 5.6, '#a8604a', l) +
    caixa(-3.6, -2.2, 7.2, 4.4, 2, '#a07a63', l) + dentes.join('') +
    [-3.1, -1.7, -0.3, 1.1, 2.5].map((u) => naFace('y', 2.2, u, u + 0.8, 0.7, 1.4, janela(l))).join('')
  );
}

function usina(l: Luz): string {
  const vaos = [-3.4, -1.9, -0.4, 1.1, 2.6].map((u) =>
    naFace('y', 1, u, u + 0.95, 0, 2.1, l.aceso ? '#8fd0dc' : '#1d4c58') + naFace('y', 1, u - 0.3, u - 0.12, 0, 2.9, tom('#c9cfca', l, 1)),
  );
  return (
    poli([iso(-5, 5.2), iso(5, 5.2), iso(5, 1), iso(-5, 1)], l.aceso ? '#2f7f90' : '#11414c') +
    caixa(-4.6, -1, 9.2, 2, 3, '#aab3ae', l, '#8a9590') + vaos.join('') + caixa(3.2, -2.6, 2.2, 1.7, 2.2, '#c9b38f', l, '#8f7f66') +
    naFace('x', 5.4, -2.3, -1.2, 0.8, 1.5, janela(l))
  );
}

const PREDIOS = { padaria, oficina, fabrica, usina };

const moldura = (chave: string, largura: number, altura: number, centroY: number, dentro: string): Desenho => ({
  chave,
  largura,
  altura,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-largura / 2} ${-centroY} ${largura} ${altura}" width="${largura}" height="${altura}">${dentro}</svg>`,
});

export const ALTURA_DA_CASA = { total: 200, base: 130 };
export const desenharCasa = (variante: number, aceso: boolean): Desenho =>
  moldura(`casa|${variante % 6}|${aceso}`, 230, ALTURA_DA_CASA.total, ALTURA_DA_CASA.base, casa(variante, { aceso }));

const sorteador = (semente: number) => () => {
  semente = (semente * 16807) % 2147483647;
  return semente / 2147483647;
};

/** Chão, ruas, casas apagadas, árvores, rede de energia e os prédios dos bairros que ainda não abriram. */
export function desenharCidade(): Desenho {
  const l = { aceso: false };
  const sorte = sorteador(2027);
  const ruasY = [-3, 9.6, 21, 31.5];
  const ruasX = [-6, 17, 32];
  const chao: string[] = [];
  const faixa = (a: P[], cor: string) => chao.push(poli(a, cor));
  for (const y of ruasY) faixa([iso(-30, y - 0.8), iso(60, y - 0.8), iso(60, y + 0.8), iso(-30, y + 0.8)], '#1b3d42');
  for (const x of ruasX) faixa([iso(x - 0.8, -30), iso(x + 0.8, -30), iso(x + 0.8, 60), iso(x - 0.8, 60)], '#1b3d42');
  const tracos = [
    ...ruasY.map((y) => [iso(-30, y), iso(60, y)]),
    ...ruasX.map((x) => [iso(x, -30), iso(x, 60)]),
  ].map(([a, b]) => `<path d="M${a}L${b}" stroke="#3b6266" stroke-width="2" stroke-dasharray="12 16"/>`);

  const reservado = (x: number, y: number) =>
    ruasY.some((r) => Math.abs(y - r) < 2.5) ||
    ruasX.some((r) => Math.abs(x - r) < 2.5) ||
    (x > -2.5 && x < 16 && y > 14.5 && y < 33) ||
    Object.entries(LUGARES).some(([id, p]) => id !== 'casa' && Math.abs(x - p.gx) < 6.6 && y > p.gy - 9 && y < p.gy + 5);

  const objetos: { fundo: number; svg: string }[] = [];
  const por = (gx: number, gy: number, svg: string, extra = 0) => {
    const [x, y] = iso(gx, gy);
    objetos.push({ fundo: gx + gy + extra, svg: `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${svg}</g>` });
  };
  const arvore = (k: number) =>
    `<ellipse cx="3" cy="3" rx="${13 * k}" ry="${6 * k}" fill="#071618" opacity=".5"/><rect x="-2" y="-12" width="4" height="13" fill="#1f2a22"/><circle cy="${-22 * k}" r="${14 * k}" fill="#1a4038"/><circle cx="${-4 * k}" cy="${-27 * k}" r="${8 * k}" fill="#235046"/>`;

  for (let gx = -12; gx < 44; gx += 3.7) {
    for (let gy = -12; gy < 44; gy += 3.7) {
      const x = gx + sorte() * 0.5;
      const y = gy + sorte() * 0.5;
      const dado = sorte();
      if (reservado(x, y)) continue;
      if (dado < 0.2) por(x, y, arvore(0.8 + sorte() * 0.6) + `<g transform="translate(28 8)">${arvore(0.8)}</g>`);
      else if (dado < 0.62) por(x, y, casa(Math.floor(sorte() * 6), l));
      else {
        const h = 1.6 + sorte() * 3.2;
        const cor = ['#a9b4b3', '#b59a80', '#93a7ad', '#c2b592'][Math.floor(sorte() * 4)]!;
        const vaos = Array.from({ length: Math.floor(h / 0.8) }, (_, k) =>
          [-0.9, 0, 0.9].map((u) => naFace('y', 1.3, u - 0.25, u + 0.25, 0.35 + k * 0.8, 0.8 + k * 0.8, '#0c1f25') + naFace('x', 1.3, u - 0.25, u + 0.25, 0.35 + k * 0.8, 0.8 + k * 0.8, '#0c1f25')).join(''),
        ).join('');
        por(x, y, caixa(-1.3, -1.3, 2.6, 2.6, h, cor, l) + vaos);
      }
    }
  }
  for (const [x, y] of [[2.6, 21.9], [7, 21.9], [11.2, 21.9], [7, 16], [15.4, 16.4], [3, 26.6], [15.2, 26.2]]) por(x!, y!, arvore(0.9));
  for (const [id, desenhar] of Object.entries(PREDIOS)) {
    const { gx, gy } = LUGARES[id]!;
    por(gx, gy - 3.4, desenhar(l), 1);
  }

  // Rede de energia: da usina até a rua das casas.
  const postes: P[] = [[23.5, 8.6], [18.6, 8.6], [18.6, 14.4], [18.6, 19.8], [14.6, 19.8], [10.6, 19.8], [6.6, 19.8], [2.6, 19.8]];
  const alto = (p: P): P => iso(p[0], p[1], 2.7);
  const cabos = postes.slice(1).map((p, i) => {
    const [ax, ay] = alto(postes[i]!);
    const [bx, by] = alto(p);
    return `<path d="M${ax - 8} ${ay}Q${(ax + bx) / 2} ${(ay + by) / 2 + 18} ${bx - 8} ${by}M${ax + 8} ${ay}Q${(ax + bx) / 2 + 8} ${(ay + by) / 2 + 20} ${bx + 8} ${by}" stroke="#05120f" stroke-width="1.6" fill="none"/>`;
  });
  for (const p of postes) por(p[0], p[1], `<path d="M0 0V-88M-13 -84H13M-9 -76H9" stroke="#3d5355" stroke-width="3.4"/>`);

  objetos.sort((a, b) => a.fundo - b.fundo);
  return {
    chave: 'cidade',
    largura: MAPA.largura,
    altura: MAPA.altura,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAPA.largura} ${MAPA.altura}" width="${MAPA.largura}" height="${MAPA.altura}"><rect width="${MAPA.largura}" height="${MAPA.altura}" fill="#12302f"/><g transform="translate(${ORIGEM.x} ${ORIGEM.y})">${chao.join('')}${tracos.join('')}${objetos.map((o) => o.svg).join('')}${cabos.join('')}</g></svg>`,
  };
}
