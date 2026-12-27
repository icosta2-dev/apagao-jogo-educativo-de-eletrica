import type { Esquema } from './esquema.ts';
import type { Fase } from './fase.ts';
import { validarFase } from './validar.ts';

export interface Bairro {
  id: string;
  nome: string;
  tema: string;
}

export const BAIRROS: Bairro[] = [
  { id: 'casa', nome: 'Casa', tema: 'Lei de Ohm, série e paralelo' },
  { id: 'padaria', nome: 'Padaria', tema: 'Potência, disjuntor, relé e selo' },
  { id: 'oficina', nome: 'Oficina', tema: 'Motor trifásico, contator e reversão' },
  { id: 'fabrica', nome: 'Fábrica', tema: 'Sensores, temporizador e Ladder' },
  { id: 'usina', nome: 'Usina', tema: 'CLP e defeitos misturados' },
];

export interface Catalogo {
  fases: Fase[];
  /** Um chamado rápido por conceito. */
  chamados: Map<string, Fase>;
  /** Arquivos com erro ficam de fora do jogo, e o motivo aparece no mapa. */
  problemas: { arquivo: string; erros: string[] }[];
}

/** Recebe o texto de cada arquivo e separa o que pode ser jogado do que tem erro. */
export function montarCatalogo(
  arquivosDeFases: Record<string, string>,
  arquivosDeChamados: Record<string, string>,
  esquema: Esquema,
): Catalogo {
  const problemas: Catalogo['problemas'] = [];
  const vistos = new Set<string>();

  const ler = (arquivos: Record<string, string>, ehFase: boolean) =>
    Object.entries(arquivos).flatMap(([arquivo, texto]) => {
      let dado: unknown;
      try {
        dado = JSON.parse(texto);
      } catch (e) {
        problemas.push({
          arquivo,
          erros: [`O arquivo não é um JSON válido. Procure vírgula ou aspas faltando. Detalhe: ${(e as Error).message}`],
        });
        return [];
      }
      const erros = validarFase(dado, esquema);
      const fase = dado as Fase;
      if (!erros.length) {
        if (ehFase && !fase.bairro) erros.push('Falta o campo "bairro".');
        if (vistos.has(fase.id)) erros.push(`Já existe outra fase com o id "${fase.id}".`);
        vistos.add(fase.id);
      }
      if (erros.length) {
        problemas.push({ arquivo, erros });
        return [];
      }
      return [fase];
    });

  const posicao = (f: Fase) => BAIRROS.findIndex((b) => b.id === f.bairro) * 1000 + (f.ordem ?? 999);
  const fases = ler(arquivosDeFases, true).sort((a, b) => posicao(a) - posicao(b));
  const chamados = new Map(ler(arquivosDeChamados, false).map((c) => [c.conceito, c]));
  return { fases, chamados, problemas };
}
