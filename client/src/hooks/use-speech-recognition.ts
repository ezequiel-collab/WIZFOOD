import { useState, useRef, useCallback, useEffect } from 'react';

interface SpeechRecognitionEvent {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

type SpeechStatus = 'idle' | 'listening' | 'processing' | 'error';

interface UseSpeechRecognitionOptions {
  lang?: string;
  timeoutMs?: number;
  onResult?: (transcript: string) => void;
}

interface UseSpeechRecognitionReturn {
  isSupported: boolean;
  status: SpeechStatus;
  transcript: string;
  error: string | null;
  start: () => void;
  stop: () => void;
  toggle: () => void;
  clear: () => void;
}

function getSpeechLang(country?: string): string {
  if (!country) return 'es-ES';
  switch (country) {
    case 'MX': return 'es-MX';
    case 'AR': return 'es-AR';
    case 'CO': return 'es-CO';
    case 'CL': return 'es-CL';
    case 'PE': return 'es-PE';
    case 'UY': return 'es-UY';
    case 'BR': return 'pt-BR';
    default: return 'es-ES';
  }
}

export { getSpeechLang };

export function useSpeechRecognition(options: UseSpeechRecognitionOptions = {}): UseSpeechRecognitionReturn {
  const { lang = 'es-ES', timeoutMs = 10000, onResult } = options;

  const SpeechRecognitionAPI = typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;

  const isSupported = !!SpeechRecognitionAPI;

  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onResultRef = useRef(onResult);
  onResultRef.current = onResult;

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    cleanup();
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
    setStatus('idle');
  }, [cleanup]);

  const start = useCallback(() => {
    if (!isSupported) {
      setError('Tu navegador no soporta reconocimiento de voz');
      return;
    }

    setError(null);
    setTranscript('');
    setStatus('listening');

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let finalTranscript = '';
      let interimTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interimTranscript += result[0].transcript;
        }
      }

      if (finalTranscript) {
        setTranscript(finalTranscript.trim());
        setStatus('processing');
        cleanup();
        if (onResultRef.current) {
          onResultRef.current(finalTranscript.trim());
        }
      } else if (interimTranscript) {
        setTranscript(interimTranscript.trim());
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      cleanup();
      if (event.error === 'no-speech') {
        setError('No se detectó voz. Intenta de nuevo.');
      } else if (event.error === 'audio-capture') {
        setError('No se puede acceder al micrófono.');
      } else if (event.error === 'not-allowed') {
        setError('Permiso de micrófono denegado.');
      } else if (event.error === 'aborted') {
        // user cancelled, no error
      } else {
        setError('No te entendí. Intenta de nuevo.');
      }
      setStatus('error');
    };

    recognition.onend = () => {
      cleanup();
      setStatus(prev => prev === 'processing' ? prev : 'idle');
    };

    timeoutRef.current = setTimeout(() => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
      setStatus(prev => {
        if (prev === 'listening') {
          setError('No se detectó voz. Intenta de nuevo.');
          return 'error';
        }
        return prev;
      });
    }, timeoutMs);

    try {
      recognition.start();
    } catch (e: any) {
      setError('Error al iniciar reconocimiento de voz.');
      setStatus('error');
      cleanup();
    }
  }, [isSupported, lang, timeoutMs, cleanup, SpeechRecognitionAPI]);

  const toggle = useCallback(() => {
    if (status === 'listening') {
      stop();
    } else {
      start();
    }
  }, [status, start, stop]);

  const clear = useCallback(() => {
    setTranscript('');
    setError(null);
    setStatus('idle');
  }, []);

  useEffect(() => {
    return () => {
      cleanup();
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
    };
  }, [cleanup]);

  return { isSupported, status, transcript, error, start, stop, toggle, clear };
}

export interface VoiceCommand {
  type: 'complete' | 'uncomplete' | 'grams' | 'like' | 'dislike' | 'away' | 'substitute' | 'unknown';
  value?: number;
  text?: string;
  raw: string;
}

export function parseVoiceCommand(transcript: string): VoiceCommand {
  const raw = transcript;
  const t = transcript.toLowerCase().trim();

  const gramsMatch = t.match(/(\d+)\s*(g|gramos|gr)\b/);
  if (gramsMatch) {
    return { type: 'grams', value: parseInt(gramsMatch[1], 10), raw };
  }

  const comiMatch = t.match(/com[ií]\s+(\d+)/);
  if (comiMatch) {
    return { type: 'grams', value: parseInt(comiMatch[1], 10), raw };
  }

  const consumiMatch = t.match(/consum[ií]\s+(\d+)/);
  if (consumiMatch) {
    return { type: 'grams', value: parseInt(consumiMatch[1], 10), raw };
  }

  if (/desmarcar|quitar|no\s+completar?|incompleta/.test(t)) {
    return { type: 'uncomplete', raw };
  }

  if (/marcar\s+(como\s+)?complet|completar?\s*(comida)?|marcar\s+hecha|terminé|listo/.test(t)) {
    return { type: 'complete', raw };
  }

  if (/no\s+me\s+gust[oó]|dislike|no\s+gust[oó]|horrible|mal[aío]simo|feo/.test(t)) {
    return { type: 'dislike', raw };
  }

  if (/me\s+gust[oó]|like|rico|delicioso|buenísimo|estuvo\s+bien/.test(t)) {
    return { type: 'like', raw };
  }

  if (/fuera\s+de\s+casa|comer?\s+fuera|afuera|restaurante/.test(t)) {
    return { type: 'away', raw };
  }

  const substituteMatch = t.match(/(cambiar|reemplazar|sustituir)\s+(por\s+)?(.+)/i);
  if (substituteMatch) {
    return { type: 'substitute', text: substituteMatch[3].trim(), raw };
  }

  return { type: 'unknown', raw };
}
