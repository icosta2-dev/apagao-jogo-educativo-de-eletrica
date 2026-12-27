import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import type { Sessao } from '../src/regras/sessao.ts';

type Ponto = { x: number; y: number };

declare global {
  interface Window {
    apagao: {
      onde(id: string): Ponto | null;
      ondeNoMapa(id: string): Ponto | null;
      quadrado(x: number, y: number): Ponto;
      sessao(): Sessao | null;
    };
  }
}

export interface Gabarito {
  fase: string;
  solucoes: { variacao: number; passos: string[] }[];
  erros: { variacao?: number; passos: string[]; espera: string }[];
}

export const lerGabarito = (arquivo: string): Gabarito =>
  JSON.parse(readFileSync(new URL(`../gabaritos/${arquivo}.json`, import.meta.url), 'utf8')) as Gabarito;

/** Abre o jogo com as primeiras fases já resolvidas. Só vale na primeira visita. */
export const comProgresso = (page: Page, resolvidas: number, pendencias: { conceito: string; origem: string }[] = []) =>
  page.addInitScript(
    ([n, p]) => {
      if (localStorage.getItem('apagao:progresso')) return;
      const fases = Object.fromEntries(Array.from({ length: n }, (_, i) => [`casa-${i + 1}`, [true, true, true]]));
      localStorage.setItem('apagao:progresso', JSON.stringify({ versao: 1, fases, pendencias: p }));
    },
    [resolvidas, pendencias] as const,
  );

/** Joga pela tela, com mouse ou com o dedo, como uma pessoa faria. */
export class Jogador {
  /** Nome usado no gabarito → nome que o jogo deu à peça. */
  private nomes = new Map<string, string>();
  readonly erros: string[] = [];
  readonly page: Page;
  readonly toque: boolean;

  constructor(page: Page, toque: boolean) {
    this.page = page;
    this.toque = toque;
    page.on('pageerror', (e) => this.erros.push(e.message));
  }

  async abrir(caminho = '/') {
    await this.page.goto(caminho);
    await this.page.waitForFunction(() => Boolean(window.apagao));
  }

  async escolherFase(id: string, variacao = 0, total = 1) {
    await this.page.evaluate((r) => {
      const original = Math.random;
      Math.random = () => r;
      setTimeout(() => (Math.random = original), 1500);
    }, (variacao + 0.5) / total);
    await this.page.locator(`[data-fase="${id}"]`).click();
  }

  async comecar() {
    await this.page.locator('dialog .principal').click();
    await expect(this.page.locator('dialog')).toHaveCount(0);
    await this.page.waitForTimeout(150);
  }

  private real(id: string): string {
    const [peca, borne] = id.split('.') as [string, string?];
    const nome = this.nomes.get(peca) ?? peca;
    return borne ? `${nome}.${borne}` : nome;
  }

  async onde(id: string): Promise<Ponto> {
    const p = await this.page.evaluate((x) => window.apagao.onde(x), this.real(id));
    if (!p) throw new Error(`"${id}" não está na bancada`);
    return p;
  }

  async tocarEm(p: Ponto) {
    if (this.toque) await this.page.touchscreen.tap(p.x, p.y);
    else await this.page.mouse.click(p.x, p.y);
    await this.page.waitForTimeout(60);
  }

