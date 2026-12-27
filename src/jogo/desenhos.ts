import type { Componente } from '../simulador/circuito.ts';
import { numero } from '../regras/explicacoes.ts';
import { FORMAS } from '../regras/geometria.ts';
import type { Nominais } from '../regras/fase.ts';

/** Pixels de mundo por quadrado da bancada. */
export const U = 40;

export interface Desenho {
  /** Identifica o desenho: mesmo texto, mesma figura. */
  chave: string;
  largura: number;
  altura: number;
  svg: string;
}

const FONTE = `font-family="Barlow Semi Condensed, Arial Narrow, sans-serif"`;

const DEFS = `<defs>
<linearGradient id="marfim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbf8ee"/><stop offset="1" stop-color="#d9d3c0"/></linearGradient>
<linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d5dad5"/><stop offset="1" stop-color="#959c98"/></linearGradient>
<linearGradient id="latao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3d58a"/><stop offset=".5" stop-color="#c69a45"/><stop offset="1" stop-color="#8a6526"/></linearGradient>
<linearGradient id="cobre" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0a878"/><stop offset=".5" stop-color="#c46f3e"/><stop offset="1" stop-color="#80411f"/></linearGradient>
<linearGradient id="preto" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c4448"/><stop offset="1" stop-color="#171c1f"/></linearGradient>
<radialGradient id="vidro" cx=".36" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".35" stop-color="#dfeeee" stop-opacity=".5"/><stop offset="1" stop-color="#8fb0b2" stop-opacity=".55"/></radialGradient>
<radialGradient id="fuligem" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#14100d" stop-opacity=".95"/><stop offset=".7" stop-color="#2b231d" stop-opacity=".85"/><stop offset="1" stop-color="#5a4f45" stop-opacity=".6"/></radialGradient>
<radialGradient id="aceso" cx=".5" cy=".48" r=".62"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#fff3c4"/><stop offset="1" stop-color="#ffc65c" stop-opacity=".9"/></radialGradient>
<linearGradient id="porcelana" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfd4d2"/></linearGradient>
</defs>`;

const texto = (x: number, y: number, t: string, tam: number, cor: string, peso = 600, ancora = 'middle') =>
  `<text x="${x}" y="${y}" ${FONTE} font-size="${tam}" font-weight="${peso}" fill="${cor}" text-anchor="${ancora}">${t}</text>`;

const parafuso = (x: number, y: number, r: number, cor = 'url(#latao)') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${cor}" stroke="#4b3a1a" stroke-width="1.2"/><path d="M${x - r * 0.6} ${y - r * 0.35}L${x + r * 0.6} ${y + r * 0.35}" stroke="#4b3a1a" stroke-width="${r * 0.28}"/>`;

const sombra = (x: number, y: number, w: number, h: number, r: number) =>
  `<rect x="${x + 5}" y="${y + 8}" width="${w}" height="${h}" rx="${r}" fill="#04100f" opacity=".38"/>`;

const etiqueta = (x: number, y: number, t: string, tam = 15) => {
  const w = t.length * tam * 0.5 + 14;
  return `<rect x="${x - w / 2}" y="${y - tam * 0.82}" width="${w}" height="${tam * 1.35}" rx="2" fill="#f7efd9" stroke="#b7a877" stroke-width="1"/>${texto(x, y + tam * 0.32, t, tam, '#2b2416')}`;
};

function quadro(tensao: number): string {
  const barra = (y: number, cor: string, nome: string, letra: string) => `
    <rect x="-80" y="${y - 20}" width="160" height="40" rx="5" fill="${cor}"/>
    <rect x="-52" y="${y - 9}" width="126" height="18" rx="2" fill="url(#latao)" stroke="#6b4f1f"/>
    ${[60, 28, -4, -36].map((x) => parafuso(x, y, 8)).join('')}
    ${texto(-66, y + 7, letra, 20, '#fff', 700)}
    ${texto(-80, y - 25, nome, 14, '#38413f', 600, 'start')}`;
  return `${sombra(-100, -260, 200, 520, 8)}
    <rect x="-100" y="-260" width="200" height="520" rx="8" fill="url(#metal)" stroke="#6f7773" stroke-width="2"/>
    <rect x="-90" y="-250" width="180" height="248" rx="5" fill="#59625f"/>
    <rect x="-90" y="-250" width="180" height="12" rx="5" fill="#3f4745"/>
    <rect x="-86" y="-150" width="172" height="28" fill="#c4cbca" stroke="#8b9391"/>
    ${[-72, -40, -8, 24, 56].map((x) => `<rect x="${x}" y="-141" width="18" height="10" rx="5" fill="#59625f"/>`).join('')}
    ${[-88, 88].flatMap((x) => [-250, 250].map((y) => parafuso(x, y, 5, '#a7aeab'))).join('')}
    <g transform="translate(-58 16)"><path d="M0 -15L17 14H-17Z" fill="#ffd23f" stroke="#26221a" stroke-width="2.4" stroke-linejoin="round"/><path d="M2 -6L-4 4H1L-2 11L6 1H1Z" fill="#26221a"/></g>
    ${texto(-34, 22, `${tensao} V  60 Hz`, 18, '#2c3433', 600, 'start')}
    ${barra(76, '#2f86c4', 'NEUTRO', 'N')}
    ${barra(184, '#2f8f55', 'TERRA', 'T')}`;
}

