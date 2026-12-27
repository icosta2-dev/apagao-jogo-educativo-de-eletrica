import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import '@fontsource/saira-stencil-one/latin-400.css';
import '@fontsource/share-tech-mono/latin-400.css';
import './estilo.css';
import { catalogo } from './dados.ts';
import { abrirCaderno } from './interface/caderno.ts';
import { dialogo } from './interface/dialogos.ts';
import { estrelas, h, trocarFilhos } from './interface/dom.ts';
import { Partida, telaDeResultado, type Contexto } from './interface/partida.ts';
import { iniciarJogo, type Jogo } from './jogo/jogo.ts';
import {
  carregar,
  concluirRevisao,
  contar,
  liberada,
  proximaRevisao,
  registrarErro,
  registrarResultado,
  salvar,
  type Progresso,
} from './progresso/progresso.ts';
import { BAIRROS } from './regras/catalogo.ts';
import type { Fase } from './regras/fase.ts';

const buscar = <T extends HTMLElement>(id: string) => document.querySelector<T>(`#${id}`)!;

/** Alguns navegadores bloqueiam o armazenamento e dão erro só de tocar nele. */
function abrirArmazem(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const armazem = abrirArmazem();
const inicial = carregar(armazem);
let progresso: Progresso = inicial.progresso;
let partida: Partida | null = null;
let jogo: Jogo;

const ordem = catalogo.fases.map((f) => f.id);
const resolvida = (id: string) => contar(progresso.fases[id]) > 0;
const aberta = (id: string) => liberada(progresso, ordem, id);

/** "Casa 2": o número é a posição da fase no bairro. */
function etiqueta(fase: Fase): string {
  const bairro = BAIRROS.find((b) => b.id === fase.bairro)!;
  return `${bairro.nome} ${catalogo.fases.filter((f) => f.bairro === fase.bairro).indexOf(fase) + 1}`;
}

function nomeDaFase(id: string): string {
  const fase = catalogo.fases.find((f) => f.id === id);
  return fase ? `${etiqueta(fase)} (${fase.titulo})` : 'a fase deste assunto';
}

function avisar(texto: string) {
  buscar('avisos').textContent = texto;
  buscar('avisos').hidden = false;
}

const SEM_GUARDAR = 'Este navegador não deixa guardar o progresso. Ele vale só até você fechar esta página.';

function guardar(novo: Progresso) {
  progresso = novo;
  if (!salvar(armazem, progresso)) avisar(SEM_GUARDAR);
}

// ---------- mapa ----------

function mostrarMapa(acender?: string) {
  partida?.fechar();
  partida = null;
  document.body.dataset.tela = 'mapa';
  desenharTrilho();
  const topo = buscar('topo-do-mapa').offsetHeight;
  jogo.mapa.bordas = { cima: topo * 0.6, baixo: buscar('trilho').offsetHeight };
  const atual = proximaFase();
  jogo.mapa.atualizar(
    catalogo.fases
      .filter((f) => f.bairro === 'casa')
      .map((f, i) => ({ id: f.id, numero: i + 1, situacao: resolvida(f.id) ? 'resolvida' : aberta(f.id) ? 'aberta' : 'fechada' })),
    atual?.id ?? null,
  );
  jogo.mostrar('mapa');
  jogo.mapa.enquadrar();
  if (acender) void jogo.mapa.acender(acender);
}

const proximaFase = () => catalogo.fases.find((f) => aberta(f.id) && !resolvida(f.id));

function desenharTrilho() {
  const atual = proximaFase();
  const luzes = catalogo.fases.filter((f) => resolvida(f.id)).length;
  buscar('resumo').textContent = atual
    ? luzes
      ? `${luzes} de ${catalogo.fases.length} casas com luz`
      : 'A cidade está no escuro. Comece pela Casa 1.'
    : 'Todas as casas estão com luz. A Padaria vem a seguir.';
  const problemas = buscar('problemas');
  problemas.hidden = !catalogo.problemas.length;
  problemas.textContent = catalogo.problemas.length === 1 ? '1 fase com erro' : `${catalogo.problemas.length} fases com erro`;

  const trilho = buscar('trilho');
  const modulos = catalogo.fases.map((f) => {
      const situacao = resolvida(f.id) ? 'resolvida' : aberta(f.id) ? 'aberta' : 'fechada';
      return h(
        'button',
        {
          type: 'button',
          class: `modulo ${situacao} ${f === atual ? 'atual' : ''}`,
          'data-fase': f.id,
          disabled: situacao === 'fechada',
          onclick: () => void abrirFase(f.id),
        },
        h('span', { class: 'alavanca' }),
        h('span', { class: 'numero' }, etiqueta(f)),
        h('span', { class: 'nome' }, f.titulo),
        situacao === 'resolvida'
          ? estrelas(progresso.fases[f.id]!)
          : h('span', { class: 'estado' }, situacao === 'aberta' ? 'Jogar' : 'Resolva a anterior'),
      );
    });
  trocarFilhos(trilho, h('div', { class: 'trilho-din' }, ...modulos));
  trilho.querySelector('.atual')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}

// ---------- partidas ----------

function comecar(fase: Fase, contexto: Contexto) {
  partida?.fechar();
  document.body.dataset.tela = 'bancada';
  jogo.mostrar('bancada');
  partida = new Partida(jogo.bancada, fase, contexto);
}

async function abrirFase(id: string) {
  const fase = catalogo.fases.find((f) => f.id === id);
  if (!fase || !aberta(id)) return;
  const conceito = proximaRevisao(progresso, id, catalogo.chamados.keys());
  if (conceito) {
    const chamado = catalogo.chamados.get(conceito)!;
    const origem = progresso.pendencias.find((p) => p.conceito === conceito)!.origem;
    const escolha = await dialogo(
      'ficha',
      'Chamado rápido',
      [
        h('p', {}, h('b', {}, `${chamado.titulo}. `), `É um desafio curto sobre algo que deu errado em ${nomeDaFase(origem)}.`),
        h('p', {}, 'Acertando de primeira, o assunto sai da sua lista.'),
      ],
      [
        { texto: 'Atender', valor: 'atender', principal: true },
        { texto: 'Deixar para depois', valor: 'depois' },
      ],
    );
    if (escolha === 'atender') return jogarChamado(chamado, conceito, fase);
  }
  jogarFase(fase);
}

function jogarFase(fase: Fase) {
  comecar(fase, {
    etiqueta: etiqueta(fase),
    chamado: false,
    aoErrar: (o) => guardar(registrarErro(progresso, o.conceito, fase.id)),
    aoConcluir: async (sessao) => {
      const antes = contar(progresso.fases[fase.id]);
      const ganhas = sessao.estrelas();
      guardar(registrarResultado(progresso, fase.id, ganhas));
      const seguinte = catalogo.fases[ordem.indexOf(fase.id) + 1];
      const recorde = antes > contar(ganhas) ? [h('p', { class: 'nota' }, `Seu melhor resultado aqui continua sendo ${antes} estrelas.`)] : [];
      const escolha = await dialogo('ficha larga', contar(ganhas) === 3 ? 'Luz de volta, serviço completo' : 'Luz de volta', telaDeResultado(sessao, recorde), [
        { texto: seguinte ? 'Ver o mapa' : 'Voltar ao mapa', valor: 'mapa', principal: true },
        { texto: 'Jogar de novo', valor: 'repetir' },
      ]);
      if (escolha === 'repetir') jogarFase(fase);
      else mostrarMapa(antes === 0 ? fase.id : undefined);
    },
  });
}

function jogarChamado(chamado: Fase, conceito: string, destino: Fase) {
  let errou = false;
  comecar(chamado, {
    etiqueta: 'Chamado rápido',
    chamado: true,
    aoErrar: (o) => {
      if (o.conceito === conceito) errou = true;
      else guardar(registrarErro(progresso, o.conceito, destino.id));
    },
    aoConcluir: async () => {
      guardar(concluirRevisao(progresso, conceito, !errou, destino.id));
      await dialogo(
        'ficha',
        errou ? 'Chamado resolvido' : 'Acertou de primeira',
        [
          h('p', {}, errou ? 'Deu certo, mas com erro no caminho. Este assunto volta mais tarde.' : 'Este assunto saiu da sua lista de revisão.'),
          chamado.aoConcluir ? h('p', {}, chamado.aoConcluir) : null,
        ],
        [{ texto: `Ir para ${etiqueta(destino)}`, valor: 'ok', principal: true }],
      );
      jogarFase(destino);
    },
  });
}

// ---------- botões gerais ----------

buscar('voltar').addEventListener('click', () => mostrarMapa());
buscar('recomecar').addEventListener('click', () => partida?.recomecar());
document.querySelectorAll('.abre-caderno').forEach((b) => b.addEventListener('click', () => void abrirCaderno(resolvida, nomeDaFase)));
buscar('problemas').addEventListener('click', () => {
  void dialogo('ficha larga', 'Fases que não abriram', [
    h('p', {}, 'Estes arquivos têm erro e ficaram de fora. O resto do jogo funciona normalmente.'),
    ...catalogo.problemas.map((p) =>
      h('div', {}, h('b', {}, p.arquivo.replace(/^\//, '')), h('ul', {}, ...p.erros.map((e) => h('li', {}, e)))),
    ),
  ]);
});

async function abrir() {
  await document.fonts.ready;
  jogo = await iniciarJogo(buscar('palco'));
  jogo.mapa.aoEscolher = (id) => void abrirFase(id);
  if (inicial.aviso === 'corrompido') avisar('O progresso salvo neste aparelho estava danificado. O jogo recomeçou do zero.');
  if (inicial.aviso === 'sem-armazenamento') avisar(SEM_GUARDAR);
  mostrarMapa();

  // `?fase=id` abre uma fase direto, para testar um arquivo novo sem jogar as anteriores.
  const direta = catalogo.fases.find((f) => f.id === new URLSearchParams(location.search).get('fase'));
  if (direta) jogarFase(direta);

  // Usado só pelos testes no navegador: diz onde cada coisa está na tela.
  Object.assign(window, {
    apagao: {
      onde: (id: string) => jogo.bancada.ondeEsta(id),
      quadrado: (x: number, y: number) => jogo.bancada.quadradoNaTela(x, y),
      ondeNoMapa: (id: string) => jogo.mapa.ondeEsta(id),
      sessao: () => partida?.sessao ?? null,
    },
  });
}

abrir().catch((erro: unknown) => {
  console.error(erro);
  const el = buscar('abrindo');
  document.body.dataset.tela = 'abrindo';
  el.classList.add('erro');
  el.textContent = 'O jogo não conseguiu abrir neste navegador. Atualize o navegador ou tente no Chrome, no Edge ou no Firefox.';
});
