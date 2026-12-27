import { describe, expect, it } from 'vitest';
import { avancar, criarCircuito, resolver, type Circuito, type Componente } from '../src/simulador/circuito.ts';
import { medirContinuidade, medirCorrente, medirTensao, tensaoDeToque } from '../src/simulador/medidas.ts';
import { modulo } from '../src/simulador/complexo.ts';

const novo = (id: string, tipo: Componente['tipo'], resto: Partial<Componente> = {}): Componente => ({
  id,
  tipo,
  estado: {},
  ...resto,
});

/** fio('A.x', 'B.y', ...) monta um caminho: cada par vizinho vira um fio. */
function montar(componentes: Componente[], fios: [string, string][]): Circuito {
  return criarCircuito(componentes, fios.map(([de, para], i) => ({ id: `W${i + 1}`, de, para })));
}

const rede = (extra: Partial<Componente> = {}) => novo('REDE', 'rede', { tensao: 127, ...extra });
const disjuntor = (corrente = 10) => novo('DJ1', 'disjuntor', { corrente, estado: { ligado: true } });

/** Avança o tempo até um evento aparecer e devolve o instante em segundos. */
function tempoAte(c: Circuito, tipo: string, limite = 60): number {
  for (let t = 0; t < limite; t += 0.05) {
    if (avancar(c, resolver(c), 0.05).some((e) => e.tipo === tipo)) return t;
  }
  return Infinity;
}

describe('circuitos de corrente alternada', () => {
  it('Lei de Ohm: 127 V em 25,4 Ω dá 5 A', () => {
    const c = montar([rede(), disjuntor(), novo('R1', 'resistencia', { ohms: 25.4 })], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'R1.a'],
      ['R1.b', 'REDE.N'],
    ]);
    expect(modulo(resolver(c).correnteComponente('R1'))).toBeCloseTo(5, 1);
    expect(medirCorrente(c, 'W2')).toBeCloseTo(5, 1);
    expect(medirTensao(c, 'R1.a', 'R1.b')).toBeCloseTo(127, 0);
  });

  it('três lâmpadas de 60 W em paralelo somam 1,417 A e cada uma recebe 127 V', () => {
    const l = (id: string) => novo(id, 'lampada', { tensao: 127, potencia: 60 });
    const c = montar([rede(), disjuntor(), l('L1'), l('L2'), l('L3')], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'L1.a'],
      ['DJ1.saida', 'L2.a'],
      ['DJ1.saida', 'L3.a'],
      ['L1.b', 'REDE.N'],
      ['L2.b', 'REDE.N'],
      ['L3.b', 'REDE.N'],
    ]);
    expect(medirCorrente(c, 'W1')).toBeCloseTo(1.417, 2);
    for (const id of ['L1', 'L2', 'L3']) expect(medirTensao(c, `${id}.a`, `${id}.b`)).toBeCloseTo(127, 0);
  });

  it('entre duas fases defasadas de 120° há 220 V, não 254 V', () => {
    const c = montar([rede({ fases: 3 })], []);
    expect(medirTensao(c, 'REDE.F1', 'REDE.N')).toBeCloseTo(127, 0);
    expect(medirTensao(c, 'REDE.F1', 'REDE.F2')).toBeCloseTo(220, 0);
    expect(medirTensao(c, 'REDE.F2', 'REDE.F3')).toBeCloseTo(220, 0);
  });

  it('circuito aberto não tem corrente, mas a fase chega até a lâmpada', () => {
    const c = montar([rede(), disjuntor(), novo('L1', 'lampada', { tensao: 127, potencia: 60 })], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'L1.a'],
    ]);
    expect(medirCorrente(c, 'W2')).toBeLessThan(0.001);
    expect(medirTensao(c, 'L1.a', 'L1.b')).toBeLessThan(1);
    expect(tensaoDeToque(c, 'L1.a')).toBeGreaterThan(100);
    expect(tensaoDeToque(c, 'L1.b')).toBeGreaterThan(50);
  });

  it('ponto solto não mostra tensão fantasma', () => {
    const c = montar([rede(), disjuntor(), novo('L1', 'lampada', { tensao: 127, potencia: 60 })], [
      ['REDE.F', 'DJ1.entrada'],
    ]);
    expect(medirTensao(c, 'DJ1.saida', 'L1.a')).toBeLessThan(1);
    expect(tensaoDeToque(c, 'L1.a')).toBeLessThan(1);
  });
});

