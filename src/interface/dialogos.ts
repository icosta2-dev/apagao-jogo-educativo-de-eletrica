import { h } from './dom.ts';

export interface Botao {
  texto: string;
  valor: string;
  principal?: boolean;
}

/** Abre um diálogo e devolve o valor do botão escolhido. Esc equivale ao último botão. */
export function dialogo(
  classe: string,
  titulo: string,
  conteudo: (Node | string | null | false)[],
  botoes: Botao[] = [{ texto: 'Fechar', valor: 'fechar', principal: true }],
): Promise<string> {
  return new Promise((pronto) => {
    const fechar = (valor: string) => {
      caixa.close();
      caixa.remove();
      pronto(valor);
    };
    const caixa = h(
      'dialog',
      { class: `dialogo ${classe}`, 'aria-label': titulo },
      h('h2', {}, titulo),
      h('div', { class: 'corpo' }, ...conteudo),
      h(
        'div',
        { class: 'acoes' },
        ...botoes.map((b) =>
          h('button', { type: 'button', class: b.principal ? 'botao principal' : 'botao', 'data-valor': b.valor, onclick: () => fechar(b.valor) }, b.texto),
        ),
      ),
    );
    caixa.addEventListener('cancel', (e) => {
      e.preventDefault();
      fechar(botoes.at(-1)!.valor);
    });
    document.body.append(caixa);
    caixa.showModal();
    caixa.querySelector<HTMLButtonElement>('.principal')?.focus();
  });
}

let relogio = 0;

/** Recado curto que some sozinho. */
export function recado(texto: string, tipo: 'normal' | 'bom' | 'alerta' = 'normal') {
  const el = document.querySelector<HTMLElement>('#recado')!;
  el.textContent = texto;
  el.className = `recado visivel ${tipo}`;
  clearTimeout(relogio);
  relogio = window.setTimeout(() => el.classList.remove('visivel'), 2200 + texto.length * 45);
}
