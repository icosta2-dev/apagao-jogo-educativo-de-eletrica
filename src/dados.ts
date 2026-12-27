import esquema from '../fases/fase.schema.json';
import textoSimplificacoes from '../caderno/simplificacoes.json';
import { montarCatalogo } from './regras/catalogo.ts';
import type { Esquema } from './regras/esquema.ts';

/** Todo arquivo novo em `fases/` e `chamados/` entra no jogo sozinho. */
export const catalogo = montarCatalogo(
  import.meta.glob(['/fases/**/*.json', '!/fases/fase.schema.json'], { query: '?raw', import: 'default', eager: true }),
  import.meta.glob('/chamados/*.json', { query: '?raw', import: 'default', eager: true }),
  esquema as Esquema,
);

export interface Pagina {
  id: string;
  ordem: number;
  titulo: string;
  abreCom: string;
  resumo: string[];
  formulas: string[];
  legenda: string;
  simbolos: string[];
  naVidaReal: string;
}

export const paginas = Object.values(
  import.meta.glob<Pagina>(['/caderno/*.json', '!/caderno/simplificacoes.json'], { import: 'default', eager: true }),
).sort((a, b) => a.ordem - b.ordem);

export const simplificacoes: { quando: string; jogo: string; real: string }[] = textoSimplificacoes;
