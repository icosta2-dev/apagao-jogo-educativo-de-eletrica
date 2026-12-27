import * as Phaser from 'phaser';
import { Bancada } from './bancada.ts';
import { Mapa } from './mapa.ts';

export interface Jogo {
  bancada: Bancada;
  mapa: Mapa;
  mostrar(cena: 'mapa' | 'bancada'): void;
}

const nitidez = () => Math.min(2, window.devicePixelRatio || 1);

/** Liga o Phaser dentro do elemento e mantém a tela nítida em qualquer tamanho. */
export async function iniciarJogo(palco: HTMLElement): Promise<Jogo> {
  const bancada = new Bancada();
  const mapa = new Mapa();
  const tamanho = () => ({
    width: Math.max(1, Math.round(palco.clientWidth * nitidez())),
    height: Math.max(1, Math.round(palco.clientHeight * nitidez())),
  });
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: palco,
    backgroundColor: '#0b1d21',
    banner: false,
    audio: { noAudio: true },
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / nitidez(), ...tamanho() },
    input: { touch: { capture: true } },
    scene: [mapa, bancada],
  });
  await new Promise<void>((pronto) => game.events.once(Phaser.Core.Events.READY, () => pronto()));
  game.scene.start('bancada');
  await Promise.all([bancada.carregada, mapa.carregado]);

  new ResizeObserver(() => {
    const { width, height } = tamanho();
    if (width === game.scale.width && height === game.scale.height) return;
    game.scale.setZoom(1 / nitidez());
    game.scale.resize(width, height);
  }).observe(palco);

  // O Phaser também escuta a janela inteira. Se um toque começa num botão que some da tela
  // antes de o dedo levantar, ele nunca vê o fim e a bancada para de responder.
  document.addEventListener(
    'touchstart',
    (e) => {
      if (!palco.contains(e.target as Node)) e.stopPropagation();
    },
    { passive: true },
  );

  return {
    bancada,
    mapa,
    mostrar(cena) {
      const [aberta, outra] = cena === 'mapa' ? ['mapa', 'bancada'] : ['bancada', 'mapa'];
      game.scene.sleep(outra);
      game.scene.wake(aberta);
      game.scene.bringToTop(aberta);
      palco.querySelector('canvas')!.style.cursor = 'default';
    },
  };
}
