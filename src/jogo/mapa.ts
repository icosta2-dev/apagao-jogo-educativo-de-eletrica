import * as Phaser from 'phaser';
import { BAIRROS } from '../regras/catalogo.ts';
import { ALTURA_DA_CASA, LUGARES, MAPA, desenharCasa, desenharCidade, loteDaCasa, noMapa } from './cidade.ts';
import { HALO } from './desenhos.ts';
import { garantirTextura } from './texturas.ts';

export interface PredioDoMapa {
  id: string;
  numero: number;
  situacao: 'resolvida' | 'aberta' | 'fechada';
}

interface Vista {
  casa: Phaser.GameObjects.Image;
  halo: Phaser.GameObjects.Image;
  marca: Phaser.GameObjects.Container;
  centro: { x: number; y: number };
}

export class Mapa extends Phaser.Scene {
  aoEscolher: (id: string) => void = () => {};
  /** Altura coberta pelos painéis de baixo e de cima, em pixels de CSS. */
  bordas = { cima: 0, baixo: 0 };
  private predios: PredioDoMapa[] = [];
  private vistas = new Map<string, Vista>();
  private escolhido: string | null = null;
  private pronto: () => void = () => {};
  readonly carregado = new Promise<void>((ok) => (this.pronto = ok));

  constructor() {
    super('mapa');
  }