  async arrastar(de: Ponto, ate: Ponto) {
    const meio = (k: number) => ({ x: de.x + (ate.x - de.x) * k, y: de.y + (ate.y - de.y) * k });
    const passos = [0.08, 0.3, 0.6, 0.85, 1].map(meio);
    if (this.toque) {
      const cdp = await this.page.context().newCDPSession(this.page);
      const enviar = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Ponto[]) =>
        cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      await enviar('touchStart', [de]);
      for (const p of passos) {
        await enviar('touchMove', [p]);
        await this.page.waitForTimeout(20);
      }
      await enviar('touchEnd', []);
      await cdp.detach();
    } else {
      await this.page.mouse.move(de.x, de.y);
      await this.page.mouse.down();
      for (const p of passos) await this.page.mouse.move(p.x, p.y, { steps: 2 });
      await this.page.mouse.up();
    }
    await this.page.waitForTimeout(80);
  }

  /** Executa um passo escrito como nos gabaritos. */
  async fazer(passo: string) {
    const { page } = this;
    const [acao, a = '', b = '', c = '', d = ''] = passo.split(/\s+/);
    switch (acao) {
      case 'desligar':
      case 'energizar':
        return page.locator(`#${acao}`).click();
      case 'bloquear':
      case 'desbloquear':
        return page.locator('#bloquear').click();
      case 'testar': {
        await page.locator('#testar').click();
        const { fase, referencias } = await page.evaluate(() => window.apagao.sessao()!.pontosDeTeste);
        for (const borne of [fase, ...referencias]) await this.tocarEm(await this.onde(borne));
        // O teste pode mostrar que ainda há tensão: aí o gabarito continua com o multímetro na mão.
        const vivo = await page.evaluate(() => window.apagao.sessao()!.energizado);
        if (vivo) return;
        await expect(page.locator('#testar')).toHaveText('Testado');
        await expect(page.locator('#visor')).toHaveText('OFF');
        return;
      }
      case 'colocar': {
        const [tipo, valor] = a.split(':');
        const indice = await page.evaluate(
          ([t, v]) =>
            window.apagao.sessao()!.fase.gaveta.findIndex(
              (i, n) =>
                i.tipo === t && window.apagao.sessao()!.restam(n) > 0 && (v === undefined || [i.ohms, i.tensao, i.corrente].includes(Number(v))),
            ),
          [tipo, valor] as const,
        );
        const item = page.locator(`[data-item="${indice}"]`);
        await item.scrollIntoViewIfNeeded();
        const caixa = (await item.boundingBox())!;
        const destino = await page.evaluate(([x, y]) => window.apagao.quadrado(x!, y!), [Number(b), Number(c)]);
        const antes = await page.evaluate(() => window.apagao.sessao()!.pecas.length);
        await this.arrastar({ x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 }, destino);
        const pecas = await page.evaluate(() => window.apagao.sessao()!.pecas.map((p) => p.id));
        expect(pecas.length, passo).toBe(antes + 1);
        this.nomes.set(d, pecas.at(-1)!);
        return;
      }
      case 'fio': {
        const antes = await page.evaluate(() => window.apagao.sessao()!.circuito.fios.length);
        const [de, ate] = [await this.onde(a), await this.onde(b)];
        // No computador arrasta o fio. No celular usa os dois toques.
        if (this.toque) {
          await this.tocarEm(de);
          await this.tocarEm(ate);
        } else await this.arrastar(de, ate);
        const ligou = await page.evaluate(
          ([x, y]) => Boolean(window.apagao.sessao()!.fioEntre(x!, y!)),
          [this.real(a), this.real(b)],
        );
        const choque = await page.evaluate(() => window.apagao.sessao()!.ocorrencias.some((o) => /choque|religaram/.test(o.codigo)));
        expect(ligou || choque, `${passo} (havia ${antes} fios)`).toBe(true);
        return;
      }
      case 'tirar-fio':
      case 'trocar':
      case 'tirar': {
        const alvo =
          acao === 'tirar-fio'
            ? await page.evaluate(([x, y]) => window.apagao.sessao()!.fioEntre(x!, y!)!.id, [this.real(a), this.real(b)])
            : this.real(a);
        await this.tocarEm((await page.evaluate((x) => window.apagao.onde(x), alvo))!);
        await page.locator('#cartao button', { hasText: acao === 'trocar' ? /^Trocar por/ : /^Tirar$/ }).click();
        return;
      }
      case 'operar':
        return this.tocarEm(await this.onde(a));
      case 'esperar':
        return;
      default:
        throw new Error(`Passo desconhecido: ${passo}`);
    }
  }

  async jogar(passos: string[]) {
    for (const p of passos) await this.fazer(p);
  }
}
