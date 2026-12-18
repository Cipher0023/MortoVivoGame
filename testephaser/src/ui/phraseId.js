// id estável de uma frase falada: nome do arquivo em public/assets/voz/.
// Usado no navegador (ui/speech.js) e no script que lista as frases.
export function phraseId(text) {
  let h = 2166136261;
  for (const ch of text.normalize('NFC')) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h.toString(36);
}
