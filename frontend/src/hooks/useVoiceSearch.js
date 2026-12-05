import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Browser-native Web Speech API voice search hook (`SpeechRecognition` / `webkitSpeechRecognition`).
 * Uses `bn-IN` when UI language is Bangla and `en-IN` otherwise.
 */
export function useVoiceSearch({ onResult, onBeforeStart, onError } = {}) {
  const { t, i18n } = useTranslation();
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup stop failures
        }
      }
    };
  }, []);

  const reportError = (msg) => {
    setVoiceError(msg);
    if (onError) onError(msg);
  };

  const clearVoiceError = () => {
    setVoiceError('');
  };

  const handleVoiceSearch = () => {
    setVoiceError('');
    if (onBeforeStart) onBeforeStart();

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop failures
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      reportError(t('billing.voiceUnsupported'));
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = i18n.language === 'bn' ? 'bn-IN' : 'en-IN';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error !== 'aborted') {
          reportError(t('billing.voiceError'));
        }
      };
      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map((r) => r[0]?.transcript || '')
          .join(' ')
          .replace(/[.,।!?]+$/g, '')
          .trim();
        if (transcript && onResult) {
          onResult(transcript);
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      reportError(t('billing.voiceError'));
    }
  };

  return {
    isListening,
    voiceError,
    clearVoiceError,
    handleVoiceSearch,
  };
}