describe('circuitos de corrente contínua', () => {
  const lampada6 = (id: string) => novo(id, 'lampada', { tensao: 6, potencia: 3 });
  const bateria = novo('BAT', 'bateria', { tensao: 12 });

  it('duas lâmpadas iguais em série dividem a tensão: 6 V em cada, 0,5 A', () => {
    const c = montar([{ ...bateria }, lampada6('L1'), lampada6('L2')], [
      ['BAT.+', 'L1.a'],
      ['L1.b', 'L2.a'],
      ['L2.b', 'BAT.-'],
    ]);
    expect(medirCorrente(c, 'W1')).toBeCloseTo(0.5, 1);
    expect(medirCorrente(c, 'W1')).toBeCloseTo(medirCorrente(c, 'W3'), 6);
    expect(medirTensao(c, 'L1.a', 'L1.b')).toBeCloseTo(6, 1);
    expect(tempoAte(c, 'lampada-queimou', 20)).toBe(Infinity);
  });

  it('em corrente contínua a leitura inverte de sinal com as pontas trocadas', () => {
    const c = montar([{ ...bateria }], []);
    expect(medirTensao(c, 'BAT.+', 'BAT.-')).toBeCloseTo(12, 1);
    expect(medirTensao(c, 'BAT.-', 'BAT.+')).toBeCloseTo(-12, 1);
  });

  it('uma lâmpada de 6 V sozinha em 12 V queima', () => {
    const c = montar([{ ...bateria }, lampada6('L1')], [
      ['BAT.+', 'L1.a'],
      ['L1.b', 'BAT.-'],
    ]);
    expect(tempoAte(c, 'lampada-queimou')).toBeLessThan(2);
    expect(medirCorrente(c, 'W1')).toBeLessThan(0.001);
  });

  it('12 V não oferece tensão de toque perigosa', () => {
    const c = montar([{ ...bateria }], []);
    expect(tensaoDeToque(c, 'BAT.+')).toBeLessThan(13);
  });
});

describe('proteção', () => {
  const comCarga = (ohms: number) =>
    montar([rede(), disjuntor(10), novo('R1', 'resistencia', { ohms })], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'R1.a'],
      ['R1.b', 'REDE.N'],
    ]);

  it('curto-circuito desarma na hora', () => {
    const c = montar([rede(), disjuntor(10)], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'REDE.N'],
    ]);
    const eventos = avancar(c, resolver(c), 0.05);
    expect(eventos).toMatchObject([{ tipo: 'desarmou', alvo: 'DJ1', causa: 'curto' }]);
    expect(medirCorrente(c, 'W1')).toBeLessThan(0.001);
  });

  it('o dobro da corrente nominal desarma em alguns segundos, por sobrecarga', () => {
    const t = tempoAte(comCarga(6.35), 'desarmou');
    expect(t).toBeGreaterThan(1);
    expect(t).toBeLessThan(3);
  });

  it('corrente dentro do nominal nunca desarma', () => {
    expect(tempoAte(comCarga(12.7), 'desarmou', 120)).toBe(Infinity);
  });

  it('chave com fusível queima no curto', () => {
    const c = montar(
      [novo('BAT', 'bateria', { tensao: 12 }), novo('CH1', 'seccionadora', { corrente: 5, estado: { ligado: true } })],
      [
        ['BAT.+', 'CH1.entrada'],
        ['CH1.saida', 'BAT.-'],
      ],
    );
    expect(avancar(c, resolver(c), 0.05)).toMatchObject([{ tipo: 'fusivel-queimou', alvo: 'CH1' }]);
    expect(medirCorrente(c, 'W1')).toBeLessThan(0.001);
  });
});

describe('defeitos e continuidade', () => {
  const lampada = () => novo('L1', 'lampada', { tensao: 127, potencia: 60 });

  it('fio partido por dentro não conduz', () => {
    const c = montar([rede(), disjuntor(), lampada()], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'L1.a'],
      ['L1.b', 'REDE.N'],
    ]);
    c.fios[2]!.defeito = { tipo: 'aberto' };
    expect(medirCorrente(c, 'W2')).toBeLessThan(0.001);
    // Os dois lados da lâmpada ficam com a tensão da fase: por isso medir só um lado engana.
    expect(medirTensao(c, 'L1.a', 'REDE.N')).toBeGreaterThan(120);
    expect(medirTensao(c, 'L1.b', 'REDE.N')).toBeGreaterThan(120);
  });

  it('mau contato derruba a tensão na carga', () => {
    const c = montar([rede(), disjuntor(), novo('INT1', 'interruptor', { estado: { fechado: true } }), lampada()], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'INT1.a'],
      ['INT1.b', 'L1.a'],
      ['L1.b', 'REDE.N'],
    ]);
    c.componentes[2]!.defeito = { tipo: 'mau-contato', ohms: 268.8 };
    expect(medirTensao(c, 'L1.a', 'L1.b')).toBeCloseTo(63.5, 0);
    expect(medirTensao(c, 'INT1.a', 'INT1.b')).toBeCloseTo(63.5, 0);
  });

  it('continuidade só mede sem energia', () => {
    const c = montar([rede(), disjuntor(), lampada()], [
      ['REDE.F', 'DJ1.entrada'],
      ['DJ1.saida', 'L1.a'],
    ]);
    expect(medirContinuidade(c, 'L1.a', 'REDE.N')).toEqual({ situacao: 'energizado' });
    c.componentes[1]!.estado.ligado = false;
    const fio = medirContinuidade(c, 'DJ1.saida', 'L1.a');
    expect(fio).toMatchObject({ situacao: 'ok' });
    expect(fio.situacao === 'ok' && fio.ohms).toBeLessThan(0.1);
    const filamento = medirContinuidade(c, 'L1.a', 'L1.b');
    expect(filamento.situacao === 'ok' && filamento.ohms).toBeCloseTo(268.8, 0);
    expect(medirContinuidade(c, 'L1.b', 'REDE.N')).toMatchObject({ situacao: 'ok', ohms: Infinity });
  });
});
