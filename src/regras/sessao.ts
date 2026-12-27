import {
  MODELOS,
  bornesDe,
  criarCircuito,
  resolver,
  avancar,
  tensaoEntre,
  type Circuito,
  type Componente,
  type Evento,
  type Fio,
  type Solucao,
} from '../simulador/circuito.ts';
import { modulo } from '../simulador/complexo.ts';
import { tensaoDeToque } from '../simulador/medidas.ts';
import { EXPLICACOES, amperes, numero, preencher, type Codigo } from './explicacoes.ts';
import {
  aplicarVariacao,
  ehProtecao,
  estadoInicial,
  idDaFonte,
  nominaisDe,
  type Fase,
  type ItemGaveta,
  type Objetivo,
  type Peca,
} from './fase.ts';

export interface Ocorrencia {
  codigo: Codigo;
  conceito: string;
  dados: Record<string, string>;
  alvo?: string;
}

export interface Resposta {
  ok: boolean;
  /** Motivo curto de o jogo não ter feito o que foi pedido. */
  aviso?: string;
  ocorrencia?: Ocorrencia;
  id?: string;
}

export interface Passagem {
  ocorrencias: Ocorrencia[];
  eventos: Evento[];
  avisos: string[];
  concluiu: boolean;
}

/** Acima disto, encostar em corrente alternada é perigoso. */
const TENSAO_PERIGOSA = 50;
/** Segundos com o circuito certo até a fase ser dada como resolvida. */
const CONFIRMAR = 1.2;
/** Segundos com o circuito errado até a explicação aparecer. */
const DIAGNOSTICAR = 2.5;

const PREFIXOS: Record<string, string> = {
  interruptor: 'INT',
  lampada: 'L',
  resistencia: 'R',
  conector: 'CX',
  disjuntor: 'DJ',
  seccionadora: 'CH',
};

const volts = (v: number) => numero(v, Math.abs(v) >= 100 ? 0 : 1);
/** Valor de placa ou de pedido: 6 V, 7,5 V. Medida mantém a casa decimal: 11,9 V. */
const dePlaca = (v: number) => numero(v, Math.abs(v - Math.round(v)) < 0.01 ? 0 : 1);
const ok = (resto: Partial<Resposta> = {}): Resposta => ({ ok: true, ...resto });
const nao = (aviso: string): Resposta => ({ ok: false, aviso });

/** Cópia do circuito para testes "e se...", sem mexer na bancada de verdade. */
function copiar(c: Circuito, mudar: (comp: Componente) => Componente): Circuito {
  return criarCircuito(
    c.componentes.map((x) => mudar({ ...x, estado: { ...x.estado } })),
    c.fios,
  );
}

const comInterruptores = (c: Circuito, fechado: boolean) =>
  copiar(c, (x) => (x.tipo === 'interruptor' ? { ...x, estado: { ...x.estado, fechado } } : x));

/** Uma tentativa de resolver uma fase. Não sabe nada de tela: recebe ações e devolve consequências. */
export class Sessao {
  fase: Fase;
  variacao: number;
  readonly circuito: Circuito;
  readonly pecas: Peca[] = [];
  readonly fonte: string;
  solucao: Solucao;
  concluida = false;
  trocas = 0;
  /** Tudo o que deu errado nesta tentativa. */
  readonly ocorrencias: Ocorrencia[] = [];

  private readonly original: Fase;
  private readonly sorteio: () => number;
  private readonly cobertos = new Set<string>();
  private readonly fiosFixos = new Set<string>();
  private readonly fiosDoJogador = new Set<string>();
  private readonly alimentadores: string[];
  private readonly ponto: string;
  private readonly referencias: string[];
  private readonly idDoServico: string;
  private readonly falhasDeSeguranca = new Set<Codigo>();
  private medidas = new Set<string>();
  private avisadas = new Set<Codigo>();
  private toquesSemCadeado = 0;
  private tempoParado = 0;
  private jaExplicou = false;
  private pedidoErrado = false;
  private contador = 0;