function disjuntor(n: Nominais, c: Componente['estado']): string {
  const ligado = c.ligado;
  return `${sombra(-34, -74, 68, 148, 4)}
    <rect x="-34" y="-74" width="68" height="148" rx="4" fill="url(#marfim)" stroke="#a49c84" stroke-width="1.5"/>
    <rect x="-34" y="-40" width="68" height="80" fill="#fffdf5" stroke="#c9c1a9"/>
    <circle cx="0" cy="-57" r="9" fill="#3a3a35"/><circle cx="0" cy="57" r="9" fill="#3a3a35"/>
    <rect x="-13" y="-30" width="26" height="54" rx="3" fill="#24282a"/>
    ${
      ligado
        ? '<rect x="-11" y="-28" width="22" height="24" rx="2" fill="#4b5357"/><rect x="-11" y="-28" width="22" height="5" fill="#7b868b"/><rect x="-11" y="2" width="22" height="20" fill="#d5402b"/><path d="M0 6V18" stroke="#fff" stroke-width="3"/>'
        : '<rect x="-11" y="-2" width="22" height="24" rx="2" fill="#4b5357"/><rect x="-11" y="17" width="22" height="5" fill="#7b868b"/><rect x="-11" y="-28" width="22" height="22" fill="#2f8f55"/><circle cx="0" cy="-17" r="5.5" fill="none" stroke="#fff" stroke-width="2.6"/>'
    }
    ${texto(0, 37, `C${numero(n.corrente ?? 10, 0)}`, 14, '#2b2b26', 700)}`;
}

function seccionadora(n: Nominais, c: Componente['estado']): string {
  const fusivel = c.queimado
    ? '<rect x="-34" y="19" width="68" height="16" rx="8" fill="#4a4038"/><path d="M-30 27H-9M10 27H30" stroke="#c9b9a0" stroke-width="1.6"/><ellipse cx="0" cy="27" rx="14" ry="7" fill="#0d0a08"/>'
    : '<rect x="-34" y="19" width="68" height="16" rx="8" fill="#dbeeee" opacity=".85"/><path d="M-30 27H30" stroke="#9b7a3a" stroke-width="1.8"/>';
  return `${sombra(-78, -46, 156, 92, 6)}
    <rect x="-78" y="-46" width="156" height="92" rx="6" fill="url(#preto)" stroke="#0c1012" stroke-width="1.5"/>
    <path d="M-88 0H-46M46 0H88" stroke="url(#cobre)" stroke-width="9"/><path d="M-88 -2H-46M46 -2H88" stroke="#f0b48c" stroke-width="2"/>
    <rect x="-56" y="-16" width="14" height="30" rx="2" fill="url(#cobre)"/><rect x="42" y="-16" width="14" height="30" rx="2" fill="url(#cobre)"/>
    <g transform="rotate(${c.ligado ? 0 : -34} -49 -2)"><rect x="-49" y="-8" width="100" height="11" rx="2" fill="url(#cobre)" stroke="#5d2e15"/><rect x="18" y="-15" width="44" height="25" rx="6" fill="#d5402b" stroke="#7d1f12" stroke-width="1.5"/></g>
    <circle cx="-49" cy="-2" r="6" fill="#5d2e15"/>
    ${fusivel}<rect x="-46" y="18" width="14" height="18" rx="2" fill="url(#metal)"/><rect x="32" y="18" width="14" height="18" rx="2" fill="url(#metal)"/>
    ${texto(-70, -28, `${numero(n.corrente ?? 5, 0)} A`, 15, '#e9efec', 600, 'start')}`;
}

