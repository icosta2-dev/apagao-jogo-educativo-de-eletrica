import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Fase } from '../src/regras/fase.ts';
import { FORMAS, lugarFolgado } from '../src/regras/geometria.ts';
import { executarRoteiro } from '../src/regras/roteiro.ts';
import { Sessao } from '../src/regras/sessao.ts';

const luz: Fase = {
  id: 'teste-luz',
  bairro: 'casa',
  ordem: 1,
  titulo: 'Luz de teste',
  conceito: 'circuito-fechado',
  pedido: 'Acenda a lâmpada com um interruptor.',
  fonte: { tipo: 'rede', tensao: 127 },
  bancada: [{ id: 'DJ1', tipo: 'disjuntor', corrente: 10, x: 2, y: 3, fixo: true }],
  gaveta: [
    { tipo: 'interruptor', quantidade: 1 },
    { tipo: 'lampada', tensao: 127, potencia: 60, quantidade: 3 },
  ],
  objetivos: [
    { medir: 'tensao', em: 'lampada', min: 120, max: 134 },
    { comportamento: 'interruptor-apaga', em: 'lampada' },
  ],
  seguranca: ['interruptor-na-fase'],
  limiteComponentes: 2,
};

const PREPARO = ['desligar', 'bloquear', 'testar'];
const PECAS = ['colocar interruptor 9 4 INT1', 'colocar lampada 15 6 L1'];
const LIGACAO = ['fio DJ1.saida INT1.a', 'fio INT1.b L1.a', 'fio L1.b QUADRO.N'];
const TESTE = ['desbloquear', 'energizar', 'operar INT1', 'esperar 4'];

const jogar = (fase: Fase, passos: string[], variacao = 0) => executarRoteiro(new Sessao(fase, { variacao }), passos);
const codigos = (r: ReturnType<typeof jogar>) => r.ocorrencias.map((o) => o.codigo);

describe('estrelas', () => {
  it('circuito certo, seguro e enxuto vale 3 estrelas', () => {
    const r = jogar(luz, [...PREPARO, ...PECAS, ...LIGACAO, ...TESTE]);
    expect(codigos(r)).toEqual([]);
    expect(r.concluida).toBe(true);
    expect(r.estrelas).toEqual([true, true, true]);
  });

  it('peça sobrando tira a terceira estrela', () => {
    const r = jogar(luz, [...PREPARO, ...PECAS, 'colocar lampada 20 6 L2', ...LIGACAO, ...TESTE]);
    expect(r.estrelas).toEqual([true, true, false]);
  });

  it('disjuntor não conta como peça usada', () => {
    const comProtecao: Fase = { ...luz, gaveta: [...luz.gaveta, { tipo: 'disjuntor', corrente: 6, quantidade: 1 }] };
    const r = jogar(comProtecao, [...PREPARO, ...PECAS, 'colocar disjuntor 9 10 DJ9', ...LIGACAO, ...TESTE]);
    expect(r.estrelas).toEqual([true, true, true]);
  });

  it('desarmar o disjuntor por engano não tira estrela', () => {
    const r = jogar(luz, [
      ...PREPARO,
      ...PECAS,
      'fio DJ1.saida QUADRO.N',
      'desbloquear',
      'energizar',
      'esperar 1',
      ...PREPARO,
      'tirar-fio DJ1.saida QUADRO.N',
      ...LIGACAO,
      ...TESTE,
    ]);
    expect(codigos(r)).toEqual(['curto']);
    expect(r.estrelas).toEqual([true, true, true]);
  });

  it('interruptor no neutro funciona, mas não é seguro', () => {
    const r = jogar(luz, [
      ...PREPARO,
      ...PECAS,
      'fio DJ1.saida L1.a',
      'fio L1.b INT1.a',
      'fio INT1.b QUADRO.N',
      ...TESTE,
    ]);
    expect(r.concluida).toBe(true);
    expect(codigos(r)).toEqual(['interruptor-no-neutro']);
    expect(r.estrelas).toEqual([true, false, true]);
  });
});

