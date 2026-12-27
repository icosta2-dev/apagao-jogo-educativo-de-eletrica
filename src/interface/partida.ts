import type { Evento, TipoComponente } from '../simulador/circuito.ts';
import { medirContinuidade, medirCorrente, medirTensao } from '../simulador/medidas.ts';
import { numero } from '../regras/explicacoes.ts';
import { ALTURA, LARGURA, ehProtecao, type Fase, type Nominais } from '../regras/fase.ts';
import { posicaoLivre } from '../regras/geometria.ts';
import { Sessao, type Ocorrencia, type Resposta } from '../regras/sessao.ts';
import type { Alvo, Bancada, Controle } from '../jogo/bancada.ts';
import type { Ponto } from '../jogo/fios.ts';
import { desenharPeca } from '../jogo/desenhos.ts';
import { simplificacoes } from '../dados.ts';
import { listaDeSimplificacoes } from './caderno.ts';
import { dialogo, recado } from './dialogos.ts';
import { estrelas, h, trocarFilhos } from './dom.ts';

type Modo = 'montar' | 'tensao' | 'corrente' | 'continuidade';

const NOMES: Record<TipoComponente, string> = {
  rede: 'Quadro',
  bateria: 'Bateria',
  disjuntor: 'Disjuntor',
  seccionadora: 'Chave com fusível',
  interruptor: 'Interruptor',
  lampada: 'Lâmpada',
  resistencia: 'Resistência',
  conector: 'Conector',
};

const casas = (v: number) => (Number.isInteger(v) ? 0 : 1);

export function descrever(n: Nominais): string {
  return [
    n.tensao !== undefined && `${numero(n.tensao, casas(n.tensao))} V`,
    n.potencia !== undefined && `${numero(n.potencia, casas(n.potencia))} W`,
    n.corrente !== undefined && `${numero(n.corrente, casas(n.corrente))} A`,
    n.ohms !== undefined && `${numero(n.ohms, casas(n.ohms))} Ω`,
  ]
    .filter(Boolean)
    .join('  ');
}

export interface Contexto {
  /** Nome curto mostrado no topo: "Casa 2" ou "Chamado rápido". */
  etiqueta: string;
  chamado: boolean;
  aoErrar(o: Ocorrencia): void;
  aoConcluir(sessao: Sessao): void;
}

/** Uma fase aberta na tela: liga os botões e a bancada às regras. */
export class Partida implements Controle {
  sessao: Sessao;
  private modo: Modo = 'montar';
  private testando = false;
  private proxima: 'vermelha' | 'preta' = 'vermelha';
  private fioMedido: string | null = null;
  private acumulado = 0;
  private ultimaLeitura = 0;
  private dicasVistas = 0;
  private filaDeExplicacoes: Ocorrencia[] = [];
  private explicando = false;
  private encerrada = false;
  private readonly desligarOuvintes = new AbortController();

  private readonly els = {
    titulo: document.querySelector<HTMLElement>('#titulo')!,
    itens: document.querySelector<HTMLElement>('#itens')!,
    gaveta: document.querySelector<HTMLElement>('#gaveta')!,
    pedido: document.querySelector<HTMLElement>('#pedido')!,
    visor: document.querySelector<HTMLElement>('#visor')!,
    instrucao: document.querySelector<HTMLElement>('#instrucao')!,
    modos: document.querySelector<HTMLElement>('#modos')!,
    guia: document.querySelector<HTMLElement>('#guia')!,
    cartao: document.querySelector<HTMLElement>('#cartao')!,
    estrelas: document.querySelector<HTMLElement>('#estrelas')!,
    dica: document.querySelector<HTMLButtonElement>('#dica')!,
    clarao: document.querySelector<HTMLElement>('#clarao')!,
  };
  private readonly botao = Object.fromEntries(
    ['desligar', 'bloquear', 'testar', 'energizar'].map((id) => [id, document.querySelector<HTMLButtonElement>(`#${id}`)!]),
  ) as Record<'desligar' | 'bloquear' | 'testar' | 'energizar', HTMLButtonElement>;

  private readonly bancada: Bancada;
  private readonly original: Fase;
  private readonly contexto: Contexto;

  constructor(bancada: Bancada, fase: Fase, contexto: Contexto) {
    this.bancada = bancada;
    this.contexto = contexto;
    this.original = fase;
    this.sessao = new Sessao(fase);
    this.ligarBotoes();
    this.montarTela();
    void this.apresentar();
  }