  constructor(fase: Fase, opcoes: { variacao?: number; sorteio?: () => number } = {}) {
    this.original = fase;
    this.sorteio = opcoes.sorteio ?? Math.random;
    this.variacao = opcoes.variacao ?? Math.floor(this.sorteio() * (fase.variacoes?.length ?? 1));
    this.fase = aplicarVariacao(fase, this.variacao);
    this.fonte = idDaFonte(fase);
    this.circuito = criarCircuito([], []);
    this.montarInicio();

    const protecoes = this.fase.bancada.filter((i) => ehProtecao(i.tipo)).map((i) => i.id);
    this.idDoServico = this.fase.servico ?? protecoes[0] ?? '';
    this.ponto = this.fase.pontoDeTeste ?? `${this.idDoServico}.saida`;
    this.referencias = this.ehRede ? [`${this.fonte}.N`, `${this.fonte}.T`] : [`${this.fonte}.-`];
    this.alimentadores = protecoes.filter((id) => this.mesmoPonto(`${id}.saida`, this.ponto));
    if (this.fase.jaPreparado) {
      for (const id of protecoes) Object.assign(this.componente(id)!.estado, { ligado: false, cadeado: true });
      this.referencias.forEach((r) => this.medidas.add(r));
    }
    this.solucao = resolver(this.circuito);
  }

  get ehRede(): boolean {
    return this.fase.fonte.tipo === 'rede';
  }

  private montarInicio() {
    const { fonte, bancada, fios = [], defeito } = this.fase;
    const { componentes } = this.circuito;
    componentes.push({ id: this.fonte, tipo: fonte.tipo, tensao: fonte.tensao, estado: {} });
    this.pecas.push({
      id: this.fonte,
      tipo: fonte.tipo,
      x: fonte.x ?? 2.75,
      y: fonte.y ?? (fonte.tipo === 'rede' ? 7 : 6),
      fixo: true,
      gaveta: -1,
      tensao: fonte.tensao,
    });
    const vivo = `${this.fonte}.${this.ehRede ? 'F' : '+'}`;
    this.cobertos.add(vivo);

    for (const item of bancada) {
      componentes.push({ id: item.id, tipo: item.tipo, ...nominaisDe(item), estado: estadoInicial(item) });
      this.pecas.push({
        id: item.id,
        tipo: item.tipo,
        x: item.x,
        y: item.y,
        fixo: item.fixo ?? false,
        gaveta: -1,
        ...(item.rotulo ? { rotulo: item.rotulo } : {}),
        ...nominaisDe(item),
      });
      // A entrada da proteção já vem ligada na fonte, e a tampa impede o acesso.
      if (ehProtecao(item.tipo)) {
        const id = `ALIM-${item.id}`;
        this.circuito.fios.push({ id, de: vivo, para: `${item.id}.entrada` });
        this.fiosFixos.add(id);
        this.cobertos.add(`${item.id}.entrada`);
      }
    }
    fios.forEach((f, i) => {
      const id = f.id ?? `F${i + 1}`;
      this.circuito.fios.push({ id, de: f.de, para: f.para });
      if (f.fixo) this.fiosFixos.add(id);
    });
    if (defeito) {
      const { alvo, explicacao: _, ...oDefeito } = defeito;
      const onde = this.componente(alvo) ?? this.fio(alvo);
      if (onde) onde.defeito = oDefeito;
    }
  }

  // ---------- consultas ----------

  componente(id: string): Componente | undefined {
    return this.circuito.componentes.find((c) => c.id === id);
  }

  peca(id: string): Peca | undefined {
    return this.pecas.find((p) => p.id === id);
  }

  fio(id: string): Fio | undefined {
    return this.circuito.fios.find((f) => f.id === id);
  }

