// Real camera + barcode/text detection. Every unsupported path falls back to a photo or typed review.
export function cameraSupported() {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

export function barcodeSupported() {
  return typeof window !== 'undefined' && 'BarcodeDetector' in window;
}

export function textSupported() {
  return typeof window !== 'undefined' && 'TextDetector' in window;
}

const CAMERA_ERRORS = {
  NotAllowedError: 'Camera permission was blocked. Allow camera access or use Take photo.',
  PermissionDeniedError: 'Camera permission was blocked. Allow camera access or use Take photo.',
  NotFoundError: 'No camera was found on this device. Use Take photo.',
  DevicesNotFoundError: 'No camera was found on this device. Use Take photo.',
  NotReadableError: 'The camera is busy in another app. Close it and try again, or use Take photo.',
  OverconstrainedError: 'This camera could not match the requested view. Try again or use Take photo.',
  SecurityError: 'Camera access needs a secure connection. Use Take photo.'
};

export function createScanner({ video, mode = 'cover', onStatus, onBarcode, onCapture }) {
  let stream = null;
  let detector = null;
  let timer = null;
  let running = false;
  let lastCode = '';
  let generation = 0;

  function status(state, message) {
    if (typeof onStatus === 'function') onStatus(state, message || '');
  }

  function stop() {
    running = false;
    generation += 1;
    if (timer) { clearTimeout(timer); timer = null; }
    if (stream) {
      for (const track of stream.getTracks()) {
        try { track.stop(); } catch (_) { /* ignore */ }
      }
      stream = null;
    }
    if (video) {
      try { video.pause(); } catch (_) { /* ignore */ }
      try { video.srcObject = null; } catch (_) { /* ignore */ }
    }
    detector = null;
  }

  async function startBarcodeLoop(gen) {
    if (!('BarcodeDetector' in window)) {
      status('ready', 'Live barcode detection is not supported in this browser. Align the UPC and tap Capture.');
      return;
    }
    try {
      let formats;
      if (typeof window.BarcodeDetector.getSupportedFormats === 'function') {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        formats = supported.filter((f) => ['upc_a', 'upc_e', 'ean_13', 'ean_8', 'code_128', 'code_39'].includes(f));
      }
      detector = formats && formats.length ? new window.BarcodeDetector({ formats }) : new window.BarcodeDetector();
    } catch (_) {
      detector = null;
      status('ready', 'Align the UPC in the frame and tap Capture.');
      return;
    }
    if (!detector || gen !== generation) return;
    const tick = async () => {
      if (!running || gen !== generation) return;
      try {
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
          const codes = await detector.detect(video);
          if (codes && codes.length) {
            const raw = String(codes[0].rawValue || '').trim();
            if (raw && raw !== lastCode) {
              lastCode = raw;
              if (typeof onBarcode === 'function') onBarcode(raw, codes[0].format || '');
            }
          }
        }
      } catch (_) { /* a frame that fails to decode is normal */ }
      if (running && gen === generation) timer = setTimeout(tick, 320);
    };
    tick();
  }

  async function start() {
    if (!video) return false;
    if (!cameraSupported()) {
      status('error', 'Camera access is not available in this browser. Use Take photo instead.');
      return false;
    }
    stop();
    const gen = generation;
    status('starting', 'Starting camera…');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 }
        }
      });
      if (gen !== generation) {
        for (const t of stream.getTracks()) { try { t.stop(); } catch (_) { /* ignore */ } }
        return false;
      }
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('playsinline', '');
      await video.play();
      running = true;
      status('ready', mode === 'upc'
        ? 'Point the rear camera at the UPC and hold steady — or tap Capture.'
        : mode === 'spine'
          ? 'Center the spine text in the frame, then tap Capture.'
          : 'Center the cover in the frame, then tap Capture.');
      if (mode === 'upc') await startBarcodeLoop(gen);
      return true;
    } catch (err) {
      if (stream) {
        for (const track of stream.getTracks()) { try { track.stop(); } catch (_) { /* ignore */ } }
      }
      stream = null;
      running = false;
      const msg = CAMERA_ERRORS[err?.name] || 'Camera could not start. Use Take photo instead.';
      status('error', msg);
      return false;
    }
  }

  async function capture() {
    if (!video || !video.videoWidth || !video.videoHeight) {
      status('error', 'The camera is not ready yet. Wait for the preview, or use Take photo.');
      return null;
    }
    try {
      const maxW = 960;
      const scale = Math.min(1, maxW / video.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
      let text = '';
      if (mode !== 'upc' && 'TextDetector' in window) {
        try {
          const td = new window.TextDetector();
          const blocks = await td.detect(canvas);
          text = (blocks || []).map((b) => String(b.rawValue || '').trim()).filter(Boolean).join(' ');
        } catch (_) { text = ''; }
      }
      if (typeof onCapture === 'function') onCapture({ dataUrl, text, mode });
      return { dataUrl, text };
    } catch (err) {
      status('error', 'Could not capture that frame. Try again or use Take photo.');
      return null;
    }
  }

  return {
    start,
    stop,
    capture,
    isRunning: () => running,
    hasLiveBarcodeDetector: () => Boolean(detector)
  };
}