  /** Volta ao começo, com outra variação sorteada. */
  recomecar() {
    this.sessao = new Sessao(this.original);
    this.filaDeExplicacoes = [];
    this.montarTela();
    recado('A fase recomeçou.');
  }

  fechar() {
    this.encerrada = true;
    this.desligarOuvintes.abort();
    this.bancada.fechar();
    this.els.cartao.hidden = true;
    this.els.guia.hidden = true;
  }

  // ---------- montagem da tela ----------

  private ligarBotoes() {
    const ao = (el: Element, fazer: () => void) => el.addEventListener('click', fazer, { signal: this.desligarOuvintes.signal });
    ao(this.botao.desligar, () => this.responder(this.sessao.desligar(), 'Disjuntor desligado.'));
    ao(this.botao.bloquear, () =>
      this.sessao.temCadeado
        ? this.responder(this.sessao.desbloquear(), 'Cadeado retirado.')
        : this.responder(this.sessao.bloquear(), 'Bloqueado com o seu cadeado.'),
    );
    ao(this.botao.testar, () => this.comecarTeste());
    ao(this.botao.energizar, () => this.energizar());
    ao(this.els.dica, () => void this.mostrarDica());
    ao(document.querySelector('#simplificado')!, () => void this.mostrarSimplificacoes());
    ao(document.querySelector('#ler-tudo')!, () => void dialogo('', 'O pedido', [h('p', {}, this.sessao.fase.pedido)]));
    const vigia = new ResizeObserver(() => this.conferirPedido());
    vigia.observe(document.querySelector('#ordem')!);
    this.desligarOuvintes.signal.addEventListener('abort', () => vigia.disconnect());
    ao(document.querySelector('#menos')!, () => this.bancada.aproximar(this.bancada.zoom / 1.35));
    ao(document.querySelector('#mais')!, () => this.bancada.aproximar(this.bancada.zoom * 1.35));
    for (const b of this.els.modos.querySelectorAll<HTMLButtonElement>('button')) {
      ao(b, () => this.usarMultimetro(b.dataset.modo === this.modo ? 'montar' : (b.dataset.modo as Modo)));
    }
    window.addEventListener('keydown', (e) => this.teclou(e), { signal: this.desligarOuvintes.signal });
  }

  private montarTela() {
    const { fase } = this.sessao;
    this.bancada.abrir(this.sessao, this);
    trocarFilhos(this.els.titulo, h('b', {}, this.contexto.etiqueta), ` ${fase.titulo}`);
    this.els.dica.hidden = !fase.dicas?.length;
    this.els.pedido.textContent = fase.pedido;
    this.conferirPedido();
    this.els.estrelas.hidden = this.contexto.chamado;
    // Todos os passos ficam empilhados: o guia tem sempre a altura do maior e a bancada não muda de tamanho.
    const passos = fase.guia ?? [];
    this.els.guia.hidden = !passos.length;
    trocarFilhos(this.els.guia, ...passos.map((p, i) => h('p', {}, h('b', {}, `${i + 1}/${passos.length}`), ` ${p.texto}`)));
    this.usarMultimetro('montar');
    this.atualizar();
  }

  /** Em tela pequena o pedido pode não caber inteiro no cartão. */
  private conferirPedido() {
    const { pedido } = this.els;
    const cabe = pedido.offsetTop + pedido.offsetHeight <= pedido.parentElement!.clientHeight + 1;
    document.querySelector<HTMLElement>('#ler-tudo')!.hidden = cabe;
  }

  private async apresentar() {
    const { fase } = this.sessao;
    const textos = [fase.aula ? h('p', { class: 'aula' }, fase.aula) : null, h('h3', {}, 'O pedido'), h('p', {}, fase.pedido)];
    if (fase.tipo === 'defeito' && !this.contexto.chamado) textos.push(h('p', { class: 'nota' }, 'Aqui não há dicas. Observe, meça e só depois troque.'));
    if (fase.jaPreparado) textos.push(h('p', { class: 'nota' }, 'O circuito já está desligado, bloqueado e testado. É só montar.'));
    await dialogo('ficha', fase.titulo, textos, [{ texto: 'Começar', valor: 'ok', principal: true }]);
    if (!this.encerrada) this.atualizarGuia();
  }

