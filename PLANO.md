# Apagão: plano do jogo

Status: **aprovado em 27/12/2026**. Bairro Casa pronto para você jogar. A Padaria só começa depois do seu retorno.

Este plano não traz as respostas das fases nem diz quais são os defeitos, porque o jogador é você.

## 1. O que vamos fazer

Um jogo de navegador, em português do Brasil, para aprender a base de elétrica e automação montando circuitos, errando e vendo a consequência. A cidade está no escuro, quem conserta é você, e cada fase resolvida acende um prédio no mapa.

**O que faria o jogo falhar, mesmo funcionando:**

- ensinar algo errado sobre elétrica, ou esconder uma simplificação;
- dar para passar de fase no chute, sem entender;
- premiar um circuito inseguro.

### O que você já decidiu

| Assunto | Decisão |
|---|---|
| Aparelho | Computador e celular |
| Rede | 127/220 V, 60 Hz |
| Mexer sem desligar, bloquear e testar | O jogo deixa, mas tem choque e perda da estrela de segurança |
| Onde fica o projeto | GitHub privado |

### Como você vai jogar

O GitHub privado não gera um link de jogo no plano gratuito, e o celular precisa de um. Proponho dois caminhos:

1. **Link privado do Claude**, para computador e celular. Só você abre, com a sua conta. Atualizo a cada bairro.
2. **No seu computador**, a partir do GitHub, com Node.js e dois comandos. É o caminho para testar as fases que você criar.

O link existe desde a entrega da Casa. Se não funcionar bem no seu celular, abra o jogo pelo Wi-Fi, com o computador ligado (veja o LEIAME).

**Limite:** o progresso fica salvo no navegador de cada aparelho. O que você fizer no celular não aparece no computador, e limpar os dados do navegador apaga tudo.

## 2. A tela

Computador:

```
┌──────────────────────────────────────────────────────────────┐
│ < Mapa   Casa 1: título da fase          [Caderno]   * * *   │
├──────────┬───────────────────────────────────┬───────────────┤
│ GAVETA   │                                   │ MULTÍMETRO    │
│          │   [Disjuntor]───────┐             │   127,0 V     │
│ Lâmpada  │        cadeado      │             │ (V) (A) (cont)│
│ Interr.  │                 (Lâmpada)         │               │
│ Fio      │                     │             │ PEDIDO        │
│          │   [Neutro]──────────┘             │ O que o       │
│          │                                   │ morador pede  │
├──────────┴───────────────────────────────────┴───────────────┤
│  [Desligar]  [Bloquear]  [Testar]              [ ENERGIZAR ] │
└──────────────────────────────────────────────────────────────┘
```

Celular, sempre deitado:

```
┌───────────────────────────────────────────┐
│ <  Casa 1                 [Caderno]  * * *│
│ [Gaveta]                      [Multímetro]│
│              bancada inteira              │
│        (dois dedos para aproximar)        │
│ [Desl.] [Bloq.] [Testar]      [ENERGIZAR] │
└───────────────────────────────────────────┘
```

- **Ligar fio:** arraste de um borne a outro, ou toque em um e depois no outro. O segundo jeito é mais preciso no dedo.
- **Bornes:** a área de toque é maior que o desenho.
- **Corrente:** pontos de luz correm pelos fios, mais rápidos e mais juntos quando a corrente é maior.
- **Cores:** azul-claro no neutro e verde-amarelo no terra. O jogo colore o fio sozinho conforme o ponto de partida.

## 3. Segurança

Antes de mexer na bancada: **desligar, bloquear, testar**. A fase 1 ensina os passos com calma. Depois, a responsabilidade é sua. Cada passo pulado tem a sua própria consequência:

| Passo pulado | O que acontece |
|---|---|
| Desligar | Choque ao tocar em parte energizada |
| Bloquear (cadeado) | A partir da fase 2, alguém religa o disjuntor enquanto você trabalha |
| Testar | Você perde a estrela de segurança. Em algumas fases o circuito ainda está energizado, e só o multímetro mostra |

- "Testar" é medir de verdade: multímetro entre fase e neutro e entre fase e terra, com 0 V nos dois.
- A história ajuda a lição: **apagão não é circuito desligado**. A energia pode voltar a qualquer momento.
- Nos circuitos de 12 V o jogo não finge choque. Ali o risco é o curto: o fusível queima e o fio esquenta.

## 4. Regras

### Estrelas

