import Phaser from 'phaser';
import { GAME_WIDTH, GAME_HEIGHT } from '../config/constants.js';
import { createButton } from '../ui/Button.js';
import { addSoundButton } from '../ui/soundButton.js';
import { playSfx, isMuted, toggleMute } from '../audio/sfx.js';
import { onPadMenu } from '../input/gamepad.js';
import { setLandscapeRequired } from '../ui/orientation.js';
import { createMenuScenery } from './MainMenuScene.js';
import { createBoyWalkAnimation, BOY_DRAWING_HEIGHT } from '../entities/Living.js';
import { createSkeletonWalkAnimation } from '../entities/Skeleton.js';
import { addLogo, textStyle, CSS } from '../ui/theme.js';

// Primeira tela do modo livro (ver config/mode.js): é o que abre o QR code
// impresso no livro. Um botão só, COMEÇAR. Esse toque libera de uma vez o que
// o navegador só libera com um gesto: som, voz, tela cheia e trava na
// horizontal (Android) e a câmera.
//
// O app é usado deitado desde a primeira tela. Com o celular em pé aparece o
// aviso de girar. No Android o aviso também tem um botão Começar, que deita a
// tela sozinho e já começa. No iPhone, que não deixa o site girar a tela, a
// criança gira o aparelho.

export default class BookStartScene extends Phaser.Scene {
  constructor() {
    super('Inicio');
  }

  create() {
    // O Phaser reaproveita a mesma instância da cena: sem zerar aqui, voltar
    // da câmera (botão ✕) deixava o Começar travado como "já começou".
    this.starting = false;
    setLandscapeRequired(true);
    this.setupRotateButton();
    if (this.textures.exists('painel-titulo') && this.textures.exists('botao-comecar')) {
      this.buildIllustratedScreen();
    } else {
      this.buildFallbackScreen();
    }

    this.input.keyboard.once('keydown-ENTER', () => {
      playSfx(this, 'confirm');
      this.start();
    });
    onPadMenu(this, {
      onConfirm: () => {
        playSfx(this, 'confirm');
        this.start();
      },
    });
  }

  // Tela da ilustradora (17/12): cenário da fase ao fundo, painel de título,
  // botão COMEÇAR e os dois botões de som (ligado / desligado).
  buildIllustratedScreen() {
    for (const key of ['scenery-bg1', 'scenery-bg2']) {
      if (!this.textures.exists(key)) continue;
      const bg = this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key);
      bg.setScale(Math.max(GAME_WIDTH / bg.width, GAME_HEIGHT / bg.height));
    }

    this.addWalkers();

    const panel = this.add.image(GAME_WIDTH / 2, 450, 'painel-titulo');
    panel.setScale(780 / panel.height);

    const button = this.add.image(GAME_WIDTH / 2, 955, 'botao-comecar');
    const base = 185 / button.height;
    button.setScale(base).setInteractive({ useHandCursor: true });
    button.on('pointerdown', () => button.setScale(base * 0.94));
    button.on('pointerout', () => button.setScale(base));
    button.on('pointerup', () => {
      button.setScale(base);
      playSfx(this, 'confirm');
      this.start();
    });

    const size = 92;
    const on = this.add.image(GAME_WIDTH - 40 - size * 1.5 - 12, 40 + size / 2, 'som-ligado');
    const off = this.add.image(GAME_WIDTH - 40 - size / 2, 40 + size / 2, 'som-desligado');
    const refresh = () => {
      on.setAlpha(isMuted() ? 0.55 : 1);
      off.setAlpha(isMuted() ? 1 : 0.55);
    };
    for (const [icon, wantMuted] of [[on, false], [off, true]]) {
      icon.setDisplaySize(size, size).setInteractive({ useHandCursor: true });
      icon.on('pointerup', () => {
        if (isMuted() !== wantMuted) toggleMute(this);
        refresh();
      });
    }
    refresh();
  }

  // Menino e menina atravessando o chão do cenário, atrás do painel, em loop.
  addWalkers() {
    const groundY = GAME_HEIGHT - 40;
    const walkers = [];
    createBoyWalkAnimation(this);
    const boy = this.add.sprite(0, groundY, 'boy-walk-01').setOrigin(0.5, 1);
    boy.setScale(200 / BOY_DRAWING_HEIGHT);
    if (this.anims.exists('boy-walk')) boy.play('boy-walk');
    walkers.push(boy);
    createSkeletonWalkAnimation(this);
    const girl = this.add.sprite(0, groundY, 'skeleton-walk-1').setOrigin(0.5, 1);
    girl.setScale(220 / girl.height);
    if (this.anims.exists('skeleton-walk')) girl.play('skeleton-walk');
    walkers.push(girl);

    // um atrás do outro, da esquerda pra direita, e recomeça
    const span = GAME_WIDTH + 400;
    walkers.forEach((sprite, i) => {
      sprite.x = -200 - i * 260;
      this.tweens.add({
        targets: sprite,
        x: sprite.x + span + 260,
        duration: 16000,
        repeat: -1,
      });
    });
  }

  buildFallbackScreen() {
    createMenuScenery(this);
    this.add
      .text(GAME_WIDTH / 2, 100, 'LIVRO INFANTIL + REALIDADE AUMENTADA', textStyle(30, CSS.folha, { letterSpacing: 6 }))
      .setOrigin(0.5);
    addLogo(this, GAME_WIDTH / 2, 215, 160);
    this.add
      .text(GAME_WIDTH / 2, 345, 'Abra o livro e toque em Começar', textStyle(46))
      .setOrigin(0.5);
    createButton(this, GAME_WIDTH / 2, 540, '▶ COMEÇAR', () => this.start(), {
      width: 640,
      height: 170,
      fontSize: 76,
    });
    addSoundButton(this, GAME_WIDTH - 24, 24, 34);
  }

  // Botão Começar dentro do aviso de girar, só onde dá para travar a tela.
  setupRotateButton() {
    const button = document.getElementById('rotate-start');
    const canLock = Boolean(document.documentElement.requestFullscreen && window.screen.orientation?.lock);
    if (!button || !canLock) return;
    const onClick = async () => {
      try {
        if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
        await window.screen.orientation.lock('landscape');
      } catch {
        // não deixou: fica o aviso, e a criança gira o aparelho
        return;
      }
      playSfx(this, 'confirm');
      this.start();
    };
    button.hidden = false;
    button.addEventListener('click', onClick);
    this.events.once('shutdown', () => {
      button.hidden = true;
      button.removeEventListener('click', onClick);
    });
  }

  start() {
    if (this.starting) return;
    this.starting = true;
    // Ainda dentro do toque: tela cheia e trava na horizontal onde o
    // navegador deixa (Android/Chrome). No iPhone não existe; segue sem.
    if (this.sys.game.device.fullscreen.available && !this.scale.isFullscreen) {
      try {
        this.scale.startFullscreen();
        window.screen.orientation?.lock?.('landscape').catch(() => {});
      } catch {
        // sem tela cheia: segue normal
      }
    }
    this.scene.start('ArScan');
  }
}
