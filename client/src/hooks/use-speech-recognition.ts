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
    case 'PY': return 'es-PY';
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

  const finalBufRef = useRef('');
  const interimBufRef = useRef('');
  const processedRef = useRef(false);

  const cleanup = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const processTranscript = useCallback(() => {
    if (processedRef.current) return;
    processedRef.current = true;
    cleanup();

    const transcriptToUse = finalBufRef.current.trim().length > 0
      ? finalBufRef.current.trim()
      : interimBufRef.current.trim();

    if (transcriptToUse.length > 0) {
      setTranscript(transcriptToUse);
      setStatus('processing');
      if (onResultRef.current) {
        onResultRef.current(transcriptToUse);
      }
    } else {
      setError('No se detectó voz. Intenta de nuevo.');
      setStatus('error');
    }
  }, [cleanup]);

  const stop = useCallback(() => {
    cleanup();
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
    }
  }, [cleanup]);

  const start = useCallback(() => {
    if (!isSupported) {
      setError('Tu navegador no soporta reconocimiento de voz');
      return;
    }

    setError(null);
    setTranscript('');
    setStatus('listening');
    finalBufRef.current = '';
    interimBufRef.current = '';
    processedRef.current = false;

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognitionRef.current = recognition;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let sessionFinal = '';
      let sessionInterim = '';

      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const chunk = result[0].transcript;
        if (result.isFinal) {
          sessionFinal += chunk + ' ';
        } else {
          sessionInterim += chunk;
        }
      }

      finalBufRef.current = sessionFinal.trim();
      interimBufRef.current = sessionInterim.trim();

      const displayText = finalBufRef.current.length > 0
        ? (finalBufRef.current + (interimBufRef.current ? ' ' + interimBufRef.current : '')).trim()
        : interimBufRef.current;

      if (displayText) {
        setTranscript(displayText);
      }

      if (process.env.NODE_ENV === 'development') {
        console.log('[speech]', { resultIndex: event.resultIndex, final: finalBufRef.current, interim: interimBufRef.current });
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      if (event.error === 'aborted') {
        return;
      }

      const hasTranscript = finalBufRef.current.trim().length > 0 || interimBufRef.current.trim().length > 0;

      if (hasTranscript) {
        processTranscript();
        return;
      }

      cleanup();
      if (event.error === 'no-speech') {
        setError('No se detectó voz. Intenta de nuevo.');
      } else if (event.error === 'audio-capture') {
        setError('No se puede acceder al micrófono.');
      } else if (event.error === 'not-allowed') {
        setError('Permiso de micrófono denegado.');
      } else {
        setError('Error de reconocimiento. Intenta de nuevo.');
      }
      setStatus('error');
    };

    recognition.onend = () => {
      if (!processedRef.current) {
        processTranscript();
      }
    };

    timeoutRef.current = setTimeout(() => {
      if (recognitionRef.current) {
        try { recognitionRef.current.stop(); } catch {}
      }
    }, timeoutMs);

    try {
      recognition.start();
    } catch (e: any) {
      setError('Error al iniciar reconocimiento de voz.');
      setStatus('error');
      cleanup();
    }
  }, [isSupported, lang, timeoutMs, cleanup, SpeechRecognitionAPI, processTranscript]);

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