describe('segurança', () => {
  it('mexer com o disjuntor ligado dá choque e o fio não é ligado', () => {
    const s = new Sessao(luz);
    executarRoteiro(s, PECAS);
    const r = s.ligarFio('DJ1.saida', 'INT1.a');
    expect(r.ok).toBe(false);
    expect(r.ocorrencia?.codigo).toBe('choque');
    expect(r.ocorrencia?.dados.tensao).toBe('127');
    expect(s.circuito.fios.some((f) => f.para === 'INT1.a')).toBe(false);
  });

  it('depois do choque a estrela de segurança não volta na mesma tentativa', () => {
    const r = jogar(luz, [...PECAS, 'fio DJ1.saida INT1.a', ...PREPARO, ...LIGACAO, ...TESTE]);
    expect(r.estrelas).toEqual([true, false, true]);
  });

  it('sem cadeado, alguém religa o disjuntor no meio do serviço', () => {
    const r = jogar({ ...luz, alguemReliga: true }, [
      'desligar',
      'testar',
      ...PECAS,
      'fio L1.b QUADRO.N',
      'fio DJ1.saida INT1.a',
    ]);
    expect(codigos(r)).toEqual(['faltou-bloquear', 'choque-religaram']);
  });

  it('na fase que ensina, ninguém religa, mas a estrela se perde', () => {
    const r = jogar(luz, ['desligar', 'testar', ...PECAS, ...LIGACAO, 'energizar', 'operar INT1', 'esperar 4']);
    expect(codigos(r)).toEqual(['faltou-bloquear']);
    expect(r.estrelas).toEqual([true, false, true]);
  });

  it('sem medir, a estrela se perde', () => {
    const r = jogar(luz, ['desligar', 'bloquear', ...PECAS, ...LIGACAO, ...TESTE]);
    expect(codigos(r)).toEqual(['faltou-testar']);
    expect(r.estrelas).toEqual([true, false, true]);
  });

  it('o teste vale só até a próxima energização', () => {
    const r = jogar(luz, [
      ...PREPARO,
      ...PECAS,
      ...LIGACAO,
      'desbloquear',
      'energizar',
      'esperar 1',
      'desligar',
      'bloquear',
      'tirar-fio INT1.b L1.a',
    ]);
    expect(codigos(r)).toContain('faltou-testar');
  });

  it('com o cadeado no lugar o circuito não energiza', () => {
    const s = new Sessao(luz);
    executarRoteiro(s, PREPARO);
    expect(s.energizar().ok).toBe(false);
    expect(s.operar('DJ1').ok).toBe(false);
  });

  it('com a etiqueta trocada, desligar o disjuntor errado não basta', () => {
    const trocada: Fase = {
      ...luz,
      bancada: [
        { id: 'DJ1', tipo: 'disjuntor', corrente: 10, x: 1.7, y: 3, fixo: true, rotulo: 'Tomadas' },
        { id: 'DJ2', tipo: 'disjuntor', corrente: 10, x: 3.8, y: 3, fixo: true, rotulo: 'Luz' },
        { id: 'CX', tipo: 'conector', x: 9, y: 2, fixo: true },
      ],
      fios: [{ de: 'DJ1.saida', para: 'CX.1', fixo: true }],
      servico: 'DJ2',
      pontoDeTeste: 'CX.1',
    };
    const s = new Sessao(trocada);
    executarRoteiro(s, ['desligar', 'bloquear', 'testar', ...PECAS]);
    expect(s.servico().testado).toBe(false);
    expect(s.ligarFio('CX.2', 'INT1.a').ocorrencia?.codigo).toBe('choque');
    executarRoteiro(s, ['operar DJ1', 'bloquear', 'testar']);
    expect(s.servico()).toEqual({ desligado: true, bloqueado: true, testado: true });
    expect(s.ligarFio('CX.2', 'INT1.a').ok).toBe(true);
  });

  it('em 12 V não há choque', () => {
    const doze: Fase = {
      ...luz,
      fonte: { tipo: 'bateria', tensao: 12 },
      bancada: [{ id: 'CH1', tipo: 'seccionadora', corrente: 5, x: 9, y: 3, fixo: true }],
      gaveta: [{ tipo: 'lampada', tensao: 6, potencia: 3, quantidade: 2 }],
      seguranca: [],
    };
    const r = jogar(doze, ['colocar lampada 15 6 L1', 'fio CH1.saida L1.a']);
    expect(codigos(r)).toEqual(['mexeu-energizado']);
  });
});

