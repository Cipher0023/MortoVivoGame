# Fase 3 cooperativa — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fase 3 só termina com os dois na saída, o menino dá pezinho na menina, e cada ajuda fica clara na tela.

**Architecture:** As regras puras (geometria do pezinho, estado da saída, quando dar a dica de troca) ficam em `src/systems/coop.js`, sem Phaser, e são testadas com `node --test`. A PlayScene chama essas funções. Os balões de ajuda são um sistema pequeno de UI (`src/ui/helpBubbles.js`). A fase em si é montada no editor e salva em `src/levels/data/fase3.json`.

**Tech Stack:** Phaser 3.90 (Arcade), Vite 5 e `node:test` (já vem com o Node, sem dependência nova).

**Spec:** `docs/superpowers/specs/2026-12-16-fase3-cooperativa-design.md`

## Global Constraints
- Não mudar `code` (`MORTOVIVO-FASE3-T8B5`) nem `symbols` (`['casa','flor','sol']`) da fase 3 em `config/phases.js`.
- Fases com um personagem só (1 e 2) continuam terminando com um toque na saída.
- Textos para a criança em português, curtos e em maiúsculas nos botões (padrão `act('PUXAR')`).
- Sem dependências novas.

## Review Focus
- **A menina ficar lá em cima sem o menino conseguir subir.** É preciso existir caminho de volta, ou o recomeço da fase (testado no Task 5, no ensaio no navegador).
- **Um personagem sai da saída depois de chegar.** O contador volta para 1/2 e a fase não termina (Task 1, teste `saída esvazia`).
- **Pezinho com o menino no ar, dentro da água, desmontado ou sendo puxado.** Não dá pezinho (Task 2, testes de recusa).
- **A menina pula longe do menino, ou acima dele.** Pulo normal (Task 2, teste `longe`).
- **A dica de troca piscando com a criança só parada pensando, e não travada.** Pisca uma vez só por parada (Task 4, teste `pisca uma vez`).

---

### Task 1: Saída para dois

**Files:**
- Create: `testephaser/src/systems/coop.js`
- Create: `testephaser/tests/coop.test.js`
- Modify: `testephaser/package.json` (script `"test": "node --test tests/"`)
- Modify: `testephaser/src/scenes/PlayScene.js` (`onExitReached`, overlap da linha ~806 e o update)
- Modify: `testephaser/src/scenes/HudScene.js` (indicador "1/2")

**Interfaces:**
- Produces: `exitProgress(atExit: boolean[], total: number) -> { count: number, total: number, done: boolean }`

- [ ] **Step 1: Escrever os testes que falham**
```js
test('um personagem só: um na saída termina', () => assert.deepEqual(exitProgress([true], 1), { count: 1, total: 1, done: true }));
test('dois: um na saída não termina', () => assert.equal(exitProgress([true, false], 2).done, false));
test('dois: os dois terminam', () => assert.equal(exitProgress([true, true], 2).done, true));
test('saída esvazia', () => assert.equal(exitProgress([false, false], 2).count, 0));
```
- [ ] **Step 2:** `npm test`. Esperado: FAIL (módulo não existe).
- [ ] **Step 3:** Implementar `exitProgress` em `coop.js`. Na PlayScene, trocar o overlap que termina a fase por uma checagem por quadro: `atExit = [living, skeleton].filter(presentes).map(c => this.physics.overlap(c, this.exits))`. Se `done`, chama o `onExitReached()` de hoje. Com 2 personagens e `count === 1`, a HUD mostra "1/2" sobre a saída com o rosto de quem falta (`PORTRAIT.living` / `PORTRAIT.skeleton`). Com `count === 0` ou fase de um personagem, não mostra nada.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5: Verificar no navegador** (preview `morto-vivo`, fase 3 atual): levar um personagem até a saída mostra 1/2 e não termina. Levar o segundo termina. Na fase 1, um toque na saída termina.
- [ ] **Step 6:** Commit: `fase 3: saída só termina com os dois`.

### Task 2: Dar pezinho

**Files:**
- Modify: `testephaser/src/systems/coop.js`, `testephaser/tests/coop.test.js`
- Modify: `testephaser/src/config/constants.js` (novo `BOOST`)
- Modify: `testephaser/src/scenes/PlayScene.js` (no update, ao lado de `tryAutoPull`)
- Modify: `testephaser/src/entities/Living.js` (pose "mãos para cima")

**Interfaces:**
- Produces: `canBoost(boy: Pose, girl: Pose, cellSize: number) -> boolean`, em que `Pose = { x, bottom, grounded, busy }` (`busy` = no ar, na água, desmontado, subindo escada ou sendo puxado).
- Produces: `BOOST = { REACH_X: 56, LEVEL_TOLERANCE: 0.33, JUMP_VELOCITY: -800, POSE_MS: 300 }`. Os valores iniciais ficam a critério do builder. O critério é a menina alcançar ~3 blocos de altura.

- [ ] **Step 1: Escrever os testes que falham**
```js
const boy = { x: 100, bottom: 640, grounded: true, busy: false };
const girl = { x: 130, bottom: 640, grounded: true, busy: false };
test('lado a lado no chão: dá pezinho', () => assert.equal(canBoost(boy, girl, 64), true));
test('longe', () => assert.equal(canBoost(boy, { ...girl, x: 300 }, 64), false));
test('alturas diferentes', () => assert.equal(canBoost(boy, { ...girl, bottom: 576 }, 64), false));
test('menino no ar', () => assert.equal(canBoost({ ...boy, grounded: false }, girl, 64), false));
test('menino ocupado (água/puxado)', () => assert.equal(canBoost({ ...boy, busy: true }, girl, 64), false));
test('menina ocupada (desmontada)', () => assert.equal(canBoost(boy, { ...girl, busy: true }, 64), false));
```
- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `canBoost`. Na PlayScene, quando a ativa é a menina e o pulo foi apertado sem auto-pull, e `canBoost` é verdadeiro (só com 2 personagens), aplicar `BOOST.JUMP_VELOCITY` no lugar do pulo normal, tocar o sfx `pullUp` e fazer o menino mostrar a pose "mãos para cima" por `BOOST.POSE_MS`. A pose é provisória: um quadro existente com um tween de esticar até chegar a arte.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5: Verificar no navegador:** a menina ao lado do menino parado pula ~3 blocos. Longe dele, ela pula normal. O menino não ganha pezinho.
- [ ] **Step 6:** Commit: `fase 3: menino dá pezinho na menina`.

