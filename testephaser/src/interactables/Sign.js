import Phaser from 'phaser';
import { PALETTE, CSS, FONT_TITLE, FONT_TEXT } from '../ui/theme.js';

// Placa de madeira da fase (só desenho, sem física): ensina uma ação e o
// botão que faz. Os botões são DESENHADOS (tecla, botão do controle, botão
// da tela) conforme o jeito de jogar — teclado, controle ou toque — e trocam
// sozinhos se um controle for ligado/desligado.
//
// Cada placa guarda só o `hint` (id abaixo); o conteúdo mora aqui.
// Fichas de cada linha de botões:
//   'k:TEXTO'  tecla do teclado        'p:A'  botão do controle (A/B/X/Y)
//   't:TEXTO'  botão redondo da tela   'j'    joystick da tela
//   'd'        direcional do controle  outro texto ('+', 'segure'): escrito

export const SIGN_HINTS = {
  move: {
    title: 'Andar',
    keyboard: ['k:←', 'k:→', 'ou', 'k:A', 'k:D'],
    gamepad: ['d'],
    touch: ['j'],
  },
  jump: {
    title: 'Pular',
    keyboard: ['k:ESPAÇO'],
    gamepad: ['p:A'],
    touch: ['t:PULAR'],
  },
  gap: {
    title: 'Corra e pule!',
    keyboard: ['k:→', '+', 'k:ESPAÇO'],
    gamepad: ['d', '+', 'p:A'],
    touch: ['j', '+', 't:PULAR'],
    icon: 'gap',
  },
  stomp: {
    title: 'Pule na cabeça!',
    keyboard: ['k:ESPAÇO'],
    gamepad: ['p:A'],
    touch: ['t:PULAR'],
    icon: 'stomp',
  },
  lever: {
    title: 'Puxe a alavanca',
    keyboard: ['k:E'],
    gamepad: ['p:X'],
    touch: ['t:AÇÃO'],
    icon: 'lever',
  },
  push: {
    title: 'Empurre a caixa',
    keyboard: ['segure', 'k:E', '+', 'k:→'],
    gamepad: ['segure', 'p:X', '+', 'd'],
    touch: ['segure', 't:AÇÃO', '+', 'j'],
  },
  bounce: {
    title: 'Quique mais alto!',
    keyboard: ['segure', 'k:ESPAÇO'],
    gamepad: ['segure', 'p:A'],
    touch: ['segure', 't:PULAR'],
    icon: 'stomp',
  },
  careful: {
    title: 'Cuidado!',
    keyboard: ['k:ESPAÇO'],
    gamepad: ['p:A'],
    touch: ['t:PULAR'],
    icon: 'gap',
  },
  // --- fase da menina ---
  water: {
    title: 'Água afoga!',
    keyboard: [],
    gamepad: [],
    touch: [],
    icon: 'water',
  },
  climb: {
    title: 'Suba a escada',
    keyboard: ['k:↑', 'ou', 'k:W'],
    gamepad: ['d'],
    touch: ['j'],
    icon: 'ladder',
  },
  throw: {
    title: 'Jogue o braço!',
    keyboard: ['segure', 'k:R', 'e solte'],
    gamepad: ['segure', 'p:B', 'e solte'],
    touch: ['segure', 't:BRAÇO', 'e arraste'],
    icon: 'target',
  },
  key: {
    title: 'Leve a chave',
    keyboard: [],
    gamepad: [],
    touch: [],
    icon: 'key',
  },
  // --- fase cooperativa (fase 3) ---
  switch: {
    title: 'Troque de amigo!',
    keyboard: ['k:Q'],
    gamepad: ['p:Y'],
    touch: ['t:TROCAR'],
  },
  boost: {
    title: 'O menino dá pezinho!',
    keyboard: ['encoste', '+', 'k:ESPAÇO'],
    gamepad: ['encoste', '+', 'p:A'],
    touch: ['encoste', '+', 't:PULAR'],
  },
  hold: {
    title: 'Um segura, o outro passa',
    keyboard: ['k:Q'],
    gamepad: ['p:Y'],
    touch: ['t:TROCAR'],
  },
  bones: {
    title: 'Pule nos ossos!',
    keyboard: ['segure', 'k:ESPAÇO'],
    gamepad: ['segure', 'p:A'],
    touch: ['segure', 't:PULAR'],
    icon: 'stomp',
  },
  together: {
    title: 'Os dois na saída!',
    keyboard: [],
    gamepad: [],
    touch: [],
    icon: 'exit',
  },
  exit: {
    title: 'Chegada!',
    keyboard: [],
    gamepad: [],
    touch: [],
    icon: 'exit',
  },
};