  fioEntre(a: string, b: string): Fio | undefined {
    return this.circuito.fios.find((f) => (f.de === a && f.para === b) || (f.de === b && f.para === a));
  }

  fioEhFixo(id: string): boolean {
    return this.fiosFixos.has(id);
  }

  /** Bornes em que se pode ligar fio ou encostar o multímetro. */
  bornesLivres(): string[] {
    return this.circuito.componentes.flatMap(bornesDe).filter((b) => !this.cobertos.has(b));
  }

  /** Quantas peças ainda há neste item da gaveta. */
  restam(indice: number): number {
    const total = this.fase.gaveta[indice]?.quantidade ?? 0;
    return total - this.pecas.filter((p) => p.gaveta === indice).length;
  }

  get podeTrocar(): boolean {
    return this.fase.tipo === 'defeito';
  }

  pecasUsadas(): number {
    if (this.podeTrocar) {
      return this.trocas + this.circuito.fios.filter((f) => this.fiosDoJogador.has(f.id)).length;
    }
    return this.pecas.filter((p) => p.gaveta >= 0 && !MODELOS[p.tipo].protecao).length;
  }

  estrelas(): [boolean, boolean, boolean] {
    return [
      this.concluida,
      this.concluida && this.falhasDeSeguranca.size === 0,
      this.concluida && this.pecasUsadas() <= this.fase.limiteComponentes,
    ];
  }

  get estrelaDeSegurancaPerdida(): boolean {
    return this.falhasDeSeguranca.size > 0;
  }

  /** Bornes usados no teste de ausência de tensão: a fase e as referências. */
  get pontosDeTeste(): { fase: string; referencias: string[] } {
    return { fase: this.ponto, referencias: this.referencias };
  }

  get energizado(): boolean {
    return this.alimentadores.some((id) => {
      const { ligado, queimado } = this.componente(id)!.estado;
      return ligado === true && !queimado;
    });
  }

  get temCadeado(): boolean {
    return this.circuito.componentes.some((c) => c.estado.cadeado);
  }

  /** Situação real dos três passos de segurança. */
  servico(): { desligado: boolean; bloqueado: boolean; testado: boolean } {
    const estados = this.alimentadores.map((id) => this.componente(id)!.estado);
    const desligado = estados.every((e) => !e.ligado);
    return {
      desligado,
      bloqueado: desligado && estados.every((e) => e.cadeado === true),
      testado: desligado && this.referencias.every((r) => this.medidas.has(r)),
    };
  }

  /**
   * Passo do guia que vale agora. Se o caminho ainda não está pronto e o circuito voltou a ter
   * energia, o guia recomeça do desligar, porque os três passos precisam ser refeitos.
   */
  passoDoGuia(): number {
    const { guia = [] } = this.fase;
    const montagem = guia.findIndex((p) => p.ate === 'caminho');
    const inicio = montagem >= 0 && this.cumpriu('caminho') ? montagem + 1 : 0;
    const i = guia.findIndex((p, n) => n >= inicio && !this.cumpriu(p.ate));
    return i < 0 ? guia.length : i;
  }

  /** Condições usadas pelo guia da fase. */
  cumpriu(condicao: string): boolean {
    const servico = this.servico();
    const [nome, valor] = condicao.split(':');
    switch (nome) {
      case 'desligado':
        return servico.desligado;
      case 'bloqueado':
        return servico.bloqueado;
      case 'testado':
        return servico.testado;
      case 'colocou':
        return this.pecas.some((p) => p.tipo === valor && p.gaveta >= 0);
      case 'caminho': {
        const ligado = copiar(this.circuito, (x) =>
          ehProtecao(x.tipo) ? { ...x, estado: { ligado: true } } : x,
        );
        return this.objetivosDeMedida(comInterruptores(ligado, true));
      }
      case 'desbloqueado':
        return !this.temCadeado;
      case 'energizado':
        return this.energizado;
      case 'concluido':
        return this.concluida;
      default:
        return true;
    }
  }

