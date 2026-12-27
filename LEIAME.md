# Apagão

Jogo de navegador para aprender elétrica e automação montando circuitos. A cidade está sem luz, quem conserta é você, e cada fase resolvida acende um prédio.

Pronto até agora: bairro **Casa**, com 5 fases. O plano completo está em [PLANO.md](PLANO.md).

> A pasta `gabaritos/` contém as respostas das fases, porque os testes automáticos precisam delas. Não abra se quiser descobrir sozinho.

## Jogar no computador

Você precisa do [Node.js](https://nodejs.org) 22.18 ou mais novo. Na pasta do projeto:

```bash
npm install
```

```bash
npm run dev
```

Abra o endereço que aparecer, normalmente `http://localhost:5173`.

**No celular, pelo Wi-Fi:** com o celular na mesma rede do computador, rode o comando abaixo e abra no celular o endereço da linha `Network`.

```bash
npm run celular
```

## Como se joga

1. **Desligue, bloqueie e teste** antes de mexer em qualquer fio. O botão Testar põe o multímetro na sua mão: meça entre a fase e o neutro (N), e depois entre a fase e o terra (T).
2. **Arraste as peças** da gaveta para a bancada. Um toque simples na peça também serve.
3. **Ligue os fios:** arraste de um borne a outro, ou toque em um e depois no outro.
4. Tire o seu cadeado e aperte **ENERGIZAR**.

| Quero | Faço |
|---|---|
| Acionar interruptor ou disjuntor | Toco nele |
| Tirar uma peça ou um fio | Toco nele e depois em Tirar. No computador, a tecla Delete também funciona |
| Medir tensão (V) ou continuidade (Ω) | Escolho no multímetro e toco em dois bornes |
| Medir corrente (A) | Escolho no multímetro e toco em um fio |
| Aproximar | Dois dedos no celular, roda do mouse no computador |
| Saber o que é simplificado | Toco em ≈ |

**Estrelas:** funcionou, ficou seguro, usou poucos componentes. Com uma estrela a próxima fase já abre, e vale o seu melhor resultado.

**Chamado rápido:** o que você errar volta mais tarde como um desafio curto, antes de outra fase.

**Progresso:** fica salvo no navegador de cada aparelho. Limpar os dados do navegador apaga tudo.

## Criar uma fase

1. Copie o exemplo da seção "Criar uma fase" do [PLANO.md](PLANO.md) para um arquivo novo em `fases/casa/`, por exemplo `fases/casa/6-garagem.json`.
2. Troque o `id` por um nome que ainda não exista.
3. Confira o arquivo:

```bash
npm run validar
```

4. Com `npm run dev` rodando, abra `http://localhost:5173/?fase=ID-DA-FASE` para ir direto a ela, mesmo sem resolver as anteriores.

O VS Code sugere os campos e marca erros enquanto você digita, se a primeira linha do arquivo for `"$schema": "../fase.schema.json",`. Um arquivo com erro não trava o jogo: ele fica de fora, e o mapa mostra o motivo.

### Campos

| Campo | Para que serve |
|---|---|
| `id`, `bairro`, `ordem`, `titulo` | Identificam a fase e o lugar dela no mapa |
| `conceito` | O assunto. Se houver um arquivo em `chamados/` com o mesmo conceito, os erros voltam como chamado rápido |
| `pedido`, `aula`, `aoConcluir` | Textos do pedido, da explicação inicial e do encerramento |
| `fonte` | `{ "tipo": "rede", "tensao": 127 }` ou `{ "tipo": "bateria", "tensao": 12 }` |
| `bancada` | Peças que já vêm montadas. A bancada tem 24 quadrados de largura (`x`) por 14 de altura (`y`) |
| `fios` | Ligações que já vêm prontas: `{ "de": "DJ1.saida", "para": "L1.a" }` |
| `gaveta` | Peças disponíveis, com `quantidade` |
| `objetivos` | O que precisa ser verdade para a fase acabar: tensão ou corrente entre `min` e `max` |
| `limiteComponentes` | Limite da terceira estrela |
| `dicas`, `guia` | Ajuda para quem joga |
| `variacoes`, `mudaAoErrar` | Versões da fase, sorteadas a cada tentativa |

### Peças e bornes

| Peça (`tipo`) | Valores | Bornes |
|---|---|---|
| rede (id `QUADRO`) | `tensao` | `QUADRO.N`, `QUADRO.T`. A fase sai pelo disjuntor |
| bateria (id `BATERIA`) | `tensao` | `BATERIA.+`, `BATERIA.-` |
| `disjuntor`, `seccionadora` | `corrente` | `entrada` (já ligada na fonte), `saida` |
| `interruptor` | | `a`, `b` |
| `lampada` | `tensao`, `potencia` | `a`, `b` |
| `resistencia` | `ohms` | `a`, `b` |
| `conector` | | `1`, `2`, `3`, `4` |

## Conferir o projeto

| Comando | O que faz |
|---|---|
| `npm test` | Testa o simulador, as regras e todas as fases |
| `npm run validar` | Confere os arquivos de fase e explica os erros |
| `npm run build` | Gera o jogo em um arquivo só, `dist/index.html` |
| `npm run test:navegador` | Joga pela tela em tamanho de computador e de celular. Na primeira vez, rode antes `npx playwright install chromium` |

## Segurança

O jogo ensina a base e não substitui aula prática com supervisão. Trabalho em instalação elétrica no Brasil segue a NR-10 e a NBR 5410, com profissional autorizado.
