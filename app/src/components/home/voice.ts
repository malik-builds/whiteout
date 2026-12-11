// Voice in (speech recognition, when the browser has it) and voice out (speech synthesis,
// which works offline with the phone's built-in voices).

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: {results: ArrayLike<ArrayLike<{transcript: string}>>}) => void) | null;
  onerror: ((e: {error: string}) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};
type RecognitionCtor = new () => Recognition;

function ctor(): RecognitionCtor | null {
  const w = window as Window & {SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor};
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const canListen = (): boolean => typeof window !== 'undefined' && ctor() !== null;
export const canSpeak = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Listen once and resolve with what was said ('' if nothing). */
export function listenOnce(): Promise<string> {
  const C = ctor();
  if (!C) return Promise.reject(new Error('Voice input is not available in this browser'));
  return new Promise((resolve, reject) => {
    const r = new C();
    r.lang = 'en-US';
    r.interimResults = false;
    r.maxAlternatives = 1;
    let said = '';
    r.onresult = (e) => {
      said = e.results[0]?.[0]?.transcript ?? '';
    };
    r.onerror = (e) => (e.error === 'no-speech' ? resolve('') : reject(new Error(e.error)));
    r.onend = () => resolve(said);
    r.start();
  });
}

/** Read an answer out loud with a calm, clear voice. */
export function speak(text: string): void {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  u.voice = voices.find((v) => /en-US/.test(v.lang) && /Samantha|Google US English|Aaron|Nicky/.test(v.name)) ?? voices.find((v) => v.lang.startsWith('en')) ?? null;
  u.rate = 1.0;
  u.pitch = 1.0;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
}