  /** Cor do fio conforme a ponta: neutro, terra ou fase. Não revela fio partido. */
  corDoFio(id: string): 'fase' | 'neutro' | 'terra' {
    const f = this.fio(id)!;
    const chegaEm = (borne: string) => this.mesmoPonto(f.de, borne, true);
    if (chegaEm(this.referencias[0]!)) return 'neutro';
    return this.referencias[1] && chegaEm(this.referencias[1]) ? 'terra' : 'fase';
  }

  /** Retorno: o fio que sai do interruptor e alimenta a carga. Não revela fio partido. */
  ehRetorno(id: string): boolean {
    if (!this.ehRede || this.corDoFio(id) !== 'fase') return false;
    const { de } = this.fio(id)!;
    const toca = (c: Componente) => bornesDe(c).some((b) => this.mesmoPonto(de, b, true));
    const ligados = this.circuito.componentes.filter(toca);
    return (
      ligados.some((c) => c.tipo === 'interruptor') &&
      ligados.some((c) => c.tipo === 'lampada' || c.tipo === 'resistencia') &&
      !ligados.some((c) => ehProtecao(c.tipo))
    );
  }

  private mesmoPonto(a: string, b: string, ignorarDefeito = false): boolean {
    const vistos = new Set([a]);
    const fila = [a];
    while (fila.length) {
      const atual = fila.pop()!;
      if (atual === b) return true;
      const vizinhos = this.circuito.fios
        .filter((f) => (ignorarDefeito || !f.defeito) && (f.de === atual || f.para === atual))
        .map((f) => (f.de === atual ? f.para : f.de));
      const comp = this.componente(atual.split('.')[0]!);
      if (comp?.tipo === 'conector') vizinhos.push(...bornesDe(comp));
      for (const v of vizinhos) if (!vistos.has(v)) (vistos.add(v), fila.push(v));
    }
    return false;
  }

  // ---------- ações livres ----------

  /** Pôr a peça na bancada não encosta em nada elétrico, então é sempre permitido. */
  colocar(indice: number, x: number, y: number, id?: string): Resposta {
    const item = this.fase.gaveta[indice];
    if (!item || this.restam(indice) <= 0) return nao('Não há mais dessa peça na gaveta.');
    const novo = id ?? this.proximoId(item);
    this.circuito.componentes.push({
      id: novo,
      tipo: item.tipo,
      ...nominaisDe(item),
      estado: ehProtecao(item.tipo) ? { ligado: true } : {},
    });
    this.pecas.push({ id: novo, tipo: item.tipo, x, y, fixo: false, gaveta: indice, ...nominaisDe(item) });
    this.mudou();
    return ok({ id: novo });
  }

  private proximoId(item: ItemGaveta): string {
    const prefixo = PREFIXOS[item.tipo] ?? 'X';
    let n = 1;
    while (this.componente(`${prefixo}${n}`)) n++;
    return `${prefixo}${n}`;
  }

  mover(id: string, x: number, y: number) {
    const peca = this.peca(id);
    if (peca && !peca.fixo) Object.assign(peca, { x, y });
  }

  // ---------- ações que encostam no circuito ----------

  ligarFio(a: string, b: string): Resposta {
    if (a === b) return nao('Escolha outro borne para a outra ponta do fio.');
    const livres = this.bornesLivres();
    if (!livres.includes(a) || !livres.includes(b)) return nao('Esse ponto fica coberto. Use outro borne.');
    if (this.fioEntre(a, b)) return nao('Já existe um fio entre esses dois bornes.');
    return this.tocar([a, b], () => {
      const id = `J${++this.contador}`;
      this.circuito.fios.push({ id, de: a, para: b });
      this.fiosDoJogador.add(id);
      return id;
    });
  }

