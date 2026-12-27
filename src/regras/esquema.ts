/** Confere um dado contra um JSON Schema e descreve os problemas em português. */
export interface Esquema {
  $ref?: string;
  type?: string;
  enum?: unknown[];
  required?: string[];
  properties?: Record<string, Esquema>;
  additionalProperties?: boolean | Esquema;
  items?: Esquema;
  minItems?: number;
  minLength?: number;
  pattern?: string;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  definitions?: Record<string, Esquema>;
}

const NOMES: Record<string, string> = {
  string: 'um texto entre aspas',
  number: 'um número, com ponto no lugar da vírgula',
  integer: 'um número inteiro',
  boolean: 'true ou false',
  array: 'uma lista entre colchetes',
  object: 'um grupo entre chaves',
};

function tipoDe(v: unknown): string {
  if (Array.isArray(v)) return 'array';
  if (v === null) return 'null';
  return typeof v;
}

export function conferir(dado: unknown, esquema: Esquema, raiz: Esquema = esquema, onde = ''): string[] {
  if (esquema.$ref) {
    return conferir(dado, raiz.definitions![esquema.$ref.replace('#/definitions/', '')]!, raiz, onde);
  }
  const campo = onde ? `"${onde}"` : 'O arquivo';
  if (esquema.enum && !esquema.enum.includes(dado)) {
    return [`${campo} tem o valor ${JSON.stringify(dado)}. Os valores aceitos são: ${esquema.enum.join(', ')}.`];
  }
  const tipo = tipoDe(dado);
  if (esquema.type && esquema.type !== (esquema.type === 'integer' && Number.isInteger(dado) ? 'integer' : tipo)) {
    return [`${campo} deve ser ${NOMES[esquema.type]}.`];
  }

  const erros: string[] = [];
  if (typeof dado === 'string') {
    if (esquema.minLength && dado.length < esquema.minLength) erros.push(`${campo} está vazio.`);
    if (esquema.pattern && !new RegExp(esquema.pattern).test(dado)) {
      erros.push(`${campo} tem um formato inválido: ${JSON.stringify(dado)}.`);
    }
  }
  if (typeof dado === 'number') {
    if (esquema.minimum !== undefined && dado < esquema.minimum) erros.push(`${campo} deve ser no mínimo ${esquema.minimum}.`);
    if (esquema.maximum !== undefined && dado > esquema.maximum) erros.push(`${campo} deve ser no máximo ${esquema.maximum}.`);
    if (esquema.exclusiveMinimum !== undefined && dado <= esquema.exclusiveMinimum) {
      erros.push(`${campo} deve ser maior que ${esquema.exclusiveMinimum}.`);
    }
  }
  if (Array.isArray(dado)) {
    if (esquema.minItems && dado.length < esquema.minItems) erros.push(`${campo} precisa de pelo menos ${esquema.minItems} item.`);
    dado.forEach((item, i) => erros.push(...conferir(item, esquema.items ?? {}, raiz, `${onde}[${i + 1}]`)));
  } else if (tipo === 'object') {
    const objeto = dado as Record<string, unknown>;
    for (const nome of esquema.required ?? []) {
      if (!(nome in objeto)) erros.push(`Falta o campo "${nome}"${onde ? ` em "${onde}"` : ''}.`);
    }
    for (const [nome, valor] of Object.entries(objeto)) {
      const caminho = onde ? `${onde}.${nome}` : nome;
      const regra = esquema.properties?.[nome];
      if (regra) erros.push(...conferir(valor, regra, raiz, caminho));
      else if (esquema.additionalProperties === false) erros.push(`O campo "${caminho}" não existe. Confira se o nome está certo.`);
      else if (typeof esquema.additionalProperties === 'object') {
        erros.push(...conferir(valor, esquema.additionalProperties, raiz, caminho));
      }
    }
  }
  return erros;
}
