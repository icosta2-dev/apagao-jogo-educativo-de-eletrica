import { expect, test } from '@playwright/test';
import { Jogador, comProgresso, lerGabarito } from './ajuda.ts';

/** Um erro de cada tipo, com o título que a pessoa vê. */
const ERROS: { fase: number; codigo: string; titulo: RegExp }[] = [
  { fase: 1, codigo: 'choque', titulo: /choque/i },
  { fase: 1, codigo: 'curto', titulo: /curto/i },
  { fase: 1, codigo: 'circuito-aberto', titulo: /./ },
  { fase: 1, codigo: 'lampada-fraca', titulo: /./ },
  { fase: 2, codigo: 'sobrecarga', titulo: /./ },
  { fase: 3, codigo: 'lampada-queimou', titulo: /./ },
  { fase: 3, codigo: 'fusivel-curto', titulo: /./ },
];

for (const { fase, codigo, titulo } of ERROS) {
  test(`Casa ${fase}: ${codigo} mostra a consequência e a explicação`, async ({ page, hasTouch }, info) => {
    const gabarito = lerGabarito(`casa/${fase}`);
    const erro = gabarito.erros.find((e) => e.espera === codigo);
    test.skip(!erro, 'não previsto no gabarito');
    const j = new Jogador(page, hasTouch);
    await comProgresso(page, fase - 1);
    await j.abrir();
    await j.escolherFase(gabarito.fase, erro!.variacao ?? 0, gabarito.solucoes.length);
    await j.comecar();
    const dialogo = page.locator('dialog.explicacao');
    for (const p of erro!.passos) {
      if (p.startsWith('esperar')) await page.waitForTimeout(250);
      await j.fazer(p);
    }
    await page.screenshot({ path: info.outputPath('antes.png') });
    await expect(dialogo).toBeVisible({ timeout: 12_000 });
    await expect(dialogo.locator('h2')).toHaveText(titulo);
    await page.screenshot({ path: info.outputPath('explicacao.png') });
    const codigos = await page.evaluate(() => window.apagao.sessao()!.ocorrencias.map((o) => o.codigo));
    expect(codigos).toContain(codigo);
    await dialogo.locator('.principal').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('depois.png') });
    expect(j.erros).toEqual([]);
  });
}