export const SIGN_HINT_IDS = Object.keys(SIGN_HINTS);

// medidas "de desenho"; a placa inteira sai em SIGN_SCALE (30% menor)
const SIGN_SCALE = 0.7;
const BOARD_W = 250;
const BOARD_H = 120;
const POST_H = 70;
const TOP = -POST_H - BOARD_H;
const ROW_Y = TOP + 80; // linha dos botões

const PAD_COLORS = { A: 0x3f9b4f, B: 0xc8402e, X: 0x2f6fc4, Y: 0xd9a51f };

export default class Sign extends Phaser.GameObjects.Container {
  // (x, bottom) = pé do poste, no chão da célula
  constructor(scene, x, bottom, hint, device) {
    super(scene, x, bottom);
    this.hint = SIGN_HINTS[hint] ? hint : 'move';
    const info = SIGN_HINTS[this.hint];

    const g = scene.add.graphics();
    // poste
    g.fillStyle(PALETTE.espresso, 1).fillRect(-9, -POST_H - 4, 18, POST_H + 4);
    g.fillStyle(PALETTE.cafeComLeite, 1).fillRect(-6, -POST_H, 12, POST_H);
    // tábua: sombra dura embaixo, veios da madeira, contorno café
    g.fillStyle(PALETTE.espresso, 1).fillRoundedRect(-BOARD_W / 2, TOP + 6, BOARD_W, BOARD_H, 14);
    g.fillStyle(PALETTE.crema, 1).fillRoundedRect(-BOARD_W / 2, TOP, BOARD_W, BOARD_H, 14);
    g.lineStyle(2, PALETTE.cafeComLeite, 0.5);
    for (const y of [TOP + 48, TOP + 108]) g.lineBetween(-BOARD_W / 2 + 18, y, BOARD_W / 2 - 18, y);
    g.lineStyle(4, PALETTE.espresso, 1).strokeRoundedRect(-BOARD_W / 2, TOP, BOARD_W, BOARD_H, 14);
    g.fillStyle(PALETTE.espresso, 1).fillCircle(-BOARD_W / 2 + 14, TOP + 14, 4).fillCircle(BOARD_W / 2 - 14, TOP + 14, 4);

    const title = scene.add
      .text(0, TOP + 26, info.title, { fontFamily: FONT_TITLE, fontSize: '24px', color: CSS.vivo })
      .setOrigin(0.5);
    fitWidth(title, BOARD_W - 40);

    this.row = scene.add.container(0, ROW_Y);
    this.add([g, title, this.row]);
    if (info.icon) this.add(drawIcon(scene, info.icon, info.keyboard.length === 0));
    this.setScale(SIGN_SCALE);
    this.setDevice(device);
    scene.add.existing(this);
  }

  setDevice(device) {
    const info = SIGN_HINTS[this.hint];
    const tokens = info[device] ?? info.keyboard;
    this.row.removeAll(true);
    // com desenho à esquerda, os botões ficam no espaço à direita dele
    const left = info.icon ? -BOARD_W / 2 + 72 : -BOARD_W / 2 + 16;
    const right = BOARD_W / 2 - 16;
    const room = right - left;

    const parts = tokens.map((token) => drawToken(this.scene, token));
    const gap = 6;
    const total = parts.reduce((sum, p) => sum + p.w, 0) + gap * Math.max(parts.length - 1, 0);
    let x = -total / 2;
    for (const part of parts) {
      part.obj.setX(x + part.w / 2);
      this.row.add(part.obj);
      x += part.w + gap;
    }
    // não cabe: encolhe a linha
    this.row.setScale(total > room ? room / total : 1);
    this.row.setX((left + right) / 2);
    this.bake();
  }

