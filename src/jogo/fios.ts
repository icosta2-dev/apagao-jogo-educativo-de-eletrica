import { FORMAS } from '../regras/geometria.ts';
import type { Sessao } from '../regras/sessao.ts';
import { U } from './desenhos.ts';

export interface Ponto {
  x: number;
  y: number;
}

export interface Saida extends Ponto {
  dx: number;
  dy: number;
}

/** Posições do borne no mundo. Barramentos têm várias vagas, uma por fio. */
export function vagasDoBorne(sessao: Sessao, borne: string): Saida[] {
  const [id, nome] = borne.split('.') as [string, string];
  const peca = sessao.peca(id);
  const forma = peca && FORMAS[peca.tipo].bornes[nome];
  if (!forma) return [];
  return Array.from({ length: forma.vagas ?? 1 }, (_, i) => ({
    x: (peca.x + forma.x - i * 0.8) * U,
    y: (peca.y + forma.y) * U,
    dx: i ? 0.35 : forma.dx,
    dy: i ? 1 : forma.dy,
  }));
}

/** Curva de cabo solto entre dois bornes, em pontos espaçados. */
export function curva(a: Saida, b: Saida, passos = 30): Ponto[] {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const puxada = Math.min(150, Math.max(26, dist * 0.42));
  const c1 = { x: a.x + a.dx * puxada, y: a.y + a.dy * puxada };
  const c2 = { x: b.x + b.dx * puxada, y: b.y + b.dy * puxada };
  return Array.from({ length: passos + 1 }, (_, i) => {
    const t = i / passos;
    const s = 1 - t;
    const k = [s * s * s, 3 * s * s * t, 3 * s * t * t, t * t * t];
    return {
      x: k[0]! * a.x + k[1]! * c1.x + k[2]! * c2.x + k[3]! * b.x,
      y: k[0]! * a.y + k[1]! * c1.y + k[2]! * c2.y + k[3]! * b.y,
    };
  });
}

export interface Tracado {
  id: string;
  pontos: Ponto[];
  /** Distância acumulada até cada ponto. */
  soma: number[];
  cor: 'fase' | 'neutro' | 'terra';
}

/** Desenho de todos os fios, escolhendo uma vaga livre para cada ponta. */
export function tracarFios(sessao: Sessao): Tracado[] {
  const ocupadas = new Map<string, number>();
  const ponta = (borne: string): Saida | undefined => {
    const vagas = vagasDoBorne(sessao, borne);
    const n = ocupadas.get(borne) ?? 0;
    ocupadas.set(borne, n + 1);
    return vagas[n % vagas.length];
  };
  return sessao.circuito.fios.flatMap((f) => {
    if (sessao.ehRede && f.id.startsWith('ALIM-')) return [];
    const a = ponta(f.de);
    const b = ponta(f.para);
    if (!a || !b) return [];
    const pontos = curva(a, b);
    const soma = [0];
    for (let i = 1; i < pontos.length; i++) {
      soma.push(soma[i - 1]! + Math.hypot(pontos[i]!.x - pontos[i - 1]!.x, pontos[i]!.y - pontos[i - 1]!.y));
    }
    return [{ id: f.id, pontos, soma, cor: sessao.corDoFio(f.id) }];
  });
}

/** Ponto a uma certa distância do começo do fio. */
export function aoLongo({ pontos, soma }: Tracado, distancia: number): Ponto {
  let i = 1;
  while (i < soma.length - 1 && soma[i]! < distancia) i++;
  const trecho = soma[i]! - soma[i - 1]! || 1;
  const t = (distancia - soma[i - 1]!) / trecho;
  const a = pontos[i - 1]!;
  const b = pontos[i]!;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function distanciaAoFio({ pontos }: Tracado, p: Ponto): number {
  let menor = Infinity;
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1]!;
    const b = pontos[i]!;
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
    menor = Math.min(menor, Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t));
  }
  return menor;
}
