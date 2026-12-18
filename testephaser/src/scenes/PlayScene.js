import Phaser from 'phaser';
import { BACKGROUND_LAYERS, COLORS, PHYSICS, CAMERA, ATTACK, SKELETON, WATER, PULL_UP, BOOST, SLOPE, BALL } from '../config/constants.js';
import Living from '../entities/Living.js';
import Skeleton from '../entities/Skeleton.js';
import { createEnemy, isEnemyType } from '../entities/enemyTypes.js';
import ThrownArm from '../entities/ThrownArm.js';
import SkullHead from '../entities/SkullHead.js';
import Ball from '../entities/Ball.js';
import Hazard from '../hazards/Hazard.js';
import StaticWall from '../interactables/StaticWall.js';
import PushableBlock from '../interactables/PushableBlock.js';
import PressureButton from '../interactables/PressureButton.js';
import HoldButton from '../interactables/HoldButton.js';
import WallButton from '../interactables/WallButton.js';
import Lever from '../interactables/Lever.js';
import KeyItem from '../interactables/KeyItem.js';
import LockedDoor from '../interactables/LockedDoor.js';
import ExitButton from '../interactables/ExitButton.js';
import { exitProgress, canBoost, availableHelp, shouldHintSwitch } from '../systems/coop.js';
import HelpBubbles from '../ui/helpBubbles.js';
import Ladder from '../interactables/Ladder.js';
import Sign from '../interactables/Sign.js';
import CharacterManager from '../systems/CharacterManager.js';
import FollowSystem from '../systems/FollowSystem.js';
import { buildLevelFromData, disableInternalFaces } from '../levels/LevelLoader.js';
import { createScenery } from '../levels/scenery.js';
import { supportY, surfaceY, slopeVelocity, isSlopeKey } from '../levels/slopes.js';
import { settingsFor, spriteArea, pieceCollision, piecePassThrough } from '../levels/assetSettings.js';
import { ENTITY_SHAPES, entityCenter, createChannelMarker } from '../levels/entityCatalog.js';
import { isTouchEnabled } from './TouchControlsScene.js';
import { playSfx } from '../audio/sfx.js';
import { playMusic, stopMusic } from '../audio/music.js';
import { PadReader, PAD } from '../input/gamepad.js';
import { isGameMode, scanSceneKey } from '../config/mode.js';
import { markCompleted } from '../config/progress.js';

// Joga qualquer fase no formato do editor (tiles + decorações + peças de
// mecânica, ver entityCatalog). As fases oficiais (src/levels/data) e o
// "Testar" do editor passam por aqui.

const NO_TOUCH = { x: 0, y: 0, jump: false, action: false, drag: null };
// Mira no touch: começa no meio do arco e o dedo arrastado muda o ângulo
// (px de arrasto por grau) e, para os lados, vira o personagem.
const TOUCH_AIM = { START_DEG: 45, PX_PER_DEG: 4, TURN_PX: 40 };
// Rosto que aparece no botão TROCAR (o do parceiro, para quem vai trocar).
// cores do rio: superfície e fundo (ver case 'water')
const WATER_TOP_COLOR = 0x3f8fd6;
const WATER_DEEP_COLOR = 0x0d2b57;
const WATER_TOP_ALPHA = 0.55; // transparência da água na superfície
const RIVER_FAR_COLOR = 0x9fd0ee; // o rio lá longe, clareando
const RIVER_BACK_HEIGHT = 10; // px do rio visível indo pro fundo
const RIVER_FAR_WIDTH = 0.6; // largura lá longe (fração da largura do rio)

// Filtros de cor provisórios por fase (phases.js `look`), enquanto a arte
// própria da fase não chega: matriz de cor 5x4 do Phaser + vinheta.
const PHASE_LOOKS = {
  // nas cores da menina: azul-acinzentado, puxando pro lilás nas sombras
  menina: {
    matrix: [
      0.5, 0.22, 0.12, 0, 0.02,
      0.12, 0.55, 0.2, 0, 0.03,
      0.14, 0.24, 0.72, 0, 0.09,
      0, 0, 0, 1, 0,
    ],
    vignette: { radius: 0.72, strength: 0.4 },
  },
};

const PORTRAIT = { living: 'boy-walk-01', skeleton: 'skeleton-walk-1' };
// mundo nunca mais estreito que a visão da câmera com zoom (960px)
const MIN_WORLD_COLS = 16;
// a água "começa" um pouco abaixo do topo da célula da superfície: quem está
// em pé numa ponte logo acima não encosta nela
const WATER_SURFACE_INSET = 14;
// caiu tanto abaixo do fundo do mundo (não há chão lá): morte
const FALL_DEATH_MARGIN = 80;
// fração do joystick/teclado pra agarrar a escada
const CLIMB_GRAB = 0.3;
// limite de velocidade padrão de um corpo Arcade (fora d'água)
const NORMAL_MAX_VELOCITY = 10000;
// água desenhada por cima dos personagens (semitransparente): quem afunda
// aparece submerso
const WATER_DEPTH = 5;
// sons de movimento: intervalo entre passos/degraus/arrasto (ms) e a
// velocidade de queda mínima pra aterrissagem fazer barulho
const STEP_INTERVAL = 280;
const CLIMB_INTERVAL = 220;
const PUSH_INTERVAL = 160;
const LAND_MIN_FALL_SPEED = 200;

export default class PlayScene extends Phaser.Scene {
  constructor() {
    super('Play');
  }

  // data: { levelData, phase?, returnTo? }. returnTo = cena (dormindo) pra
  // onde voltar ao sair — é como o "Testar" do editor volta pro editor.
  // Num restart (morte) sem argumentos o Phaser repassa os mesmos dados.
  init(data) {
    this.levelData = data.levelData;
    this.phase = data.phase ?? null;
    // tirar a cabeça só existe na fase que ensina (phases.js headPower:
    // true); no teste do editor (sem fase) fica liberado
    this.headPower = this.phase ? this.phase.headPower === true : true;
    // fase cooperativa (phases.js coop: true): regras novas só nela
    this.coop = this.phase?.coop === true;
    this.returnTo = data.returnTo ?? null;
  }

  create() {
    // dica de troca e pose do pezinho: zera a cada (re)começo da fase
    this.idleMs = 0;
    this.switchHinted = false;
    this.boostTween = null;
    this.isResetting = false;
    this.levelComplete = false;
    this.cellSize = this.levelData.tileSize;
    this.worldWidth = computeWorldWidth(this.levelData);
    this.worldHeight = this.levelData.grid.rows * this.cellSize;

    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
    // sem parede no fundo do mundo: cair num buraco é morte (ver update)
    this.physics.world.setBoundsCollision(true, true, true, false);
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);
    this.cameras.main.setZoom(CAMERA.ZOOM);

