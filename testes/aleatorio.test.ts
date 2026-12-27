import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Fase } from '../src/regras/fase.ts';
import { posicaoLivre } from '../src/regras/geometria.ts';
import { Sessao } from '../src/regras/sessao.ts';
import { medirContinuidade, medirCorrente, medirTensao } from '../src/simulador/medidas.ts';

/** Sorteio repetível: a mesma semente gera sempre a mesma partida. */
function sorteador(semente: number) {
  let s = semente;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const arquivos = ['fases/casa', 'chamados'].flatMap((pasta) =>
  readdirSync(new URL(`../${pasta}`, import.meta.url))
    .filter((a) => a.endsWith('.json'))
    .map((a) => `${pasta}/${a}`),
);

/** Poucas por padrão, para o teste ser rápido. Para procurar mais fundo: PARTIDAS=60 npm test */
const PARTIDAS = Number(process.env.PARTIDAS ?? 5);

/** Alguém que mexe em tudo sem pensar não pode travar o jogo nem ver número sem sentido. */
describe('partidas aleatórias', () => {
  for (const arquivo of arquivos) {
    const fase = JSON.parse(readFileSync(new URL(`../${arquivo}`, import.meta.url), 'utf8')) as Fase;
    it(fase.titulo, () => {
      for (let semente = 1; semente <= PARTIDAS; semente++) {
        const r = sorteador(semente);
        const um = <T>(lista: T[]): T => lista[Math.floor(r() * lista.length)]!;
        const s = new Sessao(structuredClone(fase), { sorteio: r });
        const historia: string[] = [];
        const agir = (nome: string, fazer: () => unknown) => {
          historia.push(nome);
          return fazer() as { ok: boolean };
        };
        for (let n = 0; n < 70 && !s.concluida; n++) {
          const vivo = s.energizado && s.ehRede;
          const bornes = s.bornesLivres();
          const [a, b] = [um(bornes), um(bornes)];
          const peca = um(s.pecas).id;
          const fio = s.circuito.fios.length ? um(s.circuito.fios).id : '';
          const sorte = r();
          try {
            if (sorte < 0.12) agir('desligar', () => s.desligar());
            else if (sorte < 0.2) agir('bloquear', () => s.bloquear());
            else if (sorte < 0.26) agir('desbloquear', () => s.desbloquear());
            else if (sorte < 0.38) agir('energizar', () => s.energizar());
            else if (sorte < 0.5 && fase.gaveta.length) {
              const i = Math.floor(r() * fase.gaveta.length);
              const p = posicaoLivre({ x: r() * 24, y: r() * 14, tipo: fase.gaveta[i]!.tipo }, s.pecas);
              if (p) agir(`colocar ${i}`, () => s.colocar(i, p.x, p.y));
            } else if (sorte < 0.74) {
              const antes = s.circuito.fios.length;
              agir(`fio ${a} ${b}`, () => s.ligarFio(a, b));
              if (s.circuito.fios.length > antes && vivo) {
                const { fase: ponto, referencias } = s.pontosDeTeste;
                const tensao = Math.max(...[a, b].flatMap((x) => [ponto, ...referencias].map((q) => medirTensao(s.circuito, x, q))));
                if (tensao > 50) expect(s.estrelaDeSegurancaPerdida, historia.join('; ')).toBe(true);
              }
            } else if (sorte < 0.78) agir(`remover ${peca}`, () => s.remover(peca));
            else if (sorte < 0.81) agir(`tirar ${fio}`, () => s.removerFio(fio));
            else if (sorte < 0.85) agir(`trocar ${peca}`, () => s.trocar(peca));
            else if (sorte < 0.88) agir(`trocar ${fio}`, () => s.trocar(fio));
            else if (sorte < 0.9) agir(`fusível ${peca}`, () => s.trocarFusivel(peca));
            else agir(`operar ${peca}`, () => s.operar(peca));

            const v = medirTensao(s.circuito, a, b);
            expect(Number.isFinite(v) && Math.abs(v) < 400, `tensão ${v}`).toBe(true);
            for (const f of s.circuito.fios) expect(Number.isFinite(medirCorrente(s.circuito, f.id)), f.id).toBe(true);
            const c = medirContinuidade(s.circuito, a, b);
            if (c.situacao !== 'energizado') expect(Number.isNaN(c.ohms)).toBe(false);
            s.passoDoGuia();
            for (let t = 0; t < 12; t++) s.passo(0.05);
          } catch (erro) {
            throw new Error(`semente ${semente}: ${historia.join('; ')}`, { cause: erro });
          }
        }
        for (const o of s.ocorrencias) expect(s.explicar(o).texto).not.toMatch(/[{}]|undefined|NaN/);
        if (s.concluida) {
          // Se a estrela de segurança se perdeu, a tela final precisa ter um motivo para mostrar.
          const motivos = s.ocorrencias.filter((o) => o.conceito === 'seguranca');
          expect(s.estrelas()[1], historia.join('; ')).toBe(motivos.length === 0);
        }
      }
    }, PARTIDAS * 1000 + 5000);
  }
});