  async create() {
    const cidade = desenharCidade();
    const casas = Array.from({ length: 6 }, (_, i) => [desenharCasa(i, false), desenharCasa(i, true)]).flat();
    await Promise.all([
      // Texto em canvas não espera a fonte: sem isto o primeiro desenho sai com outra letra.
      ...['32px "Saira Stencil One"', '500 20px Barlow', '700 25px "Barlow Semi Condensed"'].map((f) => document.fonts.load(f).catch(() => [])),
      garantirTextura(this.textures, cidade, 2),
      garantirTextura(this.textures, HALO, 1),
      ...casas.map((d) => garantirTextura(this.textures, d, 2)),
    ]);
    const fundo = this.add.image(0, 0, cidade.chave).setOrigin(0);
    fundo.setScale(MAPA.largura / fundo.width);

    for (const b of BAIRROS) {
      const { gx, gy } = LUGARES[b.id]!;
      const { x, y } = noMapa(gx, gy);
      const aberto = b.id === 'casa';
      const letra = { fontFamily: '"Saira Stencil One", sans-serif', fontSize: aberto ? '40px' : '28px', color: aberto ? '#fff3d0' : '#7fa3a4' };
      this.add.text(x, y, b.nome.toUpperCase(), letra).setOrigin(0.5, 0).setResolution(2).setDepth(60).setShadow(0, 3, '#061416', 6);
      if (!aberto) {
        this.add
          .text(x, y + 32, 'em breve', { fontFamily: 'Barlow, sans-serif', fontStyle: '500', fontSize: '20px', color: '#7fa3a4' })
          .setOrigin(0.5, 0).setResolution(2).setDepth(60);
      }
    }
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (p.getDistance() > 12) return;
      const m = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      const perto = [...this.vistas]
        .map(([id, v]) => ({ id, d: Math.hypot(m.x - v.centro.x, (m.y - v.centro.y + 34) * 1.2) }))
        .sort((a, b) => a.d - b.d)[0];
      if (perto && perto.d < 74) this.aoEscolher(perto.id);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const cam = this.cameras.main;
      cam.setScroll(cam.scrollX - (p.x - p.prevPosition.x) / cam.zoom, cam.scrollY - (p.y - p.prevPosition.y) / cam.zoom);
      this.limitar();
    });
    this.scale.on('resize', this.enquadrar, this);
    this.enquadrar();
    this.pronto();
  }

  /** A cidade cobre a tela toda, com as casas no centro da parte livre. */
  enquadrar() {
    const cam = this.cameras?.main;
    if (!cam) return;
    const { width, height } = this.scale;
    cam.setSize(width, height);
    const nitidez = width / Math.max(1, this.game.canvas.clientWidth);
    const cobrir = Math.max(width / MAPA.largura, height / MAPA.altura);
    // Em tela pequena o mapa chega mais perto, sem esconder nenhuma casa atrás dos painéis.
    const livre = height - (this.bordas.cima + this.bordas.baixo) * nitidez;
    const telaPequena = Math.min(width, height) / nitidez < 560;
    cam.setZoom(telaPequena ? Math.max(cobrir, Math.min(cobrir * 1.35, livre / 350, (width * 0.95) / 760)) : cobrir);
    const desvio = ((this.bordas.baixo - this.bordas.cima) * nitidez) / 2 / cam.zoom;
    cam.centerOn(width / cam.zoom > 1100 ? 606 : 416, 452 + desvio);
    this.limitar();
  }

  private limitar() {
    const cam = this.cameras.main;
    const meiaL = cam.width / cam.zoom / 2;
    const meiaA = cam.height / cam.zoom / 2;
    const folga = (this.bordas.baixo * (cam.width / Math.max(1, this.game.canvas.clientWidth))) / cam.zoom;
    cam.centerOn(
      Phaser.Math.Clamp(cam.scrollX + cam.width / 2, meiaL, Math.max(meiaL, MAPA.largura - meiaL)),
      Phaser.Math.Clamp(cam.scrollY + cam.height / 2, meiaA, Math.max(meiaA, MAPA.altura - meiaA + folga)),
    );
  }

  atualizar(predios: PredioDoMapa[], escolhido: string | null) {
    this.predios = predios;
    this.escolhido = escolhido;
    for (const [id, v] of this.vistas) {
      if (predios.some((p) => p.id === id)) continue;
      [v.casa, v.halo, v.marca].forEach((o) => o.destroy());
      this.vistas.delete(id);
    }
    predios.forEach((p, i) => this.desenhar(p, i));
  }

  private desenhar(p: PredioDoMapa, i: number) {
    const [gx, gy] = loteDaCasa(i);
    const centro = noMapa(gx, gy);
    const aceso = p.situacao === 'resolvida';
    const d = desenharCasa(i, aceso);
    let v = this.vistas.get(p.id);
    if (!v) {
      const casa = this.add.image(centro.x, centro.y, d.chave).setOrigin(0.5, ALTURA_DA_CASA.base / ALTURA_DA_CASA.total).setDepth(10 + gx + gy);
      const halo = this.add.image(centro.x, centro.y - 10, HALO.chave).setBlendMode(Phaser.BlendModes.ADD).setDepth(9 + gx + gy).setAlpha(0);
      v = { casa, halo, centro, marca: this.add.container(centro.x, centro.y - 96).setDepth(70) };
      this.vistas.set(p.id, v);
    }
    v.casa.setTexture(d.chave);
    v.casa.setScale(d.largura / v.casa.width);
    v.halo.setAlpha(aceso ? 0.6 : 0).setScale((300 / HALO.largura) * (HALO.largura / v.halo.width), (170 / HALO.largura) * (HALO.largura / v.halo.width));
    this.marcar(v, p);
  }

  private marcar(v: Vista, p: PredioDoMapa) {
    v.marca.removeAll(true);
    const fechada = p.situacao === 'fechada';
    const escolhida = p.id === this.escolhido;
    const g = this.add.graphics();
    const cor = { resolvida: 0xffd98a, aberta: 0xe5482d, fechada: 0x24474c }[p.situacao];
    g.fillStyle(0x061416, 0.45).fillEllipse(0, 34, 26, 9);
    if (escolhida) g.lineStyle(4, 0xffffff, 1).strokeCircle(0, 0, 25);
    g.fillStyle(cor, 1).fillTriangle(-9, 14, 9, 14, 0, 30).fillCircle(0, 0, 20);
    const t = this.add
      .text(0, 0, String(p.numero), {
        fontFamily: '"Barlow Semi Condensed", sans-serif',
        fontStyle: '700',
        fontSize: '25px',
        color: p.situacao === 'resolvida' ? '#33230a' : fechada ? '#7fa3a4' : '#ffffff',
      })
      .setOrigin(0.5, 0.53)
      .setResolution(2);
    v.marca.add([g, t]);
  }

  /** Clarão de quando um prédio volta a ter energia. */
  async acender(id: string) {
    const v = this.vistas.get(id);
    const i = this.predios.findIndex((p) => p.id === id);
    if (!v || i < 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const apagada = desenharCasa(i, false).chave;
    const acesa = desenharCasa(i, true).chave;
    const halo = v.halo.alpha;
    // Pisca como lâmpada que está voltando, e então firma.
    for (const [ligada, espera] of [[false, 420], [true, 90], [false, 110], [true, 60], [false, 200], [true, 0]] as const) {
      v.casa.setTexture(ligada ? acesa : apagada);
      v.halo.setAlpha(ligada ? halo : 0);
      await new Promise((ok) => setTimeout(ok, espera));
    }
    const escala = { x: v.halo.scaleX, y: v.halo.scaleY };
    this.tweens.add({ targets: v.halo, scaleX: escala.x * 1.9, scaleY: escala.y * 1.9, alpha: 1, duration: 320, yoyo: true, ease: 'Sine.easeOut' });
  }

  /** Posição de um prédio na tela, para os testes. */
  ondeEsta(id: string): { x: number; y: number } | null {
    const v = this.vistas.get(id);
    if (!v) return null;
    const cam = this.cameras.main;
    const r = this.game.canvas.getBoundingClientRect();
    const k = r.width / this.game.canvas.width;
    return {
      x: r.left + ((v.centro.x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2) * k,
      y: r.top + ((v.centro.y - 30 - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2) * k,
    };
  }
}
