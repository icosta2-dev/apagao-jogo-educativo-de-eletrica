import * as Phaser from 'phaser';
import { bornesDe } from '../simulador/circuito.ts';
import { modulo } from '../simulador/complexo.ts';
import type { TipoComponente } from '../simulador/circuito.ts';
import { ALTURA, LARGURA, ehProtecao, type Peca } from '../regras/fase.ts';
import { FORMAS, lugarFolgado, posicaoLivre } from '../regras/geometria.ts';
import type { Sessao } from '../regras/sessao.ts';
import { ALTURA_DA_ETIQUETA, BORNE, CADEADO, HALO, PONTAS, U, desenharBrilho, desenharEtiqueta, desenharMesa, desenharPeca } from './desenhos.ts';
import { aoLongo, curva, distanciaAoFio, tracarFios, vagasDoBorne, type Ponto, type Tracado } from './fios.ts';
import { garantirTextura } from './texturas.ts';

export type Alvo = { tipo: 'borne' | 'peca' | 'fio'; id: string } | null;

/** O que a bancada avisa a quem controla a partida. */
export interface Controle {
  /** Com o multímetro na mão, tocar em borne ou fio mede em vez de montar. */
  medindo(): 'bornes' | 'fios' | null;
  aoLigar(a: string, b: string): void;
  aoTocar(alvo: Alvo): void;
  aoSoltarPeca(id: string, x: number, y: number, tela: Ponto): void;
  passar(dt: number): void;
}

const CORES = {
  fase: { base: 0xd9432e, escura: 0x8b2315, clara: 0xff9c86 },
  neutro: { base: 0x58b2e6, escura: 0x2a6c96, clara: 0xc4e8ff },
  terra: { base: 0x3aa35f, escura: 0x1d5f35, clara: 0xf2df4a },
};
const PRETO = { base: 0x2b3336, escura: 0x0d1112, clara: 0x7f8c90 };
const LUZ = 0xffd98a;

const PROFUNDIDADE = { mesa: 0, peca: 10, borne: 14, fio: 20, corrente: 24, brilho: 30, etiqueta: 33, anel: 36, ponta: 40, faisca: 50 };