  removerFio(id: string): Resposta {
    const fio = this.fio(id);
    if (!fio) return nao('Esse fio não existe mais.');
    if (this.fiosFixos.has(id)) return nao('Esse fio faz parte da instalação e fica no lugar.');
    if (this.podeTrocar && !this.fiosDoJogador.has(id)) return nao('Aqui você troca o que achar defeituoso, em vez de tirar.');
    return this.tocar([fio.de, fio.para], () => void this.tirarFios((f) => f.id === id));
  }

  remover(id: string): Resposta {
    const peca = this.peca(id);
    if (!peca) return nao('Essa peça não existe mais.');
    if (peca.fixo) return nao('Essa peça faz parte da instalação e fica no lugar.');
    if (this.podeTrocar) return nao('Aqui você troca o que achar defeituoso, em vez de tirar.');
    const doComponente = (borne: string) => borne.startsWith(`${id}.`);
    const ligados = this.circuito.fios.flatMap((f) => [f.de, f.para]).filter(doComponente);
    const tirar = () => {
      this.tirarFios((f) => doComponente(f.de) || doComponente(f.para));
      this.circuito.componentes.splice(this.circuito.componentes.indexOf(this.componente(id)!), 1);
      this.pecas.splice(this.pecas.indexOf(peca), 1);
    };
    if (ligados.length) return this.tocar(ligados, tirar);
    tirar();
    this.mudou();
    return ok();
  }

  /** Põe uma peça ou um fio novo no lugar do antigo, com as mesmas ligações. */
  trocar(id: string): Resposta {
    const comp = this.componente(id);
    const fio = this.fio(id);
    const alvo = comp ?? fio;
    if (!alvo || !this.podeTrocar) return nao('Aqui não dá para trocar essa peça.');
    if (this.peca(id)?.fixo || this.fiosFixos.has(id)) return nao('Essa peça faz parte do quadro e está em ordem.');
    return this.tocar(comp ? bornesDe(comp) : [fio!.de, fio!.para], () => {
      delete alvo.defeito;
      if (comp) Object.assign(comp.estado, { queimado: false, calor: 0 });
      this.trocas++;
    });
  }

  trocarFusivel(id: string): Resposta {
    const estado = this.componente(id)?.estado;
    if (!estado?.queimado) return nao('Esse fusível está bom.');
    if (estado.ligado) return nao('Abra a chave antes de trocar o fusível.');
    if (estado.cadeado) return nao('Tire o cadeado para abrir a tampa do fusível.');
    estado.queimado = false;
    this.mudou();
    return ok();
  }

  private tirarFios(qual: (f: Fio) => boolean) {
    for (let i = this.circuito.fios.length - 1; i >= 0; i--) {
      if (qual(this.circuito.fios[i]!)) this.circuito.fios.splice(i, 1);
    }
  }

  /** Confere a segurança antes de deixar encostar nos bornes. */
  private tocar(bornes: string[], fazer: () => string | void): Resposta {
    const servico = this.servico();
    let religado = false;
    if (servico.desligado && !servico.bloqueado && this.fase.alguemReliga && this.toquesSemCadeado > 0) {
      for (const id of this.alimentadores) Object.assign(this.componente(id)!.estado, { ligado: true, desarmado: false });
      this.reiniciarServico();
      religado = true;
    }
    const maior = Math.max(...bornes.map((b) => tensaoDeToque(this.circuito, b)));
    if (maior > TENSAO_PERIGOSA) {
      this.mudou();
      return { ok: false, ocorrencia: this.registrar(religado ? 'choque-religaram' : 'choque', { tensao: volts(maior) }) };
    }
    if (religado) {
      this.mudou();
      return { ok: false, ocorrencia: this.registrar('religaram') };
    }

    let falta: Codigo | null = null;
    if (!servico.desligado) falta = 'mexeu-energizado';
    else if (!servico.bloqueado) falta = 'faltou-bloquear';
    else if (!servico.testado) falta = 'faltou-testar';
    if (servico.desligado && !servico.bloqueado) this.toquesSemCadeado++;

    const id = fazer();
    this.mudou();
    const resposta = ok(id ? { id } : {});
    if (falta && !this.avisadas.has(falta)) {
      this.avisadas.add(falta);
      const motivo = this.ehRede ? 'o ponto não estava energizado' : '12 V é pouco para atravessar a pele seca';
      resposta.ocorrencia = this.registrar(falta, { motivo });
    }
    return resposta;
  }

