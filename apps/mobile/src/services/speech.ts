import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

export interface SpeakOptions {
  rate?: number;
  repeat?: number;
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

export function speakJapanese(text: string, options: SpeakOptions = {}) {
  const rate = options.rate ?? 1.0;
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
      const voices = window.speechSynthesis.getVoices();
      const jaVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ja'));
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
 * Starts real Japanese speech recognition (ja-JP) on supported Web browsers.
 * On platforms without built-in web SpeechRecognition, triggers onUnsupported so UI can show microphone guidance / input.
 */
export function startJapaneseSpeechRecognition(callbacks: {
  onResult: (transcript: string, isFinal: boolean) => void;
  onError: (msg: string) => void;
  onEnd: () => void;
}): SpeechRecognitionHandle | null {
  if (!isWebSpeechRecognitionSupported()) {
    callbacks.onError('Trình duyệt/thiết bị này chưa bật SpeechRecognition trực tiếp. Bạn có thể đọc to rồi nhập lại âm nghe được để hệ thống chấm điểm phát âm!');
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
  recog.lang = 'ja-JP';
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
