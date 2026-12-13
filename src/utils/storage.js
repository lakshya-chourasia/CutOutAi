// Local browser storage, universal drop detection, and capability checks

const KEYS = {
  THEME: 'cutoutai_theme',
  LANG: 'cutoutai_lang',
  SIDEBAR: 'cutoutai_sidebar_collapsed',
  FAVORITES: 'cutoutai_favorites',
  RECENT_TOOLS: 'cutoutai_recent_tools',
  RECENT_FILES: 'cutoutai_recent_files',
  SAVE_RECENT: 'cutoutai_save_recent',
  KEEP_COPIES: 'cutoutai_keep_copies',
};

export function getPref(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw !== null ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function setPref(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
}

export const storage = {
  getTheme: () => getPref(KEYS.THEME, 'light'),
  setTheme: (v) => setPref(KEYS.THEME, v),

  getLang: () => getPref(KEYS.LANG, 'en'),
  setLang: (v) => setPref(KEYS.LANG, v),

  getSidebarCollapsed: () => getPref(KEYS.SIDEBAR, false),
  setSidebarCollapsed: (v) => setPref(KEYS.SIDEBAR, v),

  getFavorites: () => getPref(KEYS.FAVORITES, ['ai-bg-remover', 'photo-editor', 'pdf-merge', 'json-formatter']),
  setFavorites: (v) => setPref(KEYS.FAVORITES, v),

  getRecentTools: () => getPref(KEYS.RECENT_TOOLS, []),
  addRecentTool: (id) => {
    const list = getPref(KEYS.RECENT_TOOLS, []).filter((x) => x.id !== id);
    list.unshift({ id, ts: Date.now() });
    setPref(KEYS.RECENT_TOOLS, list.slice(0, 30));
  },
  clearRecentTools: () => setPref(KEYS.RECENT_TOOLS, []),

  getSaveRecent: () => getPref(KEYS.SAVE_RECENT, true),
  setSaveRecent: (v) => setPref(KEYS.SAVE_RECENT, v),

  getKeepCopies: () => getPref(KEYS.KEEP_COPIES, false),
  setKeepCopies: (v) => setPref(KEYS.KEEP_COPIES, v),

  getRecentFiles: () => getPref(KEYS.RECENT_FILES, []),
  addRecentFile: (fileMeta) => {
    if (!getPref(KEYS.SAVE_RECENT, true)) return;
    const list = getPref(KEYS.RECENT_FILES, []).filter((x) => x.name !== fileMeta.name);
    list.unshift({ ...fileMeta, ts: Date.now() });
    setPref(KEYS.RECENT_FILES, list.slice(0, 20));
  },
  clearRecentFiles: () => setPref(KEYS.RECENT_FILES, []),

  getStorageUsageBytes: () => {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) total += (k.length + (localStorage.getItem(k) || '').length) * 2;
      }
    } catch {
      // ignore
    }
    return total;
  },

  eraseAllLocalData: () => {
    Object.values(KEYS).forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore
      }
    });
  },
};

export function formatBytes(bytes) {
  if (!bytes && bytes !== 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(i > 0 ? 1 : 0)} ${sizes[i]}`;
}

export function formatRelativeTime(ts) {
  const diff = Math.max(0, Date.now() - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 45) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const d = Math.floor(hr / 24);
  return `${d}d ago`;
}

export function emitToast(message, tone = 'info') {
  window.dispatchEvent(new CustomEvent('cutoutai:toast', { detail: { message, tone } }));
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  emitToast(`Downloaded ${filename}`, 'success');
}

export function copyText(text) {
  const done = () => emitToast('Copied to clipboard', 'success');
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(done).catch(() => {});
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  document.body.removeChild(ta);
  done();
  return Promise.resolve();
}

export function detectFileKind(file) {
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();

  if (type === 'image/svg+xml' || name.endsWith('.svg')) return 'svg';
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|ico)$/.test(name)) return 'image';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.csv') || name.endsWith('.tsv') || type === 'text/csv') return 'csv';
  if (name.endsWith('.json') || type === 'application/json') return 'json';
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'markdown';
  if (name.endsWith('.zip') || type.includes('zip')) return 'zip';
  if (type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/.test(name)) return 'audio';
  if (type.startsWith('video/') || /\.(mp4|webm|mov|mkv|avi)$/.test(name)) return 'video';
  if (type.startsWith('text/') || /\.(txt|js|jsx|ts|tsx|css|html|xml|yaml|yml|sql|log)$/.test(name)) return 'text';
  return 'any';
}

export function detectTextKind(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return 'text';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      JSON.parse(trimmed);
      return 'json';
    } catch {
      // fall through
    }
  }
  if (/^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\./.test(trimmed)) return 'jwt';
  if (trimmed.includes('<svg') && trimmed.includes('</svg>')) return 'svg';
  if (trimmed.includes(',') && trimmed.split('\n').length >= 2) return 'csv';
  if (/^https?:\/\/\S+$/i.test(trimmed)) return 'url';
  return 'text';
}

export async function getBrowserCapabilities() {
  const testCanvas = (mime) => {
    try {
      const c = document.createElement('canvas');
      c.width = 2;
      c.height = 2;
      return c.toDataURL(mime).startsWith(`data:${mime}`);
    } catch {
      return false;
    }
  };

  let storageEstimate = null;
  try {
    if (navigator.storage?.estimate) {
      storageEstimate = await navigator.storage.estimate();
    }
  } catch {
    // ignore
  }

  return {
    webWorkers: typeof Worker !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    webCrypto: Boolean(window.crypto?.subtle && window.crypto?.getRandomValues),
    webpEncoding: testCanvas('image/webp'),
    avifEncoding: testCanvas('image/avif'),
    fileSystemAccess: typeof window.showOpenFilePicker === 'function',
    webAudio: typeof (window.AudioContext || window.webkitAudioContext) !== 'undefined',
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    storageEstimate,
  };
}
