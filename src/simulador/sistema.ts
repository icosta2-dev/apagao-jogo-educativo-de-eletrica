import { ZERO, dividir, escalar, modulo, multiplicar, somar, subtrair, type Complexo } from './complexo.ts';

/**
 * Um trecho de circuito entre dois nós: condutância (1/R) e, se for fonte,
 * a tensão que ele produz de `b` para `a`. O nó 0 é o terra.
 */
export interface Ramo {
  a: number;
  b: number;
  condutancia: number;
  fonte?: Complexo;
}

/**
 * Fuga mínima de cada nó para o terra (1 GΩ). Mantém o sistema com solução
 * mesmo quando há peças soltas na bancada.
 */
const FUGA = 1e-9;

/** Análise nodal: devolve a tensão de cada nó em relação ao terra. */
export function resolverNos(quantidade: number, ramos: Ramo[]): Complexo[] {
  const n = quantidade - 1;
  const matriz: Complexo[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n + 1 }, (_, j) => (i === j ? { re: FUGA, im: 0 } : ZERO)),
  );
  const acumular = (linha: number, coluna: number, valor: Complexo) => {
    if (linha >= 0 && coluna >= 0) matriz[linha]![coluna] = somar(matriz[linha]![coluna]!, valor);
  };

  for (const { a, b, condutancia, fonte } of ramos) {
    const g = { re: condutancia, im: 0 };
    const menosG = { re: -condutancia, im: 0 };
    acumular(a - 1, a - 1, g);
    acumular(b - 1, b - 1, g);
    if (a > 0 && b > 0) {
      acumular(a - 1, b - 1, menosG);
      acumular(b - 1, a - 1, menosG);
    }
    if (fonte) {
      acumular(a - 1, n, escalar(fonte, condutancia));
      acumular(b - 1, n, escalar(fonte, -condutancia));
    }
  }

  // Eliminação de Gauss com troca de linhas.
  for (let k = 0; k < n; k++) {
    let melhor = k;
    for (let i = k + 1; i < n; i++) {
      if (modulo(matriz[i]![k]!) > modulo(matriz[melhor]![k]!)) melhor = i;
    }
    [matriz[k], matriz[melhor]] = [matriz[melhor]!, matriz[k]!];
    for (let i = k + 1; i < n; i++) {
      if (modulo(matriz[i]![k]!) === 0) continue;
      const fator = dividir(matriz[i]![k]!, matriz[k]![k]!);
      for (let j = k; j <= n; j++) {
        matriz[i]![j] = subtrair(matriz[i]![j]!, multiplicar(fator, matriz[k]![j]!));
      }
    }
  }

  const tensoes: Complexo[] = Array.from({ length: quantidade }, () => ZERO);
  for (let i = n - 1; i >= 0; i--) {
    let soma = matriz[i]![n]!;
    for (let j = i + 1; j < n; j++) soma = subtrair(soma, multiplicar(matriz[i]![j]!, tensoes[j + 1]!));
    tensoes[i + 1] = dividir(soma, matriz[i]![i]!);
  }
  return tensoes;
}

/** Corrente que atravessa o ramo de `a` para `b`. */
export function correnteDoRamo(ramo: Ramo, tensoes: Complexo[]): Complexo {
  const queda = subtrair(tensoes[ramo.a]!, tensoes[ramo.b]!);
  return escalar(subtrair(queda, ramo.fonte ?? ZERO), ramo.condutancia);
}
