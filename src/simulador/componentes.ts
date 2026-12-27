import { polar, type Complexo } from './complexo.ts';

export type TipoComponente =
  | 'rede'
  | 'bateria'
  | 'disjuntor'
  | 'seccionadora'
  | 'interruptor'
  | 'lampada'
  | 'resistencia'
  | 'conector';

export type Defeito = { tipo: 'aberto' } | { tipo: 'mau-contato'; ohms: number } | { tipo: 'curto' };

export interface Estado {
  /** Disjuntor ou chave com fusível: contato fechado. */
  ligado?: boolean;
  /** Disjuntor caiu por conta própria. */
  desarmado?: boolean;
  /** Fusível ou filamento queimado. */
  queimado?: boolean;
  cadeado?: boolean;
  /** Interruptor com contato fechado. */
  fechado?: boolean;
  /** Aquecimento acumulado, de 0 a 1. Em 1 a proteção atua ou a lâmpada queima. */
  calor?: number;
}

export interface Componente {
  id: string;
  tipo: TipoComponente;
  estado: Estado;
  tensao?: number;
  corrente?: number;
  potencia?: number;
  ohms?: number;
  /** Só na rede: 1 (fase e neutro), 2 ou 3 fases. */
  fases?: number;
  defeito?: Defeito;
}

export type Evento =
  | { tipo: 'desarmou'; alvo: string; causa: 'curto' | 'sobrecarga'; corrente: number }
  | { tipo: 'fusivel-queimou'; alvo: string; causa: 'curto' | 'sobrecarga'; corrente: number }
  | { tipo: 'lampada-queimou'; alvo: string; tensao: number };

/** Trecho interno do componente, entre dois bornes. `terra` é a referência. */
export interface Trecho {
  a: string;
  b: string;
  ohms: number;
  fonte?: Complexo;
}

interface Modelo {
  bornes(c: Componente): string[];
  trechos(c: Componente): Trecho[];
  /** Disjuntor e fusível não contam no limite de componentes da fase. */
  protecao?: boolean;
  avancar?(c: Componente, medida: { tensao: number; corrente: number }, dt: number): Evento[];
}

const CONTATO = 0.005;
const INTERNA_DA_FONTE = 0.05;
const ATERRAMENTO = 0.01;

/** Contato de chave, disjuntor ou interruptor, com os defeitos possíveis. */
function contato(c: Componente, fechado: boolean | undefined, a: string, b: string): Trecho[] {
  if (!fechado || c.defeito?.tipo === 'aberto') return [];
  return [{ a, b, ohms: c.defeito?.tipo === 'mau-contato' ? c.defeito.ohms : CONTATO }];
}

/** Carga resistiva: lâmpada ou resistência de aquecimento. */
function carga(c: Componente, ohms: number): Trecho[] {
  if (c.estado.queimado || c.defeito?.tipo === 'aberto') return [];
  if (c.defeito?.tipo === 'curto') return [{ a: 'a', b: 'b', ohms: 0.02 }];
  if (c.defeito?.tipo === 'mau-contato') return [{ a: 'a', b: 'b', ohms: ohms + c.defeito.ohms }];
  return [{ a: 'a', b: 'b', ohms }];
}

const nomesDasFases = (c: Componente) =>
  (c.fases ?? 1) === 1 ? ['F'] : ['F1', 'F2', 'F3'].slice(0, c.fases);

/**
 * Aquecimento de disjuntor e fusível. Curto (7 vezes o nominal ou mais) atua na hora.
 * Sobrecarga aquece aos poucos. O tempo é acelerado em relação ao real.
 */
function aquecerProtecao(c: Componente, corrente: number, dt: number): 'curto' | 'sobrecarga' | null {
  const vezes = corrente / (c.corrente ?? 10);
  const calor = c.estado.calor ?? 0;
  if (vezes >= 7) return 'curto';
  if (vezes > 1.13) {
    c.estado.calor = calor + (dt * (vezes * vezes - 1)) / 4.5;
    return c.estado.calor >= 1 ? 'sobrecarga' : null;
  }
  c.estado.calor = Math.max(0, calor - dt / 3);
  return null;
}

export const resistenciaDaLampada = (c: Componente): number => (c.tensao ?? 127) ** 2 / (c.potencia ?? 60);

export const MODELOS: Record<TipoComponente, Modelo> = {
  rede: {
    bornes: (c) => [...nomesDasFases(c), 'N', 'T'],
    trechos: (c) => [
      ...nomesDasFases(c).map((fase, i) => ({
        a: fase,
        b: 'N',
        ohms: INTERNA_DA_FONTE,
        fonte: polar(c.tensao ?? 127, -120 * i),
      })),
      { a: 'N', b: 'terra', ohms: ATERRAMENTO },
      { a: 'T', b: 'terra', ohms: ATERRAMENTO },
    ],
  },
  bateria: {
    bornes: () => ['+', '-'],
    trechos: (c) => [{ a: '+', b: '-', ohms: INTERNA_DA_FONTE, fonte: polar(c.tensao ?? 12, 0) }],
  },
  disjuntor: {
    protecao: true,
    bornes: () => ['entrada', 'saida'],
    trechos: (c) => contato(c, c.estado.ligado, 'entrada', 'saida'),
    avancar(c, { corrente }, dt) {
      const causa = aquecerProtecao(c, corrente, dt);
      if (!causa) return [];
      Object.assign(c.estado, { ligado: false, desarmado: true, calor: 0 });
      return [{ tipo: 'desarmou', alvo: c.id, causa, corrente }];
    },
  },
  seccionadora: {
    protecao: true,
    bornes: () => ['entrada', 'saida'],
    trechos: (c) => contato(c, c.estado.ligado && !c.estado.queimado, 'entrada', 'saida'),
    avancar(c, { corrente }, dt) {
      const causa = aquecerProtecao(c, corrente, dt);
      if (!causa) return [];
      Object.assign(c.estado, { queimado: true, calor: 0 });
      return [{ tipo: 'fusivel-queimou', alvo: c.id, causa, corrente }];
    },
  },
  interruptor: {
    bornes: () => ['a', 'b'],
    trechos: (c) => contato(c, c.estado.fechado, 'a', 'b'),
  },
  lampada: {
    bornes: () => ['a', 'b'],
    trechos: (c) => carga(c, resistenciaDaLampada(c)),
    avancar(c, { tensao }, dt) {
      const vezes = tensao / (c.tensao ?? 127);
      if (c.estado.queimado || c.defeito || vezes <= 1.15) {
        c.estado.calor = 0;
        return [];
      }
      c.estado.calor = (c.estado.calor ?? 0) + (dt * (vezes * vezes - 1)) / 1.5;
      if (c.estado.calor < 1) return [];
      Object.assign(c.estado, { queimado: true, calor: 0 });
      return [{ tipo: 'lampada-queimou', alvo: c.id, tensao }];
    },
  },
  resistencia: {
    bornes: () => ['a', 'b'],
    trechos: (c) => carga(c, c.ohms ?? 25),
  },
  conector: {
    bornes: () => ['1', '2', '3', '4'],
    trechos: () => ['2', '3', '4'].map((b) => ({ a: '1', b, ohms: CONTATO })),
  },
};

export const TIPOS = Object.keys(MODELOS) as TipoComponente[];