  // ---------- desligar, bloquear, testar, energizar ----------

  private reiniciarServico() {
    this.medidas.clear();
    this.avisadas.clear();
    this.toquesSemCadeado = 0;
  }

  /** Aciona um interruptor, disjuntor ou chave. Operar pelo comando é seguro. */
  operar(id: string): Resposta {
    const comp = this.componente(id);
    if (!comp) return nao('Essa peça não existe mais.');
    const { estado } = comp;
    if (comp.tipo === 'interruptor') {
      estado.fechado = !estado.fechado;
    } else if (ehProtecao(comp.tipo)) {
      if (estado.cadeado) return nao('Está com cadeado. Tire o cadeado antes de ligar.');
      const ligar = !estado.ligado;
      Object.assign(estado, { ligado: ligar, desarmado: false, calor: 0 });
      if (ligar) this.reiniciarServico();
    } else {
      return nao('Essa peça não tem comando.');
    }
    this.mudou();
    return ok();
  }

  desligar(): Resposta {
    const comp = this.componente(this.idDoServico);
    if (!comp) return nao('Esta fase não tem disjuntor.');
    if (!comp.estado.ligado) return nao('Já está desligado.');
    return this.operar(comp.id);
  }

  bloquear(): Resposta {
    const abertos = this.circuito.componentes.filter((c) => ehProtecao(c.tipo) && !c.estado.ligado && !c.estado.cadeado);
    if (!abertos.length) return nao(this.temCadeado ? 'O cadeado já está no lugar.' : 'Desligue antes de pôr o cadeado.');
    for (const c of abertos) c.estado.cadeado = true;
    return ok();
  }

  desbloquear(): Resposta {
    if (!this.temCadeado) return nao('Não há cadeado.');
    for (const c of this.circuito.componentes) delete c.estado.cadeado;
    return ok();
  }

  energizar(): Resposta {
    if (this.temCadeado) return nao('Tire o seu cadeado antes de energizar.');
    const protecoes = this.circuito.componentes.filter((c) => ehProtecao(c.tipo));
    if (protecoes.some((c) => c.estado.queimado)) return nao('O fusível está queimado. Toque na chave para trocar.');
    for (const c of protecoes) Object.assign(c.estado, { ligado: true, desarmado: false, calor: 0 });
    this.reiniciarServico();
    this.mudou();
    return ok();
  }

  /** O jogador leu uma tensão. Se foi nos pontos certos e deu zero, vale como teste. */
  registrarMedida(a: string, b: string, valor: number): { valeu: boolean; aindaVivo: boolean } {
    const referencia = this.referencias.find(
      (r) =>
        (this.mesmoPonto(a, this.ponto) && this.mesmoPonto(b, r)) ||
        (this.mesmoPonto(b, this.ponto) && this.mesmoPonto(a, r)),
    );
    if (!referencia) return { valeu: false, aindaVivo: false };
    const zero = Math.abs(valor) < 1;
    const valeu = zero && this.servico().desligado;
    if (valeu) this.medidas.add(referencia);
    return { valeu, aindaVivo: !zero };
  }

  medidaFeita(referencia: string): boolean {
    return this.medidas.has(referencia);
  }

  // ---------- o tempo passa ----------

  private mudou() {
    this.tempoParado = 0;
    this.jaExplicou = false;
    this.solucao = resolver(this.circuito);
  }