describe('diagnóstico', () => {
  it('caminho aberto', () => {
    const r = jogar(luz, [...PREPARO, ...PECAS, ...LIGACAO.slice(0, 2), ...TESTE]);
    expect(codigos(r)).toEqual(['circuito-aberto']);
  });

  it('interruptor aberto é só um aviso, não um erro', () => {
    const r = jogar(luz, [...PREPARO, ...PECAS, ...LIGACAO, 'desbloquear', 'energizar', 'esperar 4']);
    expect(codigos(r)).toEqual([]);
    expect(r.concluida).toBe(false);
  });

  it('lâmpada ligada direto não apaga', () => {
    const r = jogar(luz, [
      ...PREPARO,
      ...PECAS,
      'fio DJ1.saida L1.a',
      'fio L1.b QUADRO.N',
      ...TESTE,
    ]);
    expect(codigos(r)).toEqual(['sem-interruptor']);
  });

  it('explica uma vez só enquanto nada muda', () => {
    const r = jogar(luz, [...PREPARO, ...PECAS, ...LIGACAO.slice(0, 2), ...TESTE, 'esperar 20']);
    expect(codigos(r)).toEqual(['circuito-aberto']);
  });
});

describe('fios', () => {
  it('não cria fio no mesmo borne nem fio repetido', () => {
    const s = new Sessao(luz);
    executarRoteiro(s, [...PREPARO, ...PECAS]);
    const antes = s.circuito.fios.length;
    expect(s.ligarFio('INT1.a', 'INT1.a').ok).toBe(false);
    expect(s.ligarFio('DJ1.saida', 'INT1.a').ok).toBe(true);
    expect(s.ligarFio('INT1.a', 'DJ1.saida').ok).toBe(false);
    expect(s.circuito.fios.length).toBe(antes + 1);
  });

  it('não liga em borne coberto, como a entrada do disjuntor', () => {
    const s = new Sessao(luz);
    executarRoteiro(s, [...PREPARO, ...PECAS]);
    expect(s.ligarFio('DJ1.entrada', 'INT1.a').ok).toBe(false);
    expect(s.bornesLivres()).not.toContain('QUADRO.F');
  });

  it('tirar a peça tira também os fios dela', () => {
    const s = new Sessao(luz);
    executarRoteiro(s, [...PREPARO, ...PECAS, ...LIGACAO]);
    expect(s.remover('L1').ok).toBe(true);
    expect(s.circuito.fios.filter((f) => /L1/.test(f.de + f.para))).toEqual([]);
    expect(s.restam(1)).toBe(3);
  });
});

