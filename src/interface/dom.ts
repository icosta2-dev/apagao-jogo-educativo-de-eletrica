type Filho = Node | string | null | undefined | false;
type Props = Partial<Record<`on${string}`, (e: never) => void>> & {
  class?: string;
  html?: string;
  disabled?: boolean;
  [atributo: string]: unknown;
};

/** Cria um elemento. `on*` vira ouvinte, `html` é só para SVG gerado pelo próprio jogo. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...filhos: Filho[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [nome, valor] of Object.entries(props)) {
    if (valor === undefined || valor === null || valor === false) continue;
    if (nome.startsWith('on')) el.addEventListener(nome.slice(2), valor as EventListener);
    else if (nome === 'html') el.innerHTML = String(valor);
    else el.setAttribute(nome, valor === true ? '' : String(valor));
  }
  el.append(...filhos.filter((f): f is Node | string => f !== null && f !== undefined && f !== false));
  return el;
}

export function trocarFilhos(el: Element, ...filhos: Filho[]) {
  el.replaceChildren(...filhos.filter((f): f is Node | string => f !== null && f !== undefined && f !== false));
}

const ESTRELA = 'M12 1.8l3.1 6.5 7.1.9-5.2 4.9 1.3 7.1L12 17.7l-6.3 3.5L7 14.1 1.8 9.2l7.1-.9z';

export function estrelas(valores: readonly boolean[], classe = ''): HTMLElement {
  const total = valores.filter(Boolean).length;
  return h('span', {
    class: `estrelas ${classe}`,
    role: 'img',
    'aria-label': `${total} de 3 estrelas`,
    html: valores.map((v) => `<svg viewBox="0 0 24 24" class="${v ? 'cheia' : ''}"><path d="${ESTRELA}"/></svg>`).join(''),
  });
}
