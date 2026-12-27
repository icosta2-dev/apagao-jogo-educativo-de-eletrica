import { MODELOS, bornesDe, type Componente } from '../simulador/circuito.ts';
import { conferir, type Esquema } from './esquema.ts';
import { EXPLICACOES } from './explicacoes.ts';
import { ALTURA, LARGURA, aplicarVariacao, ehProtecao, idDaFonte, type Fase } from './fase.ts';
import { FORMAS } from './geometria.ts';

/** Problemas de uma fase, em português. Lista vazia quer dizer que está tudo certo. */
export function validarFase(dado: unknown, esquema: Esquema): string[] {
  const forma = conferir(dado, esquema);
  if (forma.length) return forma;
  const fase = dado as Fase;
  const total = fase.variacoes?.length ?? 1;
  const erros = Array.from({ length: total }, (_, i) => validarSentido(aplicarVariacao(fase, i))).flat();

  if (fase.tipo === 'defeito' && fase.dicas?.length) erros.push('Fase de defeito não tem dicas. Apague o campo "dicas".');
  for (const codigo of Object.keys(fase.explicacoes ?? {})) {
    if (!(codigo in EXPLICACOES)) erros.push(`"explicacoes.${codigo}" não existe. Use um destes: ${Object.keys(EXPLICACOES).join(', ')}.`);
  }
  return [...new Set(erros)];
}

function validarSentido(fase: Fase): string[] {
  const erros: string[] = [];
  const fonte: Componente = { id: idDaFonte(fase), tipo: fase.fonte.tipo, estado: {} };
  const pecas = new Map<string, Componente>([[fonte.id, fonte]]);

  for (const item of fase.bancada) {
    if (pecas.has(item.id)) erros.push(`Há duas peças com o id "${item.id}" na bancada.`);
    pecas.set(item.id, { id: item.id, tipo: item.tipo, estado: {} });
    const { w, h } = FORMAS[item.tipo];
    if (item.x < w / 2 || item.x > LARGURA - w / 2 || item.y < h / 2 || item.y > ALTURA - h / 2) {
      erros.push(`A peça "${item.id}" ficou para fora da bancada. Mude x (0 a ${LARGURA}) ou y (0 a ${ALTURA}).`);
    }
  }
  if (!fase.bancada.some((i) => ehProtecao(i.tipo))) {
    erros.push('A bancada precisa de um disjuntor (rede) ou de uma seccionadora (bateria).');
  }

  const bornes = new Set([...pecas.values()].flatMap(bornesDe));
  const conferirBorne = (borne: string | undefined, onde: string) => {
    if (!borne || bornes.has(borne)) return;
    const peca = pecas.get(borne.split('.')[0]!);
    erros.push(
      peca
        ? `${onde} usa o borne "${borne}", que não existe. Os bornes dessa peça são: ${bornesDe(peca).join(', ')}.`
        : `${onde} usa o borne "${borne}", mas não há peça "${borne.split('.')[0]}" na bancada.`,
    );
  };
  const fios = new Set<string>();
  fase.fios?.forEach((f, i) => {
    const id = f.id ?? `F${i + 1}`;
    if (fios.has(id) || pecas.has(id)) erros.push(`O id "${id}" aparece mais de uma vez.`);
    fios.add(id);
    conferirBorne(f.de, `O fio "${id}"`);
    conferirBorne(f.para, `O fio "${id}"`);
  });
  conferirBorne(fase.pontoDeTeste, 'O ponto de teste');
  if (fase.servico && !ehProtecao(pecas.get(fase.servico)?.tipo ?? 'conector')) {
    erros.push(`"servico" deve ser o id de um disjuntor da bancada, e "${fase.servico}" não é.`);
  }

  const { defeito } = fase;
  if (defeito) {
    if (fase.tipo !== 'defeito') erros.push('Para usar "defeito", a fase precisa ter "tipo": "defeito".');
    if (!pecas.has(defeito.alvo) && !fios.has(defeito.alvo)) {
      erros.push(`O defeito aponta para "${defeito.alvo}", que não é uma peça nem um fio com id.`);
    }
    if (defeito.tipo === 'mau-contato' && !defeito.ohms) erros.push('O defeito "mau-contato" precisa do campo "ohms".');
  }

  for (const o of fase.objetivos) {
    const solto = o as { medir?: string; comportamento?: string; em: string; min?: number; max?: number };
    if (!solto.medir === !solto.comportamento) {
      erros.push('Cada objetivo precisa ter "medir" ou "comportamento", e só um deles.');
    }
    if (solto.medir && (solto.min === undefined || solto.max === undefined || solto.min > solto.max)) {
      erros.push('Objetivo com "medir" precisa de "min" e "max", com min menor que max.');
    }
    const existe = pecas.has(o.em) || (o.em in MODELOS && [...fase.bancada, ...fase.gaveta].some((i) => i.tipo === o.em));
    if (!existe) erros.push(`O objetivo fala de "${o.em}", que não está na bancada nem na gaveta.`);
  }
  return erros;
}