  // Desenha a placa uma vez numa imagem e esconde os desenhos vetoriais: o
  // Phaser redesenha Graphics a cada quadro, e várias placas na tela pesavam
  // vários ms por quadro (fase 1 lenta no celular).
  bake() {
    if (this.baked) {
      this.baked.destroy();
      this.baked = null;
    }
    const parts = this.list.slice();
    parts.forEach((part) => part.setVisible(true));
    const w = BOARD_W + 60;
    const h = POST_H + BOARD_H + 30;
    const offX = w / 2;
    const offY = -TOP + 14;
    const rt = this.scene.add.renderTexture(0, 0, w, h).setOrigin(offX / w, offY / h);
    this.remove(rt);
    for (const part of parts) rt.draw(part, part.x + offX, part.y + offY);
    parts.forEach((part) => part.setVisible(false));
    this.add(rt);
    this.baked = rt;
  }
}

// Uma ficha da linha de botões -> { obj (centrado em 0,0), w }.
function drawToken(scene, token) {
  const sep = token.indexOf(':');
  const kind = sep === 1 ? token[0] : token;
  const label = sep === 1 ? token.slice(2) : '';
  const g = scene.add.graphics();
  const parts = [g];
  let w;

  if (kind === 'k') {
    // tecla: tampa clara sobre uma base escura (relevo)
    w = Math.max(38, 18 + label.length * 13);
    g.fillStyle(PALETTE.espresso, 1).fillRoundedRect(-w / 2, -18, w, 40, 8);
    g.fillStyle(PALETTE.papel, 1).fillRoundedRect(-w / 2 + 3, -15, w - 6, 30, 6);
    parts.push(label2(scene, 0, 0, label, 18, CSS.espresso));
  } else if (kind === 'p') {
    w = 40;
    g.fillStyle(PALETTE.espresso, 1).fillCircle(0, 3, 19);
    g.fillStyle(PAD_COLORS[label] ?? PALETTE.morto, 1).fillCircle(0, 0, 17);
    g.lineStyle(3, PALETTE.espresso, 1).strokeCircle(0, 0, 17);
    parts.push(label2(scene, 0, 0, label, 20, CSS.papel));
  } else if (kind === 't') {
    // botão redondo da tela, como os da TouchControlsScene
    const r = Math.max(22, 8 + label.length * 5.5);
    w = r * 2;
    g.fillStyle(PALETTE.espresso, 1).fillCircle(0, 3, r);
    g.fillStyle(PALETTE.folha, 1).fillCircle(0, 0, r - 2);
    parts.push(label2(scene, 0, 0, label, 13, CSS.papel));
  } else if (kind === 'j') {
    // joystick: base com setas e o pino no meio
    w = 48;
    g.fillStyle(PALETTE.espresso, 0.25).fillCircle(0, 0, 23);
    g.lineStyle(3, PALETTE.espresso, 1).strokeCircle(0, 0, 23);
    g.fillStyle(PALETTE.espresso, 1);
    g.fillTriangle(-20, 0, -13, -6, -13, 6).fillTriangle(20, 0, 13, -6, 13, 6);
    g.fillStyle(PALETTE.cafeComLeite, 1).fillCircle(0, 0, 9);
    g.lineStyle(2, PALETTE.espresso, 1).strokeCircle(0, 0, 9);
  } else if (kind === 'd') {
    // cruz direcional
    w = 44;
    g.fillStyle(PALETTE.espresso, 1).fillRect(-21, -7, 42, 14).fillRect(-7, -21, 14, 42);
    g.fillStyle(PALETTE.papel, 1);
    g.fillTriangle(-18, 0, -11, -4, -11, 4).fillTriangle(18, 0, 11, -4, 11, 4);
  } else {
    // texto solto: '+', 'ou', 'segure'
    const text = label2(scene, 0, 0, kind, kind.length > 2 ? 16 : 22, CSS.espresso);
    w = text.width;
    parts.push(text);
  }
  return { obj: scene.add.container(0, 0, parts), w };
}