export function fileToResizedDataUrl(file, maxSize = 640, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('No image chosen.')); return; }
    if (!/^image\//i.test(file.type || '') && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || '')) {
      reject(new Error('That file is not an image.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode that image on this device.'));
      img.onload = () => {
        try {
          const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch (err) {
          reject(new Error('Could not prepare that image.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function lookupBarcodeOnline(code) {
  const clean = String(code || '').replace(/[^0-9A-Za-z]/g, '');
  if (clean.length < 8) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(clean)}`, {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    const data = await res.json();
    const item = data && Array.isArray(data.items) ? data.items[0] : null;
    if (!item || !item.title) return null;
    return {
      title: String(item.title).replace(/\s+/g, ' ').trim().slice(0, 120),
      publisher: String(item.brand || '').trim(),
      source: 'Issue One match'
    };
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export function bestTitleFromOcr(text) {
  const cleaned = String(text || '').replace(/[|_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  const parts = cleaned.split(/\s{2,}|\.\s+/).map((s) => s.trim()).filter(Boolean);
  const candidates = (parts.length ? parts : [cleaned])
    .map((s) => s.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9#&:!.'-]+$/g, '').trim())
    .filter((s) => s.length >= 3 && s.length <= 80 && /[A-Za-z]{3}/.test(s));
  if (!candidates.length) return cleaned.slice(0, 80);
  const ignore = /^(marvel|dc|dc comics|image|image comics|the|and|issue|comic|comics|variant|cover|explicit|teen|rated|parental|advisory|price|usa|direct|edition|print)$/i;
  const preferred = candidates.find((s) => !ignore.test(s) && !/^\$?\d/.test(s) && /[A-Za-z]{3}/.test(s));
  return (preferred || candidates[0]).slice(0, 80);
}

export async function lookupTitleOnline(query) {
  const q = String(query || '').trim(); if (!q) return null;
  try {
    const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q + ' comic')}&maxResults=5`, { signal: AbortSignal.timeout(7000) });
    if (r.ok) { const d = await r.json(); const it = (d.items||[]).find(x=>x.volumeInfo?.imageLinks?.thumbnail) || d.items?.[0];
      if (it) { const v=it.volumeInfo; return { title:v.title||q, creator:(v.authors||[]).join(', '), cover:(v.imageLinks?.thumbnail||'').replace('http:','https:'), source:'Issue One match' }; } }
  } catch (_) {}
  try {
    const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=5&fields=title,author_name,cover_i`, { signal: AbortSignal.timeout(7000) });
    if (r.ok) { const d = await r.json(); const it=(d.docs||[])[0];
      if (it) return { title:it.title||q, creator:(it.author_name||[]).join(', '), cover:it.cover_i?`https://covers.openlibrary.org/b/id/${it.cover_i}-L.jpg`:'', source:'Issue One match' }; }
  } catch (_) {}
  return null;
}
