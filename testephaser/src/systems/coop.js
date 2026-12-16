// Regras da fase cooperativa (menino + menina), sem Phaser — pra rodar e
// testar no Node (tests/coop.test.js). A PlayScene chama daqui.

// Saída: a fase só termina com todos os personagens da fase na saída.
// atExit: um booleano por personagem presente; total: quantos a fase tem.
export function exitProgress(atExit, total) {
  const count = atExit.filter(Boolean).length;
  return { count, total, done: total > 0 && count >= total };
}

// Pezinho: o menino (boy) dá impulso na menina (girl) se os dois estão no
// chão, no mesmo nível (folga de 1/3 de bloco) e encostados. Pose = { x,
// bottom, grounded, busy } — busy: na água, desmontada, na escada, sendo
// puxado. Constantes em config/constants.js (BOOST), repetidas aqui como
// padrão pra o teste rodar sem o resto do jogo.
export function canBoost(boy, girl, cellSize, reachX = 56, levelTolerance = 0.33) {
  if (!boy.grounded || !girl.grounded || boy.busy || girl.busy) return false;
  if (Math.abs(boy.x - girl.x) >= reachX) return false;
  return Math.abs(boy.bottom - girl.bottom) <= levelTolerance * cellSize;
}

// Qual balão de ajuda mostrar sobre o parceiro: puxar > pezinho > ossos
// (trampolim: menino no controle perto da menina em pé — dica de pular nela).
export function availableHelp({ boost, pull, bonesBelow }) {
  if (pull) return 'pull';
  if (boost) return 'boost';
  if (bonesBelow) return 'bones';
  return null;
}

// Dica de troca: depois de SWITCH_HINT_MS parado sem mexer, o botão TROCAR
// pisca — uma vez só por parada (alreadyHinted zera quando a criança mexe).
export const SWITCH_HINT_MS = 8000;
export function shouldHintSwitch(idleMs, alreadyHinted) {
  return !alreadyHinted && idleMs >= SWITCH_HINT_MS;
}