function label2(scene, x, y, text, size, color) {
  return scene.add
    .text(x, y, text, { fontFamily: FONT_TEXT, fontSize: `${size}px`, fontStyle: 'bold', color })
    .setOrigin(0.5);
}

// Desenhinho à esquerda dos botões, mostrando a ideia. `alone`: placa sem
// botões, o desenho vai pro meio.
function drawIcon(scene, icon, alone) {
  const g = scene.add.graphics({ x: alone ? 0 : -BOARD_W / 2 + 42, y: ROW_Y });
  const ink = PALETTE.espresso;
  if (icon === 'stomp') {
    // cabeça de zumbi com uma seta caindo nela
    g.fillStyle(0x7fa86a, 1).fillRoundedRect(-15, 2, 30, 20, 6);
    g.lineStyle(3, ink, 1).strokeRoundedRect(-15, 2, 30, 20, 6);
    g.fillStyle(ink, 1).fillCircle(-6, 11, 3).fillCircle(6, 11, 3);
    g.fillRect(-3, -24, 6, 14).fillTriangle(-9, -11, 9, -11, 0, -2);
  } else if (icon === 'lever') {
    g.fillStyle(ink, 1).fillRoundedRect(-16, 12, 32, 9, 3);
    g.lineStyle(5, ink, 1).lineBetween(0, 14, 11, -14);
    g.fillStyle(0xc8402e, 1).fillCircle(11, -14, 7);
    g.lineStyle(2, ink, 1).strokeCircle(11, -14, 7);
  } else if (icon === 'gap') {
    // dois blocos e o arco do pulo
    g.fillStyle(ink, 1).fillRect(-24, 8, 14, 14).fillRect(10, 8, 14, 14);
    g.lineStyle(3, ink, 1);
    g.beginPath().arc(0, 10, 15, Math.PI, 0).strokePath();
    g.fillTriangle(11, 6, 19, 6, 15, 13);
  } else if (icon === 'water') {
    // ondas
    g.lineStyle(4, 0x3f7fc4, 1);
    for (const y of [-8, 6]) {
      g.beginPath();
      for (let x = -22; x <= 22; x += 2) g.lineTo(x, y + Math.sin(x / 4) * 4);
      g.strokePath();
    }
  } else if (icon === 'ladder') {
    g.lineStyle(4, ink, 1).lineBetween(-10, -22, -10, 22).lineBetween(10, -22, 10, 22);
    g.lineStyle(3, ink, 1);
    for (const y of [-14, -2, 10]) g.lineBetween(-10, y, 10, y);
  } else if (icon === 'target') {
    g.fillStyle(0xc8402e, 1).fillCircle(0, 0, 18);
    g.fillStyle(0xfff4dc, 1).fillCircle(0, 0, 11);
    g.fillStyle(0xc8402e, 1).fillCircle(0, 0, 5);
    g.lineStyle(2, ink, 1).strokeCircle(0, 0, 18);
  } else if (icon === 'key') {
    g.lineStyle(4, ink, 1).strokeCircle(-10, 0, 8);
    g.fillStyle(0xd9a51f, 1).fillCircle(-10, 0, 6);
    g.lineStyle(5, ink, 1).lineBetween(-2, 0, 20, 0).lineBetween(14, 0, 14, 8).lineBetween(20, 0, 20, 8);
  } else if (icon === 'exit') {
    // bandeira de chegada
    g.fillStyle(ink, 1).fillRect(-10, -22, 4, 44);
    g.fillStyle(0xc8402e, 1).fillTriangle(-6, -22, 22, -13, -6, -4);
    g.lineStyle(2, ink, 1).strokeTriangle(-6, -22, 22, -13, -6, -4);
  }
  return g;
}

// texto comprido encolhe pra caber
function fitWidth(text, max) {
  text.setScale(1);
  if (text.width > max) text.setScale(max / text.width);
}
