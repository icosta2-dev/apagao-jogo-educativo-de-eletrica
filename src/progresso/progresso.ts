export type Estrelas = [boolean, boolean, boolean];

export interface Pendencia {
  conceito: string;
  /** Fase em que o erro aconteceu. O chamado só aparece antes de outra fase. */
  origem: string;
}

export interface Progresso {
  versao: 1;
  fases: Record<string, Estrelas>;
  pendencias: Pendencia[];
}

export interface Armazem {
  getItem(chave: string): string | null;
  setItem(chave: string, valor: string): void;
}

const CHAVE = 'apagao:progresso';

export const vazio = (): Progresso => ({ versao: 1, fases: {}, pendencias: [] });

const ehEstrelas = (v: unknown): v is Estrelas => Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === 'boolean');

export type Aviso = 'corrompido' | 'sem-armazenamento' | null;

/** Lê o progresso salvo. Dado estragado ou navegador que não guarda nada não impede o jogo de abrir. */
export function carregar(armazem: Armazem | null): { progresso: Progresso; aviso: Aviso } {
  let texto: string | null;
  try {
    if (!armazem) return { progresso: vazio(), aviso: 'sem-armazenamento' };
    texto = armazem.getItem(CHAVE);
  } catch {
    return { progresso: vazio(), aviso: 'sem-armazenamento' };
  }
  if (texto === null) return { progresso: vazio(), aviso: null };
  try {
    const dado = JSON.parse(texto) as Partial<Progresso>;
    if (dado?.versao !== 1 || typeof dado.fases !== 'object' || !dado.fases) throw new Error('formato');
    const pendencias = Array.isArray(dado.pendencias) ? dado.pendencias : [];
    return {
      progresso: {
        versao: 1,
        fases: Object.fromEntries(Object.entries(dado.fases).filter(([, e]) => ehEstrelas(e))),
        pendencias: pendencias.filter((p) => typeof p?.conceito === 'string' && typeof p?.origem === 'string'),
      },
      aviso: null,
    };
  } catch {
    return { progresso: vazio(), aviso: 'corrompido' };
  }
}

/** Devolve `false` se o navegador não deixou salvar. */
export function salvar(armazem: Armazem | null, p: Progresso): boolean {
  try {
    if (!armazem) return false;
    armazem.setItem(CHAVE, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

export const contar = (e: Estrelas | undefined): number => (e ?? []).filter(Boolean).length;

/** Guarda o melhor resultado da fase. */
export function registrarResultado(p: Progresso, fase: string, estrelas: Estrelas): Progresso {
  if (contar(estrelas) <= contar(p.fases[fase]) && p.fases[fase]) return p;
  return { ...p, fases: { ...p.fases, [fase]: estrelas } };
}

/** O conceito errado entra na fila de revisão, uma vez só. */
export function registrarErro(p: Progresso, conceito: string, origem: string): Progresso {
  if (p.pendencias.some((x) => x.conceito === conceito)) return p;
  return { ...p, pendencias: [...p.pendencias, { conceito, origem }] };
}

/** Conceito a revisar antes de abrir a fase, se houver. */
export function proximaRevisao(p: Progresso, fase: string, disponiveis: Iterable<string>): string | null {
  const ha = new Set(disponiveis);
  return p.pendencias.find((x) => x.origem !== fase && ha.has(x.conceito))?.conceito ?? null;
}

/** Acertou de primeira, sai da fila. Errou, vai para o fim e volta antes de outra fase. */
export function concluirRevisao(p: Progresso, conceito: string, acertou: boolean, fase: string): Progresso {
  const resto = p.pendencias.filter((x) => x.conceito !== conceito);
  return { ...p, pendencias: acertou ? resto : [...resto, { conceito, origem: fase }] };
}

/** Uma fase abre quando a anterior foi resolvida, com qualquer número de estrelas. */
export function liberada(p: Progresso, ordem: string[], fase: string): boolean {
  const i = ordem.indexOf(fase);
  return i === 0 || (i > 0 && contar(p.fases[ordem[i - 1]!]) > 0) || contar(p.fases[fase]) > 0;
}
