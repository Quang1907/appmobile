import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { useAppStore } from '../store/useAppStore';

export interface JapaneseVoiceOption {
  id: string;
  name: string;
  lang: string;
  quality?: string;
}

export interface SpeakOptions {
  rate?: number;
  repeat?: number;
  voiceId?: string | null;
  pitch?: number;
  onStart?: () => void;
  onDone?: () => void;
}

let activeStopFlag = false;

export function stopSpeaking() {
  activeStopFlag = true;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  } else {
    Speech.stop();
  }
}

/**
 * Lists all Japanese (ja-JP / ja) TTS voices available on the current device or browser.
 * Handles asynchronous voice loading on Chrome/Safari/Edge cleanly.
 */
export async function getAvailableJapaneseVoices(): Promise<JapaneseVoiceOption[]> {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const readWebVoices = (): SpeechSynthesisVoice[] =>
      window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('ja'));

    let list = readWebVoices();
    if (list.length === 0) {
      list = await new Promise<SpeechSynthesisVoice[]>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve(readWebVoices());
        };
        const timer = setTimeout(done, 700);
        const prev = window.speechSynthesis.onvoiceschanged;
        window.speechSynthesis.onvoiceschanged = (ev) => {
          if (typeof prev === 'function') prev.call(window.speechSynthesis, ev);
          clearTimeout(timer);
          done();
        };
      });
    }

    const seen = new Set<string>();
    return list
      .filter((v) => {
        const key = v.voiceURI || v.name;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((v) => ({
        id: v.voiceURI || v.name,
        name: v.name,
        lang: v.lang,
        quality: v.localService ? 'Thiết bị' : 'Online HD',
      }));
  }

  try {
    const voices = await Speech.getAvailableVoicesAsync();
    const jaVoices = voices.filter((v) => (v.language || '').toLowerCase().startsWith('ja'));
    const seen = new Set<string>();
    return jaVoices
      .filter((v) => {
        if (seen.has(v.identifier)) return false;
        seen.add(v.identifier);
        return true;
      })
      .sort((a, b) => {
        const aEnh = a.quality === Speech.VoiceQuality.Enhanced ? 1 : 0;
        const bEnh = b.quality === Speech.VoiceQuality.Enhanced ? 1 : 0;
        if (aEnh !== bEnh) return bEnh - aEnh;
        return (a.name || '').localeCompare(b.name || '');
      })
      .map((v) => ({
        id: v.identifier,
        name: v.name || v.identifier,
        lang: v.language,
        quality: v.quality === Speech.VoiceQuality.Enhanced ? 'Chất lượng cao' : 'Tiêu chuẩn',
      }));
  } catch {
    return [];
  }
}

export function speakJapanese(text: string, options: SpeakOptions = {}) {
  const storeSettings = useAppStore.getState().settings;
  const rate = options.rate ?? storeSettings.audioSpeed ?? 1.0;
  const chosenVoiceId = options.voiceId !== undefined ? options.voiceId : storeSettings.audioVoiceId;
  const repeat = Math.max(1, options.repeat ?? 1);
  activeStopFlag = false;
  stopSpeaking();
  activeStopFlag = false;

  const speakOnce = (remaining: number) => {
    if (activeStopFlag || remaining <= 0) {
      options.onDone?.();
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ja-JP';
      utter.rate = Math.max(0.5, Math.min(1.5, rate));
      if (options.pitch) utter.pitch = options.pitch;
      const voices = window.speechSynthesis.getVoices();
      const matchedVoice = chosenVoiceId
        ? voices.find((v) => v.voiceURI === chosenVoiceId || v.name === chosenVoiceId)
        : undefined;
      const jaVoice = matchedVoice ?? voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
      if (jaVoice) utter.voice = jaVoice;
      utter.onstart = () => options.onStart?.();
      utter.onend = () => {
        if (!activeStopFlag && remaining > 1) {
          setTimeout(() => speakOnce(remaining - 1), 450);
        } else {
          options.onDone?.();
        }
      };
      utter.onerror = () => options.onDone?.();
      window.speechSynthesis.speak(utter);
      return;
    }

    options.onStart?.();
    Speech.speak(text, {
      language: 'ja-JP',
      rate: Math.max(0.5, Math.min(1.5, rate)),
      pitch: options.pitch,
      ...(chosenVoiceId ? { voice: chosenVoiceId } : {}),
      onDone: () => {
        if (!activeStopFlag && remaining > 1) {
          setTimeout(() => speakOnce(remaining - 1), 450);
        } else {
          options.onDone?.();
        }
      },
      onError: () => options.onDone?.(),
    });
  };

  speakOnce(repeat);
}

export interface SpeechRecognitionHandle {
  stop: () => void;
}

export function isWebSpeechRecognitionSupported(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * Starts real speech recognition (ja-JP or vi-VN) on supported Web browsers.
 * On platforms without built-in web SpeechRecognition, triggers onError with helpful guidance.
 */
export function startSpeechRecognition(
  callbacks: {
    onResult: (transcript: string, isFinal: boolean) => void;
    onError: (msg: string) => void;
    onEnd: () => void;
  },
  lang: 'ja-JP' | 'vi-VN' = 'ja-JP'
): SpeechRecognitionHandle | null {
  if (!isWebSpeechRecognitionSupported()) {
    callbacks.onError('Trình duyệt/thiết bị này chưa bật SpeechRecognition trực tiếp. Hãy dùng Chrome/Edge Web hoặc micro trên bàn phím điện thoại!');
    callbacks.onEnd();
    return null;
  }

  const w = window as unknown as Record<string, new () => {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
    onerror: ((e: { error: string }) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }>;
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  const recog = new Ctor!();
  recog.lang = lang;
  recog.interimResults = true;
  recog.continuous = false;

  recog.onresult = (event) => {
    let text = '';
    let isFinal = false;
    for (let i = 0; i < event.results.length; i += 1) {
      const res = event.results[i]!;
      text += res[0]?.transcript ?? '';
      if (res.isFinal) isFinal = true;
    }
    callbacks.onResult(text.trim(), isFinal);
  };

  recog.onerror = (event) => {
    callbacks.onError(`Lỗi nhận diện giọng nói: ${event.error}`);
  };

  recog.onend = () => {
    callbacks.onEnd();
  };

  try {
    recog.start();
  } catch (err) {
    callbacks.onError((err as Error).message);
    callbacks.onEnd();
    return null;
  }

  return {
    stop: () => {
      try {
        recog.stop();
      } catch {
        // ignore
      }
    },
  };
}

export function startJapaneseSpeechRecognition(callbacks: {
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
}): SpeechRecognitionHandle | null {
  return startSpeechRecognition(callbacks, 'ja-JP');
}
