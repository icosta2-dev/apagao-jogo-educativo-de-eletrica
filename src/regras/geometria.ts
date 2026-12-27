import type { TipoComponente } from '../simulador/circuito.ts';
import { ALTURA, LARGURA } from './fase.ts';

interface Forma {
  /** Tamanho em quadrados da bancada. */
  w: number;
  h: number;
  /**
   * Posição de cada borne em relação ao centro. A direção (dx, dy) é por onde o fio sai.
   * `vagas` espalha vários fios no mesmo borne, como os parafusos de um barramento.
   */
  bornes: Record<string, { x: number; y: number; dx: number; dy: number; vagas?: number }>;
}

export const FORMAS: Record<TipoComponente, Forma> = {
  rede: {
    w: 5,
    h: 13,
    bornes: {
      F: { x: 0, y: -5.6, dx: 0, dy: -1 },
      N: { x: 1.5, y: 1.9, dx: 1, dy: 0, vagas: 4 },
      T: { x: 1.5, y: 4.6, dx: 1, dy: 0, vagas: 4 },
    },
  },
  bateria: {
    w: 4.4,
    h: 3.2,
    bornes: { '+': { x: -1.2, y: -1.9, dx: 0, dy: -1 }, '-': { x: 1.2, y: -1.9, dx: 0, dy: -1 } },
  },
  disjuntor: {
    w: 1.9,
    h: 4,
    bornes: { entrada: { x: 0, y: -2, dx: 0, dy: -1 }, saida: { x: 0, y: 2.1, dx: 0, dy: 1 } },
  },
  seccionadora: {
    w: 4,
    h: 2.4,
    bornes: { entrada: { x: -2.2, y: 0, dx: -1, dy: 0 }, saida: { x: 2.2, y: 0, dx: 1, dy: 0 } },
  },
  interruptor: {
    w: 2.6,
    h: 2.6,
    bornes: { a: { x: -1.75, y: 0, dx: -1, dy: 0 }, b: { x: 1.75, y: 0, dx: 1, dy: 0 } },
  },
  lampada: {
    w: 2.8,
    h: 4,
    bornes: { a: { x: -1.15, y: 1.75, dx: -0.4, dy: 1 }, b: { x: 1.15, y: 1.75, dx: 0.4, dy: 1 } },
  },
  resistencia: {
    w: 3.8,
    h: 1.8,
    bornes: { a: { x: -2.2, y: 0, dx: -1, dy: 0 }, b: { x: 2.2, y: 0, dx: 1, dy: 0 } },
  },
  conector: {
    w: 4,
    h: 1.6,
    bornes: {
      '1': { x: -1.5, y: 0.9, dx: 0, dy: 1 },
      '2': { x: -0.5, y: 0.9, dx: 0, dy: 1 },
      '3': { x: 0.5, y: 0.9, dx: 0, dy: 1 },
      '4': { x: 1.5, y: 0.9, dx: 0, dy: 1 },
    },
  },
};

export interface Retangulo {
  x: number;
  y: number;
  tipo: TipoComponente;
}

const FOLGA = 0.3;

function sobrepoe(a: Retangulo, b: Retangulo): boolean {
  const fa = FORMAS[a.tipo];
  const fb = FORMAS[b.tipo];
  return (
    Math.abs(a.x - b.x) < (fa.w + fb.w) / 2 + FOLGA && Math.abs(a.y - b.y) < (fa.h + fb.h) / 2 + FOLGA
  );
}

/** Posição livre mais próxima do ponto pedido, ou `null` se a bancada estiver cheia. */
export function posicaoLivre(alvo: Retangulo, outras: Retangulo[]): { x: number; y: number } | null {
  const { w, h } = FORMAS[alvo.tipo];
  let melhor: { x: number; y: number } | null = null;
  let menor = Infinity;
  for (let x = Math.ceil(w) / 2 + 0.5; x <= LARGURA - w / 2 - 0.5; x += 0.5) {
    for (let y = Math.ceil(h) / 2; y <= ALTURA - h / 2 - 0.5; y += 0.5) {
      const d = Math.hypot(x - alvo.x, y - alvo.y);
      if (d < menor && !outras.some((o) => sobrepoe({ ...alvo, x, y }, o))) {
        menor = d;
        melhor = { x, y };
      }
    }
  }
  return melhor;
}

const LUGARES = [[10, 5], [17, 5], [10, 10.5], [17, 10.5], [21.8, 5], [21.8, 10.5]] as const;
/** Distância mínima entre bornes de peças diferentes, para o dedo não errar de borne. */
const ENTRE_BORNES = 2.5;

/** Lugar com folga em volta, para os bornes de duas peças não ficarem colados no toque. */
export function lugarFolgado(tipo: TipoComponente, outras: Retangulo[]): { x: number; y: number } | null {
  const bornes = (r: Retangulo) => Object.values(FORMAS[r.tipo].bornes).map((b) => ({ x: r.x + b.x, y: r.y + b.y }));
  const longe = (a: Retangulo, o: Retangulo) =>
    bornes(a).every((p) => bornes(o).every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= ENTRE_BORNES));
  const folgado = LUGARES.map(([x, y]) => ({ x, y, tipo })).find((r) => outras.every((o) => !sobrepoe(r, o) && longe(r, o)));
  return posicaoLivre(folgado ?? { x: 13.5, y: 7, tipo }, outras);
}
