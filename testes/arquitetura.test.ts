import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const src = join(import.meta.dirname, '../src');

it.each(['simulador', 'regras', 'progresso'])('src/%s não depende de tela nem de navegador', (camada) => {
  for (const arquivo of readdirSync(join(src, camada))) {
    const codigo = readFileSync(join(src, camada, arquivo), 'utf8');
    expect(codigo, arquivo).not.toMatch(/phaser|\b(window|document|localStorage|navigator)\./i);
    expect(codigo, arquivo).not.toMatch(/from '\.\.\/(jogo|interface)/);
  }
});

it('o simulador não depende das regras do jogo', () => {
  for (const arquivo of readdirSync(join(src, 'simulador'))) {
    expect(readFileSync(join(src, 'simulador', arquivo), 'utf8')).not.toMatch(/from '\.\.\//);
  }
});
