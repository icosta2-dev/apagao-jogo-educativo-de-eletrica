import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { montarCatalogo } from '../src/regras/catalogo.ts';
import type { Fase } from '../src/regras/fase.ts';
import { FORMAS } from '../src/regras/geometria.ts';
import { executarRoteiro } from '../src/regras/roteiro.ts';
import { Sessao } from '../src/regras/sessao.ts';
import { validarFase } from '../src/regras/validar.ts';

const raiz = join(import.meta.dirname, '..');
const ler = (caminho: string) => readFileSync(join(raiz, caminho), 'utf8');
const pasta = (p: string): Record<string, string> =>
  Object.fromEntries(
    readdirSync(join(raiz, p), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.json') && !f.endsWith('schema.json'))
      .map((f) => [`${p}/${f}`, ler(`${p}/${f}`)]),
  );

const esquema = JSON.parse(ler('fases/fase.schema.json'));
const catalogo = montarCatalogo(pasta('fases'), pasta('chamados'), esquema);
const todas = new Map([...catalogo.fases, ...catalogo.chamados.values()].map((f) => [f.id, f]));

interface Gabarito {
  fase: string;
  solucoes: { variacao: number; passos: string[] }[];
  erros: { variacao?: number; passos: string[]; espera: string }[];
}
const gabaritos = Object.values(pasta('gabaritos')).map((t) => JSON.parse(t) as Gabarito);

describe('arquivos de fase', () => {
  it('todos são válidos', () => {
    expect(catalogo.problemas).toEqual([]);
    expect(catalogo.fases.filter((f) => f.bairro === 'casa').length).toBeGreaterThanOrEqual(5);
  });

  it('o esquema usado pelo editor concorda com o validador do jogo', () => {
    const conferir = new Ajv({ strictTypes: false }).compile(esquema);
    for (const fase of todas.values()) expect(conferir(fase), JSON.stringify(conferir.errors)).toBe(true);
  });

  it('o exemplo do PLANO.md funciona como fase', () => {
    const exemplo = JSON.parse(/```json\n([\s\S]*?)```/.exec(ler('PLANO.md'))![1]!) as Fase;
    expect(validarFase(exemplo, esquema)).toEqual([]);
    const r = executarRoteiro(new Sessao(exemplo), [
      'desligar', 'bloquear', 'testar',
      'colocar interruptor 9 4 INT1', 'colocar lampada 15 6 L1',
      'fio DJ1.saida INT1.a', 'fio INT1.b L1.a', 'fio L1.b QUADRO.N',
      'desbloquear', 'energizar', 'operar INT1', 'esperar 3',
    ]);
    expect(r.estrelas).toEqual([true, true, true]);
  });

  it('peças que já vêm na bancada não ficam umas sobre as outras', () => {
    for (const fase of todas.values()) {
      const itens = fase.bancada;
      itens.forEach((a, i) =>
        itens.slice(i + 1).forEach((b) => {
          const fa = FORMAS[a.tipo];
          const fb = FORMAS[b.tipo];
          const longe = Math.abs(a.x - b.x) >= (fa.w + fb.w) / 2 || Math.abs(a.y - b.y) >= (fa.h + fb.h) / 2;
          expect(longe, `${fase.id}: ${a.id} e ${b.id}`).toBe(true);
        }),
      );
    }
  });
});

describe('gabaritos', () => {
  it('toda fase e todo chamado têm gabarito para todas as variações', () => {
    for (const fase of todas.values()) {
      const g = gabaritos.find((x) => x.fase === fase.id);
      const cobertas = new Set(g?.solucoes.map((s) => s.variacao));
      expect(cobertas.size, fase.id).toBe(fase.variacoes?.length ?? 1);
    }
  });

  for (const g of gabaritos) {
    for (const { variacao, passos } of g.solucoes) {
      it(`${g.fase}, variação ${variacao}: 3 estrelas`, () => {
        const r = executarRoteiro(new Sessao(todas.get(g.fase)!, { variacao }), passos);
        expect(r.ocorrencias).toEqual([]);
        expect(r.recusas).toEqual([]);
        expect(r.estrelas).toEqual([true, true, true]);
      });
    }
    for (const { variacao = 0, passos, espera } of g.erros) {
      it(`${g.fase}: erro previsto "${espera}"`, () => {
        const s = new Sessao(todas.get(g.fase)!, { variacao });
        const codigos = executarRoteiro(s, passos).ocorrencias.map((o) => o.codigo);
        // Fora o aviso de passo pulado, outra explicação antes desta confundiria quem está jogando.
        expect(codigos.filter((c) => c === espera || !c.startsWith('faltou-'))[0]).toBe(espera);
        for (const o of s.ocorrencias) expect(s.explicar(o).texto).not.toMatch(/[{}]|undefined|NaN/);
      });
    }
  }

  it('sem resolver o defeito, nenhuma variação se conclui sozinha', () => {
    const fase = todas.get('casa-5')!;
    fase.variacoes!.forEach((_, variacao) => {
      const r = executarRoteiro(new Sessao(fase, { variacao }), ['esperar 6']);
      expect(r.concluida).toBe(false);
      expect(r.ocorrencias).toEqual([]);
    });
  });
});

describe('arquivos com erro', () => {
  const base = JSON.parse(ler('fases/casa/1-luz-da-sala.json'));
  const errosDe = (mudanca: object) => validarFase({ ...base, ...mudanca }, esquema).join('\n');

  it('uma fase quebrada não derruba as outras', () => {
    const c = montarCatalogo({ ...pasta('fases'), 'fases/ruim.json': '{ "id": "x", }', 'fases/pior.json': '{"id": 3}' }, {}, esquema);
    expect(c.fases.length).toBe(catalogo.fases.length);
    expect(c.problemas.map((p) => p.arquivo)).toEqual(['fases/ruim.json', 'fases/pior.json']);
    expect(c.problemas[0]!.erros[0]).toContain('vírgula');
  });

  it('explica o problema em português', () => {
    expect(errosDe({ gavetta: [] })).toContain('O campo "gavetta" não existe');
    expect(errosDe({ limiteComponentes: '2' })).toContain('"limiteComponentes" deve ser um número inteiro');
    expect(errosDe({ bairro: 'cassa' })).toContain('Os valores aceitos são: casa, padaria');
    expect(errosDe({ fios: [{ de: 'DJ1.saída', para: 'QUADRO.N' }] })).toContain('Os bornes dessa peça são: DJ1.entrada, DJ1.saida');
    expect(errosDe({ fios: [{ de: 'L7.a', para: 'QUADRO.N' }] })).toContain('não há peça "L7"');
    expect(errosDe({ objetivos: [{ medir: 'tensao', em: 'motor', min: 1, max: 2 }] })).toContain('"motor", que não está na bancada');
    expect(errosDe({ tipo: 'defeito', dicas: ['oi'] })).toContain('não tem dicas');
  });
});
