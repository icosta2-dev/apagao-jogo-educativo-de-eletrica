# Bairro Casa: roteiro técnico

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** entregar o bairro Casa jogável (5 fases) no computador e no celular, com simulador testado e fases em arquivos de dados.

**Architecture:** três camadas. `src/simulador` calcula o circuito (análise nodal com fasores). `src/regras` guarda a partida: peças, fios, segurança, estrelas e diagnóstico. `src/jogo` (Phaser) e `src/interface` (HTML) só mostram e repassam ações. As duas primeiras camadas não conhecem tela nem navegador.

**Tech Stack:** TypeScript 7.1.2, Vite 8.4.6, Phaser 4.3.0, Vitest 5.1.2, Playwright 1.63.0, ajv 8.21.0 (só em testes).

**Spec:** `PLANO.md`. As respostas das fases ficam só em `gabaritos/`.

## Global Constraints

- Todo texto do jogo em português do Brasil, com vírgula decimal.
- Rede 127 V fase-neutro, 60 Hz. Circuito de emergência em 12 V CC.
- Proteção não conta no limite de componentes. Desarmar o disjuntor não tira estrela.
- Choque só acima de 50 V em relação ao terra. Em 12 V não há choque.
- A fase de defeito não tem dicas e não aponta o defeito.
- Toda simplificação aparece com o sinal ≈ e é explicada.
- O exemplo de fase do `PLANO.md` precisa ser aceito sem mudança.
- `src/simulador` e `src/regras` não importam Phaser nem usam `window` ou `document`.

## Review Focus

1. Tocar duas vezes no mesmo borne, ou repetir um fio que já existe: nada é criado (bloco 2).
2. Progresso salvo corrompido ou navegador sem armazenamento: o jogo abre do zero e avisa (bloco 3).
3. Arquivo de fase com erro criado pelo jogador: o jogo mostra o motivo e as outras fases continuam (bloco 3).
4. Girar o celular ou mudar o tamanho da janela no meio da fase: a montagem continua intacta (bloco 6).
5. Medir tensão em um ponto solto, sem ligação: leitura perto de 0 V, não 127 V (bloco 1).

## Tarefas

### Bloco 1: simulador

**Files:** `src/simulador/{complexo,sistema,tipos,componentes,circuito,medidas}.ts`, `testes/simulador.test.ts`

**Produces:**
- `resolver(c: Circuito): Solucao` com `tensao(borne)`, `correnteFio(id)`, `correnteComponente(id)`
- `avancar(c: Circuito, s: Solucao, dt: number): Evento[]` com eventos `desarmou`, `fusivel-queimou`, `lampada-queimou`
- `medirTensao(c, a, b)`, `medirCorrente(c, fio)`, `medirContinuidade(c, a, b)`, `tensaoDeToque(c, borne)`

- [ ] Testes com contas à mão: 127 V em 25,4 Ω = 5 A; duas lâmpadas de 12 Ω em série em 12 V = 0,5 A e 6 V em cada; três lâmpadas de 60 W em paralelo = 1,417 A; circuito aberto = 0 A; curto desarma na hora; 2 × In desarma entre 1 s e 3 s; defasagem de 120° entre duas fases de 127 V = 220 V; ponto solto lê menos de 1 V.
- [ ] Rodar e ver falhar, implementar, rodar e ver passar (`npx vitest run testes/simulador.test.ts`).
- [ ] Commit.

### Bloco 2: regras da partida

**Files:** `src/regras/{fase,sessao,diagnostico,roteiro}.ts`, `testes/regras.test.ts`

**Consumes:** bloco 1.
**Produces:**
- `class Sessao` com `colocar`, `remover`, `ligarFio`, `removerFio`, `trocar`, `operar`, `desligar`, `bloquear`, `energizar`, `registrarTeste`, `passo(dt)`, `estrelas()`
- `executarRoteiro(sessao, passos: string[]): Resultado`, usado nos gabaritos

- [ ] Testes: choque ao mexer energizado; religamento sem cadeado; estrela perdida sem teste; interruptor no neutro tira a estrela de segurança; proteção fora da contagem; fio repetido ou no mesmo borne não é criado; valores mudam após erro quando a fase pede.
- [ ] Implementar, rodar, commit.

### Bloco 3: fases, chamados, caderno e progresso

**Files:** `fases/casa/*.json`, `chamados/*.json`, `caderno/*.json`, `gabaritos/**`, `fases/fase.schema.json`, `src/regras/{validar,catalogo}.ts`, `src/progresso/progresso.ts`, `scripts/validar.ts`, `testes/{fases,progresso,arquitetura}.test.ts`

- [ ] Testes: toda fase e chamado passa na validação; todo gabarito dá 3 estrelas em todas as variações; todo erro previsto gera a ocorrência esperada; o exemplo do `PLANO.md` é aceito e pode ser resolvido; progresso corrompido volta ao zero; camadas puras não importam tela.
- [ ] Implementar, rodar, commit.

### Bloco 4: bancada

**Files:** `src/jogo/{jogo,bancada,desenhos,fios}.ts`, `src/interface/*.ts`, `src/estilo.css`, `index.html`

- [ ] Arrastar peça, ligar fio (arrastar ou dois toques), operar chaves, multímetro, zoom com dois dedos, corrente animada, consequências visíveis, explicações.
- [ ] Fase 1 jogada do início ao fim no navegador.
- [ ] Commit.

### Bloco 5: mapa, caderno e chamados na tela

**Files:** `src/jogo/mapa.ts`, `src/interface/{caderno,resultado}.ts`

- [ ] Prédios acendem conforme as fases; cinco bairros, quatro marcados "Em breve"; caderno com símbolos; chamado rápido antes de uma fase futura.
- [ ] Commit.

### Bloco 6: teste completo e entrega

**Files:** `testes-navegador/*.spec.ts`, `playwright.config.ts`, `LEIAME.md`

- [ ] Um navegador automático joga as 5 fases com os gabaritos, em 1280×800 e em celular deitado com toque.
- [ ] Girar a tela no meio da fase mantém a montagem. Fase quebrada não derruba o jogo.
- [ ] Conferir imagens das telas, `npm run build`, publicar o link privado, escrever como jogar.
- [ ] Commit.
