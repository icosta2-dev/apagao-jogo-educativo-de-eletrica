/** Textos que aparecem depois de um erro: o que aconteceu e por quê, sem entregar a solução. */
export interface Explicacao {
  titulo: string;
  texto: string;
  /** Conceito que volta depois em um chamado rápido. `null` usa o conceito da fase. */
  conceito: string | null;
}

export type Codigo =
  | 'choque'
  | 'choque-religaram'
  | 'religaram'
  | 'mexeu-energizado'
  | 'faltou-bloquear'
  | 'faltou-testar'
  | 'curto'
  | 'sobrecarga'
  | 'fusivel-curto'
  | 'fusivel-sobrecarga'
  | 'lampada-queimou'
  | 'lampada-fraca'
  | 'falta-carga'
  | 'corrente-baixa'
  | 'corrente-alta'
  | 'circuito-aberto'
  | 'sem-interruptor'
  | 'interruptor-no-neutro';

export const EXPLICACOES: Record<Codigo, Explicacao> = {
  choque: {
    titulo: 'Você levou um choque',
    texto:
      'O ponto em que você encostou estava com {tensao} V em relação ao terra. A corrente passou pelo seu corpo até o chão. Na vida real isso pode matar.',
    conceito: 'seguranca',
  },
  'choque-religaram': {
    titulo: 'Religaram o disjuntor e você levou um choque',
    texto:
      'O disjuntor estava desligado, mas sem cadeado. Alguém ligou de novo sem saber que você estava trabalhando, e o fio na sua mão ficou com {tensao} V. Na vida real isso pode matar.',
    conceito: 'seguranca',
  },
  religaram: {
    titulo: 'Religaram o disjuntor',
    texto:
      'O disjuntor estava desligado, mas sem cadeado. Alguém ligou de novo sem saber que você estava trabalhando. Desta vez você não encostou em nada energizado.',
    conceito: 'seguranca',
  },
  'mexeu-energizado': {
    titulo: 'Você mexeu com o circuito ligado',
    texto:
      'Desta vez não houve choque, porque {motivo}. Mas você só descobriu isso depois de encostar, e contar com a sorte não é procedimento.',
    conceito: 'seguranca',
  },
  'faltou-bloquear': {
    titulo: 'Faltou o cadeado',
    texto: 'Você desligou, mas não bloqueou. Sem cadeado, qualquer pessoa pode religar o circuito enquanto você trabalha.',
    conceito: 'seguranca',
  },
  'faltou-testar': {
    titulo: 'Faltou testar',
    texto:
      'Você desligou e bloqueou, mas não mediu. Só o multímetro prova que não há tensão: a etiqueta do disjuntor pode estar errada.',
    conceito: 'seguranca',
  },
  curto: {
    titulo: 'Curto-circuito',
    texto:
      'A fase encontrou o neutro sem passar por nenhuma carga. Quase sem resistência no caminho, a corrente disparou e o disjuntor cortou na hora.',
    conceito: 'circuito-fechado',
  },
  sobrecarga: {
    titulo: 'O disjuntor desarmou por sobrecarga',
    texto:
      'Passaram {corrente} A por um disjuntor de {nominal} A. Corrente demais aquece os fios, e o disjuntor desliga antes que eles estraguem.',
    conceito: null,
  },
  'fusivel-curto': {
    titulo: 'O fusível queimou: curto-circuito',
    texto:
      'O positivo encontrou o negativo sem passar por nenhuma carga. A corrente disparou e o fusível se rompeu para proteger os fios. Fusível não rearma, precisa ser trocado.',
    conceito: 'circuito-fechado',
  },
  'fusivel-sobrecarga': {
    titulo: 'O fusível queimou por sobrecarga',
    texto:
      'Passaram {corrente} A por um fusível de {nominal} A. Ele se rompeu para proteger os fios. Fusível não rearma, precisa ser trocado.',
    conceito: null,
  },
  'lampada-queimou': {
    titulo: 'A lâmpada queimou',
    texto:
      'Ela foi feita para {nominal} V e recebeu {tensao} V. Com tensão demais passa corrente demais, e o filamento se rompe.',
    conceito: null,
  },
  'lampada-fraca': {
    titulo: 'A luz ficou fraca',
    texto:
      'A lâmpada foi feita para {nominal} V e está recebendo {tensao} V. O resto da tensão da fonte está ficando em outra peça do mesmo caminho.',
    conceito: null,
  },
  'falta-carga': {
    titulo: 'Só uma parte acendeu',
    texto:
      'O pedido é ter {total} lâmpadas acesas. Funcionando como deveriam: {acesas}. Cada lâmpada precisa de um caminho completo de ida e de volta.',
    conceito: null,
  },
  'corrente-baixa': {
    titulo: 'A corrente ficou baixa',
    texto:
      'Passaram {corrente} A, e o pedido era {pedida} A. A tensão da fonte não muda, então quem limita a corrente é a resistência: quanto maior ela for, menor a corrente.',
    conceito: 'lei-de-ohm',
  },
  'corrente-alta': {
    titulo: 'A corrente ficou alta',
    texto:
      'Passaram {corrente} A, e o pedido era {pedida} A. A tensão da fonte não muda, então quem limita a corrente é a resistência: quanto menor ela for, maior a corrente.',
    conceito: 'lei-de-ohm',
  },
  'circuito-aberto': {
    titulo: 'Nada aconteceu',
    texto:
      'A corrente só circula por um caminho completo: sai da fonte, passa pela carga e volta para a fonte. Em algum ponto esse caminho está aberto.',
    conceito: 'circuito-fechado',
  },
  'sem-interruptor': {
    titulo: 'Acendeu, mas não apaga',
    texto: 'A corrente chega à lâmpada por um caminho que não passa pelo interruptor. Abrir o contato não corta nada.',
    conceito: 'circuito-fechado',
  },
  'interruptor-no-neutro': {
    titulo: 'O interruptor ficou no neutro',
    texto:
      'A lâmpada apaga, mas a fase continua chegando até ela. Quem trocar essa lâmpada com o interruptor desligado leva choque. Por isso o interruptor deve cortar a fase.',
    conceito: 'seguranca',
  },
};

/** Número no formato brasileiro, com vírgula. */
export function numero(valor: number, casas = 1): string {
  return valor.toFixed(casas).replace('.', ',');
}

/** Corrente com precisão adequada ao tamanho. */
export function amperes(valor: number): string {
  if (valor >= 100) return numero(valor, 0);
  return numero(valor, valor < 1 ? 2 : 1);
}

export function preencher(texto: string, dados: Record<string, string>): string {
  return texto.replace(/\{(\w+)\}/g, (tudo, chave: string) => dados[chave] ?? tudo);
}