1. **Funcionou:** o circuito fez o que foi pedido.
2. **Ficou seguro:** você não mexeu em circuito energizado, cumpriu os três passos e a montagem final é segura (por exemplo, interruptor na fase, não no neutro).
3. **Poucos componentes:** você ficou dentro do limite da fase.

- **Proteção não conta no limite.** Se contasse, o jogo premiaria tirar o disjuntor.
- Errar uma ligação e desarmar o disjuntor não tira estrela: ele fez o trabalho dele.
- Com uma estrela a próxima fase abre. Ao repetir, vale o seu melhor resultado.

### Erros

A consequência aparece na bancada. Depois vem uma explicação curta: o que aconteceu e por quê. Ela não entrega a solução.

Na Casa: disjuntor desarma, lâmpada queima, lâmpada acende fraca, fusível queima, choque, ou nada acontece porque o circuito está aberto.

**Contra o chute:** quando a fase pede para escolher um valor, os números mudam a cada tentativa. Só a conta resolve sempre.

### Fase de defeito

- É a última de cada bairro e não tem dicas. O jogo mostra a consequência do que você faz, mas não aponta o defeito.
- O defeito é sorteado entre alguns possíveis, para a fase continuar valendo quando você repetir.
- Trocar peças no chute gasta o limite de componentes.

### Conceitos que voltam

Cada erro fica ligado a um conceito. Antes de uma fase futura aparece um **chamado rápido**: um desafio pequeno, só sobre aquele conceito. Acertou de primeira, ele sai da fila. Errou, volta mais tarde. Assim cada fase continua ensinando um conceito só.

### Multímetro

- **Tensão:** duas pontas, em dois bornes.
- **Corrente:** toque em um fio.
- **Continuidade:** só com o circuito desligado. Se estiver energizado, o aparelho avisa e não mede.

### Caderno

Cada conceito aprendido vira uma página com explicação em duas ou três linhas, fórmula, símbolo (padrão IEC 60617) e um aviso do que é diferente na vida real.

## 5. Primeira entrega: Casa

| Fase | Conceito | Situação |
|---|---|---|
| 1 | Circuito fechado | Acender a luz da sala com interruptor. Ensina a bancada, o multímetro e os três passos |
| 2 | Lei de Ohm | Escolher a resistência certa para o aquecedor de água, em 127 V |
| 3 | Série | Luz de emergência do corredor: bateria de 12 V e lâmpadas de 6 V |
| 4 | Paralelo | Vários cômodos na mesma rede: cada lâmpada com brilho total, sem depender das outras |
| 5 | Defeito | A casa tem um problema. Descubra qual é |

A fase 1 (circuito fechado) não estava na sua lista. Incluí porque Lei de Ohm só faz sentido depois dela.

**A Casa está pronta quando:**

- as 5 fases podem ser vencidas com 3 estrelas, no computador e no celular;
- cada erro previsto mostra a consequência e a explicação certas;
- mapa, caderno, multímetro, chamados rápidos e progresso salvo funcionam;
- os testes automáticos passam;
- uma fase nova aparece no jogo só com a criação de um arquivo;
- você recebe instruções de como jogar.

## 6. Próximos bairros

Um por vez, com 5 fases cada. Antes de cada bairro eu mostro o detalhe das fases para você aprovar.

| Bairro | Fases |
|---|---|
| Padaria | Potência, disjuntor, relé, selo, defeito |
| Oficina | Motor trifásico, contator, reversão, intertravamento, defeito |
| Fábrica | Sensores, temporizador, estrela-triângulo, Ladder, defeito |
| Usina | CLP e defeitos misturados |

- **Intertravamento** entrou na Oficina: sem ele, a reversão pode fechar curto entre fases.
- **Estrela-triângulo** ficou depois do temporizador, porque a partida usa um.
- Na rede 127/220 V, a estrela-triângulo usa motor 220/380 V: parte em estrela e trabalha em triângulo, em 220 V.

## 7. Técnica

### Como o simulador calcula

| Opção | Vantagem | Problema |
|---|---|---|
| A. Regras prontas ("se está ligado, acende") | Simples | O multímetro mostraria valores inventados, e montagens fora do previsto dariam resultado errado |
| **B. Cálculo do circuito a cada passo de tempo (escolhida)** | Tensão e corrente calculadas em qualquer montagem. Serve para CC, 60 Hz e trifásico | Não mostra o formato da onda nem o instante exato da manobra |
| C. Cálculo da onda, microssegundo a microssegundo | O mais próximo da realidade | Pesado no celular, difícil de testar, e pouco útil para a base |

