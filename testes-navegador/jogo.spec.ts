import { expect, test } from '@playwright/test';
import { Jogador, comProgresso, lerGabarito } from './ajuda.ts';

const PREPARAR = ['desligar', 'bloquear', 'testar'];
const LUZ_DA_SALA = lerGabarito('casa/1').solucoes[0]!.passos;

test('multímetro mede tensão, corrente e continuidade', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  await j.abrir();
  await j.escolherFase('casa-1');
  await j.comecar();
  const visor = page.locator('#visor');
  const medir = async (modo: string, ...bornes: string[]) => {
    const botao = page.locator(`[data-modo="${modo}"]`);
    if ((await botao.getAttribute('aria-pressed')) !== 'true') await botao.click();
    for (const b of bornes) await j.tocarEm(await j.onde(b));
  };

  await medir('tensao', 'DJ1.saida', 'QUADRO.N');
  await expect(visor).toHaveText('127,0 V');
  await page.screenshot({ path: info.outputPath('tensao.png') });
  await medir('continuidade', 'DJ1.saida', 'QUADRO.N');
  await expect(visor).toHaveText('TENSÃO!');

  // Um ponto solto lê quase zero, e a tela não mostra número quebrado.
  await page.locator('[data-modo="continuidade"]').click();
  await j.jogar([...PREPARAR, 'colocar interruptor 10 4 INT1', 'colocar lampada 17 6 L1']);
  await medir('continuidade', 'L1.a', 'L1.b');
  await expect(visor).toHaveText('268,8 Ω');
  await medir('continuidade', 'INT1.a');
  await expect(visor).toHaveText('ABERTO');
  await page.locator('[data-modo="continuidade"]').click();
  await expect(visor).toHaveText('OFF');

  await j.jogar(LUZ_DA_SALA.filter((p) => p.startsWith('fio')));
  await j.jogar(['desbloquear', 'energizar']);
  await medir('corrente');
  const fio = await page.evaluate(() => window.apagao.sessao()!.circuito.fios.at(-1)!.id);
  await j.tocarEm((await page.evaluate((f) => window.apagao.onde(f), fio))!);
  await expect(visor).toHaveText('0,00 A');
  // Com o multímetro na mão ainda dá para acionar o interruptor.
  await j.fazer('operar INT1');
  await expect(visor).toHaveText('0,47 A');
  await page.screenshot({ path: info.outputPath('corrente.png') });
  expect(j.erros).toEqual([]);
});

test('mudar o tamanho da tela no meio da fase mantém a montagem', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  await j.abrir();
  await j.escolherFase('casa-1');
  await j.comecar();
  await j.jogar(LUZ_DA_SALA.slice(0, 6));
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize(hasTouch ? { width: height, height: width } : { width: 700, height: 900 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: info.outputPath('em-pe.png') });
  // A bancada continua inteira e jogável em pé.
  await j.fazer(LUZ_DA_SALA[6]!);
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(500);
  await j.jogar(LUZ_DA_SALA.slice(7));
  await expect(page.locator('dialog .resultado .ganhou')).toHaveCount(3, { timeout: 15_000 });
  expect(j.erros).toEqual([]);
});

test('chamado rápido: aparece antes de outra fase e sai da fila quando acerta', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  await comProgresso(page, 1, [{ conceito: 'circuito-fechado', origem: 'casa-1' }]);
  await j.abrir();
  await page.locator('[data-fase="casa-2"]').click();
  await expect(page.locator('dialog h2')).toHaveText('Chamado rápido');
  await page.screenshot({ path: info.outputPath('convite.png') });
  await page.locator('dialog .principal').click();
  await j.comecar();
  await page.screenshot({ path: info.outputPath('chamado.png') });
  await j.jogar(lerGabarito('chamados/circuito-fechado').solucoes[0]!.passos);
  await expect(page.locator('dialog h2')).toHaveText('Acertou de primeira', { timeout: 15_000 });
  await page.locator('dialog .principal').click();
  await expect(page.locator('#titulo')).toContainText('Casa 2');
  const salvo = await page.evaluate(() => JSON.parse(localStorage.getItem('apagao:progresso')!) as { pendencias: unknown[] });
  expect(salvo.pendencias).toEqual([]);
  expect(j.erros).toEqual([]);
});

