/** Símbolos no padrão IEC 60617, usados no caderno. */
const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
const letra = (t: string) => `<text x="50" y="38" text-anchor="middle" font-size="22" font-weight="600" fill="currentColor">${t}</text>`;

export const SIMBOLOS: Record<string, { nome: string; svg: string }> = {
  lampada: { nome: 'Lâmpada', svg: `<g ${S}><path d="M4 30H34M66 30H96"/><circle cx="50" cy="30" r="16"/><path d="M38.7 18.7L61.3 41.3M61.3 18.7L38.7 41.3"/></g>` },
  resistencia: { nome: 'Resistor', svg: `<g ${S}><path d="M4 30H28M72 30H96"/><rect x="28" y="21" width="44" height="18"/></g>` },
  interruptor: { nome: 'Interruptor', svg: `<g ${S}><path d="M4 34H34L64 16M66 34H96"/></g>` },
  disjuntor: { nome: 'Disjuntor', svg: `<g ${S}><path d="M4 34H34L64 16M66 34H96M61 29L71 39M71 29L61 39"/></g>` },
  fusivel: { nome: 'Fusível', svg: `<g ${S}><path d="M4 30H96"/><rect x="28" y="21" width="44" height="18"/></g>` },
  bateria: { nome: 'Bateria', svg: `<g ${S}><path d="M4 30H44M56 30H96M44 12V48"/><path d="M56 21V39" stroke-width="5"/></g>` },
  terra: { nome: 'Terra', svg: `<g ${S}><path d="M50 6V28M30 28H70M37 37H63M44 46H56"/></g>` },
  voltimetro: { nome: 'Voltímetro', svg: `<g ${S}><path d="M4 30H32M68 30H96"/><circle cx="50" cy="30" r="18"/></g>${letra('V')}` },
  amperimetro: { nome: 'Amperímetro', svg: `<g ${S}><path d="M4 30H32M68 30H96"/><circle cx="50" cy="30" r="18"/></g>${letra('A')}` },
};

export const simboloSvg = (id: string): string => `<svg viewBox="0 0 100 60" aria-hidden="true">${SIMBOLOS[id]?.svg ?? ''}</svg>`;
