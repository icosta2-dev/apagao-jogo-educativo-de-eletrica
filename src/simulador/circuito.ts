import { ZERO, modulo, subtrair, type Complexo } from './complexo.ts';
import { MODELOS, type Componente, type Defeito, type Evento } from './componentes.ts';
import { correnteDoRamo, resolverNos, type Ramo } from './sistema.ts';

export type { Componente, Defeito, Estado, Evento, TipoComponente } from './componentes.ts';
export { MODELOS } from './componentes.ts';

export interface Fio {
  id: string;
  /** Borne no formato `COMPONENTE.borne`, por exemplo `DJ1.saida`. */
  de: string;
  para: string;
  defeito?: Defeito;
}

export interface Circuito {
  componentes: Componente[];
  fios: Fio[];
}

export interface Solucao {
  /** Tensão do borne em relação ao terra. */
  tensao(borne: string): Complexo;
  /** Corrente no fio, positiva de `de` para `para`. */
  correnteFio(id: string): Complexo;
  /** Corrente no primeiro trecho do componente, positiva do primeiro borne para o segundo. */
  correnteComponente(id: string): Complexo;
}

/** Ligação temporária usada pelos instrumentos: o multímetro também faz parte do circuito. */
export interface Extra {
  a: string;
  b: string;
  ohms: number;
  fonte?: Complexo;
}

const RESISTENCIA_DO_FIO = 0.01;

export const criarCircuito = (componentes: Componente[], fios: Fio[]): Circuito => ({ componentes, fios });

export const bornesDe = (c: Componente): string[] => MODELOS[c.tipo].bornes(c).map((b) => `${c.id}.${b}`);

function trechoDoFio(fio: Fio): number | null {
  if (fio.defeito?.tipo === 'aberto') return null;
  return fio.defeito?.tipo === 'mau-contato' ? fio.defeito.ohms : RESISTENCIA_DO_FIO;
}

export interface OpcoesDeSolucao {
  extras?: Extra[];
  /** Desliga as fontes dos componentes, para medir resistência. */
  semFontes?: boolean;
}

/** Resolve o circuito inteiro no instante atual, em regime permanente. */
export function resolver(c: Circuito, { extras = [], semFontes = false }: OpcoesDeSolucao = {}): Solucao {
  const nos = new Map<string, number>([['terra', 0]]);
  const no = (borne: string): number => {
    let n = nos.get(borne);
    if (n === undefined) {
      n = nos.size;
      nos.set(borne, n);
    }
    return n;
  };

  const ramos: Ramo[] = [];
  const porFio = new Map<string, Ramo>();
  const porComponente = new Map<string, Ramo>();
  const criar = (a: string, b: string, ohms: number, fonte?: Complexo): Ramo => {
    const ramo: Ramo = { a: no(a), b: no(b), condutancia: 1 / ohms };
    if (fonte) ramo.fonte = fonte;
    ramos.push(ramo);
    return ramo;
  };

  for (const comp of c.componentes) {
    bornesDe(comp).forEach(no);
    const local = (b: string) => (b === 'terra' ? 'terra' : `${comp.id}.${b}`);
    MODELOS[comp.tipo].trechos(comp).forEach((t, i) => {
      const ramo = criar(local(t.a), local(t.b), t.ohms, semFontes ? undefined : t.fonte);
      if (i === 0) porComponente.set(comp.id, ramo);
    });
  }
  for (const fio of c.fios) {
    const ohms = trechoDoFio(fio);
    if (ohms !== null) porFio.set(fio.id, criar(fio.de, fio.para, ohms));
  }
  for (const e of extras) criar(e.a, e.b, e.ohms, e.fonte);

  const tensoes = resolverNos(nos.size, ramos);
  const corrente = (ramo: Ramo | undefined) => (ramo ? correnteDoRamo(ramo, tensoes) : ZERO);
  return {
    tensao: (borne) => tensoes[nos.get(borne) ?? 0]!,
    correnteFio: (id) => corrente(porFio.get(id)),
    correnteComponente: (id) => corrente(porComponente.get(id)),
  };
}

/** Avança o tempo: aquece proteções e lâmpadas e devolve o que aconteceu. */
export function avancar(c: Circuito, s: Solucao, dt: number): Evento[] {
  return c.componentes.flatMap((comp) => {
    const modelo = MODELOS[comp.tipo];
    if (!modelo.avancar) return [];
    const [a, b] = bornesDe(comp);
    return modelo.avancar(
      comp,
      { tensao: modulo(subtrair(s.tensao(a!), s.tensao(b!))), corrente: modulo(s.correnteComponente(comp.id)) },
      dt,
    );
  });
}

export const tensaoEntre = (s: Solucao, a: string, b: string): number => modulo(subtrair(s.tensao(a), s.tensao(b)));

export const temCorrenteContinua = (c: Circuito): boolean => c.componentes.some((x) => x.tipo === 'bateria');
