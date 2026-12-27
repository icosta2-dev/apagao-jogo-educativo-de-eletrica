import type * as Phaser from 'phaser';
import fonte600 from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-600-normal.woff2?inline';
import fonte700 from '@fontsource/barlow-semi-condensed/files/barlow-semi-condensed-latin-700-normal.woff2?inline';
import { paraUrl, type Desenho } from './desenhos.ts';

/** Nitidez das figuras: pixels de textura por pixel de mundo. */
export const RESOLUCAO = Math.min(3, Math.max(1.6, (globalThis.devicePixelRatio || 1) * 1.4));

// Uma imagem SVG não enxerga as fontes da página, então a letra vai dentro dela.
const LETRAS = `<style>@font-face{font-family:"Barlow Semi Condensed";font-weight:600;src:url(${fonte600})}@font-face{font-family:"Barlow Semi Condensed";font-weight:700;src:url(${fonte700})}</style>`;

const emAndamento = new Map<string, Promise<void>>();

/** Transforma o SVG em textura do Phaser, uma vez só por chave. */
export function garantirTextura(texturas: Phaser.Textures.TextureManager, d: Desenho, nitidez = RESOLUCAO): Promise<void> {
  if (texturas.exists(d.chave)) return Promise.resolve();
  const pendente = emAndamento.get(d.chave);
  if (pendente) return pendente;

  const w = Math.round(d.largura * nitidez);
  const h = Math.round(d.altura * nitidez);
  const svg = d.svg
    .replace(/width="[\d.]+" height="[\d.]+">/, `width="${w}" height="${h}">${d.svg.includes('<text') ? LETRAS : ''}`);
  const promessa = new Promise<void>((pronto, falhou) => {
    const img = new Image(w, h);
    img.onload = () => {
      const tela = document.createElement('canvas');
      tela.width = w;
      tela.height = h;
      tela.getContext('2d')!.drawImage(img, 0, 0, w, h);
      if (!texturas.exists(d.chave)) texturas.addCanvas(d.chave, tela);
      emAndamento.delete(d.chave);
      pronto();
    };
    img.onerror = () => falhou(new Error(`Desenho inválido: ${d.chave}`));
    img.src = paraUrl(svg);
  });
  emAndamento.set(d.chave, promessa);
  return promessa;
}