function bateria(tensao: number): string {
  return `${sombra(-86, -50, 172, 112, 8)}
    <rect x="-86" y="-50" width="172" height="112" rx="8" fill="url(#preto)" stroke="#0c1012" stroke-width="1.5"/>
    <rect x="-86" y="-50" width="172" height="28" rx="8" fill="#4d575c"/>
    <rect x="-60" y="-74" width="24" height="30" rx="4" fill="#d5402b"/><rect x="36" y="-74" width="24" height="30" rx="4" fill="#20272a"/>
    <path d="M-56 -36H-40M-48 -44V-28M40 -36H56" stroke="#fff" stroke-width="4"/>
    <rect x="-70" y="-10" width="140" height="58" rx="4" fill="#d5402b"/><rect x="-70" y="-10" width="140" height="13" fill="#f7efd9"/>
    ${texto(0, 1, 'CORRENTE CONTÍNUA', 11, '#2b2416', 700)}${texto(0, 37, `${numero(tensao, 0)} V`, 34, '#fff', 700)}`;
}

function interruptor(c: Componente['estado']): string {
  return `${sombra(-52, -52, 104, 104, 10)}
    <path d="M-72 0H-46M46 0H72" stroke="url(#latao)" stroke-width="10"/>
    <rect x="-52" y="-52" width="104" height="104" rx="10" fill="url(#porcelana)" stroke="#aeb5b2" stroke-width="1.5"/>
    <rect x="-44" y="-44" width="88" height="88" rx="6" fill="#fff" opacity=".6"/>
    <rect x="-20" y="-30" width="40" height="62" rx="4" fill="#9ea6a3"/>
    ${
      c.fechado
        ? '<rect x="-18" y="-28" width="36" height="28" fill="#dfe4e1"/><rect x="-18" y="0" width="36" height="30" fill="#ffffff"/><rect x="-18" y="26" width="36" height="4" fill="#c6ccc9"/><circle cx="0" cy="-15" r="4" fill="#d5402b"/>'
        : '<rect x="-18" y="-28" width="36" height="28" fill="#ffffff"/><rect x="-18" y="-28" width="36" height="4" fill="#c6ccc9"/><rect x="-18" y="0" width="36" height="30" fill="#dfe4e1"/><circle cx="0" cy="-13" r="4" fill="#fff" stroke="#8d9693" stroke-width="1.5"/>'
    }`;
}

const BULBO = 'M-17 18C-17 0 -45 -6 -45 -32A45 43 0 0 1 45 -32C45 -6 17 0 17 18Z';

function lampada(n: Nominais, c: Componente['estado']): string {
  const filamento = c.queimado
    ? '<path d="M-7 16L-15 -20L-9 -26M7 16L15 -20L12 -12" stroke="#c7b39c" stroke-width="2" fill="none"/>'
    : '<path d="M-7 16L-15 -20M7 16L15 -20" stroke="#7d8a8a" stroke-width="2"/><path d="M-15 -20L-10 -28L-5 -18L0 -28L5 -18L10 -28L15 -20" stroke="#6a5a3a" stroke-width="2" fill="none"/>';
  return `<ellipse cx="6" cy="62" rx="50" ry="20" fill="#04100f" opacity=".38"/><ellipse cx="8" cy="-24" rx="44" ry="42" fill="#04100f" opacity=".22"/>
    <path d="M-34 62L-46 72M34 62L46 72" stroke="url(#latao)" stroke-width="9"/>
    <rect x="-40" y="32" width="80" height="42" rx="10" fill="url(#porcelana)" stroke="#a9b0ad" stroke-width="1.5"/>
    <rect x="-22" y="14" width="44" height="22" rx="4" fill="url(#latao)" stroke="#6b4f1f"/><path d="M-22 21H22M-22 28H22" stroke="#6b4f1f" stroke-width="1.4"/>
    ${filamento}
    <path d="${BULBO}" fill="url(#${c.queimado ? 'fuligem' : 'vidro'})" stroke="#a9c0c0" stroke-width="1.6"/>
    <path d="M-31 -42C-28 -58 -16 -65 -6 -67" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity="${c.queimado ? 0.25 : 0.85}"/>
    ${texto(0, 60, `${numero(n.tensao ?? 127, 0)} V`, 21, '#24302f', 700)}`;
}

const ESPIRAS = Array.from({ length: 15 }, (_, i) => `M${-54 + i * 7.4} 12L${-50 + i * 7.4} -24`).join('');

