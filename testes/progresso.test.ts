import { describe, expect, it } from 'vitest';
import {
  carregar, concluirRevisao, liberada, proximaRevisao, registrarErro, registrarResultado, salvar, vazio, type Armazem,
} from '../src/progresso/progresso.ts';

const memoria = (inicial: Record<string, string> = {}): Armazem & { dados: Record<string, string> } => {
  const dados = { ...inicial };
  return { dados, getItem: (c) => dados[c] ?? null, setItem: (c, v) => void (dados[c] = v) };
};

describe('salvar e carregar', () => {
  it('volta igual', () => {
    const m = memoria();
    const p = registrarErro(registrarResultado(vazio(), 'casa-1', [true, false, true]), 'serie', 'casa-3');
    expect(salvar(m, p)).toBe(true);
    expect(carregar(m)).toEqual({ progresso: p, aviso: null });
  });

  it('dado estragado não impede o jogo de abrir', () => {
    for (const ruim of ['{', 'null', '[]', '{"versao":9}', '{"versao":1}']) {
      expect(carregar(memoria({ 'apagao:progresso': ruim }))).toEqual({ progresso: vazio(), aviso: 'corrompido' });
    }
  });

  it('aproveita o que estiver bom', () => {
    const texto = '{"versao":1,"fases":{"casa-1":[true,true,false],"casa-2":"oi"},"pendencias":[{"conceito":"serie"},7]}';
    expect(carregar(memoria({ 'apagao:progresso': texto })).progresso).toEqual({
      versao: 1,
      fases: { 'casa-1': [true, true, false] },
      pendencias: [],
    });
  });

  it('navegador que bloqueia o armazenamento', () => {
    const bloqueado: Armazem = {
      getItem: () => { throw new Error('SecurityError'); },
      setItem: () => { throw new Error('SecurityError'); },
    };
    for (const a of [bloqueado, null]) {
      expect(carregar(a)).toEqual({ progresso: vazio(), aviso: 'sem-armazenamento' });
      expect(salvar(a, vazio())).toBe(false);
    }
  });
});

describe('estrelas e fases', () => {
  it('guarda o melhor resultado', () => {
    let p = registrarResultado(vazio(), 'casa-1', [true, true, false]);
    p = registrarResultado(p, 'casa-1', [true, false, false]);
    expect(p.fases['casa-1']).toEqual([true, true, false]);
    p = registrarResultado(p, 'casa-1', [true, true, true]);
    expect(p.fases['casa-1']).toEqual([true, true, true]);
  });

  it('a próxima fase abre com uma estrela', () => {
    const ordem = ['casa-1', 'casa-2', 'casa-3'];
    const p = registrarResultado(vazio(), 'casa-1', [true, false, false]);
    expect(ordem.map((f) => liberada(vazio(), ordem, f))).toEqual([true, false, false]);
    expect(ordem.map((f) => liberada(p, ordem, f))).toEqual([true, true, false]);
  });
});

describe('conceitos que voltam', () => {
  const conceitos = ['serie', 'paralelo'];

  it('voltam antes de outra fase, não da mesma', () => {
    const p = registrarErro(vazio(), 'serie', 'casa-3');
    expect(proximaRevisao(p, 'casa-3', conceitos)).toBe(null);
    expect(proximaRevisao(p, 'casa-4', conceitos)).toBe('serie');
  });

  it('conceito sem chamado não trava a fila', () => {
    const p = registrarErro(registrarErro(vazio(), 'defeito', 'casa-1'), 'paralelo', 'casa-1');
    expect(proximaRevisao(p, 'casa-2', conceitos)).toBe('paralelo');
  });

  it('acertar de primeira tira da fila; errar faz voltar mais tarde', () => {
    const p = registrarErro(vazio(), 'serie', 'casa-3');
    expect(concluirRevisao(p, 'serie', true, 'casa-4').pendencias).toEqual([]);
    const depois = concluirRevisao(p, 'serie', false, 'casa-4');
    expect(proximaRevisao(depois, 'casa-4', conceitos)).toBe(null);
    expect(proximaRevisao(depois, 'casa-5', conceitos)).toBe('serie');
  });

  it('o mesmo conceito não entra duas vezes', () => {
    const p = registrarErro(registrarErro(vazio(), 'serie', 'casa-3'), 'serie', 'casa-4');
    expect(p.pendencias).toEqual([{ conceito: 'serie', origem: 'casa-3' }]);
  });
});