test('errar numa fase cria um chamado, que pode ficar para depois', async ({ page, hasTouch }) => {
  const j = new Jogador(page, hasTouch);
  await comProgresso(page, 1);
  await j.abrir();
  await j.escolherFase('casa-1');
  await j.comecar();
  await j.fazer('colocar interruptor 10 4 INT1');
  await j.fazer('fio DJ1.saida INT1.a');
  await page.locator('dialog.explicacao .principal').click();
  await expect(page.locator('#estrelas')).toContainText('perdida');
  await page.locator('#voltar').click();
  await page.locator('[data-fase="casa-2"]').click();
  await expect(page.locator('dialog h2')).toHaveText('Chamado rápido');
  await page.locator('dialog button', { hasText: 'Deixar para depois' }).click();
  await expect(page.locator('#titulo')).toContainText('Casa 2');
});

test('caderno e lista de simplificações', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  await comProgresso(page, 2);
  await j.abrir();
  await page.locator('#topo-do-mapa .abre-caderno').click();
  const paginas = page.locator('.indice button');
  await expect(paginas).toHaveCount(8);
  for (let i = 0; i < 8; i++) {
    await paginas.nth(i).click();
    await page.screenshot({ path: info.outputPath(`caderno-${i + 1}.png`) });
  }
  await expect(page.locator('.folha')).toContainText('Na realidade');
  await page.locator('.caderno header button').click();
  await j.escolherFase('casa-3');
  await j.comecar();
  await page.locator('#simplificado').click();
  await expect(page.locator('.simplificacoes')).toBeVisible();
  await page.screenshot({ path: info.outputPath('simplificacoes.png') });
});

test('progresso danificado ou bloqueado não impede de jogar', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  await page.addInitScript(() => localStorage.setItem('apagao:progresso', '{quebrado'));
  await j.abrir();
  await expect(page.locator('#avisos')).toContainText('danificado');
  await page.screenshot({ path: info.outputPath('aviso.png') });
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new Error('bloqueado'); } }));
  await j.abrir();
  await expect(page.locator('#avisos')).toContainText('não deixa guardar');
  await j.escolherFase('casa-1');
  await j.comecar();
  expect(j.erros).toEqual([]);
});

test('fio repetido, recomeçar e tirar peça', async ({ page, hasTouch }) => {
  const j = new Jogador(page, hasTouch);
  await j.abrir();
  await j.escolherFase('casa-1');
  await j.comecar();
  await j.jogar([...PREPARAR, 'colocar lampada 17 6 L1', 'fio L1.b QUADRO.N']);
  await j.tocarEm(await j.onde('L1.b'));
  await j.tocarEm(await j.onde('QUADRO.N'));
  await expect(page.locator('#recado')).toHaveText('Já existe um fio entre esses dois bornes.');
  await j.fazer('tirar L1');
  const contar = () => page.evaluate(() => [window.apagao.sessao()!.pecas.length, window.apagao.sessao()!.circuito.fios.length]);
  expect(await contar()).toEqual([2, 1]);
  await j.fazer('colocar lampada 12 6 L1');
  await page.locator('#recomecar').click();
  await page.locator('dialog .principal').click().catch(() => {});
  expect(await contar()).toEqual([2, 1]);
  await expect(page.locator('#desligar')).toHaveText('Desligar');
});

test('em celular pequeno, o pedido inteiro continua ao alcance', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'só no celular');
  const j = new Jogador(page, hasTouch);
  await comProgresso(page, 3);
  await page.setViewportSize({ width: 667, height: 375 });
  await j.abrir();
  await j.escolherFase('casa-4');
  await j.comecar();
  await page.locator('#ler-tudo').tap();
  await expect(page.locator('dialog .corpo')).toContainText('continuar acesas');
  await page.locator('dialog .principal').tap();
  await page.setViewportSize({ width: 915, height: 600 });
  await expect(page.locator('#ler-tudo')).toBeHidden();
});

