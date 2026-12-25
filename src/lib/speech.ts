export type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

export function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as
    | (new () => SpeechRecognitionLike)
    | null;
}

export function ttsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (!ttsSupported()) {
      resolve([]);
      return;
    }
    const existing = window.speechSynthesis.getVoices();
    if (existing.length) {
      resolve(existing);
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    window.setTimeout(finish, 1500);
  });
}

export function englishVoices(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  return voices.filter((v) => /^en([-_]|$)/i.test(v.lang));
}

function pickVoice(voices: SpeechSynthesisVoice[], voiceName: string): SpeechSynthesisVoice | undefined {
  if (!voices.length) return undefined;
  if (voiceName) {
    const exact = voices.find((v) => v.voiceURI === voiceName || v.name === voiceName);
    if (exact) return exact;
  }
  const en = englishVoices(voices);
  const preferred =
    en.find((v) => /natural|online/i.test(v.name) && /en-US/i.test(v.lang)) ||
    en.find((v) => /google us english/i.test(v.name)) ||
    en.find((v) => /en-US/i.test(v.lang) && /female|samantha|aria|jenny|zira/i.test(v.name)) ||
    en.find((v) => /en-US/i.test(v.lang)) ||
    en.find((v) => /en-GB/i.test(v.lang)) ||
    en[0];
  return preferred;
}

function cleanSpeechText(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#>`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function clampRate(rate?: number): number {
  const n = typeof rate === 'number' && Number.isFinite(rate) ? rate : 0.95;
  return Math.min(1.5, Math.max(0.5, n));
}

/* ---------------- server audio playback ---------------- */

const SILENT_WAV =
  'data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YZABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

let audioEl: HTMLAudioElement | null = null;
let currentBlobUrl: string | null = null;
let activeSeq = 0;
let srcVersion = 0;
let unlocked = false;
let activeAbort: AbortController | null = null;

function getAudio(): HTMLAudioElement {
  if (!audioEl) {
    audioEl = new Audio();
    audioEl.preload = 'auto';
    audioEl.style.display = 'none';
    audioEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(audioEl);
  }
  return audioEl;
}

function unlockAudio() {
  if (unlocked || typeof window === 'undefined') return;
  unlocked = true;
  try {
    const audio = getAudio();
    const version = ++srcVersion;
    audio.muted = false;
    audio.volume = 1;
    audio.src = SILENT_WAV;
    const played = audio.play();
    if (played && typeof played.then === 'function') {
      played
        .then(() => {
          if (version === srcVersion) audio.pause();
        })
        .catch(() => {
          // ignore unlock failures
        });
    }
  } catch {
    // ignore unlock failures
  }
}

if (typeof document !== 'undefined') {
  const unlock = () => unlockAudio();
  document.addEventListener('pointerdown', unlock, { capture: true, passive: true });
  document.addEventListener('touchstart', unlock, { capture: true, passive: true });
  document.addEventListener('keydown', unlock, { capture: true });
}

export function speak(
  text: string,
  opts: { rate?: number; voiceName?: string; onEnd?: () => void } = {},
) {
  if (typeof window === 'undefined') return false;
  const clean = cleanSpeechText(text);
  if (!clean) return false;
  stopSpeaking();
  const seq = activeSeq;
  void speakWithServer(clean, opts, seq);
  return true;
}

async function speakWithServer(
  text: string,
  opts: { rate?: number; voiceName?: string; onEnd?: () => void },
  seq: number,
) {
  const controller = new AbortController();
  activeAbort = controller;
  const timeout = window.setTimeout(() => controller.abort(), 25000);
  try {
    const base = import.meta.env.BASE_URL.replace(/\/$/, '');
    const res = await fetch(`${base}/api/tts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voiceName: opts.voiceName || '' }),
      signal: controller.signal,
    });
    if (seq !== activeSeq) return;
    if (!res.ok) throw new Error('tts failed');
    const blob = await res.blob();
    if (seq !== activeSeq) return;
    if (!blob.size) throw new Error('tts empty');
    await playAudio(blob, opts, seq);
  } catch {
    if (seq === activeSeq) speakWithBrowser(text, opts, seq);
  } finally {
    window.clearTimeout(timeout);
    if (activeAbort === controller) activeAbort = null;
  }
}

function playAudio(
  blob: Blob,
  opts: { rate?: number; voiceName?: string; onEnd?: () => void },
  seq: number,
) {
  return new Promise<void>((resolve, reject) => {
    const audio = getAudio();
    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
    }
    const url = URL.createObjectURL(blob);
    currentBlobUrl = url;
    srcVersion += 1;
    audio.muted = false;
    audio.playbackRate = clampRate(opts.rate);
    audio.onended = () => {
      if (seq === activeSeq) opts.onEnd?.();
      resolve();
    };
    audio.onerror = () => reject(new Error('audio playback failed'));
    audio.src = url;
    const played = audio.play();
    if (played && typeof played.then === 'function') {
      played.then(() => resolve()).catch(reject);
    } else {
      resolve();
    }
  });
}

function speakWithBrowser(
  text: string,
  opts: { rate?: number; voiceName?: string; onEnd?: () => void },
  seq: number,
) {
  if (!ttsSupported() || seq !== activeSeq) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    const voice = pickVoice(voices, opts.voiceName || '');
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'en-US';
    }
    utter.rate = clampRate(opts.rate);
    utter.pitch = 1;
    if (opts.onEnd) {
      utter.onend = opts.onEnd;
      utter.onerror = opts.onEnd;
    }
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore browser speech errors
  }
}

export function stopSpeaking() {
  activeSeq += 1;
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
  if (audioEl) {
    try {
      audioEl.pause();
    } catch {
      // ignore
    }
    audioEl.onended = null;
    audioEl.onerror = null;
  }
  if (currentBlobUrl) {
    URL.revokeObjectURL(currentBlobUrl);
    currentBlobUrl = null;
  }
  if (ttsSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}