  private registrar(codigo: Codigo, dados: Record<string, string> = {}, alvo?: string): Ocorrencia {
    const conceito = EXPLICACOES[codigo].conceito ?? this.fase.conceito;
    const ocorrencia: Ocorrencia = { codigo, conceito, dados, ...(alvo ? { alvo } : {}) };
    this.ocorrencias.push(ocorrencia);
    if (conceito === 'seguranca') this.falhasDeSeguranca.add(codigo);
    return ocorrencia;
  }

  /** Título e texto prontos para mostrar, com o texto próprio da fase quando houver. */
  explicar(o: Ocorrencia): { titulo: string; texto: string } {
    const padrao = EXPLICACOES[o.codigo];
    const texto = this.fase.explicacoes?.[o.codigo] ?? padrao.texto;
    return { titulo: padrao.titulo, texto: preencher(texto, o.dados) };
  }

  passo(dt: number): Passagem {
    this.solucao = resolver(this.circuito);
    const eventos = avancar(this.circuito, this.solucao, dt);
    const saida: Passagem = { ocorrencias: [], eventos, avisos: [], concluiu: false };
    if (eventos.length) {
      this.mudou();
      this.jaExplicou = true;
      if (this.podeTrocar) {
        if (eventos.some((e) => e.tipo === 'desarmou')) saida.avisos.push('O disjuntor desarmou.');
      } else {
        saida.ocorrencias = eventos.map((e) => this.explicarEvento(e));
      }
      return saida;
    }

    this.tempoParado += dt;
    if (this.concluida || !this.energizado) return saida;
    // Algo está esquentando e vai desarmar ou queimar: a consequência vem antes da explicação.
    if (this.circuito.componentes.some((c) => (c.estado.calor ?? 0) > 0)) return saida;

    if (this.objetivosDeMedida(this.circuito)) {
      const falha = this.fase.objetivos.map((o) => this.falhaDeComportamento(o)).find(Boolean);
      if (!falha && this.tempoParado >= CONFIRMAR) {
        this.concluida = true;
        saida.concluiu = true;
        if (this.fase.seguranca?.includes('interruptor-na-fase') && !this.interruptorCortaFase()) {
          saida.ocorrencias.push(this.registrar('interruptor-no-neutro'));
        }
      } else if (falha) {
        this.explicarUmaVez(saida, () => this.registrar(falha));
      }
    } else {
      this.explicarUmaVez(saida, () => this.diagnosticar(saida));
    }
    return saida;
  }

  private explicarUmaVez(saida: Passagem, criar: () => Ocorrencia | null) {
    if (this.jaExplicou || this.podeTrocar || this.tempoParado < DIAGNOSTICAR) return;
    this.jaExplicou = true;
    const ocorrencia = criar();
    if (ocorrencia) saida.ocorrencias.push(ocorrencia);
  }

  private explicarEvento(e: Evento): Ocorrencia {
    const nominais = this.componente(e.alvo)!;
    if (e.tipo === 'lampada-queimou') {
      return this.registrar(e.tipo, { nominal: dePlaca(nominais.tensao ?? 127), tensao: volts(e.tensao) }, e.alvo);
    }
    const dados = { corrente: amperes(e.corrente), nominal: numero(nominais.corrente ?? 10, 0) };
    if (e.causa === 'sobrecarga') this.pedidoErrado = true;
    const codigo: Codigo = e.tipo === 'desarmou' ? e.causa : `fusivel-${e.causa}`;
    return this.registrar(codigo, dados, e.alvo);
  }

  // ---------- objetivos ----------

  private alvos(c: Circuito, em: string): Componente[] {
    return c.componentes.filter((x) => x.id === em || x.tipo === em);
  }

  private leituras(c: Circuito, o: Extract<Objetivo, { medir: string }>) {
    const s = resolver(c);
    return this.alvos(c, o.em).map((comp) => {
      const [a, b] = bornesDe(comp);
      const corrente = modulo(s.correnteComponente(comp.id));
      const valor = o.medir === 'tensao' ? tensaoEntre(s, a!, b!) : corrente;
      return { comp, corrente, valor, dentro: corrente > 0.001 && valor >= o.min && valor <= o.max };
    });
  }

