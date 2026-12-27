import type { Defeito, Estado, TipoComponente } from '../simulador/circuito.ts';

/** Valores que identificam uma peça: tensão nominal, corrente nominal, potência ou resistência. */
export interface Nominais {
  tensao?: number;
  corrente?: number;
  potencia?: number;
  ohms?: number;
}

export interface ItemBancada extends Nominais {
  id: string;
  tipo: TipoComponente;
  /** Centro da peça, em quadrados da bancada (24 de largura por 14 de altura). */
  x: number;
  y: number;
  /** Peça que o jogador não pode tirar. */
  fixo?: boolean;
  /** Etiqueta escrita na peça. */
  rotulo?: string;
  /** Disjuntor e chave começam ligados, a não ser que este campo seja `false`. */
  ligado?: boolean;
  /** Interruptor começa aberto, a não ser que este campo seja `true`. */
  fechado?: boolean;
  /** Lâmpada que já começa queimada. */
  queimado?: boolean;
}

export interface ItemGaveta extends Nominais {
  tipo: TipoComponente;
  quantidade: number;
}

export interface FioInicial {
  id?: string;
  de: string;
  para: string;
  fixo?: boolean;
}

export type Objetivo =
  | {
      medir: 'tensao' | 'corrente';
      /** Tipo da peça (`lampada`) ou id de uma peça (`L1`). */
      em: string;
      quantidade?: number;
      min: number;
      max: number;
    }
  | { comportamento: 'interruptor-apaga'; em: string };

/** Defeito escondido em uma peça ou em um fio. A explicação só aparece depois de resolvido. */
export type DefeitoDaFase = Defeito & { alvo: string; explicacao: string };

export type RegraDeSeguranca = 'interruptor-na-fase';

export interface PassoDoGuia {
  texto: string;
  /** Condição que faz o guia avançar. */
  ate: string;
  /** Botão ou borne em destaque. */
  destaque?: string;
}

interface Variavel {
  pedido: string;
  objetivos: Objetivo[];
  bancada: ItemBancada[];
  gaveta: ItemGaveta[];
  limiteComponentes: number;
  defeito?: DefeitoDaFase;
}

export interface Fase extends Variavel {
  $schema?: string;
  id: string;
  /** Fases ficam em um bairro. Chamados rápidos não têm bairro. */
  bairro?: string;
  ordem?: number;
  titulo: string;
  conceito: string;
  /** Fase de defeito: sem dicas, e o limite conta peças trocadas. */
  tipo?: 'normal' | 'defeito';
  aula?: string;
  fonte: { tipo: 'rede' | 'bateria'; tensao: number; x?: number; y?: number };
  fios?: FioInicial[];
  seguranca?: RegraDeSeguranca[];
  dicas?: string[];
  guia?: PassoDoGuia[];
  /** Troca o texto padrão de uma explicação só nesta fase. Aceita {tensao}, {corrente} etc. */
  explicacoes?: Record<string, string>;
  /** Cada variação substitui os campos que ela trouxer. Uma é sorteada por tentativa. */
  variacoes?: Partial<Variavel>[];
  /** Sorteia outra variação quando o jogador erra o valor. */
  mudaAoErrar?: boolean;
  /** Sem cadeado, alguém religa o disjuntor no meio do serviço. */
  alguemReliga?: boolean;
  /** Disjuntor que a etiqueta diz ser o do serviço. O padrão é o primeiro da bancada. */
  servico?: string;
  /** Borne de fase onde se testa a ausência de tensão. O padrão é a saída do disjuntor de serviço. */
  pontoDeTeste?: string;
  /** Começa já desligada, com cadeado e testada. Usado nos chamados rápidos. */
  jaPreparado?: boolean;
  /** Mensagem de encerramento. */
  aoConcluir?: string;
}

export const LARGURA = 24;
export const ALTURA = 14;

/** Peça na bancada: posição e etiqueta. A parte elétrica fica no circuito, com o mesmo id. */
export interface Peca extends Nominais {
  id: string;
  tipo: TipoComponente;
  x: number;
  y: number;
  fixo: boolean;
  rotulo?: string;
  /** Posição na gaveta de onde saiu, ou -1 se já veio na fase. */
  gaveta: number;
}

export function aplicarVariacao(fase: Fase, numero: number): Fase {
  const variacao = fase.variacoes?.[numero];
  return variacao ? { ...fase, ...variacao } : fase;
}

export const idDaFonte = (fase: Fase): string => (fase.fonte.tipo === 'rede' ? 'QUADRO' : 'BATERIA');

export const ehProtecao = (tipo: TipoComponente): boolean => tipo === 'disjuntor' || tipo === 'seccionadora';

export function estadoInicial(item: ItemBancada): Estado {
  if (ehProtecao(item.tipo)) return { ligado: item.ligado ?? true };
  if (item.tipo === 'interruptor') return { fechado: item.fechado ?? false };
  if (item.tipo === 'lampada') return { queimado: item.queimado ?? false };
  return {};
}

export const nominaisDe = ({ tensao, corrente, potencia, ohms }: Nominais): Nominais =>
  Object.fromEntries(Object.entries({ tensao, corrente, potencia, ohms }).filter(([, v]) => v !== undefined));