  /** Redesenha tudo o que depende da montagem. */
  atualizar() {
    this.bancada.atualizar();
    this.desenharGaveta();
    this.desenharComandos();
    this.desenharCartao();
    this.atualizarGuia();
  }

  private desenharComandos() {
    const s = this.sessao;
    const { desligado, bloqueado, testado } = s.servico();
    const marcar = (nome: keyof typeof this.botao, feito: boolean, texto: string) => {
      const b = this.botao[nome];
      b.classList.toggle('feito', feito);
      b.querySelector('span')!.textContent = texto;
    };
    marcar('desligar', desligado, desligado ? 'Desligado' : 'Desligar');
    marcar('bloquear', bloqueado, s.temCadeado ? 'Tirar cadeado' : 'Bloquear');
    marcar('testar', testado, testado ? 'Testado' : 'Testar');
    marcar('energizar', s.energizado, s.energizado ? 'ENERGIZADO' : 'ENERGIZAR');
    trocarFilhos(this.els.estrelas, h('span', { class: `selo ${s.estrelaDeSegurancaPerdida ? 'perdida' : ''}` }, s.estrelaDeSegurancaPerdida ? 'Segurança: perdida' : 'Segurança: em dia'));
  }

  private desenharGaveta() {
    const { fase } = this.sessao;
    const itens = fase.gaveta.map((item, i) => {
      const restam = this.sessao.restam(i);
      const nome = NOMES[item.tipo];
      const el = h(
        'button',
        { type: 'button', class: 'item', disabled: restam === 0, 'data-item': i, 'aria-label': `${nome} ${descrever(item)}, restam ${restam}` },
        h('span', { class: 'figura', html: desenharPeca(item, {}).svg }),
        h('span', { class: 'nome' }, nome),
        h('span', { class: 'valor' }, descrever(item)),
        h('span', { class: 'conta' }, `×${restam}`),
      );
      this.arrastarDaGaveta(el, i, item.tipo);
      return el;
    });
    const vazia = fase.tipo === 'defeito' ? 'Toque em uma peça ou fio da bancada para trocar por um novo.' : 'Nesta tarefa você só precisa de fios.';
    trocarFilhos(this.els.itens, ...(itens.length ? itens : [h('p', { class: 'vazia' }, vazia)]));
  }

