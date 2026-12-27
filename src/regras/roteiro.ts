import { medirTensao } from '../simulador/medidas.ts';
import type { Ocorrencia, Resposta, Sessao } from './sessao.ts';

export interface Resultado {
  concluida: boolean;
  estrelas: [boolean, boolean, boolean];
  ocorrencias: Ocorrencia[];
  /** Ações que o jogo recusou, com o motivo. */
  recusas: string[];
}

/** Índice da gaveta para `resistencia` ou `resistencia:25.4` (valor em ohms, volts ou ampères). */
export function acharNaGaveta(sessao: Sessao, texto: string): number {
  const [tipo, valor] = texto.split(':');
  return sessao.fase.gaveta.findIndex(
    (item, i) =>
      item.tipo === tipo &&
      sessao.restam(i) > 0 &&
      (valor === undefined || [item.ohms, item.tensao, item.corrente].includes(Number(valor))),
  );
}

/**
 * Joga uma lista de ações escritas em texto. Serve para os gabaritos:
 *
 *   desligar | bloquear | desbloquear | testar | energizar
 *   colocar TIPO[:VALOR] X Y ID
 *   fio BORNE BORNE | tirar-fio BORNE BORNE | tirar ID | trocar ID
 *   operar ID | esperar SEGUNDOS
 */
export function executarRoteiro(sessao: Sessao, passos: string[]): Resultado {
  const recusas: string[] = [];
  for (const passo of passos) {
    const [acao, a = '', b = '', c = '', d] = passo.split(/\s+/);
    let resposta: Resposta = { ok: true };
    switch (acao) {
      case 'desligar':
        resposta = sessao.desligar();
        break;
      case 'bloquear':
        resposta = sessao.bloquear();
        break;
      case 'desbloquear':
        resposta = sessao.desbloquear();
        break;
      case 'energizar':
        resposta = sessao.energizar();
        break;
      case 'testar': {
        const { fase, referencias } = sessao.pontosDeTeste;
        for (const r of referencias) sessao.registrarMedida(fase, r, medirTensao(sessao.circuito, fase, r));
        break;
      }
      case 'colocar':
        resposta = sessao.colocar(acharNaGaveta(sessao, a), Number(b), Number(c), d);
        break;
      case 'fio':
        resposta = sessao.ligarFio(a, b);
        break;
      case 'tirar-fio':
        resposta = sessao.removerFio(sessao.fioEntre(a, b)?.id ?? '');
        break;
      case 'tirar':
        resposta = sessao.remover(a);
        break;
      case 'trocar':
        resposta = sessao.trocar(a);
        break;
      case 'operar':
        resposta = sessao.operar(a);
        break;
      case 'esperar':
        for (let t = 0; t < Number(a); t += 0.05) sessao.passo(0.05);
        break;
      default:
        throw new Error(`Ação desconhecida no roteiro: "${passo}"`);
    }
    if (!resposta.ok) recusas.push(`${passo}: ${resposta.aviso ?? resposta.ocorrencia?.codigo ?? ''}`);
  }
  return {
    concluida: sessao.concluida,
    estrelas: sessao.estrelas(),
    ocorrencias: [...sessao.ocorrencias],
    recusas,
  };
}
