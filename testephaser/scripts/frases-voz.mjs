// Lista todas as frases que o jogo fala (ui/speech.js). As gravações ficam em
// public/assets/voz/<id>.mp3 e o índice em src/config/vozIndex.js.
// Uso: node scripts/frases-voz.mjs > frases.json   (lista p/ gravar)
//      node scripts/frases-voz.mjs --index > src/config/vozIndex.js
// Gravação: Gemini TTS, voz Sulafat (a mesma família de vozes do Race Coach).
import { PHASES } from '../src/config/phases.js';
import { SYMBOLS } from '../src/config/symbols.js';
import { phraseId } from '../src/ui/phraseId.js';

export function allPhrases() {
  const out = new Set([
    'Procure os três desenhos no canto da página. Toque nos mesmos desenhos, na mesma ordem.',
    'Esses desenhos não são de uma página do livro. Tente de novo.',
    'Aponte a câmera para uma página do livro.',
    'Nada por aqui... tente outra página!',
    'Dica: acenda a luz, deixe o livro bem aberto e afaste um pouco o celular, para a página inteira aparecer. Se não conseguir, toque nos desenhos.',
    'Fase concluída! Muito bem! Escaneie outra página do livro.',
    'A câmera só funciona com o site em HTTPS. Toque no botão dos desenhos para jogar.',
    'O navegador não deixou usar a câmera. Libere a câmera nas configurações do navegador. Toque no botão dos desenhos para jogar.',
    'A câmera está sendo usada por outro app ou outra aba. Feche e tente de novo. Toque no botão dos desenhos para jogar.',
    'Não encontramos uma câmera neste aparelho. Toque no botão dos desenhos para jogar.',
  ]);
  for (const s of Object.values(SYMBOLS)) out.add(s.name);
  for (const p of PHASES) {
    out.add(`Você achou a ${p.title}! Toque em Jogar.`);
    out.add(`A ${p.title} ainda está em construção. Volte em breve!`);
    if (p.number > 1) out.add(`Você achou uma fase escondida! Termine a Fase ${p.number - 1} para jogar.`);
    out.add(`Fase concluída! Muito bem! Agora procure a Fase ${p.number + 1} no livro.`);
    if (p.symbols) out.add(`${SYMBOLS[p.symbols.at(-1)].name}. Você achou a ${p.title}!`);
  }
  return [...out];
}

export { phraseId };

if (process.argv[1]?.endsWith('frases-voz.mjs')) {
  const list = allPhrases().map((text) => ({ id: phraseId(text), text }));
  if (process.argv[2] === '--index') {
    console.log(
      '// Gerado por scripts/frases-voz.mjs --index: frases com gravação em public/assets/voz/.\n' +
        `export const RECORDED = new Set(${JSON.stringify(list.map((x) => x.id))});`
    );
  } else console.log(JSON.stringify(list, null, 1));
}