  private arrastarDaGaveta(el: HTMLElement, indice: number, tipo: TipoComponente) {
    let fantasma: HTMLElement | null = null;
    let inicio: Ponto | null = null;
    let arrastou = false;
    const largar = () => {
      fantasma?.remove();
      fantasma = null;
      inicio = null;
    };
    el.addEventListener('pointerdown', (e) => {
      inicio = { x: e.clientX, y: e.clientY };
      arrastou = false;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!inicio) return;
      if (!fantasma && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 8) return;
      arrastou = true;
      fantasma ??= document.body.appendChild(h('div', { class: 'fantasma', html: el.querySelector('.figura')!.innerHTML }));
      fantasma.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
    });
    el.addEventListener('pointerup', (e) => {
      const soltouPeca = Boolean(fantasma);
      largar();
      if (!soltouPeca || !document.elementFromPoint(e.clientX, e.clientY)?.closest('#palco')) return;
      const p = this.bancada.quadradoEm(e.clientX, e.clientY, tipo);
      if (p) this.colocar(indice, p);
      else recado('Não há espaço livre aí.', 'alerta');
    });
    el.addEventListener('pointercancel', largar);
    // Um toque simples também serve, para teclado ou para quem não quer arrastar.
    el.addEventListener('click', () => {
      if (arrastou) return;
      const p = this.bancada.lugarParaToque(tipo);
      if (p) this.colocar(indice, p);
      else recado('Não há espaço livre na bancada.', 'alerta');
    });
  }

  private colocar(indice: number, p: Ponto) {
    this.usarMultimetro('montar');
    this.responder(this.sessao.colocar(indice, p.x, p.y));
  }

  // ---------- guia da primeira fase ----------

  private atualizarGuia() {
    const { guia } = this.sessao.fase;
    document.querySelectorAll('.apontado').forEach((e) => e.classList.remove('apontado'));
    if (!guia || this.encerrada) return;
    // No fim, o último passo continua à vista até a tela de resultado.
    const atual = Math.min(this.sessao.passoDoGuia(), guia.length - 1);
    [...this.els.guia.children].forEach((p, i) => p.classList.toggle('atual', i === atual));
    const { destaque } = guia[atual]!;
    if (destaque) document.querySelector(`#${destaque}`)?.classList.add('apontado');
  }

  // ---------- cartão da peça escolhida ----------

  private desenharCartao() {
    const alvo = this.bancada.selecionado;
    const s = this.sessao;
    const { cartao } = this.els;
    const peca = alvo?.tipo === 'peca' ? s.peca(alvo.id) : undefined;
    const fio = alvo?.tipo === 'fio' ? s.fio(alvo.id) : undefined;
    cartao.hidden = (!peca && !fio) || this.modo !== 'montar';
    if (!alvo || cartao.hidden) return;

    const acao = (texto: string, fazer: () => Resposta, feito?: string) =>
      h('button', { type: 'button', class: 'botao', onclick: () => this.responder(fazer(), feito) }, texto);
    const acoes: Node[] = [];
    let nome: string;
    let detalhe = '';
    if (peca) {
      const { estado } = s.componente(peca.id)!;
      nome = [NOMES[peca.tipo], peca.rotulo && `"${peca.rotulo}"`].filter(Boolean).join(' ');
      detalhe = descrever(peca);
      if (peca.tipo === 'interruptor') detalhe = estado.fechado ? 'contato fechado' : 'contato aberto';
      if (ehProtecao(peca.tipo)) detalhe += estado.queimado ? ', fusível queimado' : estado.desarmado ? ', desarmado' : estado.ligado ? ', ligado' : ', desligado';
      if (peca.tipo === 'lampada' && estado.queimado) detalhe += ', queimada';
      if (estado.queimado && peca.tipo === 'seccionadora') acoes.push(acao('Trocar fusível', () => s.trocarFusivel(peca.id), 'Fusível novo.'));
      if (!peca.fixo) {
        acoes.push(
          s.podeTrocar
            ? acao('Trocar por uma nova', () => s.trocar(peca.id), 'Peça trocada.')
            : acao('Tirar', () => s.remover(peca.id), 'De volta para a gaveta.'),
        );
      }
    } else {
      nome = { fase: s.ehRede ? 'Fio de fase' : 'Fio do positivo', neutro: s.ehRede ? 'Fio de neutro' : 'Fio do negativo', terra: 'Fio de terra' }[s.corDoFio(fio!.id)];
      if (s.ehRetorno(fio!.id)) nome = 'Fio de retorno';
      if (s.fioEhFixo(fio!.id)) detalhe = 'faz parte da instalação';
      else if (s.podeTrocar && !fio!.id.startsWith('J')) acoes.push(acao('Trocar por um novo', () => s.trocar(fio!.id), 'Fio trocado.'));
      else acoes.push(acao('Tirar', () => s.removerFio(fio!.id), 'Fio retirado.'));
    }
    const temAprox = peca && simplificacoes.some((x) => x.quando === peca.tipo);
    trocarFilhos(
      cartao,
      h('div', {}, h('b', {}, nome), detalhe && h('span', {}, detalhe)),
      temAprox && h('button', { type: 'button', class: 'aprox', 'aria-label': 'O que é simplificado nesta peça', onclick: () => void this.mostrarSimplificacoes(peca.tipo) }, '≈'),
      ...acoes,
    );
    // Se embaixo o cartão esconderia o que foi escolhido, ele vai para cima.
    cartao.classList.remove('em-cima');
    const y = this.bancada.ondeEsta(alvo.id)?.y ?? 0;
    cartao.classList.toggle('em-cima', y + 34 > cartao.getBoundingClientRect().top);
  }

  // ---------- ações do jogador ----------

  private responder(r: Resposta, feito?: string) {
    if (this.encerrada) return;
    if (r.ocorrencia) this.consequencia(r.ocorrencia);
    else if (!r.ok && r.aviso) recado(r.aviso, 'alerta');
    else if (feito) recado(feito, 'bom');
    this.atualizar();
  }

  aoLigar(a: string, b: string) {
    this.responder(this.sessao.ligarFio(a, b));
  }

  aoSoltarPeca(id: string, x: number, y: number, tela: Ponto) {
    if (document.elementFromPoint(tela.x, tela.y)?.closest('#gaveta')) {
      this.responder(this.sessao.podeTrocar ? { ok: false, aviso: 'Aqui você troca a peça, em vez de tirar.' } : this.sessao.remover(id), 'De volta para a gaveta.');
      return;
    }
    const peca = this.sessao.peca(id)!;
    const livre = posicaoLivre({ x, y, tipo: peca.tipo }, this.sessao.pecas.filter((p) => p !== peca));
    if (livre && x > 0 && y > 0 && x < LARGURA && y < ALTURA) this.sessao.mover(id, livre.x, livre.y);
    this.atualizar();
  }

  aoTocar(alvo: Alvo) {
    if (this.modo !== 'montar') {
      if (alvo?.tipo === 'borne') this.encostarPonta(alvo.id);
      else if (alvo?.tipo === 'fio') {
        this.fioMedido = alvo.id;
        this.bancada.selecionado = alvo;
        this.ler();
      } else if (alvo) this.responder(this.sessao.operar(alvo.id));
      return;
    }
    if (alvo?.tipo === 'borne') {
      this.bancada.selecionado = null;
      this.desenharCartao();
      return;
    }
    this.bancada.selecionado = alvo;
    const tipo = alvo?.tipo === 'peca' ? this.sessao.peca(alvo.id)!.tipo : null;
    if (alvo && tipo && (tipo === 'interruptor' || ehProtecao(tipo))) this.responder(this.sessao.operar(alvo.id));
    else this.atualizar();
  }

  private energizar() {
    if (this.sessao.energizado) {
      recado('Já está energizado. Para mexer, desligue primeiro.');
      return;
    }
    this.usarMultimetro('montar');
    this.bancada.selecionado = null;
    this.responder(this.sessao.energizar());
  }

  private teclou(e: KeyboardEvent) {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'Escape') {
      this.bancada.borneEscolhido = null;
      this.bancada.selecionado = null;
      this.usarMultimetro('montar');
      this.desenharCartao();
    }
    const alvo = this.bancada.selecionado;
    if ((e.key === 'Delete' || e.key === 'Backspace') && alvo && !this.sessao.podeTrocar && this.modo === 'montar') {
      this.responder(alvo.tipo === 'fio' ? this.sessao.removerFio(alvo.id) : this.sessao.remover(alvo.id));
    }
  }

  // ---------- multímetro ----------

  medindo(): 'bornes' | 'fios' | null {
    if (this.modo === 'montar') return null;
    return this.modo === 'corrente' ? 'fios' : 'bornes';
  }

  private usarMultimetro(modo: Modo) {
    this.modo = modo;
    this.testando = false;
    this.proxima = 'vermelha';
    this.fioMedido = null;
    this.bancada.medida = { vermelha: null, preta: null };
    this.bancada.destaques = [];
    this.bancada.borneEscolhido = null;
    if (modo !== 'montar') {
      this.bancada.selecionado = null;
      this.desenharCartao();
    }
    for (const b of this.els.modos.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.modo === modo));
    this.ler();
  }

  private comecarTeste() {
    this.usarMultimetro('tensao');
    this.testando = true;
    const { fase, referencias } = this.sessao.pontosDeTeste;
    this.bancada.destaques = [fase, ...referencias];
    this.ler();
  }

  private encostarPonta(borne: string) {
    const { medida } = this.bancada;
    const { fase, referencias } = this.sessao.pontosDeTeste;
    let cor = this.proxima;
    if (this.testando && borne === fase) cor = 'vermelha';
    if (this.testando && referencias.includes(borne)) cor = 'preta';
    if (medida[cor === 'vermelha' ? 'preta' : 'vermelha'] === borne) return;
    medida[cor] = borne;
    // Depois das duas pontas no lugar, a vermelha passeia e a preta fica como referência.
    this.proxima = !medida.vermelha ? 'vermelha' : !medida.preta ? 'preta' : 'vermelha';
    this.ler();
    if (this.modo === 'tensao' && medida.vermelha && medida.preta) this.conferirTeste(medida.vermelha, medida.preta);
  }

  private conferirTeste(a: string, b: string) {
    const s = this.sessao;
    const jaTestado = s.servico().testado;
    const { valeu, aindaVivo } = s.registrarMedida(a, b, medirTensao(s.circuito, a, b));
    if (aindaVivo && this.testando) {
      const algumDesligado = s.pecas.some((p) => ehProtecao(p.tipo) && !s.componente(p.id)!.estado.ligado);
      recado(algumDesligado ? 'Ainda há tensão! O que você desligou não alimenta este circuito.' : 'Há tensão. O circuito está ligado.', 'alerta');
    }
    if (!valeu || jaTestado) return;
    if (s.servico().testado) {
      recado('Ausência de tensão confirmada. Pode trabalhar.', 'bom');
      if (this.testando) window.setTimeout(() => this.testando && this.usarMultimetro('montar'), 900);
    } else {
      const falta = s.pontosDeTeste.referencias.find((r) => !s.medidaFeita(r))!;
      recado(`0 V. Agora meça com ${falta.endsWith('.T') ? 'o terra (T)' : 'o neutro (N)'}.`, 'bom');
    }
    this.atualizar();
  }

  private ler() {
    const { visor, instrucao } = this.els;
    const s = this.sessao;
    const { vermelha, preta } = this.bancada.medida;
    const continua = !s.ehRede;
    let texto = '';
    let ajuda = 'Escolha o que medir.';
    if (this.modo === 'tensao') {
      ajuda = this.testando ? 'Encoste nos pontos marcados.' : 'Toque em dois bornes.';
      if (vermelha && preta) {
        const v = medirTensao(s.circuito, vermelha, preta);
        texto = `${numero(Math.abs(v) < 0.05 ? 0 : v)} V`;
        ajuda = `${continua ? 'Contínua' : 'Alternada'}. Toque em outro borne para mover a ponta vermelha.`;
      } else texto = '--- V';
    } else if (this.modo === 'corrente') {
      ajuda = 'Toque em um fio.';
      if (this.fioMedido && !s.fio(this.fioMedido)) this.fioMedido = null;
      texto = this.fioMedido ? `${numero(medirCorrente(s.circuito, this.fioMedido), 2)} A` : '--- A';
    } else if (this.modo === 'continuidade') {
      ajuda = 'Toque em dois bornes, com o circuito desligado.';
      texto = '--- Ω';
      if (vermelha && preta) {
        const r = medirContinuidade(s.circuito, vermelha, preta);
        if (r.situacao === 'energizado') {
          texto = 'TENSÃO!';
          ajuda = 'Continuidade não se mede com o circuito energizado. Desligue primeiro.';
        } else if (r.ohms === Infinity) {
          texto = 'ABERTO';
          ajuda = 'Não há caminho entre esses pontos.';
        } else {
          texto = `${numero(r.ohms)} Ω`;
          ajuda = r.ohms < 5 ? 'Bip! O caminho está inteiro.' : 'Há caminho, passando por uma resistência.';
        }
      }
    }
    if (visor.textContent !== texto) visor.textContent = texto || 'OFF';
    if (instrucao.textContent !== ajuda) instrucao.textContent = ajuda;
    visor.classList.toggle('ligado', this.modo !== 'montar');
  }

  // ---------- o tempo ----------

  passar(dt: number) {
    if (this.encerrada || document.querySelector('dialog[open]')) return;
    this.acumulado += dt;
    while (this.acumulado >= 0.05) {
      this.acumulado -= 0.05;
      const { eventos, ocorrencias, avisos, concluiu } = this.sessao.passo(0.05);
      if (eventos.length) {
        eventos.forEach((e) => this.mostrarEvento(e));
        this.atualizar();
      }
      avisos.forEach((a) => recado(a));
      ocorrencias.forEach((o) => this.consequencia(o));
      if (concluiu) {
        this.atualizar();
        const { sessao } = this;
        window.setTimeout(() => void this.concluir(sessao), 1300);
      }
    }
    this.ultimaLeitura += dt;
    if (this.ultimaLeitura > 0.15) {
      this.ultimaLeitura = 0;
      if (this.modo !== 'montar') this.ler();
    }
  }

  private mostrarEvento(e: Evento) {
    if (e.tipo === 'lampada-queimou') this.bancada.faiscar(e.alvo, 0xfff0b0, 40);
    else {
      this.bancada.faiscar(e.alvo, 0xffc14d, 34);
      if (e.causa === 'curto') this.bancada.tremer();
    }
  }

  private consequencia(o: Ocorrencia) {
    this.contexto.aoErrar(o);
    if (o.codigo.startsWith('choque')) {
      this.bancada.tremer();
      const { clarao } = this.els;
      clarao.classList.remove('ativo');
      void clarao.offsetWidth;
      clarao.classList.add('ativo');
    }
    this.filaDeExplicacoes.push(o);
    if (!this.explicando) void this.explicar();
  }

  /** Primeiro a consequência na bancada, depois o texto. */
  private async explicar() {
    this.explicando = true;
    while (this.filaDeExplicacoes.length && !this.encerrada) {
      const o = this.filaDeExplicacoes.shift()!;
      const { sessao } = this;
      await new Promise((ok) => setTimeout(ok, 850));
      if (this.encerrada || this.sessao !== sessao) break;
      const { titulo, texto } = this.sessao.explicar(o);
      const seguranca = o.conceito === 'seguranca' && !this.contexto.chamado;
      await dialogo(
        o.codigo.startsWith('choque') ? 'explicacao choque' : 'explicacao',
        titulo,
        [h('p', {}, texto), seguranca && h('p', { class: 'nota' }, 'A estrela de segurança se perdeu nesta tentativa.')],
        [{ texto: 'Entendi', valor: 'ok', principal: true }],
      );
      if (this.sessao.mudarPedido()) {
        this.els.pedido.textContent = this.sessao.fase.pedido;
        this.conferirPedido();
        this.els.pedido.classList.remove('mudou');
        void this.els.pedido.offsetWidth;
        this.els.pedido.classList.add('mudou');
        recado('O pedido mudou. Leia de novo antes de escolher.', 'alerta');
      }
    }
    this.explicando = false;
    if (!this.encerrada) this.atualizar();
  }

  private async concluir(sessao: Sessao) {
    while (this.explicando) await new Promise((ok) => setTimeout(ok, 120));
    // Quem apertou Recomeçar nesse meio-tempo já está em outra tentativa.
    if (!this.encerrada && this.sessao === sessao) this.contexto.aoConcluir(sessao);
  }

  // ---------- ajuda ----------

  private async mostrarDica() {
    const dicas = this.sessao.fase.dicas ?? [];
    this.dicasVistas = Math.min(dicas.length, this.dicasVistas + 1);
    await dialogo(
      'ficha',
      'Dica',
      dicas.slice(0, this.dicasVistas).map((d) => h('p', {}, d)),
      [{ texto: this.dicasVistas < dicas.length ? 'Vou tentar' : 'Entendi', valor: 'ok', principal: true }],
    );
  }

  private async mostrarSimplificacoes(so?: TipoComponente) {
    const { fase } = this.sessao;
    const tipos = new Set<string>(['sempre', fase.fonte.tipo, ...fase.bancada.map((i) => i.tipo), ...fase.gaveta.map((i) => i.tipo)]);
    await dialogo('ficha larga', 'O que é simplificado aqui', [listaDeSimplificacoes((q) => (so ? q === so : tipos.has(q)))]);
  }
}