interface Vista {
  corpo: Phaser.GameObjects.Image;
  brilho?: Phaser.GameObjects.Image;
  halo?: Phaser.GameObjects.Image;
  cadeado?: Phaser.GameObjects.Image;
  etiqueta?: Phaser.GameObjects.Image;
  bornes: Phaser.GameObjects.Image[];
}

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Bancada extends Phaser.Scene {
  private sessao: Sessao | null = null;
  private controle: Controle | null = null;
  private vistas = new Map<string, Vista>();
  private tracados: Tracado[] = [];
  private fios!: Phaser.GameObjects.Graphics;
  private corrente!: Phaser.GameObjects.Graphics;
  private aneis!: Phaser.GameObjects.Graphics;
  private pontas!: { vermelha: Phaser.GameObjects.Image; preta: Phaser.GameObjects.Image; cabos: Phaser.GameObjects.Graphics };
  private faiscas: { x: number; y: number; vx: number; vy: number; vida: number; cor: number }[] = [];
  private tempo = 0;
  private aproximacao = 1;
  private gesto: {
    alvo: Alvo;
    inicio: Ponto;
    tela: Ponto;
    moveu: boolean;
    rolagem: Ponto;
    folga: Ponto;
  } | null = null;
  private pinca: { distancia: number; aproximacao: number } | null = null;
  private pronta: () => void = () => {};

  /** Borne esperando a outra ponta do fio. */
  borneEscolhido: string | null = null;
  selecionado: Alvo = null;
  /** Bornes com destaque: pontos do teste de ausência de tensão. */
  destaques: string[] = [];
  /** Onde estão as pontas do multímetro. */
  medida: { vermelha: string | null; preta: string | null } = { vermelha: null, preta: null };
  readonly carregada = new Promise<void>((ok) => (this.pronta = ok));

  constructor() {
    super('bancada');
  }

  async create() {
    this.fios = this.add.graphics().setDepth(PROFUNDIDADE.fio);
    this.corrente = this.add.graphics().setDepth(PROFUNDIDADE.corrente);
    this.aneis = this.add.graphics().setDepth(PROFUNDIDADE.anel);
    this.input.addPointer(2);
    this.input.on('pointerdown', this.apertou, this);
    this.input.on('pointermove', this.moveu, this);
    this.input.on('pointerup', this.soltou, this);
    this.input.on('pointerupoutside', this.soltou, this);
    this.input.on('wheel', (p: Phaser.Input.Pointer, _: unknown, __: number, dy: number) =>
      this.aproximar(this.aproximacao * (dy > 0 ? 0.88 : 1.14), p),
    );
    this.scale.on('resize', this.enquadrar, this);

    const mesa = desenharMesa();
    await Promise.all([
      garantirTextura(this.textures, mesa, 1.5),
      garantirTextura(this.textures, HALO, 1),
      ...[BORNE, CADEADO, PONTAS.vermelha, PONTAS.preta, desenharBrilho('lampada'), desenharBrilho('resistencia')].map((d) =>
        garantirTextura(this.textures, d),
      ),
    ]);
    this.figura(mesa.chave, (LARGURA / 2) * U, (ALTURA / 2) * U, mesa.largura, PROFUNDIDADE.mesa);
    const criarPonta = (d: typeof PONTAS.vermelha, giro: number) =>
      this.figura(d.chave, 0, 0, d.largura, PROFUNDIDADE.ponta).setOrigin(0.5, 0.985).setRotation(giro).setVisible(false);
    this.pontas = {
      vermelha: criarPonta(PONTAS.vermelha, 0.5),
      preta: criarPonta(PONTAS.preta, 0.22),
      cabos: this.add.graphics().setDepth(PROFUNDIDADE.ponta - 1),
    };
    this.enquadrar();
    this.pronta();
  }

  private figura(chave: string, x: number, y: number, largura: number, profundidade: number) {
    const img = this.add.image(x, y, chave).setDepth(profundidade);
    return img.setScale(largura / img.width);
  }

  // ---------- abrir e fechar ----------

  abrir(sessao: Sessao, controle: Controle) {
    this.fechar();
    this.sessao = sessao;
    this.controle = controle;
    this.aproximacao = 1;
    this.enquadrar();
    this.atualizar();
  }

  fechar() {
    this.sessao = null;
    this.controle = null;
    for (const id of [...this.vistas.keys()]) this.apagarVista(id);
    this.tracados = [];
    this.faiscas = [];
    this.borneEscolhido = null;
    this.selecionado = null;
    this.destaques = [];
    this.medida = { vermelha: null, preta: null };
    this.gesto = null;
  }

  private apagarVista(id: string) {
    const v = this.vistas.get(id)!;
    [v.corpo, v.brilho, v.halo, v.cadeado, v.etiqueta, ...v.bornes].forEach((o) => o?.destroy());
    this.vistas.delete(id);
  }

  /** Refaz o desenho a partir da partida. Chamado sempre que algo muda na montagem. */
  atualizar() {
    const { sessao } = this;
    if (!sessao) return;
    for (const id of [...this.vistas.keys()]) if (!sessao.peca(id)) this.apagarVista(id);
    for (const peca of sessao.pecas) this.desenhar(peca);
    this.tracados = tracarFios(sessao);
    if (this.selecionado?.tipo === 'peca' && !sessao.peca(this.selecionado.id)) this.selecionado = null;
    if (this.selecionado?.tipo === 'fio' && !sessao.fio(this.selecionado.id)) this.selecionado = null;
  }

  private desenhar(peca: Peca) {
    const estado = this.sessao!.componente(peca.id)!.estado;
    const d = desenharPeca(peca, estado);
    let v = this.vistas.get(peca.id);
    if (!v) {
      v = { corpo: this.figura(BORNE.chave, 0, 0, 1, PROFUNDIDADE.peca).setVisible(false), bornes: [] };
      this.vistas.set(peca.id, v);
      if (peca.tipo === 'lampada' || peca.tipo === 'resistencia') {
        const brilho = desenharBrilho(peca.tipo);
        v.brilho = this.figura(brilho.chave, 0, 0, brilho.largura, PROFUNDIDADE.brilho).setAlpha(0);
        v.halo = this.figura(HALO.chave, 0, 0, HALO.largura, PROFUNDIDADE.brilho - 1).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
      }
      if (ehProtecao(peca.tipo)) v.cadeado = this.figura(CADEADO.chave, 0, 0, CADEADO.largura, PROFUNDIDADE.anel).setVisible(false);
      if (peca.rotulo) {
        const letreiro = desenharEtiqueta(peca.rotulo);
        const img = this.figura(BORNE.chave, 0, 0, 1, PROFUNDIDADE.etiqueta).setVisible(false);
        v.etiqueta = img;
        void garantirTextura(this.textures, letreiro).then(() => {
          if (img.active) img.setTexture(letreiro.chave).setVisible(true).setScale(letreiro.largura / img.width);
        });
      }
      const livres = new Set(this.sessao!.bornesLivres());
      for (const borne of bornesDe(this.sessao!.componente(peca.id)!)) {
        if (!livres.has(borne)) continue;
        if (peca.tipo !== 'rede') v.bornes.push(this.figura(BORNE.chave, 0, 0, BORNE.largura, PROFUNDIDADE.borne).setName(borne));
      }
      if (peca.tipo === 'rede') v.corpo.setDepth(PROFUNDIDADE.peca - 2);
    }
    const vista = v;
    vista.corpo.setData('chave', d.chave);
    void garantirTextura(this.textures, d).then(() => {
      if (vista.corpo.active && vista.corpo.getData('chave') === d.chave) {
        vista.corpo.setTexture(d.chave).setVisible(true);
        vista.corpo.setScale(d.largura / vista.corpo.width);
      }
    });
    vista.cadeado?.setVisible(estado.cadeado === true);
    this.posicionar(peca.id, peca.x * U, peca.y * U);
  }

  private posicionar(id: string, x: number, y: number) {
    const v = this.vistas.get(id)!;
    const tipo = this.sessao!.peca(id)!.tipo;
    [v.corpo, v.brilho].forEach((o) => o?.setPosition(x, y));
    v.halo?.setPosition(x, y - (tipo === 'lampada' ? 0.7 * U : 0));
    v.cadeado?.setPosition(x + (tipo === 'disjuntor' ? 0.45 : 1.1) * U, y + 0.35 * U);
    v.etiqueta?.setPosition(x, y + (ALTURA_DA_ETIQUETA[tipo] ?? 0));
    for (const b of v.bornes) {
      const { x: bx, y: by } = FORMAS[tipo].bornes[b.name.split('.')[1]!]!;
      b.setPosition(x + bx * U, y + by * U);
    }
  }

  // ---------- câmera ----------

  /** Encaixa a bancada inteira na tela, respeitando a aproximação do jogador. */
  enquadrar() {
    const cam = this.cameras?.main;
    if (!cam) return;
    const { width, height } = this.scale;
    cam.setSize(width, height);
    const margem = 0.35 * U;
    const cabe = Math.min(width / (LARGURA * U + margem * 2), height / (ALTURA * U + margem * 2));
    cam.setZoom(cabe * this.aproximacao);
    if (this.aproximacao === 1) {
      // A sobra vai primeiro para baixo, onde aparece o cartão da peça escolhida.
      const sobra = height / cam.zoom - (ALTURA * U + margem * 2);
      cam.centerOn((LARGURA / 2) * U, (ALTURA / 2) * U + Math.min(sobra, this.emUnidades(60)) / 2);
    } else this.limitar();
  }

  private limitar() {
    const cam = this.cameras.main;
    const meiaL = Math.min((LARGURA / 2) * U, cam.width / cam.zoom / 2);
    const meiaA = Math.min((ALTURA / 2) * U, cam.height / cam.zoom / 2);
    const x = Phaser.Math.Clamp(cam.scrollX + cam.width / 2, meiaL, LARGURA * U - meiaL);
    const y = Phaser.Math.Clamp(cam.scrollY + cam.height / 2, meiaA, ALTURA * U - meiaA);
    cam.centerOn(x, y);
  }

  aproximar(valor: number, foco?: Ponto) {
    const cam = this.cameras.main;
    const antes = foco && cam.getWorldPoint(foco.x, foco.y);
    this.aproximacao = Phaser.Math.Clamp(valor, 1, 3);
    this.enquadrar();
    if (foco && antes && this.aproximacao > 1) {
      cam.preRender();
      const depois = cam.getWorldPoint(foco.x, foco.y);
      cam.setScroll(cam.scrollX + antes.x - depois.x, cam.scrollY + antes.y - depois.y);
      this.limitar();
    }
  }

  get zoom(): number {
    return this.aproximacao;
  }

  /** Pixels de tela (CSS) convertidos para unidades da bancada. */
  private emUnidades(css: number): number {
    const escala = this.game.canvas.clientWidth ? this.game.canvas.width / this.game.canvas.clientWidth : 1;
    return (css * escala) / this.cameras.main.zoom;
  }

  private daTela(clientX: number, clientY: number): Ponto {
    const r = this.game.canvas.getBoundingClientRect();
    const escala = this.game.canvas.width / r.width;
    return this.cameras.main.getWorldPoint((clientX - r.left) * escala, (clientY - r.top) * escala);
  }

  private paraTela(p: Ponto): Ponto {
    const cam = this.cameras.main;
    const r = this.game.canvas.getBoundingClientRect();
    const escala = r.width / this.game.canvas.width;
    return {
      x: r.left + ((p.x - cam.scrollX - cam.width / 2) * cam.zoom + cam.width / 2) * escala,
      y: r.top + ((p.y - cam.scrollY - cam.height / 2) * cam.zoom + cam.height / 2) * escala,
    };
  }

  /** Quadrado livre da bancada sob um ponto da tela, ou `null` fora dela. */
  quadradoEm(clientX: number, clientY: number, tipo: TipoComponente, menos?: string): Ponto | null {
    const p = this.daTela(clientX, clientY);
    const x = p.x / U;
    const y = p.y / U;
    if (x < 0 || y < 0 || x > LARGURA || y > ALTURA) return null;
    const outras = this.sessao!.pecas.filter((q) => q.id !== menos);
    return posicaoLivre({ x, y, tipo }, outras);
  }

  /** Onde pôr a peça escolhida com um toque simples na gaveta. */
  lugarParaToque(tipo: TipoComponente): Ponto | null {
    if (this.aproximacao === 1) return lugarFolgado(tipo, this.sessao!.pecas);
    // Com a tela aproximada, a peça precisa cair na parte que está à vista.
    const r = this.game.canvas.getBoundingClientRect();
    return this.quadradoEm(r.left + r.width * 0.55, r.top + r.height * 0.42, tipo);
  }

  quadradoNaTela(x: number, y: number): Ponto {
    return this.paraTela({ x: x * U, y: y * U });
  }

  /** Posição na tela de um borne, de uma peça ou do meio de um fio. Usada pelo guia e pelos testes. */
  ondeEsta(id: string): Ponto | null {
    const borne = this.sessao && vagasDoBorne(this.sessao, id)[0];
    if (borne) return this.paraTela(borne);
    const peca = this.sessao?.peca(id);
    if (peca) return this.paraTela({ x: peca.x * U, y: peca.y * U });
    const fio = this.tracados.find((t) => t.id === id);
    return fio ? this.paraTela(aoLongo(fio, fio.soma.at(-1)! / 2)) : null;
  }

  // ---------- toque e mouse ----------

  /** Peça, borne ou fio sob o ponto. Bornes têm área de toque maior que o desenho. */
  private oQueHaEm(p: Ponto, toque: boolean): Alvo {
    const s = this.sessao!;
    const medindo = this.controle!.medindo();
    const raio = Math.max(0.55 * U, this.emUnidades(toque ? 24 : 14));

    if (medindo !== 'fios') {
      let melhor: { id: string; d: number } | null = null;
      for (const borne of s.bornesLivres()) {
        const peca = s.peca(borne.split('.')[0]!)!;
        const forma = FORMAS[peca.tipo];
        const dentro =
          peca.tipo !== 'rede' &&
          Math.abs(p.x / U - peca.x) < forma.w / 2 - 0.1 &&
          Math.abs(p.y / U - peca.y) < forma.h / 2 - 0.1;
        for (const v of vagasDoBorne(s, borne)) {
          const d = Math.hypot(p.x - v.x, p.y - v.y);
          // Dentro do corpo da peça o borne ocupa menos espaço, para sobrar onde pegar a peça.
          if (d < (dentro && !medindo ? Math.min(raio, 0.6 * U) : raio) && (!melhor || d < melhor.d)) melhor = { id: borne, d };
        }
      }
      if (melhor) return { tipo: 'borne', id: melhor.id };
    }

    const peca = s.pecas.find((q) => {
      const { w, h } = FORMAS[q.tipo];
      return q.tipo !== 'rede' && Math.abs(p.x / U - q.x) < w / 2 && Math.abs(p.y / U - q.y) < h / 2;
    });
    // Medindo, ainda dá para acionar interruptor e disjuntor e ver o valor mudar.
    const comando: Alvo = peca && (peca.tipo === 'interruptor' || ehProtecao(peca.tipo)) ? { tipo: 'peca', id: peca.id } : null;
    if (medindo === 'bornes') return comando;

    const largura = Math.max(9, this.emUnidades(toque ? 16 : 9));
    const fio = this.tracados
      .map((t) => ({ id: t.id, d: distanciaAoFio(t, p) }))
      .filter((t) => t.d < largura)
      .sort((a, b) => a.d - b.d)[0];
    if (medindo) return fio ? { tipo: 'fio', id: fio.id } : comando;
    // Um fio que passa por cima da peça só ganha se o toque for bem nele.
    if (fio && (!peca || fio.d < 6)) return { tipo: 'fio', id: fio.id };
    return peca ? { tipo: 'peca', id: peca.id } : null;
  }

  private doisDedos(): [Phaser.Input.Pointer, Phaser.Input.Pointer] | null {
    const ativos = this.input.manager.pointers.filter((p) => p.isDown && p.wasTouch);
    return ativos.length >= 2 ? [ativos[0]!, ativos[1]!] : null;
  }

  private apertou(p: Phaser.Input.Pointer) {
    if (!this.sessao || !this.controle) return;
    const dois = this.doisDedos();
    if (dois) {
      this.cancelarGesto();
      this.pinca = { distancia: Phaser.Math.Distance.BetweenPoints(dois[0], dois[1]), aproximacao: this.aproximacao };
      return;
    }
    const m = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    const alvo = this.oQueHaEm(m, p.wasTouch);
    const peca = alvo?.tipo === 'peca' ? this.sessao.peca(alvo.id)! : null;
    this.gesto = {
      alvo,
      inicio: { x: m.x, y: m.y },
      tela: { x: p.x, y: p.y },
      moveu: false,
      rolagem: { x: this.cameras.main.scrollX, y: this.cameras.main.scrollY },
      folga: peca ? { x: peca.x * U - m.x, y: peca.y * U - m.y } : { x: 0, y: 0 },
    };
  }

  private cancelarGesto() {
    const { gesto } = this;
    this.gesto = null;
    if (gesto?.alvo?.tipo === 'peca' && gesto.moveu) this.atualizar();
  }

  private moveu(p: Phaser.Input.Pointer) {
    if (!this.sessao) return;
    const dois = this.doisDedos();
    if (dois && this.pinca) {
      const d = Phaser.Math.Distance.BetweenPoints(dois[0], dois[1]);
      this.aproximar((this.pinca.aproximacao * d) / this.pinca.distancia, {
        x: (dois[0].x + dois[1].x) / 2,
        y: (dois[0].y + dois[1].y) / 2,
      });
      return;
    }
    const { gesto } = this;
    const m = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
    if (!gesto) {
      if (!p.wasTouch) this.input.setDefaultCursor(this.oQueHaEm(m, false) ? 'pointer' : 'default');
      return;
    }
    if (!gesto.moveu && Math.hypot(m.x - gesto.inicio.x, m.y - gesto.inicio.y) < this.emUnidades(p.wasTouch ? 9 : 5)) return;
    gesto.moveu = true;
    if (gesto.alvo?.tipo === 'peca' && !this.sessao.peca(gesto.alvo.id)!.fixo) {
      this.posicionar(gesto.alvo.id, m.x + gesto.folga.x, m.y + gesto.folga.y);
    } else if (gesto.alvo?.tipo !== 'borne' && this.aproximacao > 1) {
      const cam = this.cameras.main;
      cam.setScroll(gesto.rolagem.x - (p.x - gesto.tela.x) / cam.zoom, gesto.rolagem.y - (p.y - gesto.tela.y) / cam.zoom);
      this.limitar();
    }
  }

  private soltou(p: Phaser.Input.Pointer) {
    if (this.pinca) {
      if (!this.doisDedos()) this.pinca = null;
      return;
    }
    const { gesto, sessao, controle } = this;
    this.gesto = null;
    if (!gesto || !sessao || !controle) return;
    const m = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;

    if (gesto.alvo?.tipo === 'borne') {
      const destino = this.oQueHaEm(m, p.wasTouch);
      if (controle.medindo()) return controle.aoTocar(gesto.alvo);
      if (gesto.moveu) {
        this.borneEscolhido = null;
        if (destino?.tipo === 'borne' && destino.id !== gesto.alvo.id) controle.aoLigar(gesto.alvo.id, destino.id);
        return;
      }
      if (this.borneEscolhido && this.borneEscolhido !== gesto.alvo.id) {
        const de = this.borneEscolhido;
        this.borneEscolhido = null;
        return controle.aoLigar(de, gesto.alvo.id);
      }
      this.borneEscolhido = this.borneEscolhido === gesto.alvo.id ? null : gesto.alvo.id;
      return controle.aoTocar(gesto.alvo);
    }
    if (gesto.moveu) {
      if (gesto.alvo?.tipo === 'peca' && !sessao.peca(gesto.alvo.id)!.fixo) {
        const tela = this.paraTela(m);
        controle.aoSoltarPeca(gesto.alvo.id, (m.x + gesto.folga.x) / U, (m.y + gesto.folga.y) / U, tela);
      }
      return;
    }
    this.borneEscolhido = null;
    controle.aoTocar(gesto.alvo);
  }

  // ---------- efeitos ----------

  faiscar(id: string, cor: number, quantidade = 26) {
    if (semMovimento()) return;
    const peca = this.sessao?.peca(id);
    const borne = this.sessao && vagasDoBorne(this.sessao, id)[0];
    const p = borne ?? (peca && { x: peca.x * U, y: peca.y * U });
    if (!p) return;
    for (let i = 0; i < quantidade; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 90 + Math.random() * 320;
      this.faiscas.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 0.35 + Math.random() * 0.4, cor });
    }
  }

  tremer() {
    if (!semMovimento()) this.cameras.main.shake(320, 0.009);
  }

  // ---------- quadro a quadro ----------

  override update(_: number, ms: number) {
    const { sessao, controle } = this;
    if (!sessao || !controle || !this.pontas) return;
    const dt = Math.min(0.1, ms / 1000);
    this.tempo += dt;
    controle.passar(dt);
    if (this.sessao !== sessao) return;
    this.desenharFios(sessao);
    this.desenharCorrente(sessao);
    this.acender(sessao);
    this.desenharAneis(sessao);
    this.desenharPontas(sessao);
    this.desenharFaiscas(dt);
  }

  private linha(g: Phaser.GameObjects.Graphics, pontos: Ponto[], largura: number, cor: number, alfa = 1, dx = 0, dy = 0) {
    g.lineStyle(largura, cor, alfa);
    g.beginPath();
    pontos.forEach((p, i) => (i ? g.lineTo(p.x + dx, p.y + dy) : g.moveTo(p.x + dx, p.y + dy)));
    g.strokePath();
  }

  private desenharFios(sessao: Sessao) {
    const g = this.fios.clear();
    const arrastando = this.gesto?.alvo?.tipo === 'peca' && this.gesto.moveu;
    if (arrastando) this.acompanharPeca(sessao);
    for (const t of this.tracados) {
      const c = !sessao.ehRede && t.cor === 'neutro' ? PRETO : CORES[t.cor];
      if (this.selecionado?.tipo === 'fio' && this.selecionado.id === t.id) this.linha(g, t.pontos, 17, LUZ, 0.6);
      this.linha(g, t.pontos, 8, 0x04100f, 0.32, 4, 6);
      this.linha(g, t.pontos, 8.5, c.escura);
      this.linha(g, t.pontos, 6.2, c.base);
      if (t.cor === 'terra') {
        for (let d = 6; d < t.soma.at(-1)!; d += 22) this.linha(g, [aoLongo(t, d), aoLongo(t, d + 10)], 6.2, c.clara);
      } else {
        this.linha(g, t.pontos, 1.6, c.clara, 0.75, -1.2, -1.4);
      }
    }
    // Fio sendo puxado de um borne.
    const { gesto } = this;
    if (gesto?.alvo?.tipo === 'borne' && gesto.moveu && !this.controle!.medindo()) {
      const de = vagasDoBorne(sessao, gesto.alvo.id)[0]!;
      const p = this.input.activePointer.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      const destino = this.oQueHaEm(p, this.input.activePointer.wasTouch);
      const encaixe = destino?.tipo === 'borne' && destino.id !== gesto.alvo.id ? vagasDoBorne(sessao, destino.id)[0]! : null;
      const pontos = curva(de, encaixe ?? { x: p.x, y: p.y, dx: 0, dy: 0 });
      this.linha(g, pontos, 7, 0xf2ead2, encaixe ? 1 : 0.75);
      g.fillStyle(LUZ, encaixe ? 1 : 0.8).fillCircle(pontos.at(-1)!.x, pontos.at(-1)!.y, encaixe ? 13 : 7);
    }
  }

  /** Enquanto a peça é arrastada os fios vão junto. */
  private acompanharPeca(sessao: Sessao) {
    const peca = sessao.peca(this.gesto!.alvo!.id);
    const corpo = peca && this.vistas.get(peca.id)?.corpo;
    if (!peca || !corpo) return;
    const { x, y } = peca;
    Object.assign(peca, { x: corpo.x / U, y: corpo.y / U });
    this.tracados = tracarFios(sessao);
    Object.assign(peca, { x, y });
  }

  private desenharCorrente(sessao: Sessao) {
    const g = this.corrente.clear();
    const parado = semMovimento();
    for (const t of this.tracados) {
      const c = sessao.solucao.correnteFio(t.id);
      const valor = Math.min(40, modulo(c));
      if (valor < 0.005) continue;
      const total = t.soma.at(-1)!;
      const espaco = Phaser.Math.Clamp(44 / Math.sqrt(valor + 0.35), 13, 52);
      const velocidade = 34 + 62 * Math.sqrt(valor);
      const sentido = c.re >= 0 ? 1 : -1;
      const inicio = parado ? espaco / 2 : (((this.tempo * velocidade * sentido) % espaco) + espaco) % espaco;
      for (let d = inicio; d < total; d += espaco) {
        const p = aoLongo(t, d);
        g.fillStyle(0xffe27a, 0.3).fillCircle(p.x, p.y, 7);
        g.fillStyle(0xfffbe0, 1).fillCircle(p.x, p.y, 3);
      }
    }
  }

  private acender(sessao: Sessao) {
    for (const peca of sessao.pecas) {
      const v = this.vistas.get(peca.id);
      if (!v?.brilho || !v.halo) continue;
      const comp = sessao.componente(peca.id)!;
      const corrente = modulo(sessao.solucao.correnteComponente(peca.id));
      let nivel: number;
      if (peca.tipo === 'lampada') {
        const nominal = (peca.potencia ?? 60) / (peca.tensao ?? 127);
        // A luz cai muito mais rápido que a tensão: a 50% da tensão sobra só uma brasa.
        nivel = comp.defeito?.tipo === 'curto' ? 0 : Math.min(1.7, (corrente / nominal) ** 2.6);
      } else {
        nivel = Math.min(1.5, (corrente / 5) ** 1.1);
      }
      const suave = Phaser.Math.Linear(v.brilho.getData('nivel') ?? 0, nivel, 0.18);
      v.brilho.setData('nivel', suave).setAlpha(Math.min(1, suave * (peca.tipo === 'lampada' ? 1.15 : 0.85)));
      const forca = peca.tipo === 'lampada' ? 1 : 0.42;
      v.halo.setAlpha(Math.min(1, suave * 0.9 * forca)).setScale((0.55 + Math.min(1.3, suave) * 1.15) * forca * (HALO.largura / v.halo.width));
    }
  }

  private desenharAneis(sessao: Sessao) {
    const g = this.aneis.clear();
    const pulso = semMovimento() ? 0.5 : (Math.sin(this.tempo * 5) + 1) / 2;
    const anel = (borne: string, cor: number, forte: boolean) => {
      const p = vagasDoBorne(sessao, borne)[0];
      if (!p) return;
      g.lineStyle(4, cor, forte ? 1 : 0.55 + pulso * 0.45).strokeCircle(p.x, p.y, 18 + (forte ? 0 : pulso * 7));
    };
    if (this.borneEscolhido) anel(this.borneEscolhido, LUZ, false);
    this.destaques.forEach((b) => anel(b, 0xffffff, false));
    const s = this.selecionado;
    if (s?.tipo === 'peca') {
      const peca = sessao.peca(s.id)!;
      const { w, h } = FORMAS[peca.tipo];
      g.lineStyle(3, LUZ, 0.95).strokeRoundedRect((peca.x - w / 2 - 0.15) * U, (peca.y - h / 2 - 0.15) * U, (w + 0.3) * U, (h + 0.3) * U, 12);
    }
  }

  private desenharPontas(sessao: Sessao) {
    const g = this.pontas.cabos.clear();
    for (const cor of ['preta', 'vermelha'] as const) {
      const borne = this.medida[cor];
      const p = borne ? vagasDoBorne(sessao, borne)[0] : undefined;
      const img = this.pontas[cor].setVisible(Boolean(p));
      if (!p) continue;
      img.setPosition(p.x, p.y);
      const topo = { x: p.x + Math.sin(img.rotation) * 122, y: p.y - Math.cos(img.rotation) * 122 };
      const fim = { x: (LARGURA + 6) * U, y: (cor === 'preta' ? 3.4 : 2.2) * U };
      const pontos = curva({ ...topo, dx: Math.sin(img.rotation), dy: -Math.cos(img.rotation) }, { ...fim, dx: -1, dy: 0 });
      const c = cor === 'preta' ? PRETO : CORES.fase;
      this.linha(g, pontos, 7, 0x04100f, 0.28, 5, 8);
      this.linha(g, pontos, 5.5, c.escura);
      this.linha(g, pontos, 3.6, c.base);
    }
  }

  private desenharFaiscas(dt: number) {
    if (!this.faiscas.length) return;
    this.faiscas = this.faiscas.filter((f) => (f.vida -= dt) > 0);
    for (const f of this.faiscas) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.94;
      f.vy *= 0.94;
      this.aneis.lineStyle(3, f.cor, Math.min(1, f.vida * 3)).lineBetween(f.x, f.y, f.x - f.vx * 0.05, f.y - f.vy * 0.05);
    }
  }
}