function resistencia(n: Nominais): string {
  return `${sombra(-70, -26, 140, 40, 14)}
    <path d="M-88 0H-60M60 0H88" stroke="url(#latao)" stroke-width="8"/>
    <rect x="-66" y="-25" width="132" height="38" rx="12" fill="#e6dccb" stroke="#a5967b" stroke-width="1.5"/>
    <path d="${ESPIRAS}" stroke="#6f6a63" stroke-width="3.4" stroke-linecap="round"/>
    ${etiqueta(0, 26, `${numero(n.ohms ?? 25, Number.isInteger(n.ohms) ? 0 : 1)} Ω`, 22)}`;
}

function conector(): string {
  const posicoes = [-60, -20, 20, 60];
  return `${sombra(-78, -30, 156, 54, 6)}
    <rect x="-78" y="-30" width="156" height="54" rx="6" fill="#d7dedb" stroke="#8b9693" stroke-width="1.5"/>
    <rect x="-72" y="14" width="144" height="6" fill="url(#cobre)"/>
    ${posicoes.map((x) => `<rect x="${x - 15}" y="-25" width="30" height="32" rx="4" fill="#ef7f1a" stroke="#a9530a" stroke-width="1.2"/><rect x="${x - 15}" y="-25" width="30" height="8" rx="4" fill="#ffab5c"/><path d="M${x} 20V34" stroke="url(#cobre)" stroke-width="7"/>`).join('')}`;
}

const moldura = (chave: string, largura: number, altura: number, dentro: string): Desenho => ({
  chave,
  largura,
  altura,
  svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-largura / 2} ${-altura / 2} ${largura} ${altura}" width="${largura}" height="${altura}">${DEFS}${dentro}</svg>`,
});

/** Desenho de uma peça no estado atual. Defeitos escondidos nunca aparecem aqui. */
export function desenharPeca(
  peca: Nominais & { tipo: Componente['tipo'] },
  estado: Componente['estado'],
): Desenho {
  const { w, h } = FORMAS[peca.tipo];
  const largura = (w + 1.8) * U;
  const altura = (h + 1.4) * U;
  const { ligado = false, queimado = false, fechado = false } = estado;
  const chave = [peca.tipo, peca.tensao, peca.corrente, peca.ohms, ligado, queimado, fechado].join('|');
  const dentro = {
    rede: () => quadro(peca.tensao ?? 127),
    bateria: () => bateria(peca.tensao ?? 12),
    disjuntor: () => disjuntor(peca, estado),
    seccionadora: () => seccionadora(peca, estado),
    interruptor: () => interruptor(estado),
    lampada: () => lampada(peca, estado),
    resistencia: () => resistencia(peca),
    conector: () => conector(),
  }[peca.tipo]();
  return moldura(chave, largura, altura, dentro);
}

/** Altura da etiqueta em relação ao centro da peça. */
export const ALTURA_DA_ETIQUETA: Partial<Record<Componente['tipo'], number>> = { disjuntor: -95, interruptor: 60, lampada: -88, conector: -36 };

/** Fica por cima de fios e brilhos, para continuar legível. */
export const desenharEtiqueta = (rotulo: string): Desenho =>
  moldura(`etiqueta|${rotulo}`, rotulo.length * 8 + 40, 28, etiqueta(0, 0, rotulo, 16));

/** Camada de luz por cima da lâmpada ou da resistência quente. A intensidade vem do jogo. */
export function desenharBrilho(tipo: 'lampada' | 'resistencia'): Desenho {
  const { w, h } = FORMAS[tipo];
  const dentro =
    tipo === 'lampada'
      ? `<path d="${BULBO}" fill="url(#aceso)"/><path d="M-15 -20L-10 -28L-5 -18L0 -28L5 -18L10 -28L15 -20" stroke="#fff" stroke-width="4" fill="none"/>`
      : `<path d="${ESPIRAS}" stroke="#ff6a1f" stroke-width="5" stroke-linecap="round"/><path d="${ESPIRAS}" stroke="#ffe0a0" stroke-width="1.8" stroke-linecap="round"/>`;
  return moldura(`brilho|${tipo}`, (w + 1.8) * U, (h + 1.4) * U, dentro);
}

export const HALO = moldura(
  'halo',
  400,
  400,
  `<defs><radialGradient id="h"><stop offset="0" stop-color="#ffdf9a" stop-opacity=".95"/><stop offset=".25" stop-color="#ffc765" stop-opacity=".42"/><stop offset=".6" stop-color="#ff9f3a" stop-opacity=".12"/><stop offset="1" stop-color="#ff9f3a" stop-opacity="0"/></radialGradient></defs><circle r="200" fill="url(#h)"/>`,
);

export const BORNE = moldura('borne', 30, 30, `<circle r="12.5" fill="#1a1f20" opacity=".55"/>${parafuso(0, 0, 10.5)}`);

