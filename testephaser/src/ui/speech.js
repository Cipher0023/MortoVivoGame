import { isMuted } from '../audio/sfx.js';
import { phraseId } from './phraseId.js';
import { RECORDED } from '../config/vozIndex.js';

const VOZ_PATH = `${import.meta.env.BASE_URL}assets/voz/`;
let clip = null;

// Narração das instruções em voz alta. Frases gravadas (Gemini TTS, ver
// scripts/frases-voz.mjs) tocam o MP3; as outras usam a voz do aparelho.
// Ajuda quem ainda não lê e quem tem baixa visão. Segue o botão de som: com o
// som desligado, não fala. Os navegadores só deixam falar depois do primeiro
// toque na página, por isso a 1ª fala vem depois do "Começar".

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voice = null;

function pickVoice() {
  const voices = synth?.getVoices() ?? [];
  voice = voices.find((v) => v.lang === 'pt-BR') ?? voices.find((v) => v.lang?.startsWith('pt')) ?? null;
}
if (synth) {
  pickVoice();
  synth.addEventListener?.('voiceschanged', pickVoice);
}

export function canSpeak() {
  return Boolean(synth) || typeof Audio !== 'undefined';
}

// Fala `text`, interrompendo a fala anterior.
export function speak(text) {
  if (isMuted() || !text) return;
  stopSpeaking();
  const id = phraseId(text);
  if (RECORDED.has(id) && typeof Audio !== 'undefined') {
    clip = new Audio(`${VOZ_PATH}${id}.mp3`);
    clip.play().catch(() => speakSynth(text));
    return;
  }
  speakSynth(text);
}

function speakSynth(text) {
  if (!synth) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'pt-BR';
  if (voice) utterance.voice = voice;
  utterance.rate = 0.95;
  synth.speak(utterance);
}

export function stopSpeaking() {
  synth?.cancel();
  if (clip) {
    clip.pause();
    clip = null;
  }
}