/** Texto e estrelas do fim da fase. */
export function telaDeResultado(s: Sessao, extras: Node[]): Node[] {
  const [funcionou, seguro, enxuto] = s.estrelas();
  const { fase } = s;
  const usou = s.pecasUsadas();
  const falhas = [...new Set(s.ocorrencias.filter((o) => o.conceito === 'seguranca').map((o) => s.explicar(o).titulo.toLowerCase()))];
  const linha = (ok: boolean, nome: string, texto: string) => h('li', { class: ok ? 'ganhou' : 'perdeu' }, estrelas([ok]), h('div', {}, h('b', {}, nome), h('span', {}, texto)));
  const pecas = fase.tipo === 'defeito' ? 'Trocou' : 'Usou';
  return [
    h(
      'ul',
      { class: 'resultado' },
      linha(funcionou, 'Funcionou', 'O pedido foi atendido.'),
      linha(seguro, 'Ficou seguro', seguro ? 'Desligou, bloqueou e testou antes de mexer.' : `Perdida por: ${falhas.join('; ')}.`),
      linha(enxuto, 'Poucos componentes', `${pecas} ${usou}. O limite era ${fase.limiteComponentes}. Proteção não conta.`),
    ),
    ...(fase.defeito ? [h('p', {}, h('b', {}, 'O defeito: '), fase.defeito.explicacao)] : []),
    ...(fase.aoConcluir ? [h('p', {}, fase.aoConcluir)] : []),
    ...extras,
  ];
}
