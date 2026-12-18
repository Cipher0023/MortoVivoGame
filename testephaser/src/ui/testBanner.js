import { PHASES } from '../config/phases.js';
import { SYMBOLS } from '../config/symbols.js';

// Só no build de testes (VITE_EM_TESTES=1): faixa "EM TESTES" fixa no canto
// e um aviso com as senhas das fases, para quem chega pelo site sem o livro.
// Não aparece no build normal, para não parecer lançamento.

const UI = `${import.meta.env.BASE_URL}assets/ui/`;

export function initTestBanner() {
  if (import.meta.env.VITE_EM_TESTES !== '1') return;

  const style = document.createElement('style');
  style.textContent = `
    .mv-test-ribbon {
      position: fixed; top: 52px; left: -78px; z-index: 50;
      width: 320px; padding: 10px 0; transform: rotate(-45deg);
      background: #e0263e; color: #fff; text-align: center;
      font: 800 22px/1 'Baloo 2', system-ui, sans-serif; letter-spacing: 3px;
      box-shadow: 0 3px 0 #2b1429; pointer-events: none;
    }
    .mv-test-pop {
      position: fixed; inset: 0; z-index: 60; display: flex;
      align-items: center; justify-content: center; padding: 16px;
      background: rgba(43, 20, 41, 0.6);
      font-family: 'Baloo 2', system-ui, sans-serif;
    }
    .mv-test-card {
      max-width: 460px; width: 100%; padding: 20px 24px; text-align: center;
      background: #fbe7be; color: #2b1429; border: 6px solid #2b1429; border-radius: 22px;
    }
    .mv-test-card h2 { margin: 0 0 6px; font-size: 26px; }
    .mv-test-card p { margin: 6px 0; font-size: 17px; line-height: 1.3; }
    .mv-test-row { display: flex; align-items: center; justify-content: center; gap: 14px; margin: 6px 0; }
    .mv-test-row b { font-size: 18px; min-width: 64px; text-align: right; }
    .mv-test-icons { display: flex; justify-content: center; gap: 10px; margin: 0; }
    .mv-test-icons figure { margin: 0; font-size: 14px; font-weight: 700; }
    .mv-test-icons img { width: 46px; height: 46px; display: block; margin: 0 auto; }
    .mv-test-code { font: 700 18px monospace; background: #fff; padding: 4px 10px; border-radius: 8px; }
    .mv-test-actions { display: flex; gap: 10px; justify-content: center; margin-top: 14px; flex-wrap: wrap; }
    .mv-test-actions a, .mv-test-actions button {
      font: 800 18px 'Baloo 2', system-ui, sans-serif; padding: 10px 20px; border-radius: 14px;
      border: 4px solid #2b1429; cursor: pointer; text-decoration: none;
    }
    .mv-test-actions a { background: #f0a71e; color: #fff; }
    .mv-test-actions button { background: #f0a71e; color: #fff; }
  `;
  document.head.appendChild(style);

  const ribbon = document.createElement('div');
  ribbon.className = 'mv-test-ribbon';
  ribbon.textContent = 'EM TESTES';
  ribbon.setAttribute('aria-label', 'Versão em testes');
  document.body.appendChild(ribbon);

  // fases que já têm mapa (as outras ainda estão em construção)
  const playable = PHASES.filter((p) => p.symbols && p.level && ['fase1', 'fase2', 'fase3'].includes(p.level));
  const rows = playable
    .map(
      (p) =>
        `<div class="mv-test-row"><b>${p.title}</b><div class="mv-test-icons">` +
        p.symbols.map((id) => `<figure><img src="${UI}icone_${id}.svg" alt="">${SYMBOLS[id].name}</figure>`).join('') +
        '</div></div>'
    )
    .join('');
  const pop = document.createElement('div');
  pop.className = 'mv-test-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Versão em testes');
  pop.innerHTML = `
    <div class="mv-test-card">
      <h2>Versão em testes</h2>
      <p>O jogo ainda não foi lançado. Para testar sem o livro, use as senhas das fases:</p>
      ${rows}
      <p>Toque em <b>Começar</b>, depois em <b>Não consegue?</b>, e toque nos três desenhos da fase, nessa ordem. Por enquanto todas as fases estão abertas.</p>
      <div class="mv-test-actions">
        <button type="button" class="mv-test-ok">Entendi</button>
      </div>
    </div>`;
  pop.querySelector('button').addEventListener('click', () => pop.remove());
  pop.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  if (!new URLSearchParams(window.location.search).has('fase')) document.body.appendChild(pop);
}