  private objetivosDeMedida(c: Circuito): boolean {
    const medidas = this.fase.objetivos.filter((o) => 'medir' in o);
    return medidas.every((o) => {
      const leituras = this.leituras(c, o);
      const boas = leituras.filter((l) => l.dentro).length;
      const ruins = leituras.filter((l) => !l.dentro && l.corrente > 0.001).length;
      return boas >= (o.quantidade ?? 1) && ruins === 0;
    });
  }

  private falhaDeComportamento(o: Objetivo): Codigo | null {
    if (!('comportamento' in o)) return null;
    const aberto = comInterruptores(this.circuito, false);
    const s = resolver(aberto);
    const apaga = this.alvos(aberto, o.em).every(
      (x) => tensaoEntre(s, `${x.id}.a`, `${x.id}.b`) < (x.tensao ?? 127) * 0.05,
    );
    return apaga ? null : 'sem-interruptor';
  }

  /** Com os interruptores abertos, nenhuma lâmpada pode continuar com tensão perigosa. */
  private interruptorCortaFase(): boolean {
    const aberto = comInterruptores(this.circuito, false);
    return this.alvos(aberto, 'lampada').every((l) =>
      bornesDe(l).every((b) => tensaoDeToque(aberto, b) < TENSAO_PERIGOSA),
    );
  }

  private diagnosticar(saida: Passagem): Ocorrencia | null {
    for (const o of this.fase.objetivos) {
      if (!('medir' in o)) continue;
      const leituras = this.leituras(this.circuito, o);
      const vivas = leituras.filter((l) => l.corrente > 0.001);
      const boas = leituras.filter((l) => l.dentro);
      if (!vivas.length) {
        const fechado = this.leituras(comInterruptores(this.circuito, true), o);
        if (fechado.some((l) => l.corrente > 0.001)) {
          saida.avisos.push('O circuito está energizado. Toque no interruptor para fechar o contato.');
          return null;
        }
        return this.registrar('circuito-aberto');
      }
      const baixa = vivas.find((l) => l.valor < o.min);
      const alta = vivas.find((l) => l.valor > o.max);
      const pedida = dePlaca((o.min + o.max) / 2);
      if (o.medir === 'corrente' && (baixa || alta)) {
        this.pedidoErrado = true;
        const corrente = amperes((baixa ?? alta)!.valor);
        return this.registrar(baixa ? 'corrente-baixa' : 'corrente-alta', { corrente, pedida });
      }
      if (baixa) {
        return this.registrar('lampada-fraca', {
          tensao: volts(baixa.valor),
          nominal: dePlaca(baixa.comp.tensao ?? 127),
        });
      }
      if (boas.length < (o.quantidade ?? 1)) {
        return this.registrar('falta-carga', { acesas: String(boas.length), total: String(o.quantidade ?? 1) });
      }
    }
    return null;
  }

  /** Depois de um valor errado, sorteia outro pedido que a montagem atual ainda não atende. */
  mudarPedido(): boolean {
    if (!this.fase.mudaAoErrar || !this.pedidoErrado) return false;
    this.pedidoErrado = false;
    const outras = (this.original.variacoes ?? [])
      .map((_, i) => i)
      .filter((i) => {
        if (i === this.variacao) return false;
        const candidata = aplicarVariacao(this.original, i).objetivos;
        return !candidata.every((o) => !('medir' in o) || this.leituras(this.circuito, o).some((l) => l.dentro));
      });
    if (!outras.length) return false;
    this.variacao = outras[Math.floor(this.sorteio() * outras.length)]!;
    this.fase = aplicarVariacao(this.original, this.variacao);
    this.mudou();
    return true;
  }
}