describe('valores que mudam', () => {
  const aquecedor: Fase = {
    ...luz,
    conceito: 'lei-de-ohm',
    gaveta: [
      { tipo: 'resistencia', ohms: 25.4, quantidade: 1 },
      { tipo: 'resistencia', ohms: 50.8, quantidade: 1 },
    ],
    objetivos: [],
    seguranca: [],
    mudaAoErrar: true,
    variacoes: [
      { pedido: '5 A', objetivos: [{ medir: 'corrente', em: 'resistencia', min: 4.9, max: 5.1 }] },
      { pedido: '2,5 A', objetivos: [{ medir: 'corrente', em: 'resistencia', min: 2.4, max: 2.6 }] },
      { pedido: '8 A', objetivos: [{ medir: 'corrente', em: 'resistencia', min: 7.8, max: 8.2 }] },
    ],
  };
  const ligar = ['fio DJ1.saida R1.a', 'fio R1.b QUADRO.N', 'desbloquear', 'energizar', 'esperar 4'];

  it('errar o valor troca o pedido por um que a montagem ainda não atende', () => {
    const s = new Sessao(aquecedor, { variacao: 0 });
    const r = executarRoteiro(s, [...PREPARO, 'colocar resistencia:50.8 14 6 R1', ...ligar]);
    expect(codigos(r)).toEqual(['corrente-baixa']);
    expect(r.ocorrencias[0]!.dados).toMatchObject({ corrente: '2,5', pedida: '5' });
    expect(s.mudarPedido()).toBe(true);
    expect(s.fase.pedido).toBe('8 A');
    expect(s.pecas.some((p) => p.id === 'R1')).toBe(true);
  });

  it('a resistência certa conclui', () => {
    const r = jogar(aquecedor, [...PREPARO, 'colocar resistencia:25.4 14 6 R1', ...ligar], 0);
    expect(r.concluida).toBe(true);
  });
});

describe('fase de defeito', () => {
  const defeito: Fase = {
    ...luz,
    tipo: 'defeito',
    bancada: [
      ...luz.bancada,
      { id: 'INT1', tipo: 'interruptor', x: 10, y: 4, fechado: true },
      { id: 'L1', tipo: 'lampada', tensao: 127, potencia: 60, x: 16, y: 6 },
    ],
    fios: [
      { id: 'A', de: 'DJ1.saida', para: 'INT1.a' },
      { id: 'B', de: 'INT1.b', para: 'L1.a' },
      { id: 'C', de: 'L1.b', para: 'QUADRO.N' },
    ],
    gaveta: [],
    limiteComponentes: 1,
    variacoes: [
      { defeito: { alvo: 'C', tipo: 'aberto', explicacao: 'O fio estava partido.' } },
      { defeito: { alvo: 'L1', tipo: 'curto', explicacao: 'O soquete estava em curto.' } },
    ],
  };

  it('não explica o sintoma inicial', () => {
    expect(codigos(jogar(defeito, ['esperar 6'], 0))).toEqual([]);
    expect(codigos(jogar(defeito, ['esperar 6'], 1))).toEqual([]);
  });

  it('trocar a peça certa resolve com 3 estrelas', () => {
    const r = jogar(defeito, [...PREPARO, 'trocar C', 'desbloquear', 'energizar', 'esperar 4'], 0);
    expect(r.estrelas).toEqual([true, true, true]);
  });

  it('trocar no chute gasta o limite', () => {
    const r = jogar(defeito, [...PREPARO, 'trocar A', 'trocar L1', 'trocar C', 'desbloquear', 'energizar', 'esperar 4'], 0);
    expect(r.estrelas).toEqual([true, true, false]);
  });

  it('peças da casa não podem ser tiradas, só trocadas', () => {
    const s = new Sessao(defeito, { variacao: 0 });
    executarRoteiro(s, PREPARO);
    expect(s.removerFio('C').ok).toBe(false);
    expect(s.remover('L1').ok).toBe(false);
    expect(s.trocar('DJ1').ok).toBe(false);
  });

  it('um fio novo deixado na bancada conta como peça', () => {
    const s = new Sessao(defeito, { variacao: 0 });
    executarRoteiro(s, [...PREPARO, 'fio INT1.b QUADRO.T']);
    expect(s.pecasUsadas()).toBe(1);
    expect(s.removerFio(s.fioEntre('INT1.b', 'QUADRO.T')!.id).ok).toBe(true);
    expect(s.pecasUsadas()).toBe(0);
  });
});