export const CADEADO = moldura(
  'cadeado',
  64,
  92,
  `<path d="M-13 -14V-26A13 13 0 0 1 13 -26V-14" fill="none" stroke="#c9d0ce" stroke-width="7"/><rect x="-23" y="-16" width="46" height="36" rx="5" fill="#d5402b" stroke="#7d1f12" stroke-width="2"/><circle cy="-1" r="4.5" fill="#3a0f08"/><rect x="-2" y="0" width="4" height="10" fill="#3a0f08"/><rect x="-28" y="22" width="56" height="20" rx="2" fill="#f7efd9" stroke="#b7a877"/>${texto(0, 37, 'NÃO LIGUE', 11.5, '#a32012', 700)}`,
);

const ponta = (nome: string, cor: string, escura: string) =>
  moldura(
    `ponta-${nome}`,
    40,
    140,
    `<path d="M0 68L-3 40H3Z" fill="#dfe5e3" stroke="#6b7472" stroke-width=".8"/><path d="M-7 42L-9 -46Q0 -60 9 -46L7 42Z" fill="${cor}" stroke="${escura}" stroke-width="1.5"/><rect x="-12" y="16" width="24" height="7" rx="3" fill="${escura}"/><path d="M-4 -40V10" stroke="#fff" stroke-width="2.4" opacity=".4"/>`,
  );
export const PONTAS = { vermelha: ponta('vermelha', '#d5402b', '#7d1f12'), preta: ponta('preta', '#3a4347', '#0f1416') };

/** Tampo de madeira com o tapete isolante por cima. Sobra mesa dos lados para qualquer formato de tela. */
export function desenharMesa(): Desenho {
  const sobra = 700;
  const L = 24 * U;
  const A = 14 * U;
  const x0 = -L / 2;
  const y0 = -A / 2;
  const tabuas = Array.from({ length: 15 }, (_, i) => {
    const y = -A / 2 - sobra + i * 131;
    const tom = ['#5b3a24', '#644129', '#553520', '#5f3d27'][i % 4];
    const veios = Array.from({ length: 5 }, (_, k) => {
      const yy = y + 16 + k * 24;
      return `<path d="M${x0 - sobra} ${yy}Q${-300 + k * 90} ${yy + (k % 2 ? 9 : -8)} ${200 + k * 40} ${yy}T${-x0 + sobra} ${yy + 3}" stroke="#432917" stroke-width="1.6" fill="none" opacity=".45"/>`;
    }).join('');
    return `<rect x="${x0 - sobra}" y="${y}" width="${L + sobra * 2}" height="131" fill="${tom}"/>${veios}<rect x="${x0 - sobra}" y="${y + 128}" width="${L + sobra * 2}" height="3" fill="#2c1a0e"/>`;
  }).join('');
  const grade = [
    ...Array.from({ length: 23 }, (_, i) => `M${x0 + (i + 1) * U} ${y0 + 12}V${-y0 - 12}`),
    ...Array.from({ length: 13 }, (_, i) => `M${x0 + 12} ${y0 + (i + 1) * U}H${-x0 - 12}`),
  ].join('');
  return moldura(
    'mesa',
    L + sobra * 2,
    A + sobra * 2,
    `<defs><radialGradient id="lanterna" cx=".5" cy=".42" r=".72"><stop offset="0" stop-color="#3d7c7c"/><stop offset=".55" stop-color="#28595c"/><stop offset="1" stop-color="#183c41"/></radialGradient></defs>
    ${tabuas}<rect x="${x0 + 4}" y="${y0 + 10}" width="${L + 6}" height="${A + 6}" rx="16" fill="#120a05" opacity=".5"/>
    <rect x="${x0 - 6}" y="${y0 - 6}" width="${L + 12}" height="${A + 12}" rx="16" fill="#132f33"/>
    <rect x="${x0}" y="${y0}" width="${L}" height="${A}" rx="12" fill="url(#lanterna)"/>
    <path d="${grade}" stroke="#9fd0c9" stroke-width="1" opacity=".13"/>
    <rect x="${x0 + 8}" y="${y0 + 8}" width="${L - 16}" height="${A - 16}" rx="8" fill="none" stroke="#9fd0c9" stroke-width="1.5" opacity=".28"/>
    ${texto(-x0 - 22, -y0 - 20, 'TAPETE ISOLANTE  CLASSE 0', 13, '#9fd0c9', 600, 'end').replace('<text', '<text opacity=".5"')}`,
  );
}

export const paraUrl = (svg: string): string => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
