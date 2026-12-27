import { expect, test } from '@playwright/test';
import { Jogador, comProgresso, lerGabarito } from './ajuda.ts';

for (let n = 1; n <= 5; n++) {
  test(`Casa ${n}: vencer com três estrelas acende a casa`, async ({ page, hasTouch }, info) => {
    const gabarito = lerGabarito(`casa/${n}`);
    const { variacao, passos } = gabarito.solucoes[0]!;
    const foto = (nome: string) => page.screenshot({ path: info.outputPath(`${nome}.png`) });
    const j = new Jogador(page, hasTouch);
    await comProgresso(page, n - 1);
    await j.abrir();
    await expect(page.locator('.modulo.resolvida')).toHaveCount(n - 1);
    await expect(page.locator('.modulo.fechada')).toHaveCount(5 - n);

    await j.escolherFase(gabarito.fase, variacao, gabarito.solucoes.length);
    await j.comecar();
    await foto('inicio');
    for (const p of passos) {
      if (p === 'desbloquear') await foto('montada');
      await j.fazer(p);
    }
    await page.waitForTimeout(700);
    await foto('ligada');
    await expect(page.locator('dialog .resultado')).toBeVisible({ timeout: 15_000 });
    await page.waitForTimeout(1000);
    await foto('resultado');
    await expect(page.locator('dialog .resultado .ganhou')).toHaveCount(3);

    await page.locator('dialog .principal').click();
    await page.waitForTimeout(1500);
    await foto('mapa');
    await expect(page.locator('.modulo.resolvida')).toHaveCount(n);
    await page.reload();
    await expect(page.locator('.modulo.resolvida')).toHaveCount(n);
    expect(j.erros).toEqual([]);
  });
}
