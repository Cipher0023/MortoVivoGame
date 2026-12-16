// Regras da fase cooperativa (menino + menina), sem Phaser — pra rodar e
// testar no Node (tests/coop.test.js). A PlayScene chama daqui.

// Saída: a fase só termina com todos os personagens da fase na saída.
// atExit: um booleano por personagem presente; total: quantos a fase tem.
export function exitProgress(atExit, total) {
  const count = atExit.filter(Boolean).length;
  return { count, total, done: total > 0 && count >= total };
}