Na opção B, o simulador resolve as leis de Kirchhoff (análise nodal). A cada passo atualiza o que muda com o tempo: disjuntor, lâmpada e, mais tarde, relé, temporizador e motor. Os cálculos já nascem com módulo e ângulo, para o trifásico da Oficina não exigir reescrever nada.

### Organização

```
apagao/
  src/simulador/   cálculo do circuito, sem nada de tela
  src/jogo/        mapa e bancada (Phaser)
  src/interface/   textos, caderno e explicações
  src/progresso/   salvar e carregar
  fases/           um arquivo por fase
  chamados/        desafios rápidos de revisão
  caderno/         páginas do caderno
  gabaritos/       soluções usadas pelos testes (contém respostas!)
```

- TypeScript, Vite e Phaser 4, com versões fixadas.
- Desenhos feitos por código, sem imagens. Ficam nítidos em qualquer tela.
- Um teste impede que o simulador dependa da parte visual.

### Criar uma fase

Cada fase é um arquivo JSON na pasta `fases/`. O jogo encontra o arquivo sozinho. Exemplo de uma fase que não existe no jogo:

```json
{
  "id": "exemplo-garagem",
  "bairro": "casa",
  "ordem": 99,
  "titulo": "Luz da garagem",
  "conceito": "circuito-fechado",
  "pedido": "A garagem está no escuro. Ligue a lâmpada com um interruptor.",
  "fonte": { "tipo": "rede", "tensao": 127 },
  "bancada": [
    { "id": "DJ1", "tipo": "disjuntor", "corrente": 10, "x": 2, "y": 3, "fixo": true }
  ],
  "gaveta": [
    { "tipo": "interruptor", "quantidade": 1 },
    { "tipo": "lampada", "tensao": 127, "potencia": 60, "quantidade": 2 }
  ],
  "objetivos": [
    { "medir": "tensao", "em": "lampada", "min": 120, "max": 134 }
  ],
  "seguranca": ["interruptor-na-fase"],
  "limiteComponentes": 2
}
```

- O editor VS Code sugere os campos e marca erros enquanto você digita.
- Um comando confere todas as fases e explica em português o que está errado.
- **Limite:** o arquivo combina componentes e objetivos que já existem. Um componente novo, como um sensor diferente, exige código.

### Testes

- **Simulador:** resultados comparados com contas feitas à mão (Ohm, série, paralelo, curto, circuito aberto).
- **Fases:** cada gabarito precisa dar 3 estrelas, e cada erro previsto precisa gerar a consequência certa.
- **Jogo:** um navegador automático joga em tamanho de computador e de celular.

## 8. O que será simplificado

O jogo marca cada simplificação com o sinal **≈** na bancada e explica no caderno.

| No jogo | Na realidade |
|---|---|
| Três passos de segurança | A NR-10 também pede aterramento temporário, proteção das partes energizadas próximas e sinalização, com profissional autorizado |
| Lâmpada com resistência fixa | A resistência do filamento sobe muito quando ele esquenta |
| Lâmpadas incandescentes | Saíram do mercado comum. Uso porque são mais simples de calcular que LED |
| Corrente alternada "correndo" num sentido só | Ela inverte o sentido 120 vezes por segundo |
| Disjuntor desarma em poucos segundos na sobrecarga | Pode levar de segundos a muitos minutos, conforme a curva |
| Corrente medida ao tocar no fio | O multímetro comum entra em série. Medir por fora exige alicate amperímetro |
| Terra já ligado e DR fora do circuito, na Casa | A instalação precisa dos dois conforme a NBR 5410, e o DR é essencial em área molhada |
| Você leva choque e tenta de novo | Choque mata. O jogo não substitui aula prática com supervisão |

## 9. Fora da primeira entrega

Posso incluir se você pedir: som e música, levar o progresso de um aparelho para outro, editor visual de fases.

## 10. Ordem de trabalho

1. Você aprova este plano.
2. Simulador com testes.
3. Bancada, multímetro e fase 1 jogável.
4. Fases 2 a 5, chamados rápidos, caderno, mapa e progresso.
5. Teste completo no computador e no celular, e entrega da Casa com instruções.
6. Você joga e me diz o que mudar. Só então começa a Padaria.