    createScenery(this);
    const level = buildLevelFromData(this, this.levelData);
    this.tileGroup = level.tileGroup;
    this.slopes = level.slopes;
    this.rampBlockers = level.rampBlockers;
    this.applyPhaseLook();
    this.createEntities();
    this.drawWater();
    this.createBackgroundRivers();
    // redesenha depois da câmera andar (senão o fundo fica um quadro atrasado)
    this.events.on('prerender', () => this.updateBackgroundRivers());
    this.watchSignDevice();
    this.createCharacters();
    this.createInput();
    this.createColliders();
    this.createHUD();
    // balão de ajuda sobre o parceiro (só na fase cooperativa)
    this.helpBubbles = this.coop ? new HelpBubbles(this) : null;
    // música da fase (config/phases.js); morrer e recomeçar não reinicia a
    // música. No teste do editor não há fase: fica sem música.
    playMusic(this, this.phase?.music);
    this.pushSoundTimer = 0;
    // ms que o Vivo está na água (morre em WATER.DROWN_MS). Soma o delta,
    // como os timers do Phaser: com o jogo pausado (celular em pé) não conta.
    this.drownElapsed = 0;
    this.bubbleTimer = 0;
    this.aim = null; // mira do arremesso em andamento: { startTime, angle }
    // touch: o que o botão de AÇÃO faz agora ({ mode, label } ou null) e o
    // modo travado enquanto o dedo segura
    this.touchContext = null;
    this.touchActionMode = null;
    this.arm = null; // braço arremessado (fora do corpo): { object, colliders }
    this.aimGfx = this.add.graphics().setDepth(50);
    this.head = null; // cabeça tirada da Esqueleto: { object, colliders }
    this.collapseTimer = null; // Esqueleto desmontada: quando se remonta
  }

  // ---------------------------------------------------------------------
  // Peças da fase
  // ---------------------------------------------------------------------
  createEntities() {
    const S = this.cellSize;
    this.levers = [];
    this.buttons = [];
    this.holdButtons = [];
    this.wallButtons = [];
    this.balls = [];
    this.gates = [];
    this.grates = [];
    this.bridges = [];
    this.ladders = [];
    this.keyItems = [];
    this.doors = [];
    this.boxes = [];
    this.enemies = [];
    this.waters = [];
    this.exits = [];
    this.exitMarker = null; // "1/2" sobre a saída (showExitWaiting)
    this.signs = [];
    this.spawns = {};
    // cor de conexão -> alvos daquela cor: [{ on, off }] (ver triggerChannel)
    this.channelTargets = new Map();
    this.channelLatched = new Set(); // cores acionadas de vez (alavanca, botões)
    this.channelHolds = new Map(); // cor -> botões de segurar apertados agora
    this.channelOn = new Map(); // cor -> ligada agora
    this.pendingCloses = new Set(); // portões/grades esperando o caminho livrar pra fechar
    this.solidCells = this.findSolidCells();

    const entities = this.levelData.entities;
    const waterCells = new Set(entities.filter((e) => e.type === 'water').map((e) => `${e.col},${e.row}`));

    for (const e of entities) {
      const { x, y } = entityCenter(e.type, e.col, e.row, S);
      const shape = ENTITY_SHAPES[e.type];
      if (isEnemyType(e.type)) {
        this.enemies.push(createEnemy(this, e.type, x, y));
        continue;
      }

      switch (e.type) {
        case 'living':
        case 'skeleton':
          this.spawns[e.type] = { x, bottom: (e.row + 1) * S };
          break;
        case 'exit':
          this.exits.push(new ExitButton(this, x, y));
          break;
        case 'sign':
          this.signs.push(new Sign(this, x, (e.row + 1) * S, e.hint, this.signDevice()).setDepth(-0.5));
          break;

        case 'water': {
          const inset = waterCells.has(`${e.col},${e.row - 1}`) ? 0 : WATER_SURFACE_INSET;
          const height = S - inset;
          // a física é a célula; o desenho é um gradiente contínuo, feito
          // de uma vez pra todo o rio (ver drawWater)
          const water = new Hazard(this, x, e.row * S + inset + height / 2, S, height, COLORS.WATER, ['living', 'skeleton']);
          water.setVisible(false);
          water.row = e.row; // pra achar a superfície (ver surfaceRow)
          water.setDepth(WATER_DEPTH);
          this.waters.push(water);
          break;
        }
        case 'box':
          this.boxes.push(new PushableBlock(this, x, y, shape.w, shape.h));
          break;
        case 'ball':
          this.balls.push(new Ball(this, x, y));
          break;
        case 'key': {
          const key = new KeyItem(this, x, y, { startRevealed: !e.channel });
          // (uma vez à mostra, fica — mesmo com o botão de segurar solto)
          if (e.channel) this.onChannel(e.channel, () => key.reveal());
          this.keyItems.push(key);
          break;
        }
        case 'door': {
          const door = new LockedDoor(this, x, y, shape.w, shape.h);
          door.col = e.col;
          door.row = e.row;
          this.doors.push(door);
          break;
        }
        case 'lever': {
          const lever = new Lever(this, x, y, () => this.triggerChannel(e.channel));
          this.addTriggerMarker(lever, e.channel);
          this.levers.push(lever);
          break;
        }
        case 'button': {
          const button = new PressureButton(this, x, y, () => this.triggerChannel(e.channel));
          this.addTriggerMarker(button, e.channel);
          this.buttons.push(button);
          break;
        }
        case 'holdButton': {
          const button = new HoldButton(this, x, y, (held) => this.setChannelHold(e.channel, button, held));
          this.addTriggerMarker(button, e.channel);
          this.holdButtons.push(button);
          break;
        }
        case 'wallButton': {
          const button = new WallButton(this, this.wallButtonX(e.col, e.row), y, () => this.triggerChannel(e.channel));
          this.addTriggerMarker(button, e.channel);
          this.wallButtons.push(button);
          break;
        }
        case 'gate':
        case 'grate': {
          const wall = new StaticWall(this, x, y, shape.w, shape.h, shape.color);
          wall.col = e.col;
          wall.row = e.row;
          if (e.channel) {
            wall.setMarker(createChannelMarker(this, x, y - S / 2 + 12, e.channel));
            this.onChannel(
              e.channel,
              () => {
                this.pendingCloses.delete(wall);
                wall.destroyWall();
              },
              // fecha quando ninguém estiver no caminho (ver updatePendingCloses)
              () => this.pendingCloses.add(wall)
            );
          }
          (e.type === 'gate' ? this.gates : this.grates).push(wall);
          break;
        }
        case 'bridge': {
          // plataforma de uma via: sólida por cima, atravessável por baixo e
          // pelos lados (dá pra subir nela vindo de uma escada)
          const bridge = new StaticWall(this, x, y, shape.w, shape.h, shape.color, { startSolid: !e.channel });
          bridge.body.checkCollision.down = false;
          bridge.body.checkCollision.left = false;
          bridge.body.checkCollision.right = false;
          if (e.channel) {
            this.onChannel(
              e.channel,
              () => {
                if (bridge.body.enable) return;
                bridge.setColor(COLORS.BRIDGE_ACTIVE);
                bridge.setSolid(true);
                playSfx(this, 'bridge');
              },
              () => {
                if (!bridge.body.enable) return;
                bridge.setSolid(false);
                playSfx(this, 'bridge');
              }
            );
          }
          this.bridges.push(bridge);
          break;
        }
        case 'ladder': {
          const ladder = new Ladder(this, x, y, shape.w, shape.h, { startDropped: !e.channel });
          if (e.channel) this.onChannel(e.channel, () => ladder.drop(), () => ladder.retract());
          this.ladders.push(ladder);
          break;
        }
      }
    }

    // pilhas de portão/grade/porta: sem "teto" nas emendas (ver LevelLoader)
    for (const walls of [this.gates, this.grates, this.doors]) {
      disableInternalFaces(
        walls.map((wall) => ({ c0: wall.col, c1: wall.col, r0: wall.row, r1: wall.row, body: wall.body })),
        { horizontal: false }
      );
    }

    // o que conta como chão pro seguidor e pros inimigos não caírem
    this.floorObjects = new Set([
      ...this.tileGroup.getChildren(),
      ...this.bridges,
      ...this.boxes,
      ...this.gates,
      ...this.grates,
      ...this.doors,
    ]);
  }

  // on: o que o alvo faz quando a cor liga; off (opcional): quando desliga
  // (só acontece com o botão de segurar)
  onChannel(channel, on, off = null) {
    if (!this.channelTargets.has(channel)) this.channelTargets.set(channel, []);
    this.channelTargets.get(channel).push({ on, off });
  }

  // Alavanca, botão ou botão de parede acionado: a cor fica ligada de vez.
  triggerChannel(channel) {
    this.channelLatched.add(channel);
    this.refreshChannel(channel);
  }

  // Botão de segurar: a cor fica ligada enquanto algum deles estiver apertado.
  setChannelHold(channel, button, held) {
    if (!this.channelHolds.has(channel)) this.channelHolds.set(channel, new Set());
    const holds = this.channelHolds.get(channel);
    if (held) holds.add(button);
    else holds.delete(button);
    this.refreshChannel(channel);
  }

  // Liga/desliga os alvos só quando o estado da cor muda.
  refreshChannel(channel) {
    const on = this.channelLatched.has(channel) || (this.channelHolds.get(channel)?.size ?? 0) > 0;
    if (on === (this.channelOn.get(channel) ?? false)) return;
    this.channelOn.set(channel, on);
    for (const target of this.channelTargets.get(channel) ?? []) {
      if (on) target.on();
      else target.off?.();
    }
  }

  // Células cobertas por chão/objeto sólido de verdade (sem rampas nem chão
  // de atravessar): é onde o botão de parede pode se apoiar.
  findSolidCells() {
    const cells = new Set();
    for (const sprite of this.levelData.tiles) {
      if (!pieceCollision(sprite) || piecePassThrough(sprite) || isSlopeKey(sprite.key)) continue;
      const { c0, c1, r0, r1 } = spriteArea(sprite, settingsFor(this.levelData.assets, sprite));
      for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) cells.add(`${c},${r}`);
    }
    return cells;
  }

  // Botão de parede gruda na parede ao lado (a da direita, se houver as duas);
  // sem parede, fica no meio da célula.
  wallButtonX(col, row) {
    const S = this.cellSize;
    const half = ENTITY_SHAPES.wallButton.w / 2;
    if (this.solidCells.has(`${col + 1},${row}`)) return (col + 1) * S - half;
    if (this.solidCells.has(`${col - 1},${row}`)) return col * S + half;
    return col * S + S / 2;
  }

  addTriggerMarker(trigger, channel) {
    createChannelMarker(this, trigger.x, trigger.y - trigger.displayHeight / 2 - 12, channel);
  }

  // ---------------------------------------------------------------------
  // Personagens
  // ---------------------------------------------------------------------
  // Fase pode ter só um dos dois: o outro existe (o código conta com os
  // dois), mas fica fora do jogo — ver removeFromLevel.
  // Rio desenhado como uma peça só: em cada coluna, da superfície ao fundo,
  // um gradiente claro -> escuro e cada vez mais opaco. Dá a impressão de
  // profundidade e não deixa frestas nem "quebra" entre as células.
  drawWater() {
    if (this.waters.length === 0) return;
    const S = this.cellSize;
    const g = this.add.graphics().setDepth(WATER_DEPTH);
    const columns = new Map();
    for (const water of this.waters) {
      const col = Math.floor(water.x / S);
      const list = columns.get(col) ?? [];
      list.push(water);
      columns.set(col, list);
    }
    const shade = (t) => {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(WATER_TOP_COLOR),
        Phaser.Display.Color.ValueToColor(WATER_DEEP_COLOR),
        1,
        Math.min(t, 1)
      );
      return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    };
    for (const [col, list] of columns) {
      list.sort((a, b) => a.body.top - b.body.top);
      // trechos contínuos da coluna (uma pedra no meio separa)
      let runTop = null;
      let runBottom = null;
      const flush = () => {
        if (runTop === null) return;
        const deep = this.worldHeight - runTop;
        const x = col * S;
        // um retângulo por coluna, sem sobreposição (sobrepor com
        // transparência marcaria linhas): translúcida na superfície — dá
        // pra ver o Vivo afundando — e escura e opaca no fundo
        const bottomT = Math.min(((runBottom - runTop) / deep) * 1.6, 1);
        g.fillGradientStyle(shade(0), shade(0), shade(bottomT), shade(bottomT), WATER_TOP_ALPHA, WATER_TOP_ALPHA, 1, 1);
        g.fillRect(x, runTop, S, runBottom - runTop);
        // brilho na superfície
        g.fillStyle(0xbfe3ff, 0.8).fillRect(x, runTop, S, 4);
        runTop = null;
      };
      for (const w of list) {
        if (runTop !== null && Math.abs(w.body.top - runBottom) > 1) flush();
        // desenho começa no topo da célula (a física tem uma folga embaixo
        // da borda): sem vão entre a grama das margens e a água
        if (runTop === null) runTop = w.row * S;
        runBottom = w.body.bottom;
      }
      flush();
    }
  }

  // O rio continuando pro fundo da imagem: uma faixa em perspectiva acima
  // de cada rio, atrás do chão da fase. A borda de baixo é a superfície do
  // rio (anda com a fase); a de cima anda na velocidade da camada de fundo
  // "perto" — então a água fica sempre ligada ao rio e se inclina conforme a
  // câmera anda, como um rio que segue pra longe. Redesenhada todo quadro.
  createBackgroundRivers() {
    this.backRivers = [];
    if (this.waters.length === 0) return;
    const S = this.cellSize;
    const tops = new Map(); // coluna -> topo da água na superfície
    for (const w of this.waters) {
      const col = Math.floor(w.x / S);
      tops.set(col, Math.min(tops.get(col) ?? Infinity, w.row * S));
    }
    const cols = [...tops.keys()].sort((a, b) => a - b);
    for (const col of cols) {
      const last = this.backRivers[this.backRivers.length - 1];
      if (last && col === last.b + 1 && tops.get(col) === last.y) last.b = col;
      else this.backRivers.push({ a: col, b: col, y: tops.get(col) });
    }
    for (const r of this.backRivers) {
      r.x0 = r.a * S;
      r.x1 = (r.b + 1) * S;
    }
    // atrás do chão da fase (TERRAIN_DEPTH = -1), na frente dos fundos
    this.backRiverGfx = this.add.graphics().setDepth(-5);
  }

  updateBackgroundRivers() {
    const g = this.backRiverGfx;
    if (!g) return;
    g.clear();
    const cam = this.cameras.main;
    const factor = BACKGROUND_LAYERS.near?.factor ?? 0.45;
    const viewW = cam.width / cam.zoom;
    const viewX = cam.scrollX + cam.width / 2 - viewW / 2;
    for (const r of this.backRivers) {
      if (r.x1 < viewX - 200 || r.x0 > viewX + viewW + 200) continue;
      const center = (r.x0 + r.x1) / 2;
      // quanto o fundo "atrasa" em relação à fase, comparado com a câmera
      // centrada no rio: a borda de cima desliza esse tanto
      const shift = (1 - factor) * (cam.scrollX + cam.width / 2 - center);
      const width = r.x1 - r.x0;
      const farW = width * RIVER_FAR_WIDTH;
      const fx0 = center - farW / 2 + shift;
      const fx1 = center + farW / 2 + shift;
      const y = r.y;
      const top = y - RIVER_BACK_HEIGHT;
      // faixas horizontais de baixo pra cima, clareando com a distância
      const steps = 10;
      for (let i = 0; i < steps; i += 1) {
        const t0 = i / steps;
        const t1 = (i + 1) / steps;
        const lx0 = Phaser.Math.Linear(r.x0, fx0, t0);
        const rx0 = Phaser.Math.Linear(r.x1, fx1, t0);
        const lx1 = Phaser.Math.Linear(r.x0, fx0, t1);
        const rx1 = Phaser.Math.Linear(r.x1, fx1, t1);
        const color = Phaser.Display.Color.Interpolate.ColorWithColor(
          Phaser.Display.Color.ValueToColor(WATER_TOP_COLOR),
          Phaser.Display.Color.ValueToColor(RIVER_FAR_COLOR),
          1,
          t1
        );
        g.fillStyle(Phaser.Display.Color.GetColor(color.r, color.g, color.b), 1);
        g.beginPath();
        g.moveTo(lx0, y - t0 * RIVER_BACK_HEIGHT + 0.5);
        g.lineTo(rx0, y - t0 * RIVER_BACK_HEIGHT + 0.5);
        g.lineTo(rx1, y - t1 * RIVER_BACK_HEIGHT);
        g.lineTo(lx1, y - t1 * RIVER_BACK_HEIGHT);
        g.closePath();
        g.fillPath();
      }
      // marolas, menores lá longe
      g.lineStyle(2, 0xe6f4ff, 0.6);
      for (const [t, k] of [[0.25, 0.3], [0.55, 0.22], [0.8, 0.14]]) {
        const lx = Phaser.Math.Linear(r.x0, fx0, t);
        const rx = Phaser.Math.Linear(r.x1, fx1, t);
        const wy = y - t * RIVER_BACK_HEIGHT;
        const len = (rx - lx) * k;
        g.lineBetween(lx + (rx - lx) * 0.2, wy, lx + (rx - lx) * 0.2 + len, wy);
        g.lineBetween(lx + (rx - lx) * 0.6, wy - 4, lx + (rx - lx) * 0.6 + len * 0.7, wy - 4);
      }
      // margem lá do fundo
      g.lineStyle(3, 0x5c2a1e, 0.35).lineBetween(fx0, top, fx1, top);
    }
  }

  // Filtro de cor + vinheta da fase (só com WebGL; no canvas fica sem).
  applyPhaseLook() {
    const look = PHASE_LOOKS[this.phase?.look];
    const fx = this.cameras.main.postFX;
    if (!look || !fx) return;
    if (look.matrix) fx.addColorMatrix().set(look.matrix);
    if (look.vignette) fx.addVignette(0.5, 0.5, look.vignette.radius, look.vignette.strength);
  }

  // Jeito de jogar, pras placas mostrarem o botão certo.
  signDevice() {
    if (isTouchEnabled(this.game)) return 'touch';
    return this.input.gamepad?.total > 0 ? 'gamepad' : 'keyboard';
  }

  watchSignDevice() {
    const gamepad = this.input.gamepad;
    if (!gamepad || this.signs.length === 0) return;
    const refresh = () => this.signs.forEach((sign) => sign.setDevice(this.signDevice()));
    gamepad.on('connected', refresh);
    gamepad.on('disconnected', refresh);
    this.events.once('shutdown', () => {
      gamepad.off('connected', refresh);
      gamepad.off('disconnected', refresh);
    });
  }

  createCharacters() {
    const fallback = { x: this.cellSize * 1.5, bottom: this.cellSize * 2 };
    const livingSpawn = this.spawns.living ?? fallback;
    const skeletonSpawn = this.spawns.skeleton ?? fallback;
    // y = centro do corpo: pés na base da célula (corpo do Vivo 70px, Esqueleto 50px)
    this.living = new Living(this, livingSpawn.x, livingSpawn.bottom - 36);
    this.skeleton = new Skeleton(this, skeletonSpawn.x, skeletonSpawn.bottom - 26);
    // (fase sem nenhum dos dois: arquivo antigo/incompleto — joga com os dois)
    if (this.spawns.living || this.spawns.skeleton) {
      if (!this.spawns.living) this.removeFromLevel(this.living);
      if (!this.spawns.skeleton) this.removeFromLevel(this.skeleton);
    }
    this.characterManager = new CharacterManager(this, this.living, this.skeleton);
    this.followSystem = new FollowSystem(this);
  }

  // Personagem que não está na fase: sem corpo (nenhuma colisão, overlap ou
  // gravidade), invisível e longe de tudo (inimigos não o enxergam).
  removeFromLevel(character) {
    character.absent = true;
    character.body.reset(-10000, -10000);
    character.body.enable = false;
    character.setVisible(false);
  }

  // Tem chão logo à frente nessa direção? Usado pelo parceiro (não anda pra
  // fora de beirada) e pelos inimigos (dão meia-volta na beirada).
  hasGroundAhead(object, dir) {
    const body = object.body;
    const probeX = body.center.x + dir * (body.halfWidth + 8);
    const bodies = this.physics.overlapRect(probeX - 4, body.bottom, 8, 24, true, true);
    if (bodies.some((found) => found.enable && this.floorObjects.has(found.gameObject))) return true;
    // rampa à frente (subindo até um degrau, ou descendo até o fim da sonda)
    return this.slopes.some((slope) => {
      if (probeX < slope.x0 || probeX > slope.x1) return false;
      const y = surfaceY(slope, probeX);
      return y >= body.bottom - SLOPE.MAX_STEP * 2 && y <= body.bottom + 24;
    });
  }

  // Onde se pousa descendo pela coluna x, entre as alturas top e bottom:
  //   null              nada (buraco, ou chão mais fundo que bottom)
  //   { blocked: true } parede passando por cima de top (não dá pra chegar)
  //   { y, safe }       superfície mais alta; safe = sem água por cima dela
  //                     e (pro Vivo) sem inimigo acordado ali perto
  // `who` é quem vai pousar (só o Vivo morre pra inimigo).
  landingAt(x, top, bottom, who) {
    let y = Infinity;
    const bodies = this.physics.overlapRect(x - 4, top, 8, bottom - top, true, true);
    for (const found of bodies) {
      if (!found.enable || !this.floorObjects.has(found.gameObject)) continue;
      if (found.top < top) return { blocked: true };
      y = Math.min(y, found.top);
    }
    for (const slope of this.slopes) {
      if (x < slope.x0 || x > slope.x1) continue;
      const sy = surfaceY(slope, x);
      if (sy >= top && sy <= bottom) y = Math.min(y, sy);
    }
    if (y === Infinity) return null;

    const S = this.cellSize;
    const water = this.waters.some((w) => x > w.body.left && x < w.body.right && w.body.top < y && w.body.bottom > top);
    const enemy =
      who === this.living &&
      this.enemies.some(
        (e) => !e.stunned && Math.abs(e.x - x) < S * 1.5 && e.body.bottom > y - S * 2 && e.body.top < y + 4
      );
    return { y, safe: !water && !enemy };
  }

  jumpSpeedOf(character) {
    return Math.abs(character.jumpVelocity ?? PHYSICS.JUMP_VELOCITY);
  }

  // altura do pulo: v²/2g
  jumpHeightOf(character) {
    const v = this.jumpSpeedOf(character);
    return (v * v) / (2 * PHYSICS.GRAVITY_Y);
  }

  // Inimigo acordado logo à frente do Vivo (a Esqueleto não se machuca)?
  dangerAhead(who, dir) {
    if (who !== this.living) return false;
    const S = this.cellSize;
    const aheadX = who.x + dir * S;
    return this.enemies.some(
      (e) =>
        !e.stunned &&
        Math.abs(e.x - aheadX) < S * 0.9 &&
        e.body.bottom > who.body.top - 4 &&
        e.body.top < who.body.bottom + 4
    );
  }

  // Seguidor numa beirada, indo pra `dir`: 'drop' (descer — o líder está
  // mais embaixo e o pouso é seguro), 'jump' (pular o vão — tem pouso
  // seguro dentro do alcance do pulo e o líder já passou dele) ou null
  // (fica). Nunca pula em água, buraco ou perto de inimigo.
  planEdge(follower, leader, dir) {
    const S = this.cellSize;
    const body = follower.body;
    const edgeX = body.center.x + dir * body.halfWidth;

    if (leader.body.bottom > body.bottom + S / 2) {
      const drop = this.landingAt(edgeX + dir * 20, body.bottom, this.worldHeight, follower);
      if (drop?.safe) return 'drop';
    }

    // alcance do pulo, com folga (no ar por 2v/g)
    const height = this.jumpHeightOf(follower);
    const reach = PHYSICS.MOVE_SPEED * ((2 * this.jumpSpeedOf(follower)) / PHYSICS.GRAVITY_Y) * 0.8;
    for (let d = 16; d <= reach; d += 16) {
      const x = edgeX + dir * d;
      const land = this.landingAt(x, body.bottom - height * 0.6, body.bottom + S * 2, follower);
      if (land?.blocked) return null;
      if (!land?.safe) continue;
      // só pula se o líder já está do outro lado
      return Math.abs(leader.x - body.center.x) >= Math.abs(x - body.center.x) - S / 2 ? 'jump' : null;
    }
    return null;
  }

  // ---------------------------------------------------------------------
  // Input
  // ---------------------------------------------------------------------
  createInput() {
    const kb = this.input.keyboard;
    this.keys = {
      left: kb.addKey('LEFT'),
      leftA: kb.addKey('A'),
      right: kb.addKey('RIGHT'),
      rightD: kb.addKey('D'),
      up: kb.addKey('UP'),
      upW: kb.addKey('W'),
      down: kb.addKey('DOWN'),
      downS: kb.addKey('S'),
      jump: kb.addKey('SPACE'),
      switchKey: kb.addKey('Q'),
      wait: kb.addKey('F'),
      action: kb.addKey('E'),
      attack: kb.addKey('R'),
      head: kb.addKey('C'),
      back: kb.addKey('ESC'),
    };
    this.pad = new PadReader(this);

    // Controles touch: cena overlay que continua rodando entre restarts da
    // fase (morte) e é parada ao sair da fase (ver leaveTo()/exitLevel()).
    this.touchControls = null;
    if (isTouchEnabled(this.game)) {
      if (!this.scene.isActive('TouchControls')) this.scene.launch('TouchControls');
      this.touchControls = this.scene.get('TouchControls');
    }
  }

  // Sai da fase pra outra cena (ex.: leitor de QR), levando junto os overlays.
  leaveTo(sceneKey) {
    stopMusic(this);
    this.scene.stop('TouchControls');
    this.scene.stop('Hud');
    this.scene.start(sceneKey);
  }

  // Botão Menu/Voltar: no teste do editor volta pro editor (que ficou
  // dormindo com tudo como estava); no modo jogo vai pro menu; no modo livro
  // volta pra câmera, pra escanear outra página.
  exitLevel() {
    if (!this.returnTo) {
      this.leaveTo(isGameMode() ? 'MainMenu' : scanSceneKey());
      return;
    }
    stopMusic(this);
    this.scene.stop('TouchControls');
    this.scene.stop('Hud');
    this.scene.wake(this.returnTo);
    this.scene.stop();
  }

  getTouchState() {
    // state só existe depois do create() da cena overlay (1 frame após o launch)
    return this.touchControls?.state ?? NO_TOUCH;
  }

  consumeTouchPress(id) {
    return this.touchControls?.state ? this.touchControls.consumePress(id) : false;
  }

  // ---------------------------------------------------------------------
  // Colisões / overlaps
  // ---------------------------------------------------------------------
  createColliders() {
    const both = [this.living, this.skeleton];
    const solids = [this.tileGroup, ...this.gates, ...this.doors];

    this.physics.add.collider(both, solids);
    // ponte: plataforma de uma via (só depois de ativada, se tiver cor)
    this.physics.add.collider(both, this.bridges);
    // caixa: ambos colidem; só o Vivo empurra (ver handleBoxPush)
    this.physics.add.collider(both, this.boxes);
    // grade: o Vivo nunca passa; o Esqueleto passa apenas "fino"
    this.physics.add.collider(this.living, this.grates);
    this.physics.add.collider(this.skeleton, this.grates, null, (skeleton) => !skeleton.isThin);

    this.physics.add.collider(this.boxes, [...solids, ...this.grates, ...this.bridges, this.rampBlockers]);
    this.physics.add.collider(this.boxes, this.boxes);
    // inimigos e caixas não sobem rampa: pra eles, a rampa é um bloco
    this.physics.add.collider(this.enemies, [...solids, ...this.grates, ...this.boxes, this.rampBlockers]);

    // água funda: os dois se afogam com o tempo (ver updateWater)
    // inimigos: só detectam o Vivo — que os derrota caindo em cima
    this.physics.add.overlap(this.living, this.enemies, (living, enemy) => this.onLivingTouchesEnemy(enemy));
    // Vivo caindo em cima da Esqueleto: ela desmonta
    this.physics.add.overlap(this.living, this.skeleton, () => this.onLivingTouchesSkeleton());

    // chave: cai e para no chão (rampa: ver updateSlopes); passa pelos
    // personagens, que só a pegam
    this.physics.add.collider(this.keyItems, [...solids, ...this.grates, ...this.bridges, ...this.boxes]);
    // chave: qualquer um pega (uma por vez) e fica com quem pegou — é esse
    // personagem que precisa levá-la até a porta
    this.physics.add.overlap(both, this.keyItems, (character, key) => {
      if (key.revealed && !key.collected && !character.hasKey) {
        key.collect();
        character.hasKey = true;
      }
    });

    // botão de pressão: qualquer um dos dois aciona pisando em cima
    this.physics.add.overlap(both, this.buttons, (character, button) => button.press());

    // bola: bate em tudo que é sólido (passa pelos personagens, que só a
    // chutam) e aciona o botão de parede ao bater nele. Rampa: apoio da
    // PlayScene, como os personagens (ver updateSlopes).
    this.physics.add.collider(this.balls, [...solids, ...this.grates, ...this.bridges, ...this.boxes]);
    this.physics.add.collider(this.balls, this.balls);
    this.physics.add.collider(this.balls, this.wallButtons, (ball, button) => button.hit());

    // saída: fora da fase cooperativa, qualquer personagem encerra (como
    // sempre foi); na cooperativa, updateExit checa os dois a cada quadro
    if (!this.coop) this.physics.add.overlap(both, this.exits, () => this.onExitReached());
  }

  createHUD() {
    // HUD em cena própria (ver HudScene). Diferente do touch, é reiniciado a
    // cada restart da fase — launch numa cena já ativa a reinicia — pra limpar
    // o "Fase concluída!".
    this.scene.launch('Hud');
    this.hud = this.scene.get('Hud');
  }

  // ---------------------------------------------------------------------
  // Loop principal
  // ---------------------------------------------------------------------
  // Placas são desenhos vetoriais (Graphics) que o Phaser redesenha a cada
  // quadro, mesmo fora da tela: escondê-las longe da câmera derrubava o tempo
  // de desenho da fase 1 de ~15 ms para ~5 ms.
  cullSigns() {
    const view = this.cameras.main.worldView;
    const margin = 400;
    for (const obj of this.children.list) {
      if (!(obj instanceof Sign)) continue;
      obj.setVisible(obj.x > view.x - margin && obj.x < view.right + margin);
    }
  }

  update(time, delta) {
    this.cullSigns();
    const pad = this.pad;
    pad.update();
    const backKeyPressed = Phaser.Input.Keyboard.JustDown(this.keys.back);
    if (pad.pressed(PAD.SELECT) || backKeyPressed) {
      playSfx(this, 'back');
      this.exitLevel();
      return;
    }

    if (this.isResetting || this.levelComplete) return;

    // Teclado, controle e touch valem ao mesmo tempo. Movimento é um eixo de
    // -1 a 1: teclado dá -1/0/1 e tem prioridade; depois o controle; senão o
    // joystick da tela. No controle e no touch, pra cima só sobe escada; pulo
    // é sempre um botão (A / PULAR).
    const touch = this.getTouchState();
    const k = this.keys;
    const keyX = (k.right.isDown || k.rightD.isDown ? 1 : 0) - (k.left.isDown || k.leftA.isDown ? 1 : 0);
    const keyY = (k.down.isDown || k.downS.isDown ? 1 : 0) - (k.up.isDown || k.upW.isDown ? 1 : 0);
    const moveX = keyX || pad.x || touch.x;
    const climbY = keyY || pad.y || touch.y;
    // "pulo de verdade" (sem o ↑ do teclado): é o que solta da escada
    const jumpButton = k.jump.isDown || pad.held(PAD.A) || touch.jump;
    const jumpDown = jumpButton || k.up.isDown || k.upW.isDown;
    // (todos rodam: JustDown/consumePress só valem uma vez por aperto)
    const jumpKeyPressed = [k.jump, k.up, k.upW].map((key) => Phaser.Input.Keyboard.JustDown(key)).some(Boolean);
    const jumpPressed = this.consumeTouchPress('jump') || jumpKeyPressed || pad.pressed(PAD.A);
    // Touch: um botão de AÇÃO só (ver TouchControlsScene). O que ele faz —
    // interagir ou mirar/lançar — é decidido no aperto, pelo rótulo que ele
    // mostrava, e vale até soltar.
    const touchActionPressed = this.consumeTouchPress('action');
    const touchMode = touchActionPressed ? (this.touchContext?.mode ?? 'action') : this.touchActionMode;
    this.touchActionMode = touch.action ? touchMode : null;
    const touchAttack = touchMode === 'attack';
    const attackHeld = k.attack.isDown || pad.held(PAD.B, PAD.RT) || (touchAttack && touch.action);
    const attackKeyPressed = Phaser.Input.Keyboard.JustDown(k.attack);
    const attackPressed = (touchAttack && touchActionPressed) || attackKeyPressed || pad.pressed(PAD.B, PAD.RT);
    const touchActionHeld = touchMode === 'action' && touch.action;
    const actionHeld = k.action.isDown || pad.held(PAD.X) || touchActionHeld;

    if (this.coop && this.updateExit()) return;
    if (this.updateWater(delta)) return;
    this.updateSlopes();

    const active = this.characterManager.getActive();
    // ataque: o Vivo chuta a bola; a Esqueleto mira o braço (parada — ←/→
    // só viram o lado)
    const aiming = this.updateAim(active, attackHeld, attackPressed, moveX, time, touchAttack && touchActionPressed);
    // pular ao lado do parceiro 1 bloco acima: ele puxa (no lugar do pulo)
    const pulled = jumpPressed && !aiming && this.tryAutoPull(active);
    // fase cooperativa: a menina pulando encostada no menino ganha pezinho
    const boosted = jumpPressed && !aiming && !pulled && this.tryBoost(active);
    active.handleMovement({ x: aiming ? 0 : moveX, jump: aiming || pulled || boosted ? false : jumpDown });

    this.updateLadderClimbing(active, aiming ? 0 : climbY, jumpButton);
    this.updateHelpBubble(active);
    this.updateSwitchHint(delta, Boolean(moveX || climbY || jumpDown || attackHeld || actionHeld || touch.action));

    // troca de personagem
    // (os dois lados do || sempre rodam, pra consumir o aperto do touch)
    const switchPressed = Phaser.Input.Keyboard.JustDown(k.switchKey);
    if (this.consumeTouchPress('switch') || switchPressed || pad.pressed(PAD.Y)) {
      // (sem parceiro na fase, não troca)
      playSfx(this, this.characterManager.switchCharacter() ? 'switch' : 'nope');
      this.idleMs = 0; // trocou: a dica de troca recomeça a contar
    }

    // parceiro: segue por padrão; F / botão ESPERAR manda esperar e libera
    const waitPressed = Phaser.Input.Keyboard.JustDown(k.wait);
    if (this.consumeTouchPress('wait') || waitPressed || pad.pressed(PAD.LB)) {
      if (this.characterManager.hasPartner()) {
        this.followSystem.toggleWait(this.characterManager.getInactive());
        playSfx(this, this.followSystem.waiting ? 'wait' : 'follow');
      } else {
        playSfx(this, 'nope');
      }
    }
    this.followSystem.update(this.characterManager.getActive(), this.characterManager.getInactive());
    this.applySlopeSpeed();

    const actionKeyPressed = Phaser.Input.Keyboard.JustDown(k.action);
    const actionJustDown = (touchMode === 'action' && touchActionPressed) || actionKeyPressed || pad.pressed(PAD.X);

    if (actionJustDown) this.handleAction(active);

    // cabeça da Esqueleto: botão próprio (C / RB / CABEÇA), fora da ação
    const headKeyPressed = Phaser.Input.Keyboard.JustDown(k.head);
    const headPressed = this.consumeTouchPress('head') || headKeyPressed || pad.pressed(PAD.RB);
    // fase em que a menina ainda não tira a cabeça: o botão nem existe
    if (headPressed && this.headPower) {
      if (!(active === this.skeleton && this.skeletonHandlesHead())) playSfx(this, 'nope');
    }

    this.handleBoxPush(active, moveX, actionHeld, delta);
    this.updateDoors();
    for (const enemy of this.enemies) enemy.update();
    this.updateThrownArm();
    this.updateHead();
    this.updateBalls(delta);
    // chave caiu num buraco: volta pro lugar (senão a fase travaria)
    for (const key of this.keyItems) {
      if (key.body.enable && key.body.top > this.worldHeight + FALL_DEATH_MARGIN) key.respawn();
    }
    this.updateHoldButtons();
    this.updatePendingCloses();

    const fallLine = this.worldHeight + FALL_DEATH_MARGIN;
    if (this.living.body.top > fallLine || this.skeleton.body.top > fallLine) {
      this.triggerDeath('fall');
      return;
    }

    this.updateMovementSounds(this.living, 'step', delta);
    this.updateMovementSounds(this.skeleton, 'stepBone', delta);
    this.updateHUD(active);
  }

  // ---------------------------------------------------------------------
  // Rampas (ver levels/slopes.js): a física Arcade só tem caixas, então a
  // cada quadro quem está em cima de uma rampa é "apoiado" na superfície
  // (antes do movimento, pra o pulo ver o apoio) e a velocidade horizontal é
  // ajustada pela inclinação (depois do movimento).
  // ---------------------------------------------------------------------
  updateSlopes() {
    if (this.slopes.length === 0) return;
    const objects = [this.living, this.skeleton, this.head?.object, this.arm?.object, ...this.balls, ...this.keyItems];
    for (const object of objects) {
      if (!object?.body?.enable || object.beingPulled || object.climbing) continue;
      object.onSlope = this.snapToSlope(object);
      // braço voando que bate na rampa cai como numa parede
      if (object.onSlope && object === this.arm?.object) object.land();
    }
  }

  // Apoia o corpo na rampa sob ele (a mais alta, se houver duas). Mexe só no
  // corpo: o desenho acompanha no fim do quadro. Retorna a rampa ou null.
  snapToSlope(object) {
    const body = object.body;
    if (body.velocity.y < 0) return null; // pulando: solta da rampa
    // quem já estava na rampa é "puxado" pra ela ao descer andando
    const stick = object.onSlope ? SLOPE.STICK : 0;
    let best = null;
    let bestY = Infinity;
    for (const slope of this.slopes) {
      if (body.right <= slope.x0 || body.left >= slope.x1) continue;
      const y = supportY(slope, body);
      const sink = body.bottom - y;
      if (sink < -stick || sink > SLOPE.MAX_STEP || y >= bestY) continue;
      best = slope;
      bestY = y;
    }
    if (!best) return null;
    body.position.y += bestY - body.bottom;
    body.updateCenter();
    body.velocity.y = 0;
    // na íngreme não há apoio pra pular
    if (best.kind !== 'steep') body.blocked.down = true;
    return best;
  }

  applySlopeSpeed() {
    for (const character of [this.living, this.skeleton]) {
      const slope = character.onSlope;
      // escorregando: continua até sair dessa rampa (chegar ao pé dela)
      const wasSliding = Boolean(slope) && character.slidingOn === slope;
      character.slidingOn = null;
      if (!slope || character.beingPulled) continue;
      const { vx, sliding } = slopeVelocity(slope, character.body, character.body.velocity.x, wasSliding);
      character.body.setVelocityX(vx);
      if (sliding) character.slidingOn = slope;
    }
  }

  // ---------------------------------------------------------------------
  // Ataques
  // ---------------------------------------------------------------------
  // Pisão do Vivo: caindo e vindo de cima (os pés estavam acima do topo do
  // inimigo no quadro anterior) paralisa o inimigo e quica; qualquer outro
  // contato com um inimigo ativo mata o Vivo.
  // Paralisado, o inimigo não faz mal; pisar nele de novo quica e renova a
  // paralisia.
  onLivingTouchesEnemy(enemy) {
    const body = this.living.body;
    const previousBottom = body.prev.y + body.height;
    const fromAbove = body.velocity.y > 0 && previousBottom <= enemy.body.top + ATTACK.STOMP_TOLERANCE;
    if (!fromAbove) {
      if (!enemy.stunned) this.triggerDeath('enemy');
      return;
    }
    enemy.stun('stomp');
    playSfx(this, 'stomp');
    const jumpHeld = this.keys.jump.isDown || this.getTouchState().jump;
    body.setVelocityY(jumpHeld ? PHYSICS.JUMP_VELOCITY : ATTACK.STOMP_BOUNCE);
  }

  // Mira (segurar o ataque): a seta oscila sozinha no arco; soltar lança no
  // ângulo do momento. Esqueleto: arremessa o braço (no chão, com o braço no
  // corpo). Vivo: chuta a bola que está no pé dele (no chão). Quem mira fica
  // parado (←/→ só viram o lado). Retorna true enquanto está mirando.
  // fromTouch: começou pelo botão da tela — aí a mira segue o dedo
  // arrastado em vez de oscilar sozinha.
  updateAim(active, held, pressed, moveX, time, fromTouch = false) {
    if (!this.aim) {
      if (!pressed) return false;
      const ball = active === this.living ? this.ballInReach() : null;
      const canStart = active === this.living ? Boolean(ball) && this.canKick(ball) : this.canAimArm();
      if (!canStart) {
        // Vivo sem bola no pé; Esqueleto sem o braço, no ar ou na escada
        playSfx(this, 'nope');
        return false;
      }
      this.aim = {
        character: active,
        ball,
        startTime: time,
        angle: fromTouch ? TOUCH_AIM.START_DEG : ATTACK.AIM_MIN_DEG,
        touch: fromTouch,
      };
      // começou o chute: a bola para no pé dele
      ball?.body.setVelocity(0, 0);
      playSfx(this, 'aim');
    }

    const aim = this.aim;
    const stillCan = aim.character === active && (aim.ball ? this.canKick(aim.ball) : this.canAimArm());
    if (!stillCan) {
      this.cancelAim();
      return false;
    }
    if (moveX !== 0) this.setFacing(active, Math.sign(moveX));
    // mirando o chute, a bola fica parada (só a gravidade age)
    if (aim.ball) aim.ball.body.setVelocityX(0);

    if (aim.touch) {
      // touch: arrastar pra cima levanta o arco; pros lados vira o personagem
      const drag = this.getTouchState().drag;
      if (drag) {
        if (Math.abs(drag.dx) > TOUCH_AIM.TURN_PX) this.setFacing(active, Math.sign(drag.dx));
        aim.angle = Phaser.Math.Clamp(
          TOUCH_AIM.START_DEG - drag.dy / TOUCH_AIM.PX_PER_DEG,
          ATTACK.AIM_MIN_DEG,
          ATTACK.AIM_MAX_DEG
        );
      }
    } else {
      // teclado/controle: vai e volta entre as pontas do arco
      const sweep = ((time - aim.startTime) / ATTACK.AIM_SWEEP_MS) % 2;
      const t = sweep < 1 ? sweep : 2 - sweep;
      aim.angle = ATTACK.AIM_MIN_DEG + (ATTACK.AIM_MAX_DEG - ATTACK.AIM_MIN_DEG) * t;
    }

    if (!held) {
      if (aim.ball) aim.ball.kick(this.facingOf(this.living), aim.angle);
      else this.throwArm(aim.angle);
      this.cancelAim();
      return false;
    }
    this.drawAim();
    return true;
  }

  canAimArm() {
    const skeleton = this.skeleton;
    return skeleton.hasArm && !skeleton.collapsed && isOnGround(skeleton) && !skeleton.climbing;
  }

  // O Vivo alcança essa bola pra chutar (de qualquer lado: mirando, ele pode
  // virar pro lado que quiser)?
  canKick(ball) {
    const living = this.living;
    return (
      isOnGround(living) &&
      !living.climbing &&
      Math.abs(ball.x - living.x) < BALL.KICK_REACH_X &&
      Math.abs(ball.body.bottom - living.body.bottom) < BALL.KICK_REACH_Y
    );
  }

  cancelAim() {
    this.aim = null;
    this.aimGfx.clear();
  }

  // lado pra onde o personagem está virado (1 = direita)
  facingOf(character) {
    if (character === this.living) return this.living.flipX ? -1 : 1;
    return character.facing;
  }

  setFacing(character, dir) {
    if (character === this.living) this.living.setFlipX(dir < 0);
    else character.facing = dir;
  }

  // ombro: de onde a mira sai e o braço é lançado
  shoulder() {
    return { x: this.skeleton.x + this.skeleton.facing * 8, y: this.skeleton.y - 12 };
  }

  // Trilho do arco (fraco) + seta no ângulo atual, saindo do ombro da
  // Esqueleto ou do centro da bola.
  drawAim() {
    const aim = this.aim;
    const { x, y } = aim.ball ? { x: aim.ball.x, y: aim.ball.y } : this.shoulder();
    const facing = this.facingOf(aim.character);
    const R = ATTACK.AIM_RADIUS;
    const point = (deg, radius) => {
      const rad = Phaser.Math.DegToRad(deg);
      return { x: x + facing * radius * Math.cos(rad), y: y - radius * Math.sin(rad) };
    };

    const g = this.aimGfx.clear();
    const track = [];
    for (let deg = ATTACK.AIM_MIN_DEG; deg <= ATTACK.AIM_MAX_DEG; deg += 5) track.push(point(deg, R));
    g.lineStyle(3, 0xf6f0e7, 0.45).strokePoints(track);

    // trajetória prevista (lançamento oblíquo, sem contar quiques): pontinhos
    // de papel com contorno café, cada vez menores
    const speed = aim.ball ? BALL.KICK_SPEED : ATTACK.ARM_SPEED;
    const rad = Phaser.Math.DegToRad(aim.angle);
    const vx = facing * speed * Math.cos(rad);
    const vy = -speed * Math.sin(rad);
    const DOTS = 16;
    for (let i = 1; i <= DOTS; i++) {
      const t = i * 0.07;
      const px = x + vx * t;
      const py = y + vy * t + (PHYSICS.GRAVITY_Y * t * t) / 2;
      const size = 6 - (i / DOTS) * 3;
      g.fillStyle(0x2b1d16, 0.9).fillCircle(px, py, size + 2);
      g.fillStyle(0xf6f0e7, 1).fillCircle(px, py, size);
    }

    const tip = point(aim.angle, R);
    g.lineStyle(4, 0x2b1d16, 1).lineBetween(x, y, tip.x, tip.y);
    g.fillStyle(0xd9a55b, 1).fillCircle(tip.x, tip.y, 7);
    g.lineStyle(2, 0x2b1d16, 1).strokeCircle(tip.x, tip.y, 7);
  }

  throwArm(angle) {
    const { x, y } = this.shoulder();
    const object = new ThrownArm(this, x, y, angle, this.skeleton.facing);
    const solids = [this.tileGroup, ...this.gates, ...this.doors, ...this.bridges, ...this.boxes];
    // passa pela grade (é fino como a Esqueleto no modo fino)
    const colliders = [
      this.physics.add.collider(object, solids, () => object.land()),
      // botão de parede: o braço voando aciona e cai
      this.physics.add.collider(object, this.wallButtons, (arm, button) => {
        if (object.flying) button.hit();
        object.land();
      }),
      this.physics.add.overlap(object, this.enemies, (arm, enemy) => {
        if (!object.flying) return;
        enemy.stun('hit');
        object.bounceOff();
      }),
      // caído no chão: a Esqueleto pega de volta encostando
      this.physics.add.overlap(this.skeleton, object, () => {
        if (!object.flying) this.pickUpArm();
      }),
    ];
    this.arm = { object, colliders };
    this.skeleton.hasArm = false;
    playSfx(this, 'throw');
  }

  pickUpArm() {
    if (!this.arm) return;
    for (const collider of this.arm.colliders) collider.destroy();
    this.arm.object.destroy();
    this.arm = null;
    this.skeleton.hasArm = true;
    playSfx(this, 'armPickup');
  }

  updateThrownArm() {
    if (!this.arm) return;
    this.arm.object.update();
    // caiu num buraco: o braço volta sozinho (senão a fase travaria)
    if (this.arm.object.body.top > this.worldHeight + FALL_DEATH_MARGIN) this.pickUpArm();
  }

  // ---------------------------------------------------------------------
  // Bola e botões
  // ---------------------------------------------------------------------
  // Bola no pé do Vivo (na frente dele, ou quase embaixo)? É a que ele
  // começa a mirar pra chutar (ver updateAim).
  ballInReach() {
    const living = this.living;
    const facing = this.facingOf(living);
    return (
      this.balls.find((ball) => {
        const dx = ball.x - living.x;
        return (
          Math.abs(dx) < BALL.KICK_REACH_X &&
          (Math.sign(dx) === facing || Math.abs(dx) < living.body.halfWidth) &&
          Math.abs(ball.body.bottom - living.body.bottom) < BALL.KICK_REACH_Y
        );
      }) ?? null
    );
  }

  updateBalls(delta) {
    for (const ball of this.balls) {
      // rampa: rola morro abaixo
      if (ball.onSlope) ball.body.velocity.x -= ball.onSlope.up * BALL.SLOPE_ACCEL * (delta / 1000);
      ball.update(delta);
      if (ball.body.top > this.worldHeight + FALL_DEATH_MARGIN) ball.respawn();
    }
  }

  // Botão de segurar: apertado enquanto tiver peso em cima.
  updateHoldButtons() {
    if (this.holdButtons.length === 0) return;
    const weights = [this.living, this.skeleton, ...this.boxes, ...this.balls, this.head?.object].filter(Boolean);
    for (const button of this.holdButtons) {
      button.setHeld(weights.some((weight) => this.physics.overlap(weight, button)));
    }
  }

  // Portão/grade só fecham com o caminho livre (fechar em cima de alguém o
  // prenderia dentro da parede).
  updatePendingCloses() {
    if (this.pendingCloses.size === 0) return;
    const bodies = [
      this.living,
      this.skeleton,
      ...this.boxes,
      ...this.balls,
      ...this.enemies,
      this.head?.object,
      this.arm?.object,
    ]
      .filter(Boolean)
      .map((object) => object.body);
    for (const wall of this.pendingCloses) {
      const bounds = wall.getBounds();
      const blocked = bodies.some(
        (body) => body.right > bounds.left && body.left < bounds.right && body.bottom > bounds.top && body.top < bounds.bottom
      );
      if (blocked) continue;
      wall.closeWall();
      this.pendingCloses.delete(wall);
    }
  }

  // ---------------------------------------------------------------------
  // Ação (E / botão AÇÃO). Prioridade: alavanca > puxar o parceiro > (Vivo)
  // pegar/soltar a cabeça da Esqueleto ou agarrar caixa. Sem nada pra fazer:
  // som de "não dá". Tirar/pôr a cabeça é outro botão (ver update).
  // ---------------------------------------------------------------------
  handleAction(active) {
    const lever = this.levers.find((candidate) => this.physics.overlap(active, candidate));
    if (lever) {
      if (lever.pulled) playSfx(this, 'nope');
      else lever.toggle();
      return;
    }
    if (this.canPull(active, this.partnerOf(active))) {
      this.pullPartner(active);
      return;
    }
    const done = active === this.living && this.livingHandlesHead();
    // ao lado de uma caixa, a ação é agarrá-la (ver handleBoxPush)
    if (!done && !(active === this.living && this.boxesTouching(active).length > 0)) playSfx(this, 'nope');
  }

  livingHandlesHead() {
    const head = this.head?.object;
    if (!head) return false;
    if (head.carrier === this.living) {
      this.dropHeadFromLiving();
      return true;
    }
    if (head.carrier || !this.isNear(this.living, head)) return false;
    head.carry(this.living);
    return true;
  }

  skeletonHandlesHead() {
    const skeleton = this.skeleton;
    if (skeleton.collapsed) return false;
    if (skeleton.hasHead) {
      this.removeHead();
      return true;
    }
    const head = this.head.object;
    // voltar ao tamanho normal dentro da grade faria ela atravessá-la (a
    // sobreposição é grande demais pro Arcade separar)
    if (head.carrier || !this.isNear(skeleton, head) || !this.canAttachHead()) return false;
    this.attachHead();
    return true;
  }

  isNear(character, object) {
    return (
      Math.abs(character.x - object.x) < SKELETON.HEAD_REACH_X &&
      Math.abs(character.body.bottom - object.body.bottom) < SKELETON.HEAD_REACH_Y
    );
  }

  // A cabeça cai atrás da Esqueleto (pra ela seguir em frente) e fica lá.
  removeHead() {
    const skeleton = this.skeleton;
    const object = new SkullHead(this, skeleton.x - skeleton.facing * 20, skeleton.body.top);
    const solids = [this.tileGroup, ...this.gates, ...this.doors, ...this.grates, ...this.bridges, ...this.boxes];
    const colliders = [
      this.physics.add.collider(object, solids),
      // o Vivo sobe nela: sólida só pra quem vem de cima (passa por ela andando)
      this.physics.add.collider(this.living, object, null, (living) => {
        const body = living.body;
        return body.velocity.y >= 0 && body.prev.y + body.height <= object.body.top + 4;
      }),
    ];
    this.head = { object, colliders };
    skeleton.removeHead();
  }

  attachHead() {
    for (const collider of this.head.colliders) collider.destroy();
    this.head.object.destroy();
    this.head = null;
    this.skeleton.attachHead();
  }

  // Solta na frente do Vivo; se ali tem parede/grade, solta onde ele está.
  dropHeadFromLiving() {
    const living = this.living;
    const facing = living.flipX ? -1 : 1;
    const half = SKELETON.HEAD_SIZE / 2;
    let x = living.x + facing * 30;
    const y = living.body.bottom - half - 2;
    const blocked = this.physics
      .overlapRect(x - half, y - half, half * 2, half * 2, false, true)
      .some((body) => body.enable && this.isWall(body.gameObject));
    if (blocked) x = living.x;
    this.head.object.dropAt(x, y);
  }

  isWall(gameObject) {
    return (
      this.tileGroup.contains(gameObject) ||
      this.gates.includes(gameObject) ||
      this.doors.includes(gameObject) ||
      this.grates.includes(gameObject)
    );
  }

  updateHead() {
    const head = this.head?.object;
    if (!head) return;
    head.followCarrier();
    head.update();
    // caiu num buraco: volta pra Esqueleto (senão ela ficaria fina pra sempre)
    if (!head.carrier && head.body.top > this.worldHeight + FALL_DEATH_MARGIN) {
      if (!this.skeleton.collapsed && this.canAttachHead()) this.attachHead();
      else head.dropAt(this.skeleton.x, this.skeleton.body.top - SKELETON.HEAD_SIZE);
    }
  }

  // Vivo caindo em cima da Esqueleto (mesmo teste do pisão): ela desmonta —
  // pilha de ossos imóvel por SKELETON.COLLAPSE_MS — e o Vivo quica.
  onLivingTouchesSkeleton() {
    const skeleton = this.skeleton;
    if (skeleton.collapsed) return;
    const body = this.living.body;
    const previousBottom = body.prev.y + body.height;
    if (!(body.velocity.y > 0 && previousBottom <= skeleton.body.top + ATTACK.STOMP_TOLERANCE)) return;

    skeleton.collapse();
    // fase cooperativa: segurando o pulo, ela vira trampolim (pulo inteiro a
    // partir da cabeça dela, ~4 blocos) — como no pisão nos inimigos
    const jumpHeld = this.coop && (this.keys.jump.isDown || this.keys.up.isDown || this.keys.upW.isDown || this.pad.held(PAD.A) || this.getTouchState().jump);
    body.setVelocityY(jumpHeld ? PHYSICS.JUMP_VELOCITY : ATTACK.STOMP_BOUNCE);
    this.collapseTimer = this.time.delayedCall(SKELETON.COLLAPSE_MS, () => {
      this.collapseTimer = null;
      skeleton.reassemble();
    });
  }

  // ---------------------------------------------------------------------
  // Puxar o parceiro: quem está no chão, na borda, puxa o outro que está
  // logo abaixo (num degrau mais baixo ou na água) pra cima, ao seu lado.
  // ---------------------------------------------------------------------
  partnerOf(character) {
    return character === this.living ? this.skeleton : this.living;
  }

  // helper (em pé, em cima) pode puxar partner? Só com os pés de partner
  // PULL_UP.LEVEL_DIFF bloco abaixo dos de helper, e lado a lado. Na água,
  // vale qualquer profundidade até esse 1 bloco (mais fundo, ele se afoga).
  canPull(helper, partner) {
    if (helper.beingPulled || partner.beingPulled) return false;
    if (helper.collapsed || helper.climbing || helper.inWater || !isOnGround(helper)) return false;
    if (Math.abs(partner.x - helper.x) >= PULL_UP.REACH_X) return false;
    const levels = (partner.body.bottom - helper.body.bottom) / this.cellSize;
    const maxLevels = PULL_UP.LEVEL_DIFF + PULL_UP.LEVEL_TOLERANCE;
    if (partner.inWater) return levels > 0 && levels <= maxLevels;
    return Math.abs(levels - PULL_UP.LEVEL_DIFF) <= PULL_UP.LEVEL_TOLERANCE;
  }

  // Fase cooperativa: parado ~8 s sem mexer, o TROCAR pisca (touch) e aparece
  // "Q = TROCAR" no alto da tela (teclado/controle). Uma vez por parada.
  updateSwitchHint(delta, anyInput) {
    if (!this.coop || !this.characterManager.hasPartner()) return;
    if (anyInput) {
      this.idleMs = 0;
      this.switchHinted = false;
      return;
    }
    this.idleMs = (this.idleMs ?? 0) + delta;
    if (!shouldHintSwitch(this.idleMs, this.switchHinted)) return;
    this.switchHinted = true;
    this.touchControls?.flashButton?.('switch');
    const cam = this.cameras.main;
    const text = this.add.text(cam.width / 2, 40, 'Q = TROCAR', { fontFamily: 'sans-serif', fontSize: '26px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 5 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(100);
    this.tweens.add({ targets: text, alpha: 0.2, duration: 300, yoyo: true, repeat: 2, onComplete: () => text.destroy() });
  }

  // Mostra sobre o parceiro a ajuda que dá pra fazer agora (puxar, pezinho,
  // trampolim de ossos). Só na fase cooperativa.
  updateHelpBubble(active) {
    if (!this.helpBubbles) return;
    const partner = this.partnerOf(active);
    if (!this.characterManager.hasPartner() || active.beingPulled) {
      this.helpBubbles.hide();
      return;
    }
    const kind = availableHelp({
      pull: this.canPull(active, partner) || this.canPull(partner, active),
      boost: this.canBoostNow(active),
      // trampolim: menino no controle, perto da menina em pé — dica de pular nela
      bonesBelow: active === this.living && !this.skeleton.collapsed && isOnGround(this.skeleton) && Math.abs(active.x - this.skeleton.x) < PULL_UP.REACH_X,
    });
    if (kind) this.helpBubbles.show(partner, kind);
    else this.helpBubbles.hide();
  }

  // Pose pro pezinho (systems/coop.js canBoost). Ocupado: na água,
  // desmontado, na escada, sendo puxado ou andando.
  boostPose(character) {
    const busy = Boolean(character.inWater || character.collapsed || character.climbing || character.beingPulled || character.absent) || (character === this.living && Math.abs(character.body.velocity.x) > 5);
    return { x: character.x, bottom: character.body.bottom, grounded: isOnGround(character), busy };
  }

  canBoostNow(girl) {
    if (!this.coop || girl !== this.skeleton || !this.characterManager.hasPartner()) return false;
    return canBoost(this.boostPose(this.living), this.boostPose(this.skeleton), this.cellSize, BOOST.REACH_X, BOOST.LEVEL_TOLERANCE);
  }

  // A menina pulou encostada no menino parado: sobe bem mais alto e ele faz a
  // pose de mãos pra cima (provisória: estica pra cima e volta). Retorna true
  // se deu pezinho (no lugar do pulo normal).
  tryBoost(active) {
    if (!this.canBoostNow(active)) return false;
    active.body.setVelocityY(BOOST.JUMP_VELOCITY);
    playSfx(this, 'pullUp');
    const boy = this.living;
    if (!this.boostTween?.isPlaying()) {
      const baseY = boy.scaleY;
      this.boostTween = this.tweens.add({
        targets: boy,
        scaleY: baseY * 1.12,
        duration: BOOST.POSE_MS / 2,
        yoyo: true,
        ease: 'Quad.easeOut',
        onComplete: () => boy.setScale(boy.scaleX, baseY),
      });
    }
    return true;
  }

  // O personagem controlado pulou: se o parceiro está 1 bloco acima, ao
  // lado, ele o puxa. Retorna true se puxou.
  tryAutoPull(active) {
    const partner = this.partnerOf(active);
    if (active.collapsed || !this.canPull(partner, active)) return false;
    this.pullPartner(partner);
    return true;
  }

  // Sobe o parceiro até ficar em pé ao lado de quem puxou (sem física
  // durante a subida, pra não enroscar na quina).
  pullPartner(helper) {
    const partner = this.partnerOf(helper);
    const target = { x: helper.x, y: helper.body.bottom - partner.body.height / 2 - 1 };
    partner.beingPulled = true;
    partner.climbing = false;
    partner.body.setVelocity(0, 0);
    partner.body.enable = false;
    playSfx(this, 'pullUp');
    this.tweens.add({
      targets: partner,
      x: target.x,
      y: target.y,
      duration: PULL_UP.DURATION_MS,
      ease: 'Quad.easeOut',
      onComplete: () => {
        partner.body.enable = true;
        partner.body.reset(target.x, target.y);
        partner.beingPulled = false;
      },
    });
  }

  // Linha (célula) da superfície da água sob o personagem, ou null.
  surfaceRow(character) {
    const reach = this.cellSize / 2 + character.body.halfWidth;
    const rows = this.waters.filter((water) => Math.abs(water.x - character.x) < reach).map((water) => water.row);
    return rows.length > 0 ? Math.min(...rows) : null;
  }

  sinkSpeed(living) {
    const row = this.surfaceRow(living);
    const plungeTo = row === null ? -Infinity : (row + WATER.PLUNGE_DEPTH) * this.cellSize;
    return living.body.bottom < plungeTo ? WATER.PLUNGE_SPEED : WATER.SINK_SPEED;
  }

  // y dos pés além do qual o Vivo se afoga: mais que 1 bloco abaixo da borda
  // — exatamente onde o parceiro deixa de alcançá-lo pra puxar (canPull).
  drownDepth(living) {
    const row = this.surfaceRow(living);
    if (row === null) return Infinity;
    return (row + PULL_UP.LEVEL_DIFF + PULL_UP.LEVEL_TOLERANCE) * this.cellSize;
  }

  // ---------------------------------------------------------------------
  // Água: "tchibum" ao entrar (os dois). O Vivo não morre na hora: afunda
  // devagar, fica lento e sem pulo (ver Living) e se afoga depois de
  // WATER.DROWN_MS — tempo pro parceiro puxá-lo pra fora. Retorna true se
  // ele se afogou.
  // ---------------------------------------------------------------------
  updateWater(delta) {
    for (const character of [this.living, this.skeleton]) {
      if (character.beingPulled) continue;
      const inWater = this.waters.length > 0 && this.physics.overlap(character, this.waters);
      if (inWater && !character.wasInWater) playSfx(this, 'splash');
      character.wasInWater = inWater;
    }

    // os dois afundam igual (a menina também se afoga): cada um com o seu
    // tempo debaixo d'água
    for (const character of [this.living, this.skeleton]) {
      character.inWater = Boolean(character.wasInWater) && !character.beingPulled;
      // mergulha até meio bloco e depois afunda devagar: o limite vale em
      // cada passo da física (que pode rodar mais de um passo por quadro)
      character.body.maxVelocity.y = character.inWater ? this.sinkSpeed(character) : NORMAL_MAX_VELOCITY;
      if (!character.inWater) {
        character.drownElapsed = 0;
        character.bubbleTimer = 0;
        character.clearTint();
        continue;
      }

      character.drownElapsed = (character.drownElapsed ?? 0) + delta;
      character.bubbleTimer = (character.bubbleTimer ?? 0) - delta;
      if (character.bubbleTimer <= 0) {
        playSfx(this, 'bubbles');
        character.bubbleTimer = WATER.BUBBLE_INTERVAL_MS;
      }
      // pisca azul enquanto se afoga
      if (Math.floor(character.drownElapsed / 250) % 2) character.setTint(0x6699ff);
      else character.clearTint();

      if (character.drownElapsed >= WATER.DROWN_MS || character.body.bottom > this.drownDepth(character)) {
        this.triggerDeath('water');
        return true;
      }
    }
    return false;
  }

  getKeyHolder() {
    return [this.living, this.skeleton].find((character) => character.hasKey) ?? null;
  }

  // Escada: agarra ao apertar ↑/↓ (ou joystick) em cima dela; aí fica sem
  // gravidade subindo/descendo. Passar pela escada andando ou pulando não
  // agarra — senão o pulo morreria no meio dela. Pulo solta a escada.
  updateLadderClimbing(active, climbY, jumpButton) {
    for (const character of [this.living, this.skeleton]) {
      const onLadder = this.ladders.some((ladder) => ladder.dropped && this.physics.overlap(character, ladder));
      const isActive = character === active;

      if (!onLadder || (isActive && jumpButton) || character.collapsed) {
        character.climbing = false;
      } else if (isActive && Math.abs(climbY) > CLIMB_GRAB) {
        character.climbing = true;
      }

      character.body.allowGravity = !character.climbing;
      if (character.climbing) {
        character.body.setVelocityY(isActive ? PHYSICS.CLIMB_SPEED * climbY : 0);
      }
    }
  }

  // Voltar ao tamanho normal dentro de uma grade faria o Esqueleto
  // atravessá-la (a sobreposição é grande demais pro Arcade separar).
  canAttachHead() {
    return !this.grates.some((grate) => !grate.destroyed && this.physics.overlap(this.skeleton, grate));
  }

  // caixas encostadas no personagem, de qualquer lado
  boxesTouching(character) {
    return this.boxes.filter((box) => {
      const reach = box.displayWidth / 2 + character.body.halfWidth + 10;
      return Math.abs(box.x - character.x) < reach && Math.abs(box.y - character.y) < 50;
    });
  }

  // moveX: eixo de -1 a 1 — a caixa anda na mesma proporção que o Vivo.
  // Segurando a ação ao lado de uma caixa, o Vivo a agarra: andando pra ela
  // empurra; andando pro lado oposto puxa (e anda na velocidade da caixa,
  // senão se afastaria e soltaria).
  handleBoxPush(active, moveX, actionHeld, delta) {
    let pushed = null;
    if (active === this.living && actionHeld && moveX !== 0) {
      const living = this.living;
      const touching = this.boxesTouching(living);
      // a da frente (empurrar) tem preferência sobre a de trás (puxar)
      const ahead = touching.find((box) => Math.sign(box.x - living.x) === Math.sign(moveX));
      pushed = ahead ?? touching[0] ?? null;
      if (pushed && !ahead) living.body.setVelocityX(PHYSICS.BLOCK_PUSH_SPEED * moveX);
    }
    for (const box of this.boxes) {
      if (box === pushed) box.push(moveX);
      else box.stop();
    }

    // arrasto da caixa: som repetido enquanto empurra
    this.pushSoundTimer = pushed ? this.pushSoundTimer - delta : 0;
    if (pushed && this.pushSoundTimer <= 0) {
      playSfx(this, 'push');
      this.pushSoundTimer = PUSH_INTERVAL;
    }
  }

  // Passos no chão (ritmo acompanha a velocidade), degraus na escada e
  // baque ao aterrissar de uma queda. Vale pros dois personagens (o parceiro
  // seguindo também faz barulho).
  updateMovementSounds(character, stepSound, delta) {
    const body = character.body;
    const onGround = body.blocked.down || body.touching.down;
    if (onGround && !character.wasOnGround && (character.lastVelocityY ?? 0) > LAND_MIN_FALL_SPEED) {
      playSfx(this, 'land');
    }
    character.wasOnGround = onGround;
    character.lastVelocityY = body.velocity.y;

    let sound = null;
    let interval = 0;
    if (character.climbing && Math.abs(body.velocity.y) > 10) {
      sound = 'climb';
      interval = CLIMB_INTERVAL;
    } else if (onGround && Math.abs(body.velocity.x) > 10) {
      sound = stepSound;
      const speed = Math.abs(body.velocity.x) / PHYSICS.MOVE_SPEED;
      interval = STEP_INTERVAL / Math.max(speed, 0.4);
    }
    if (!sound) {
      character.stepTimer = 0;
      return;
    }
    character.stepTimer = (character.stepTimer ?? 0) - delta;
    if (character.stepTimer <= 0) {
      playSfx(this, sound);
      character.stepTimer = interval;
    }
  }

  // Porta: abre quando quem está com a chave encosta. Abre a coluna inteira
  // de células de porta encostadas e gasta a chave (uma chave, uma porta).
  updateDoors() {
    const holder = this.getKeyHolder();
    if (!holder) return;
    const touched = this.doors.find(
      (door) => !door.opened && Math.abs(door.x - holder.x) < 50 && Math.abs(door.y - holder.y) < 70
    );
    if (!touched) return;

    const column = this.doors.filter((door) => door.col === touched.col && !door.opened);
    const rows = new Set(column.map((door) => door.row));
    let top = touched.row;
    let bottom = touched.row;
    while (rows.has(top - 1)) top--;
    while (rows.has(bottom + 1)) bottom++;
    for (const door of column) {
      if (door.row >= top && door.row <= bottom) door.open();
    }
    holder.hasKey = false;
  }

  // HUD enxuto: só o ícone da chave, quando alguém está com ela.
  updateHUD(active) {
    // o create() da HudScene só roda no frame seguinte ao launch
    if (!this.hud.keyBadge) return;
    this.hud.setKey(Boolean(this.getKeyHolder()));
    const waiting = this.followSystem.waiting;
    // (setText ignora texto igual, então chamar todo frame é barato)
    if (this.touchControls?.buttons) {
      this.touchControls.setButtonLabel('wait', waiting ? 'SEGUIR' : 'ESPERAR');
      this.updateTouchButtons(active);
    }
  }

  // Celular: só aparece o que dá para usar agora.
  //   AÇÃO    um botão só, com o nome do que vai fazer (ver touchContextOf);
  //           some quando não há nada para fazer
  //   PULAR   some com a Esqueleto desmontada (ela não se mexe)
  //   CABEÇA  só a Esqueleto tira/põe (o Vivo carrega a cabeça com a AÇÃO);
  //           some desmontada ou com a cabeça nas mãos do Vivo
  //   TROCAR / ESPERAR  só em fase com os dois personagens
  updateTouchButtons(active) {
    const skeleton = this.skeleton;
    const isSkeleton = active === skeleton;
    const skeletonFree = isSkeleton && !skeleton.collapsed;
    const touch = this.touchControls;

    // enquanto o dedo segura a ação, o rótulo fica o do aperto
    if (!this.touchActionMode) this.touchContext = this.touchContextOf(active);
    const context = this.touchContext;
    touch.setButtonVisible('action', Boolean(context) || Boolean(this.touchActionMode));
    if (context) touch.setButtonLabel('action', context.label);

    touch.setButtonVisible('jump', !(isSkeleton && skeleton.collapsed));
    touch.setButtonVisible('head', this.headPower && skeletonFree && this.head?.object.carrier !== this.living);

    // fase com um personagem só: não tem com quem trocar nem quem esperar
    const hasPartner = this.characterManager.hasPartner();
    touch.setButtonVisible('switch', hasPartner);
    touch.setButtonVisible('wait', hasPartner);
    if (hasPartner) touch.setButtonImage('switch', isSkeleton ? PORTRAIT.living : PORTRAIT.skeleton);
  }

  // O que o botão de AÇÃO faria agora, na mesma ordem de handleAction():
  // alavanca > puxar o parceiro > (Vivo) cabeça > caixa; sem nada disso, o
  // ataque (chutar a bola no pé / arremessar o braço). null = nada a fazer.
  touchContextOf(active) {
    if (active.collapsed || active.beingPulled) return null;
    const act = (label) => ({ mode: 'action', label });
    const attack = (label) => ({ mode: 'attack', label });
    if (this.levers.some((lever) => !lever.pulled && this.physics.overlap(active, lever))) return act('ALAVANCA');
    if (this.characterManager.hasPartner() && this.canPull(active, this.partnerOf(active))) return act('PUXAR');
    if (active === this.living) {
      const head = this.head?.object;
      if (head?.carrier === this.living) return act('SOLTAR');
      if (head && !head.carrier && this.isNear(this.living, head)) return act('PEGAR');
      if (this.boxesTouching(active).length > 0) return act('EMPURRAR');
      const ball = this.ballInReach();
      if (ball && this.canKick(ball)) return attack('CHUTAR');
      return null;
    }
    if (this.canAimArm()) return attack('BRAÇO');
    return null;
  }

  triggerDeath(reason) {
    if (this.isResetting || this.levelComplete) return;
    this.isResetting = true;
    this.lastDeathReason = reason || 'unknown';
    this.cancelAim();
    if (reason === 'water') playSfx(this, 'bubbles');
    if (reason === 'enemy') playSfx(this, 'hit');
    playSfx(this, reason === 'fall' ? 'fall' : 'death');
    this.physics.pause();
    this.cameras.main.flash(200, 200, 0, 0);
    this.time.delayedCall(350, () => this.scene.restart());
  }

  // Quem está na fase (o ausente não conta) e quantos estão na saída. Com
  // os dois, mostra "1/2" e o rosto de quem falta sobre a saída. Retorna
  // true se a fase terminou.
  updateExit() {
    if (this.exits.length === 0) return false;
    const present = [this.living, this.skeleton].filter((c) => c && !c.absent);
    const atExit = present.map((c) => this.exits.some((exit) => touchesBody(c, exit)));
    // fora da fase cooperativa: qualquer um na saída termina (como sempre foi)
    const progress = exitProgress(atExit, present.length);
    this.showExitWaiting(progress.total > 1 && progress.count > 0 && !progress.done ? present[atExit.indexOf(false)] : null);
    if (!progress.done) return false;
    this.onExitReached();
    return true;
  }

  // Marcador "1/2" + rosto de quem falta, sobre a primeira saída. missing =
  // personagem que falta, ou null pra esconder.
  showExitWaiting(missing) {
    if (!missing) {
      this.exitMarker?.setVisible(false);
      return;
    }
    if (!this.exitMarker) {
      const exit = this.exits[0];
      const text = this.add.text(0, 0, '1/2', { fontFamily: 'sans-serif', fontSize: '22px', fontStyle: 'bold', color: '#ffffff', stroke: '#000000', strokeThickness: 4 }).setOrigin(1, 0.5);
      const face = this.add.image(6, 0, PORTRAIT.living).setOrigin(0, 0.5);
      this.exitMarker = this.add.container(exit.x, exit.y - 70, [text, face]).setDepth(50);
      this.exitMarkerFace = face;
      this.tweens.add({ targets: this.exitMarker, y: exit.y - 78, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const key = missing === this.living ? PORTRAIT.living : PORTRAIT.skeleton;
    if (this.exitMarkerFace.texture.key !== key) this.exitMarkerFace.setTexture(key);
    this.exitMarkerFace.setDisplaySize(30 * (this.exitMarkerFace.width / this.exitMarkerFace.height), 30);
    this.exitMarker.setVisible(true);
  }

  onExitReached() {
    if (this.levelComplete) return;
    this.levelComplete = true;
    this.physics.pause();
    // libera a próxima fase (no teste do editor não há fase do livro)
    if (this.phase && !this.returnTo) markCompleted(this.phase.number);
    // a música some para a vinheta de vitória aparecer
    stopMusic(this, { fade: 1 });
    playSfx(this, 'win');
    this.hud.showLevelComplete();
  }
}

// Encostado (inclusive em pé em cima): o collider separa os corpos, então
// physics.overlap fora do passo da física dá falso pra quem está sobre a
// saída. Folga de 2px.
function touchesBody(a, b) {
  const A = a.body;
  const B = b.body;
  if (!A || !B) return false;
  const pad = 2;
  return A.left < B.right + pad && A.right > B.left - pad && A.top < B.bottom + pad && A.bottom > B.top - pad;
}

// No chão (piso fixo ou em cima de caixa, que é corpo dinâmico).
function isOnGround(character) {
  return character.body.blocked.down || character.body.touching.down;
}

// Largura do mundo = até a última coluna usada (+1 de folga), não a grade
// inteira do editor (300 colunas): senão a câmera rolaria por um vazio enorme.
function computeWorldWidth(levelData) {
  const S = levelData.tileSize;
  let maxCol = 0;
  for (const sprite of levelData.tiles) {
    maxCol = Math.max(maxCol, spriteArea(sprite, settingsFor(levelData.assets, sprite)).c1);
  }
  for (const entity of levelData.entities) maxCol = Math.max(maxCol, entity.col);
  const cols = Phaser.Math.Clamp(maxCol + 2, MIN_WORLD_COLS, levelData.grid.cols);
  return cols * S;
}