const TELAS = {
  computador: [{ width: 1280, height: 800 }, { width: 1366, height: 640 }],
  celular: [{ width: 393, height: 739 }, { width: 360, height: 640 }, { width: 750, height: 342 }, { width: 667, height: 320 }],
};

test('guia e avisos nunca ficam sobre a bancada', async ({ page, hasTouch }, info) => {
  const j = new Jogador(page, hasTouch);
  const caixa = async (seletor: string) => (await page.locator(seletor).boundingBox())!;
  for (const [n, tela] of TELAS[hasTouch ? 'celular' : 'computador'].entries()) {
    await page.setViewportSize(tela);
    await j.abrir('/?fase=casa-1');
    await j.comecar();
    const nome = `${tela.width}x${tela.height}`;
    const conferir = async (momento: string) => {
      const palco = await caixa('#palco');
      const guia = await caixa('#guia');
      const separados = guia.y + guia.height <= palco.y + 1 || guia.y >= palco.y + palco.height - 1;
      expect(separados, `${nome}, ${momento}: guia sobre a bancada`).toBe(true);
      const cortado = await page.locator('#guia').evaluate((g) => [...g.children].some((p) => p.scrollHeight > g.clientHeight) || g.getBoundingClientRect().bottom > innerHeight);
      expect(cortado, `${nome}, ${momento}: guia cortado`).toBe(false);
      return palco.height;
    };
    const altura = await conferir('começo');
    await j.fazer('desligar');
    await expect(page.locator('#recado')).toHaveClass(/visivel/);
    await page.waitForTimeout(250);
    const [recado, barra] = [await caixa('#recado'), await caixa('#barra')];
    expect(recado.y + recado.height, `${nome}: aviso fora da barra`).toBeLessThanOrEqual(barra.y + barra.height + 1);
    await j.jogar(['bloquear', 'testar', 'colocar interruptor 10 12 INT1', 'colocar lampada 17 6 L1']);
    // A bancada não pode mudar de tamanho a cada passo do guia.
    expect(await conferir('montagem')).toBe(altura);

    // O cartão da peça escolhida não esconde a própria peça, nem embaixo da bancada.
    await j.tocarEm(await j.onde('INT1'));
    const [cartao, peca] = [await caixa('#cartao'), await j.onde('INT1')];
    const dentro = peca.x > cartao.x && peca.x < cartao.x + cartao.width && peca.y > cartao.y && peca.y < cartao.y + cartao.height;
    expect(dentro, `${nome}: cartão sobre a peça`).toBe(false);
    await page.screenshot({ path: info.outputPath(`${n}-${nome}.png`) });
  }
  expect(j.erros).toEqual([]);
});

test('peças colocadas com um toque ficam separadas e o fio de retorno tem nome', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'no computador as peças são arrastadas');
  const j = new Jogador(page, hasTouch);
  await page.setViewportSize({ width: 393, height: 705 });
  await j.abrir('/?fase=casa-1');
  await j.comecar();
  await j.jogar(['desligar', 'bloquear', 'testar']);
  await page.locator('[data-item="0"]').tap();
  await page.locator('[data-item="1"]').tap();
  const [chave, lampada] = await page.evaluate(() => window.apagao.sessao()!.pecas.slice(-2).map((p) => p.id));
  const [saida, entrada] = [await j.onde(`${chave}.b`), await j.onde(`${lampada}.a`)];
  expect(Math.hypot(saida.x - entrada.x, saida.y - entrada.y)).toBeGreaterThan(44);
  await j.tocarEm(saida);
  await j.tocarEm(entrada);
  const fio = await page.evaluate(() => window.apagao.sessao()!.circuito.fios.at(-1)!.id);
  await j.tocarEm(await j.onde(fio));
  await expect(page.locator('#cartao')).toContainText('Fio de retorno');
  expect(j.erros).toEqual([]);
});
