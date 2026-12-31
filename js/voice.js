// Web Speech dictation wrapper. Voice is an enhancement: every control has a typed path too.
export function speechSupported() {
  return typeof window !== 'undefined' && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function createDictation({ lang = 'en-US', onInterim, onFinal, onState } = {}) {
  const Recognition = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
  let recognition = null;
  let listening = false;
  let destroyed = false;
  let finalText = '';

  function setState(state, detail = '') {
    if (!destroyed && typeof onState === 'function') onState(state, detail);
  }

  function stop() {
    if (recognition) {
      try { recognition.stop(); } catch (_) { /* already stopped */ }
    }
    listening = false;
  }

  function start() {
    if (destroyed) return false;
    if (!Recognition) {
      setState('unsupported', "Voice input isn't available in this browser — type instead.");
      return false;
    }
    if (listening) return true;
    try {
      recognition = new Recognition();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      finalText = '';
      recognition.onstart = () => {
        listening = true;
        setState('listening');
      };
      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result.isFinal) finalText += result[0].transcript;
          else interim += result[0].transcript;
        }
        if (typeof onInterim === 'function' && interim) onInterim(interim);
        if (typeof onInterim === 'function' && finalText) onInterim(finalText);
        if (finalText && event.results[event.results.length - 1]?.isFinal) {
          const text = finalText.trim();
          if (text && typeof onFinal === 'function') onFinal(text);
        }
      };
      recognition.onerror = (event) => {
        listening = false;
        const map = {
          'not-allowed': 'Microphone permission was blocked.',
          'service-not-allowed': 'Speech recognition is unavailable on this device.',
          'no-speech': 'No speech heard — try again.',
          'audio-capture': 'No microphone was found.',
          'network': 'Speech recognition needs a network connection.'
        };
        setState('error', map[event.error] || 'Voice input stopped unexpectedly.');
      };
      recognition.onend = () => {
        listening = false;
        setState('idle');
      };
      recognition.start();
      return true;
    } catch (err) {
      listening = false;
      setState('error', 'Voice input could not start.');
      return false;
    }
  }

  function toggle() {
    if (listening) { stop(); return false; }
    return start();
  }

  function destroy() {
    destroyed = true;
    stop();
    recognition = null;
  }

  return {
    start,
    stop,
    toggle,
    destroy,
    isListening: () => listening,
    isSupported: () => Boolean(Recognition)
  };
}

export default createDictation;
