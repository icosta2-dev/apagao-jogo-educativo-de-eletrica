import { paginas, simplificacoes, type Pagina } from '../dados.ts';
import { h, trocarFilhos } from './dom.ts';
import { SIMBOLOS, simboloSvg } from './simbolos.ts';

/** Em uma conta, as grandezas ficam em itálico, como nos livros. */
const formula = (f: string) => {
  const texto = f.replace(/[&<>]/g, '');
  return h('p', { class: 'formula', html: f.includes('=') ? texto.replace(/([VIR])/g, '<i>$1</i>') : texto });
};

function folha(p: Pagina): Node[] {
  return [
    h('h3', {}, p.titulo),
    ...p.resumo.map((t) => h('p', {}, t)),
    h('div', { class: 'formulas' }, ...p.formulas.map(formula)),
    h('p', { class: 'legenda' }, p.legenda),
    h(
      'div',
      { class: 'simbolos' },
      ...p.simbolos.map((s) => h('figure', {}, h('span', { html: simboloSvg(s) }), h('figcaption', {}, SIMBOLOS[s]!.nome))),
    ),
    h('p', { class: 'vida-real' }, h('b', {}, 'Na vida real: '), p.naVidaReal),
  ];
}

export const listaDeSimplificacoes = (filtro: (quando: string) => boolean = () => true): HTMLElement =>
  h(
    'dl',
    { class: 'simplificacoes' },
    ...simplificacoes
      .filter((s) => filtro(s.quando))
      .flatMap((s) => [h('dt', {}, `≈ ${s.jogo}`), h('dd', {}, h('b', {}, 'Na realidade: '), s.real)]),
  );

/** Abre o caderno. Páginas de fases ainda não resolvidas ficam em branco. */
export function abrirCaderno(resolvida: (fase: string) => boolean, nomeDaFase: (id: string) => string, pagina?: string): Promise<void> {
  return new Promise((pronto) => {
    const miolo = h('article', { class: 'folha', tabindex: '0' });
    const indice = h('nav', { class: 'indice', 'aria-label': 'Páginas do caderno' });
    const itens = [
      ...paginas.map((p) => ({
        id: p.id,
        titulo: p.titulo,
        aberta: resolvida(p.abreCom),
        montar: () => folha(p),
        falta: `Esta página abre quando você resolver ${nomeDaFase(p.abreCom)}.`,
      })),
      {
        id: 'simplificacoes',
        titulo: '≈ O que o jogo simplifica',
        aberta: true,
        montar: () => [h('h3', {}, 'O que o jogo simplifica'), listaDeSimplificacoes()],
        falta: '',
      },
    ];
    const abrir = (id: string) => {
      const item = itens.find((i) => i.id === id)!;
      trocarFilhos(miolo, ...(item.aberta ? item.montar() : [h('h3', {}, 'Página em branco'), h('p', {}, item.falta)]));
      miolo.scrollTop = 0;
      for (const b of indice.children) b.setAttribute('aria-current', String((b as HTMLElement).dataset.id === id));
    };
    indice.append(
      ...itens.map((i) =>
        h('button', { type: 'button', 'data-id': i.id, class: i.aberta ? '' : 'fechada', onclick: () => abrir(i.id) }, i.aberta ? i.titulo : 'Em branco'),
      ),
    );
    const caixa = h(
      'dialog',
      { class: 'caderno', 'aria-label': 'Caderno' },
      h('header', {}, h('h2', {}, 'Caderno'), h('button', { type: 'button', class: 'botao', onclick: () => caixa.close() }, 'Fechar')),
      h('div', { class: 'paginas' }, indice, miolo),
    );
    caixa.addEventListener('close', () => {
      caixa.remove();
      pronto();
    });
    document.body.append(caixa);
    abrir(pagina ?? itens.find((i) => i.aberta)!.id);
    caixa.showModal();
  });
}