describe('chamado já preparado', () => {
  it('começa desligado, bloqueado e testado', () => {
    const s = new Sessao({ ...luz, jaPreparado: true });
    expect(s.servico()).toEqual({ desligado: true, bloqueado: true, testado: true });
    const r = executarRoteiro(s, [...PECAS, ...LIGACAO, ...TESTE]);
    expect(r.estrelas).toEqual([true, true, true]);
  });
});

describe('peça colocada com um toque', () => {
  it.each(['1-luz-da-sala', '2-agua-quente', '3-luz-de-emergencia', '4-tres-comodos'])('%s: os bornes ficam longe uns dos outros', (arquivo) => {
    const s = new Sessao(JSON.parse(readFileSync(new URL(`../fases/casa/${arquivo}.json`, import.meta.url), 'utf8')) as Fase);
    s.fase.gaveta.slice(0, 3).forEach((item, i) => {
      for (let n = 0; n < Math.min(item.quantidade, 3); n++) {
        const p = lugarFolgado(item.tipo, s.pecas)!;
        expect(s.colocar(i, p.x, p.y).ok).toBe(true);
      }
    });
    const bornes = s.pecas
      .filter((p) => !p.fixo && p.tipo !== 'rede')
      .flatMap((p) => Object.values(FORMAS[p.tipo].bornes).map((b) => ({ peca: p.id, x: p.x + b.x, y: p.y + b.y })));
    for (const a of bornes) for (const b of bornes) if (a.peca < b.peca) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.peca} e ${b.peca}`).toBeGreaterThan(2.4);
  });
});

describe('fio de retorno', () => {
  const fase = JSON.parse(readFileSync(new URL('../fases/casa/1-luz-da-sala.json', import.meta.url), 'utf8')) as Fase;

  it('é o fio entre o interruptor e a lâmpada, em qualquer ordem de montagem', () => {
    const s = new Sessao(fase);
    executarRoteiro(s, ['desligar', 'bloquear', 'testar', 'colocar interruptor 10 4 INT1', 'colocar lampada 17 6 L1']);
    const retorno = (a: string, b: string) => s.ehRetorno(s.fioEntre(a, b)!.id);
    executarRoteiro(s, ['fio INT1.b L1.a']);
    expect(retorno('INT1.b', 'L1.a')).toBe(true);
    executarRoteiro(s, ['fio DJ1.saida INT1.a', 'fio L1.b QUADRO.N']);
    expect(retorno('INT1.b', 'L1.a')).toBe(true);
    expect(retorno('DJ1.saida', 'INT1.a')).toBe(false);
    expect(retorno('L1.b', 'QUADRO.N')).toBe(false);
  });
});

describe('guia da primeira fase', () => {
  const fase = JSON.parse(readFileSync(new URL('../fases/casa/1-luz-da-sala.json', import.meta.url), 'utf8')) as Fase;
  const texto = (s: Sessao) => fase.guia![s.passoDoGuia()]?.ate;

  it('anda junto com o que foi feito', () => {
    const s = new Sessao(fase);
    expect(texto(s)).toBe('desligado');
    executarRoteiro(s, ['desligar']);
    expect(texto(s)).toBe('bloqueado');
    executarRoteiro(s, ['bloquear', 'testar']);
    expect(texto(s)).toBe('colocou:interruptor');
    executarRoteiro(s, [
      'colocar interruptor 10 4 INT1', 'colocar lampada 17 6 L1',
      'fio DJ1.saida INT1.a', 'fio INT1.b L1.a', 'fio L1.b QUADRO.N',
    ]);
    expect(texto(s)).toBe('desbloqueado');
    executarRoteiro(s, ['desbloquear', 'energizar']);
    expect(texto(s)).toBe('concluido');
  });

  it('depois de um curto, manda refazer os passos de segurança', () => {
    const s = new Sessao(fase);
    executarRoteiro(s, ['desligar', 'bloquear', 'testar', 'fio DJ1.saida QUADRO.N', 'desbloquear', 'energizar', 'esperar 1']);
    expect(s.energizado).toBe(false);
    expect(texto(s)).toBe('bloqueado');
  });
});
