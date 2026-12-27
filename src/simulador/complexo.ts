/** Números complexos: guardam valor eficaz e ângulo de tensões e correntes. */
export interface Complexo {
  re: number;
  im: number;
}

export const ZERO: Complexo = { re: 0, im: 0 };

export const polar = (valor: number, graus: number): Complexo => ({
  re: valor * Math.cos((graus * Math.PI) / 180),
  im: valor * Math.sin((graus * Math.PI) / 180),
});

export const somar = (a: Complexo, b: Complexo): Complexo => ({ re: a.re + b.re, im: a.im + b.im });
export const subtrair = (a: Complexo, b: Complexo): Complexo => ({ re: a.re - b.re, im: a.im - b.im });
export const escalar = (a: Complexo, k: number): Complexo => ({ re: a.re * k, im: a.im * k });
export const modulo = (a: Complexo): number => Math.hypot(a.re, a.im);

export const multiplicar = (a: Complexo, b: Complexo): Complexo => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

export const dividir = (a: Complexo, b: Complexo): Complexo => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};
