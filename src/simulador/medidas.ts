import { modulo, polar, subtrair } from './complexo.ts';
import { resolver, temCorrenteContinua, type Circuito } from './circuito.ts';

/** Resistência interna do voltímetro. Sem ela, um ponto solto mostraria tensão que não existe. */
const VOLTIMETRO = 1e6;
/** Resistência aproximada do corpo humano, usada para saber se há choque. */
const CORPO = 1000;

/** Tensão entre dois bornes. Em corrente contínua o sinal depende da ordem das pontas. */
export function medirTensao(c: Circuito, a: string, b: string): number {
  const s = resolver(c, { extras: [{ a, b, ohms: VOLTIMETRO }] });
  const v = subtrair(s.tensao(a), s.tensao(b));
  return temCorrenteContinua(c) ? v.re : modulo(v);
}

/** Corrente no fio, em ampères. */
export const medirCorrente = (c: Circuito, fio: string): number => modulo(resolver(c).correnteFio(fio));

export type Continuidade = { situacao: 'energizado' } | { situacao: 'ok'; ohms: number };

/** Resistência entre dois bornes. Recusa medir se houver tensão, como manda o uso correto. */
export function medirContinuidade(c: Circuito, a: string, b: string): Continuidade {
  const s = resolver(c);
  const viva = [a, b].some((x) => modulo(s.tensao(x)) > 1) || Math.abs(medirTensao(c, a, b)) > 1;
  if (viva) return { situacao: 'energizado' };
  if (a === b) return { situacao: 'ok', ohms: 0 };
  // Desliga as fontes e aplica 1 V com 1 Ω em série: pelo divisor de tensão se acha a resistência.
  const teste = resolver(c, { semFontes: true, extras: [{ a, b, ohms: 1, fonte: polar(1, 0) }] });
  const v = modulo(subtrair(teste.tensao(a), teste.tensao(b)));
  const ohms = v / (1 - v);
  return { situacao: 'ok', ohms: v >= 1 || ohms > 1e6 ? Infinity : ohms };
}

/** Tensão que uma pessoa sentiria ao encostar no borne com os pés no chão. */
export function tensaoDeToque(c: Circuito, borne: string): number {
  const s = resolver(c, { extras: [{ a: borne, b: 'terra', ohms: CORPO }] });
  return modulo(s.tensao(borne));
}