### Task 3: Balões de ajuda

**Files:**
- Create: `testephaser/src/ui/helpBubbles.js`
- Modify: `testephaser/src/scenes/PlayScene.js`

**Interfaces:**
- Consumes: `canBoost` (Task 2), o `canPull` existente e o `skeleton.collapsed` existente.
- Produces: `availableHelp(ctx) -> 'boost' | 'pull' | 'bones' | null` em `coop.js` (puro), com `ctx = { boost: boolean, pull: boolean, bonesBelow: boolean }`. A prioridade é `pull > boost > bones`. `bones` vale quando a menina está desmontada e o ativo é o menino.
- Produces: `class HelpBubbles { constructor(scene); show(target, kind); hide(); }`. É um balão desenhado com Graphics e um ícone simples (mãos / mão / ossos) acima de `target`.

- [ ] **Step 1: Testes que falham**
```js
test('prioridade puxar', () => assert.equal(availableHelp({ boost: true, pull: true, bonesBelow: false }), 'pull'));
test('pezinho', () => assert.equal(availableHelp({ boost: true, pull: false, bonesBelow: false }), 'boost'));
test('ossos', () => assert.equal(availableHelp({ boost: false, pull: false, bonesBelow: true }), 'bones'));
test('nada', () => assert.equal(availableHelp({ boost: false, pull: false, bonesBelow: false }), null));
```
- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `availableHelp` e `HelpBubbles`. A cada quadro, só em fase com os dois, mostrar o balão sobre o **parceiro** do ativo, ou esconder. No toque, quando for `boost`, o botão de ação mostra `act('PEZINHO')` (somar ao `touchContextOf`, depois de PUXAR).
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5: Navegador:** encostar a menina no menino mostra as mãos sobre ele. Afastar some. Desmontar a menina e trocar para o menino mostra os ossos sobre ela.
- [ ] **Step 6:** Commit: `fase 3: balões mostram a ajuda disponível`.

### Task 4: Dica de troca

**Files:** `coop.js`, `coop.test.js`, `PlayScene.js`, `TouchControlsScene.js` (piscar o botão `switch`)

**Interfaces:**
- Produces: `shouldHintSwitch(idleMs: number, alreadyHinted: boolean) -> boolean`, com `SWITCH_HINT_MS = 8000`.

- [ ] **Step 1: Testes**
```js
test('antes de 8 s não', () => assert.equal(shouldHintSwitch(7999, false), false));
test('aos 8 s sim', () => assert.equal(shouldHintSwitch(8000, false), true));
test('pisca uma vez', () => assert.equal(shouldHintSwitch(20000, true), false));
```
- [ ] **Step 2:** `npm test`. Esperado: FAIL.
- [ ] **Step 3:** Implementar. Na PlayScene, `idleMs` soma enquanto o ativo está parado sem input. Qualquer input zera `idleMs` e `alreadyHinted`. Quando der verdadeiro, o botão TROCAR (toque) e um "Q" na HUD (teclado) piscam 3 vezes. Só em fase com os dois.
- [ ] **Step 4:** `npm test`. Esperado: PASS.
- [ ] **Step 5:** Commit: `fase 3: dica de troca quando a criança para`.

### Task 5: Montar a fase 3

**Files:**
- Modify: `testephaser/src/levels/data/fase3.json` (pelo editor, fase 5 / `LevelEditor`)
- Modify: `testephaser/src/config/phases.js` (só `look`, se usar filtro, e `headPower` se algum trecho usar a cabeça. `code` e `symbols` não mudam.)
- Modify: `Docs/codigos-das-fases.md` (situação da fase 3)

- [ ] **Step 1:** Backup: copiar o `fase3.json` atual para `testephaser/backups/fase3-antes-2026-12-16.json`.
- [ ] **Step 2:** No editor, montar os 5 trechos na ordem do spec, cada um com uma placa (Sign) de desenho e frase curta:
  1. "O MENINO DÁ PEZINHO!": beirada de 3 blocos. Lá em cima tem uma alavanca que baixa uma escada.
  2. "UM SEGURA, O OUTRO PASSA": botão de segurar → porta. Depois, botão de parede → ponte.
  3. "PULE NOS OSSOS!": plataforma alcançável só quicando, com degrau de 1 bloco para puxar.
  4. "PUXE PRA FORA DA ÁGUA": trecho de água rasa.
  5. "OS DOIS NA SAÍDA!": a saída.
- [ ] **Step 3:** Ensaio completo no navegador, jogando do começo ao fim. Em cada trecho, testar a variante "travar": a menina sobe e o menino fica embaixo sem a escada. Precisa haver volta, ou morrer/recomeçar resolve.
- [ ] **Step 4:** Rodar as fases 1 e 2 até a saída, para garantir que não quebraram.
- [ ] **Step 5:** Atualizar `codigos-das-fases.md` (fase 3: "Jogável — cooperativa"). Commit: `fase 3: fase cooperativa montada`.
