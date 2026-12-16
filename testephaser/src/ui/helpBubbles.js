// Balão de ajuda da fase cooperativa: aparece sobre o parceiro quando dá pra
// fazer uma ajuda AGORA (ver availableHelp em systems/coop.js). Ícone
// provisório em emoji até chegar a arte do ilustrador.
const ICONS = { boost: '🙌', pull: '✋', bones: '🦴' };
const OFFSET_Y = 66; // acima da cabeça (personagens têm ~84px)

export default class HelpBubbles {
  constructor(scene) {
    this.scene = scene;
    this.kind = null;
    const bg = scene.add.graphics();
    bg.fillStyle(0xffffff, 0.95);
    bg.lineStyle(3, 0x222222, 1);
    bg.fillRoundedRect(-22, -22, 44, 40, 12);
    bg.strokeRoundedRect(-22, -22, 44, 40, 12);
    // biquinho apontando pro personagem
    bg.fillTriangle(-7, 17, 7, 17, 0, 27);
    bg.lineBetween(-7, 18, 0, 27);
    bg.lineBetween(7, 18, 0, 27);
    this.icon = scene.add.text(0, -2, '', { fontSize: '24px' }).setOrigin(0.5);
    this.container = scene.add.container(0, 0, [bg, this.icon]).setDepth(60).setVisible(false);
    this.bob = scene.tweens.add({ targets: this.container, scale: 1.1, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', paused: true });
  }

  // kind: 'boost' | 'pull' | 'bones'
  show(target, kind) {
    this.container.setPosition(target.x, target.y - OFFSET_Y);
    if (kind !== this.kind) {
      this.kind = kind;
      this.icon.setText(ICONS[kind] ?? '?');
    }
    if (!this.container.visible) {
      this.container.setVisible(true);
      this.bob.resume();
    }
  }

  hide() {
    if (!this.container.visible) return;
    this.container.setVisible(false);
    this.bob.pause();
    this.kind = null;
  }
}
