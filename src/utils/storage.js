// Local browser storage, universal drop detection, and capability checks

const KEYS = {
  THEME: 'cutoutai_theme',
  LANG: 'cutoutai_lang',
  SIDEBAR: 'cutoutai_sidebar_collapsed',
  FAVORITES: 'cutoutai_favorites',
  RECENT_TOOLS: 'cutoutai_recent_tools',
  RECENT_FILES: 'cutoutai_recent_files',
  USAGE_COUNTS: 'cutoutai_usage_counts',
  SAVE_RECENT: 'cutoutai_save_recent',
  KEEP_COPIES: 'cutoutai_keep_copies',
};

const KEY_DESCRIPTIONS = {
  [KEYS.THEME]: 'Appearance preference (dark, light, or system)',
  [KEYS.LANG]: 'Interface language code',
  [KEYS.SIDEBAR]: 'Sidebar rail collapsed / expanded state',
  [KEYS.FAVORITES]: 'Pinned favorite tool IDs',
  [KEYS.RECENT_TOOLS]: 'Recently opened tool slugs & timestamps',
  [KEYS.RECENT_FILES]: 'Recent file names & sizes (never uploaded)',
  [KEYS.USAGE_COUNTS]: 'Local per-tool open counter for your workspace',
  [KEYS.SAVE_RECENT]: 'Toggle whether recent file metadata is recorded',
  [KEYS.KEEP_COPIES]: 'Toggle IndexedDB local file caching (up to 25 MB)',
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
  getTheme: () => getPref(KEYS.THEME, 'dark'),
  setTheme: (v) => setPref(KEYS.THEME, v),

  getLang: () => getPref(KEYS.LANG, 'en'),
  setLang: (v) => setPref(KEYS.LANG, v),

  getSidebarCollapsed: () => getPref(KEYS.SIDEBAR, true),
  setSidebarCollapsed: (v) => setPref(KEYS.SIDEBAR, v),

  getFavorites: () => getPref(KEYS.FAVORITES, ['ai-bg-remover', 'photo-editor', 'pdf-merge', 'color-tools']),
  setFavorites: (v) => setPref(KEYS.FAVORITES, v),

  getUsageCounts: () => getPref(KEYS.USAGE_COUNTS, {}),

  getRecentTools: () => getPref(KEYS.RECENT_TOOLS, []),
  addRecentTool: (id) => {
    const list = getPref(KEYS.RECENT_TOOLS, []).filter((x) => x.id !== id);
    list.unshift({ id, ts: Date.now() });
    setPref(KEYS.RECENT_TOOLS, list.slice(0, 30));
    const counts = getPref(KEYS.USAGE_COUNTS, {});
    counts[id] = (counts[id] || 0) + 1;
    setPref(KEYS.USAGE_COUNTS, counts);
  },
  clearRecentTools: () => {
    setPref(KEYS.RECENT_TOOLS, []);
    setPref(KEYS.USAGE_COUNTS, {});
  },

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

  getStorageInspector: () => {
    const rows = [];
    try {
      Object.values(KEYS).forEach((k) => {
        const raw = localStorage.getItem(k);
        rows.push({
          key: k,
          purpose: KEY_DESCRIPTIONS[k] || 'Local workspace state',
          present: raw !== null,
          bytes: raw !== null ? (k.length + raw.length) * 2 : 0,
        });
      });
    } catch {
      // ignore
    }
    return rows;
  },

  eraseAllLocalData: () => {
    try {
      Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
  },
};

export function detectFileKind(file) {
  if (!file) return 'any';
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  if (name.endsWith('.dxf')) return 'dxf';
  if (name.endsWith('.svg') || type === 'image/svg+xml') return 'svg';
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif|ico)$/.test(name)) return 'image';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (name.endsWith('.csv') || name.endsWith('.tsv')) return 'csv';
  if (name.endsWith('.xlsx') || type === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') return 'xlsx';
  if (name.endsWith('.json') || name.endsWith('.jsonl') || name.endsWith('.ndjson') || type === 'application/json') return 'json';
  if (name.endsWith('.md') || name.endsWith('.markdown')) return 'markdown';
  if (type.startsWith('video/') || /\.(mp4|mov|mkv|avi|webm)$/.test(name)) return 'video';
  if (type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/.test(name)) return 'audio';
  if (name.endsWith('.zip') || type === 'application/zip') return 'zip';
  if (type.startsWith('text/') || /\.(txt|log|xml|yaml|yml|html|css|js|ts|sql|env|srt|vtt|graphql|gql)$/.test(name)) return 'text';
  return 'any';
}

export function detectTextKind(text) {
  const s = (text || '').trim();
  if (!s) return 'text';
  if (/^<svg[\s>]/i.test(s)) return 'svg';
  if (/^https?:\/\/\S+$/i.test(s)) return 'url';
  if (/^[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+$/.test(s)) return 'jwt';
  if ((s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'))) {
    try {
      JSON.parse(s);
      return 'json';
    } catch {
      // fall through
    }
  }
  const lines = s.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2 && lines.every((l) => l.startsWith('{') && l.endsWith('}'))) {
    try {
      lines.forEach((l) => JSON.parse(l));
      return 'json';
    } catch {
      // fall through
    }
  }
  if (lines.length >= 2 && lines[0].includes(',') && lines[1].includes(',')) return 'csv';
  if (/^#{1,6}\s|^\*\s|^-\s|```/m.test(s)) return 'markdown';
  return 'text';
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / 1024 ** idx;
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

export function formatRelativeTime(ts) {
  const diff = Math.max(0, Date.now() - ts);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return 'just now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  return `${Math.floor(hr / 24)}d ago`;
}

export function emitToast(message, type = 'info') {
  try {
    window.dispatchEvent(new CustomEvent('cutoutai:toast', { detail: { message, type } }));
  } catch {
    // ignore
  }
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  emitToast(`Downloaded ${filename}`, 'success');
}

export function downloadText(content, filename, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([content], { type: mime }), filename);
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    emitToast('Copied to clipboard', 'success');
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    emitToast('Copied to clipboard', 'success');
    return true;
  }
}

export async function getBrowserCapabilities() {
  const testCanvasMime = (mime) => {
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
    storageEstimate = null;
  }
  return {
    webWorkers: typeof Worker !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    webCrypto: Boolean(window.crypto?.subtle),
    indexedDB: typeof indexedDB !== 'undefined',
    webpEncoding: testCanvasMime('image/webp'),
    avifEncoding: testCanvasMime('image/avif'),
    barcodeDetector: typeof window.BarcodeDetector !== 'undefined',
    mediaRecorder: typeof MediaRecorder !== 'undefined',
    webAudio: Boolean(window.AudioContext || window.webkitAudioContext),
    storageEstimate,
  };
}
