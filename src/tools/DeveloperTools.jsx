import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Copy, Download, Play, RefreshCw } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

// ─── 1. Regex Tester ──────────────────────────────────────────────────────────
const REGEX_PRESETS = [
  ['Email', '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}', 'g'],
  ['URL', 'https?:\\/\\/[^\\s]+', 'g'],
  ['IPv4', '\\b(?:\\d{1,3}\\.){3}\\d{1,3}\\b', 'g'],
  ['Hex Color', '#(?:[0-9a-fA-F]{3}){1,2}\\b', 'g'],
  ['Date (YYYY-MM-DD)', '\\d{4}-\\d{2}-\\d{2}', 'g'],
  ['SemVer', '^(\\d+)\\.(\\d+)\\.(\\d+)(?:-([\\w.-]+))?$', ''],
];

export function DevRegexTool() {
  const [pattern, setPattern] = useState('[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}');
  const [flags, setFlags] = useState('g');
  const [testStr, setTestStr] = useState('Contact support@cutoutai.app or admin@jellykit.site by 2026-12-12.');
  const [replaceWith, setReplaceWith] = useState('');

  const result = useMemo(() => {
    try {
      const re = new RegExp(pattern, flags);
      const matches = [];
      if (flags.includes('g')) {
        for (const m of testStr.matchAll(re)) {
          matches.push({ text: m[0], index: m.index, groups: m.slice(1) });
          if (matches.length > 200) break;
        }
      } else {
        const m = re.exec(testStr);
        if (m) matches.push({ text: m[0], index: m.index, groups: m.slice(1) });
      }
      const replaced = replaceWith !== '' ? testStr.replace(re, replaceWith) : null;
      return { ok: true, matches, replaced };
    } catch (e) {
      return { ok: false, error: e.message, matches: [] };
    }
  }, [pattern, flags, testStr, replaceWith]);

  const toggleFlag = (f) => setFlags((prev) => (prev.includes(f) ? prev.replace(f, '') : prev + f));

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="Regex pattern..." />
        {['g', 'i', 'm', 's', 'u'].map((f) => (
          <button key={f} className={`jk-chip-btn ${flags.includes(f) ? 'is-active' : ''}`} onClick={() => toggleFlag(f)}>{f}</button>
        ))}
      </div>
      <div className="jk-chip-grid">
        {REGEX_PRESETS.map(([name, pat, fl]) => (
          <button key={name} className="jk-chip-btn" onClick={() => { setPattern(pat); setFlags(fl); }}>{name}</button>
        ))}
      </div>
      {!result.ok && <div className="jk-alert-error">{result.error}</div>}
      <textarea className="jk-textarea jk-mono" rows={4} value={testStr} onChange={(e) => setTestStr(e.target.value)} />
      {result.ok && result.matches.length > 0 && (
        <div className="jk-ascii-box">
          {(() => {
            const spans = [];
            let cursor = 0;
            result.matches.forEach((m, idx) => {
              if (m.index > cursor) spans.push(<span key={`t-${idx}`}>{testStr.slice(cursor, m.index)}</span>);
              spans.push(<mark key={`m-${idx}`} className="jk-mark">{testStr.slice(m.index, m.index + m.text.length)}</mark>);
              cursor = m.index + m.text.length;
            });
            if (cursor < testStr.length) spans.push(<span key="end">{testStr.slice(cursor)}</span>);
            return spans;
          })()}
        </div>
      )}
      <input className="jk-input jk-mono" placeholder="Optional replacement string ($1, $2...)" value={replaceWith} onChange={(e) => setReplaceWith(e.target.value)} />
      {result.replaced !== null && <pre className="jk-ascii-box">{result.replaced}</pre>}
      <div className="jk-result-list">
        {result.matches.map((m, i) => (
          <div key={i} className="jk-result-row">
            <code>{m.text}</code>
            <span className="jk-muted">index {m.index}{m.groups.length ? ` · groups: ${JSON.stringify(m.groups)}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 2. Diff Checker (Real LCS Algorithm) ─────────────────────────────────────
function computeLineDiff(aText, bText, ignoreWs = false) {
  const la = aText.split('\n');
  const lb = bText.split('\n');
  const norm = (s) => (ignoreWs ? s.trim().replace(/\s+/g, ' ') : s);
  const m = la.length;
  const n = lb.length;
  if (m * n > 250000) {
    // Fallback for huge files to prevent memory spike
    const out = [];
    const max = Math.max(m, n);
    for (let i = 0; i < max; i++) {
      if (i < m && i < n && norm(la[i]) === norm(lb[i])) out.push({ type: 'same', text: la[i] });
      else {
        if (i < m) out.push({ type: 'del', text: la[i] });
        if (i < n) out.push({ type: 'add', text: lb[i] });
      }
    }
    return out;
  }
  const dp = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (norm(la[i]) === norm(lb[j])) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (norm(la[i]) === norm(lb[j])) {
      out.push({ type: 'same', text: lb[j], lineA: i + 1, lineB: j + 1 });
      i++; j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: la[i], lineA: i + 1 });
      i++;
    } else {
      out.push({ type: 'add', text: lb[j], lineB: j + 1 });
      j++;
    }
  }
  while (i < m) out.push({ type: 'del', text: la[i], lineA: ++i });
  while (j < n) out.push({ type: 'add', text: lb[j], lineB: ++j });
  return out;
}

export function DevDiffTool({ onStatus }) {
  const [a, setA] = useState('const port = 3000;\nconst host = "localhost";\nconst env = "dev";\nconsole.log(port);');
  const [b, setB] = useState('const port = 8080;\nconst host = "localhost";\nconst tls = true;\nconst env = "production";\nconsole.log(port);');
  const [ignoreWs, setIgnoreWs] = useState(false);

  const lines = useMemo(() => computeLineDiff(a, b, ignoreWs), [a, b, ignoreWs]);
  const added = lines.filter((l) => l.type === 'add').length;
  const removed = lines.filter((l) => l.type === 'del').length;
  const same = lines.filter((l) => l.type === 'same').length;

  const copyUnified = () => {
    const unified = lines.map((l) => `${l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '} ${l.text}`).join('\n');
    copyText(unified);
    onStatus?.('Copied unified diff');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <span className="jk-meta-tag">+{added} added</span>
        <span className="jk-meta-tag">-{removed} removed</span>
        <span className="jk-meta-tag">{same} unchanged</span>
        <label className="jk-inline-label">
          <input type="checkbox" checked={ignoreWs} onChange={(e) => setIgnoreWs(e.target.checked)} /> Ignore whitespace
        </label>
        <button className="jk-btn-secondary" onClick={copyUnified}><Copy size={14} /> Copy Unified Diff</button>
      </div>
      <div className="jk-split-2">
        <div>
          <label className="jk-mini-label">Original (A)</label>
          <textarea className="jk-textarea jk-mono" rows={8} value={a} onChange={(e) => setA(e.target.value)} />
        </div>
        <div>
          <label className="jk-mini-label">Modified (B)</label>
          <textarea className="jk-textarea jk-mono" rows={8} value={b} onChange={(e) => setB(e.target.value)} />
        </div>
      </div>
      <div className="jk-diff-box">
        {lines.map((l, i) => (
          <div key={i} className={`jk-diff-line is-${l.type}`}>
            <span style={{ width: 14, flexShrink: 0 }}>{l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '}</span>
            <code>{l.text || ' '}</code>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 3. JWT Decoder & HS256 Signer ────────────────────────────────────────────
export function DevJwtTool({ initialText }) {
  const sample = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkN1dE91dEFJIiwiaWF0IjoxNzAwMDAwMDAwfQ.signature';
  const [token, setToken] = useState(initialText || sample);
  const [secret, setSecret] = useState('my-secret-key');

  const decoded = useMemo(() => {
    try {
      const [h, p, s] = token.trim().split('.');
      const parseB64 = (str) => JSON.parse(atob(str.replace(/-/g, '+').replace(/_/g, '/')));
      const payload = parseB64(p);
      return {
        ok: true,
        header: parseB64(h),
        payload,
        sig: s,
        iatIso: payload.iat ? new Date(payload.iat * 1000).toISOString() : null,
        expIso: payload.exp ? new Date(payload.exp * 1000).toISOString() : null,
      };
    } catch {
      return { ok: false };
    }
  }, [token]);

  const signHs256 = async () => {
    const b64u = (obj) => btoa(JSON.stringify(obj)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    const header = b64u({ alg: 'HS256', typ: 'JWT' });
    const payload = b64u(decoded.ok ? decoded.payload : { sub: '123', iat: Math.floor(Date.now() / 1000) });
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(`${header}.${payload}`));
    const sig = btoa(String.fromCharCode(...new Uint8Array(sigBuf))).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
    setToken(`${header}.${payload}.${sig}`);
  };

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea jk-mono" rows={4} value={token} onChange={(e) => setToken(e.target.value)} />
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ maxWidth: 280 }} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="HS256 secret" />
        <button className="jk-btn-primary" onClick={signHs256}>Sign HS256 Token</button>
        <button className="jk-btn-secondary" onClick={() => copyText(token)}><Copy size={14} /> Copy JWT</button>
      </div>
      {decoded.ok ? (
        <>
          {(decoded.iatIso || decoded.expIso) && (
            <div className="jk-kv-grid">
              {decoded.iatIso && <div className="jk-kv-card"><span>Issued At (iat)</span><strong>{decoded.iatIso}</strong></div>}
              {decoded.expIso && <div className="jk-kv-card"><span>Expires (exp)</span><strong>{decoded.expIso}</strong></div>}
            </div>
          )}
          <div className="jk-split-2">
            <pre className="jk-ascii-box">{JSON.stringify(decoded.header, null, 2)}</pre>
            <pre className="jk-ascii-box">{JSON.stringify(decoded.payload, null, 2)}</pre>
          </div>
        </>
      ) : (
        <div className="jk-alert-error">Invalid JWT format</div>
      )}
    </div>
  );
}

// ─── 4. Encoders & Decoders Suite (Base64, Base32, URL, HTML, Hex, Binary, ASCII, Octal, ROT13, Morse, Unicode) ──
const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.' };
const B32_ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(str) {
  const bytes = new TextEncoder().encode(str);
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32_ALPHA[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32_ALPHA[(value << (5 - bits)) & 31];
  while (out.length % 8 !== 0) out += '=';
  return out;
}

function decodeBase32(str) {
  const clean = str.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0, value = 0;
  const bytes = [];
  for (const c of clean) {
    const idx = B32_ALPHA.indexOf(c);
    if (idx === -1) throw new Error('Invalid Base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function DevEncodersTool({ initialText, preset }) {
  const [initMode, initDir] = (preset || 'base64:encode').split(':');
  const [mode, setMode] = useState(initMode || 'base64');
  const [dir, setDir] = useState(initDir || 'encode');
  const [input, setInput] = useState(initialText || 'Hello CutOutAI!');

  const output = useMemo(() => {
    try {
      if (mode === 'base64') return dir === 'encode' ? btoa(unescape(encodeURIComponent(input))) : decodeURIComponent(escape(atob(input)));
      if (mode === 'base32') return dir === 'encode' ? encodeBase32(input) : decodeBase32(input);
      if (mode === 'url') return dir === 'encode' ? encodeURIComponent(input) : decodeURIComponent(input);
      if (mode === 'html') {
        if (dir === 'encode') return input.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const doc = new DOMParser().parseFromString(input, 'text/html');
        return doc.documentElement.textContent || '';
      }
      if (mode === 'hex') {
        if (dir === 'encode') return [...new TextEncoder().encode(input)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
        const bytes = input.trim().split(/\s+/).map((h) => parseInt(h, 16));
        return new TextDecoder().decode(new Uint8Array(bytes));
      }
      if (mode === 'binary') {
        if (dir === 'encode') return [...new TextEncoder().encode(input)].map((b) => b.toString(2).padStart(8, '0')).join(' ');
        const bytes = input.trim().split(/\s+/).map((b) => parseInt(b, 2));
        return new TextDecoder().decode(new Uint8Array(bytes));
      }
      if (mode === 'ascii') {
        if (dir === 'encode') return [...new TextEncoder().encode(input)].map((b) => b.toString(10)).join(' ');
        const bytes = input.trim().split(/\s+/).map((n) => parseInt(n, 10));
        return new TextDecoder().decode(new Uint8Array(bytes));
      }
      if (mode === 'octal') {
        if (dir === 'encode') return [...new TextEncoder().encode(input)].map((b) => b.toString(8).padStart(3, '0')).join(' ');
        const bytes = input.trim().split(/\s+/).map((o) => parseInt(o, 8));
        return new TextDecoder().decode(new Uint8Array(bytes));
      }
      if (mode === 'rot13') {
        return input.replace(/[a-zA-Z]/g, (c) => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26));
      }
      if (mode === 'morse') {
        if (dir === 'encode') return input.toUpperCase().split('').map((c) => MORSE[c] || (c === ' ' ? '/' : c)).join(' ');
        const rev = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
        return input.split(' ').map((c) => (c === '/' ? ' ' : rev[c] || c)).join('');
      }
      if (mode === 'unicode') {
        if (dir === 'encode') return [...input].map((c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`).join('');
        return input.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      }
      return input;
    } catch (e) {
      return `Error: ${e.message}`;
    }
  }, [mode, dir, input]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['base64', 'base32', 'url', 'html', 'hex', 'binary', 'ascii', 'octal', 'rot13', 'morse', 'unicode'].map((m) => (
          <button key={m} className={`jk-chip-btn ${mode === m ? 'is-active' : ''}`} onClick={() => setMode(m)}>{m.toUpperCase()}</button>
        ))}
        <div className="jk-seg-row">
          <button className={dir === 'encode' ? 'is-active' : ''} onClick={() => setDir('encode')}>Encode</button>
          <button className={dir === 'decode' ? 'is-active' : ''} onClick={() => setDir('decode')}>Decode</button>
        </div>
        <button className="jk-btn-secondary" onClick={() => copyText(output)}><Copy size={14} /> Copy</button>
      </div>
      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={8} value={input} onChange={(e) => setInput(e.target.value)} />
        <textarea className="jk-textarea jk-mono" rows={8} readOnly value={output} />
      </div>
    </div>
  );
}

// ─── 5. Hash Generator ────────────────────────────────────────────────────────
export function DevHashTool({ initialText }) {
  const [input, setInput] = useState(initialText || 'CutOutAI');
  const [hashes, setHashes] = useState({});

  useEffect(() => {
    const run = async () => {
      const enc = new TextEncoder().encode(input);
      const algos = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'];
      const out = {};
      for (const a of algos) {
        const buf = await crypto.subtle.digest(a, enc);
        out[a] = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      setHashes(out);
    };
    run();
  }, [input]);

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea jk-mono" rows={4} value={input} onChange={(e) => setInput(e.target.value)} />
      <div className="jk-result-list">
        {Object.entries(hashes).map(([alg, val]) => (
          <div key={alg} className="jk-result-row">
            <div><strong>{alg}</strong> <code className="jk-wrap-code">{val}</code></div>
            <button className="jk-icon-btn" onClick={() => copyText(val)}><Copy size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 6. UUID & Nano ID Generator ──────────────────────────────────────────────
function generateIdsList(idType, total) {
  const out = [];
  for (let i = 0; i < Math.min(100, Math.max(1, total)); i++) {
    if (idType === 'uuid4') {
      out.push(crypto.randomUUID());
    } else if (idType === 'base64') {
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      out.push(btoa(String.fromCharCode(...bytes)));
    } else if (idType === 'nanoid') {
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
      const arr = crypto.getRandomValues(new Uint8Array(21));
      out.push([...arr].map((b) => chars[b % chars.length]).join(''));
    } else {
      const arr = crypto.getRandomValues(new Uint8Array(16));
      out.push([...arr].map((b) => b.toString(16).padStart(2, '0')).join(''));
    }
  }
  return out;
}

export function DevIdsTool({ toolId }) {
  const initialType = ({
    'nanoid-generator': 'nanoid',
    'random-hex-gen': 'hex',
    'random-base64-gen': 'base64',
    'secret-key-gen': 'base64',
  })[toolId] ?? 'uuid4';
  const [count, setCount] = useState(5);
  const [type, setType] = useState(initialType);
  const [ids, setIds] = useState(() => generateIdsList(initialType, 5));

  const generate = (nextType = type, nextCount = count) => {
    setIds(generateIdsList(nextType, nextCount));
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['uuid4', 'nanoid', 'hex', 'base64'].map((t) => (
          <button
            key={t}
            className={`jk-chip-btn ${type === t ? 'is-active' : ''}`}
            onClick={() => { setType(t); generate(t, count); }}
          >
            {t.toUpperCase()}
          </button>
        ))}
        <input
          type="number"
          className="jk-input"
          style={{ width: 90 }}
          value={count}
          onChange={(e) => { const c = Number(e.target.value); setCount(c); generate(type, c); }}
        />
        <button className="jk-btn-primary" onClick={() => generate()}><RefreshCw size={14} /> Regenerate</button>
        <button className="jk-btn-secondary" onClick={() => copyText(ids.join('\n'))}><Copy size={14} /> Copy All</button>
      </div>
      <textarea className="jk-textarea jk-mono" rows={10} readOnly value={ids.join('\n')} />
    </div>
  );
}

// ─── 7. SQL / XML / HTML / CSS Formatters ─────────────────────────────────────
export function DevFormattersTool({ preset }) {
  const [lang, setLang] = useState(['sql', 'css', 'html', 'xml'].includes(preset) ? preset : 'sql');
  const [input, setInput] = useState('SELECT id, name, email FROM users WHERE active = 1 ORDER BY created_at DESC LIMIT 20;');

  const format = (minify = false) => {
    if (minify) {
      setInput((s) => s.replace(/\s+/g, ' ').trim());
      return;
    }
    if (lang === 'sql') {
      setInput((s) => s.replace(/\s+(FROM|WHERE|ORDER BY|GROUP BY|LIMIT|INNER JOIN|LEFT JOIN|AND|OR)\b/gi, '\n$1'));
    } else if (lang === 'css') {
      setInput((s) => s.replace(/\{/g, ' {\n  ').replace(/;/g, ';\n  ').replace(/\}/g, '\n}\n'));
    } else {
      setInput((s) => s.replace(/>\s*</g, '>\n<'));
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['sql', 'css', 'html', 'xml'].map((l) => (
          <button key={l} className={`jk-chip-btn ${lang === l ? 'is-active' : ''}`} onClick={() => setLang(l)}>{l.toUpperCase()}</button>
        ))}
        <button className="jk-btn-primary" onClick={() => format(false)}>Beautify</button>
        <button className="jk-btn-secondary" onClick={() => format(true)}>Minify</button>
        <button className="jk-btn-secondary" onClick={() => copyText(input)}><Copy size={14} /> Copy</button>
      </div>
      <textarea className="jk-textarea jk-mono" rows={10} value={input} onChange={(e) => setInput(e.target.value)} />
    </div>
  );
}

// ─── 8. URL Parser & UTM Builder ──────────────────────────────────────────────
export function DevUrlTool({ initialText }) {
  const [urlStr, setUrlStr] = useState(initialText || 'https://cutoutai.app/?utm_source=x&utm_medium=social&ref=123');
  const [utmSource, setUtmSource] = useState('newsletter');
  const [utmMedium, setUtmMedium] = useState('email');
  const [utmCampaign, setUtmCampaign] = useState('launch');

  const parsed = useMemo(() => {
    try {
      const u = new URL(urlStr);
      return {
        ok: true,
        protocol: u.protocol,
        host: u.host,
        pathname: u.pathname,
        params: [...u.searchParams.entries()],
      };
    } catch {
      return { ok: false };
    }
  }, [urlStr]);

  const cleanTracking = () => {
    try {
      const u = new URL(urlStr);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'].forEach((k) => u.searchParams.delete(k));
      setUrlStr(u.toString());
    } catch { /* ignore */ }
  };

  const applyUtm = () => {
    try {
      const u = new URL(urlStr);
      if (utmSource) u.searchParams.set('utm_source', utmSource);
      if (utmMedium) u.searchParams.set('utm_medium', utmMedium);
      if (utmCampaign) u.searchParams.set('utm_campaign', utmCampaign);
      setUrlStr(u.toString());
    } catch { /* ignore */ }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={urlStr} onChange={(e) => setUrlStr(e.target.value)} />
        <button className="jk-btn-secondary" onClick={cleanTracking}>Strip Tracking</button>
        <button className="jk-btn-secondary" onClick={() => copyText(urlStr)}><Copy size={14} /></button>
      </div>
      <div className="jk-controls-row">
        <input className="jk-input" placeholder="utm_source" value={utmSource} onChange={(e) => setUtmSource(e.target.value)} />
        <input className="jk-input" placeholder="utm_medium" value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} />
        <input className="jk-input" placeholder="utm_campaign" value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} />
        <button className="jk-btn-primary" onClick={applyUtm}>Build UTM</button>
      </div>
      {parsed.ok && (
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Host</span><strong>{parsed.host}</strong></div>
          <div className="jk-kv-card"><span>Path</span><strong>{parsed.pathname}</strong></div>
          {parsed.params.map(([k, v]) => (
            <div key={k} className="jk-kv-card"><span>param: {k}</span><strong>{v}</strong></div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 9. Cron Expression Helper + Next 5 Runs ──────────────────────────────────
function parseCronField(field, min, max) {
  const set = new Set();
  for (const part of field.split(',')) {
    const [rangePart, stepStr] = part.split('/');
    const step = stepStr ? Math.max(1, parseInt(stepStr, 10)) : 1;
    if (Number.isNaN(step)) return null;
    if (rangePart === '*') {
      for (let v = min; v <= max; v += step) set.add(v);
    } else if (rangePart.includes('-')) {
      const [s, e] = rangePart.split('-').map((n) => parseInt(n, 10));
      if (Number.isNaN(s) || Number.isNaN(e) || s < min || e > max || s > e) return null;
      for (let v = s; v <= e; v += step) set.add(v);
    } else {
      const v = parseInt(rangePart, 10);
      if (Number.isNaN(v) || v < min || v > max) return null;
      if (stepStr) {
        for (let k = v; k <= max; k += step) set.add(k);
      } else {
        set.add(v);
      }
    }
  }
  return set;
}

function describeCron(parts) {
  if (parts.length !== 5) return 'Expected 5 space-separated fields (minute hour day-of-month month day-of-week).';
  const [m, h, dom, mon, dow] = parts;
  const minText = m === '*' ? 'every minute' : m.startsWith('*/') ? `every ${m.slice(2)} minutes` : `at minute ${m}`;
  const hrText = h === '*' ? 'every hour' : h.startsWith('*/') ? `every ${h.slice(2)} hours` : `at hour ${h}`;
  const domText = dom === '*' ? '' : ` on day ${dom}`;
  const monText = mon === '*' ? '' : ` in month ${mon}`;
  const dowText = dow === '*' ? '' : ` on weekday ${dow}`;
  return `Runs ${minText}, ${hrText}${domText}${monText}${dowText}.`;
}

function getNextCronRuns(expr, count = 5) {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) return [];
  const mins = parseCronField(parts[0], 0, 59);
  const hrs = parseCronField(parts[1], 0, 23);
  const doms = parseCronField(parts[2], 1, 31);
  const mons = parseCronField(parts[3], 1, 12);
  const dows = parseCronField(parts[4], 0, 6);
  if (!mins || !hrs || !doms || !mons || !dows) return [];

  const runs = [];
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  let guard = 0;
  while (runs.length < count && guard < 200000) {
    guard++;
    if (
      mons.has(d.getMonth() + 1) &&
      doms.has(d.getDate()) &&
      dows.has(d.getDay()) &&
      hrs.has(d.getHours()) &&
      mins.has(d.getMinutes())
    ) {
      runs.push(d.toLocaleString());
    }
    d.setMinutes(d.getMinutes() + 1);
  }
  return runs;
}

export function DevCronTool() {
  const [expr, setExpr] = useState('*/15 * * * *');
  const parts = useMemo(() => expr.trim().split(/\s+/), [expr]);
  const labels = ['Minute (0-59)', 'Hour (0-23)', 'Day of Month (1-31)', 'Month (1-12)', 'Day of Week (0-6)'];
  const summary = useMemo(() => describeCron(parts), [parts]);
  const nextRuns = useMemo(() => getNextCronRuns(expr, 5), [expr]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={expr} onChange={(e) => setExpr(e.target.value)} />
        <button className="jk-btn-secondary" onClick={() => copyText(expr)}><Copy size={14} /> Copy</button>
      </div>
      <div className="jk-chip-grid">
        {[
          ['Every 5 min', '*/5 * * * *'],
          ['Every 15 min', '*/15 * * * *'],
          ['Hourly', '0 * * * *'],
          ['Daily 9 AM', '0 9 * * *'],
          ['Weekdays 9 AM', '0 9 * * 1-5'],
          ['Monthly 1st', '0 0 1 * *'],
        ].map(([name, val]) => (
          <button key={name} className="jk-chip-btn" onClick={() => setExpr(val)}>{name}</button>
        ))}
      </div>
      <div className="jk-kv-card"><span>Human Description</span><strong>{summary}</strong></div>
      <div className="jk-kv-grid">
        {labels.map((l, i) => (
          <div key={l} className="jk-kv-card"><span>{l}</span><strong>{parts[i] || '—'}</strong></div>
        ))}
      </div>
      {nextRuns.length > 0 ? (
        <div className="jk-result-list">
          <label className="jk-mini-label">Next 5 Scheduled Runs (Local Time)</label>
          {nextRuns.map((run, idx) => (
            <div key={idx} className="jk-result-row">
              <strong>#{idx + 1}</strong>
              <code className="jk-wrap-code">{run}</code>
            </div>
          ))}
        </div>
      ) : (
        <div className="jk-alert-error">Invalid 5-field cron expression or no runs in range.</div>
      )}
    </div>
  );
}

// ─── 10. CIDR, chmod, SemVer, HTTP Statuses, MIME, Browser & ASCII ────────────
const HTTP_STATUSES = [
  ['200 OK', 'Standard success response'], ['201 Created', 'Resource created'], ['204 No Content', 'Success with empty body'],
  ['301 Moved Permanently', 'Permanent redirect'], ['304 Not Modified', 'Cached version valid'],
  ['400 Bad Request', 'Malformed syntax'], ['401 Unauthorized', 'Authentication required'], ['403 Forbidden', 'Permission denied'],
  ['404 Not Found', 'Resource not found'], ['429 Too Many Requests', 'Rate limit exceeded'],
  ['500 Internal Server Error', 'Unhandled server failure'], ['502 Bad Gateway', 'Upstream proxy failure'], ['503 Service Unavailable', 'Overloaded / maintenance'],
];

const MIME_LIST = [
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.webp', 'image/webp'], ['.svg', 'image/svg+xml'],
  ['.pdf', 'application/pdf'], ['.json', 'application/json'], ['.csv', 'text/csv'], ['.zip', 'application/zip'],
  ['.mp4', 'video/mp4'], ['.webm', 'video/webm'], ['.mp3', 'audio/mpeg'], ['.wav', 'audio/wav'],
];

function ipToInt(ip) {
  const octets = ip.trim().split('.').map(Number);
  if (octets.length !== 4 || octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return null;
  return (((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3]) >>> 0;
}

function intToIp(n) {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function DevSysTool({ preset }) {
  const [tab, setTab] = useState(['cidr', 'chmod', 'semver', 'http', 'mime', 'ascii', 'browser'].includes(preset) ? preset : 'cidr');
  const [cidr, setCidr] = useState('192.168.1.42/24');
  const [chmod, setChmod] = useState(0o755);
  const [semver, setSemver] = useState('2.4.1-beta.1');
  const [lastKey, setLastKey] = useState('Press any key...');

  const cidrInfo = useMemo(() => {
    const [ipStr, maskStr] = cidr.split('/');
    const prefix = Number(maskStr);
    const ipInt = ipStr ? ipToInt(ipStr) : null;
    if (ipInt === null || Number.isNaN(prefix) || prefix < 0 || prefix > 32) return null;
    const maskInt = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    const wildcardInt = (~maskInt) >>> 0;
    const networkInt = (ipInt & maskInt) >>> 0;
    const broadcastInt = (networkInt | wildcardInt) >>> 0;
    const total = 2 ** (32 - prefix);
    const usable = prefix >= 31 ? total : Math.max(0, total - 2);
    const firstHost = prefix >= 31 ? networkInt : (networkInt + 1) >>> 0;
    const lastHost = prefix >= 31 ? broadcastInt : (broadcastInt - 1) >>> 0;
    return {
      network: intToIp(networkInt),
      broadcast: intToIp(broadcastInt),
      subnetMask: intToIp(maskInt),
      wildcard: intToIp(wildcardInt),
      firstHost: intToIp(firstHost),
      lastHost: intToIp(lastHost),
      hosts: usable,
      totalAddresses: total,
    };
  }, [cidr]);

  const svParsed = useMemo(() => {
    const m = semver.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/);
    if (!m) return null;
    const major = Number(m[1]), minor = Number(m[2]), patch = Number(m[3]);
    return {
      major, minor, patch, pre: m[4] || 'none',
      nextMajor: `${major + 1}.0.0`,
      nextMinor: `${major}.${minor + 1}.0`,
      nextPatch: `${major}.${minor}.${patch + 1}`,
    };
  }, [semver]);

  const toggleChmodBit = (bit) => setChmod((prev) => prev ^ bit);
  const octalStr = chmod.toString(8).padStart(3, '0');
  const symStr = [
    (chmod & 0o400) ? 'r' : '-', (chmod & 0o200) ? 'w' : '-', (chmod & 0o100) ? 'x' : '-',
    (chmod & 0o040) ? 'r' : '-', (chmod & 0o020) ? 'w' : '-', (chmod & 0o010) ? 'x' : '-',
    (chmod & 0o004) ? 'r' : '-', (chmod & 0o002) ? 'w' : '-', (chmod & 0o001) ? 'x' : '-',
  ].join('');

  return (
    <div className="jk-panel-stack" tabIndex={0} onKeyDown={(e) => setLastKey(`${e.key} (code: ${e.code}, keyCode: ${e.keyCode})`)}>
      <div className="jk-chip-grid">
        {['cidr', 'chmod', 'semver', 'http', 'mime', 'ascii', 'browser'].map((tName) => (
          <button key={tName} className={`jk-chip-btn ${tab === tName ? 'is-active' : ''}`} onClick={() => setTab(tName)}>{tName.toUpperCase()}</button>
        ))}
      </div>

      {tab === 'cidr' && (
        <>
          <input className="jk-input jk-mono" value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="192.168.1.0/24" />
          {cidrInfo ? (
            <div className="jk-kv-grid">
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.network)}><span>Network Address</span><strong>{cidrInfo.network}</strong></div>
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.broadcast)}><span>Broadcast</span><strong>{cidrInfo.broadcast}</strong></div>
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.subnetMask)}><span>Subnet Mask</span><strong>{cidrInfo.subnetMask}</strong></div>
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.wildcard)}><span>Wildcard Mask</span><strong>{cidrInfo.wildcard}</strong></div>
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.firstHost)}><span>First Usable IP</span><strong>{cidrInfo.firstHost}</strong></div>
              <div className="jk-kv-card" onClick={() => copyText(cidrInfo.lastHost)}><span>Last Usable IP</span><strong>{cidrInfo.lastHost}</strong></div>
              <div className="jk-kv-card"><span>Usable Hosts</span><strong>{cidrInfo.hosts.toLocaleString()}</strong></div>
              <div className="jk-kv-card"><span>Total Addresses</span><strong>{cidrInfo.totalAddresses.toLocaleString()}</strong></div>
            </div>
          ) : (
            <div className="jk-alert-error">Enter a valid IPv4 CIDR block (e.g. 10.0.0.0/16)</div>
          )}
        </>
      )}

      {tab === 'chmod' && (
        <div className="jk-panel-stack">
          <div className="jk-row-actions">
            {[0o755, 0o644, 0o700, 0o775, 0o777, 0o600, 0o400].map((m) => (
              <button key={m} className={`jk-chip-btn ${chmod === m ? 'is-active' : ''}`} onClick={() => setChmod(m)}>{m.toString(8).padStart(3, '0')}</button>
            ))}
            <button className="jk-btn-secondary" onClick={() => copyText(`chmod ${octalStr} filename`)}><Copy size={14} /> chmod {octalStr}</button>
          </div>
          <div className="jk-kv-grid">
            <div className="jk-kv-card" onClick={() => copyText(octalStr)}><span>Octal</span><strong>{octalStr}</strong></div>
            <div className="jk-kv-card" onClick={() => copyText(symStr)}><span>Symbolic</span><strong>-{symStr}</strong></div>
            <div className="jk-kv-card" onClick={() => copyText(`chmod ${octalStr} file`)}><span>Shell Command</span><strong>chmod {octalStr} file</strong></div>
          </div>
          <div className="jk-table-wrap">
            <table className="jk-table">
              <thead>
                <tr><th>Scope</th><th>Read (4)</th><th>Write (2)</th><th>Execute (1)</th></tr>
              </thead>
              <tbody>
                {[
                  ['Owner (u)', 0o400, 0o200, 0o100],
                  ['Group (g)', 0o040, 0o020, 0o010],
                  ['Public (o)', 0o004, 0o002, 0o001],
                ].map(([scope, rBit, wBit, xBit]) => (
                  <tr key={scope}>
                    <td><strong>{scope}</strong></td>
                    <td><input type="checkbox" checked={Boolean(chmod & rBit)} onChange={() => toggleChmodBit(rBit)} /></td>
                    <td><input type="checkbox" checked={Boolean(chmod & wBit)} onChange={() => toggleChmodBit(wBit)} /></td>
                    <td><input type="checkbox" checked={Boolean(chmod & xBit)} onChange={() => toggleChmodBit(xBit)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'semver' && (
        <div className="jk-panel-stack">
          <input className="jk-input jk-mono" value={semver} onChange={(e) => setSemver(e.target.value)} />
          {svParsed ? (
            <div className="jk-kv-grid">
              <div className="jk-kv-card"><span>Major / Minor / Patch</span><strong>{svParsed.major}.{svParsed.minor}.{svParsed.patch}</strong></div>
              <div className="jk-kv-card"><span>Prerelease</span><strong>{svParsed.pre}</strong></div>
              <div className="jk-kv-card" onClick={() => setSemver(svParsed.nextPatch)}><span>Bump Patch</span><strong>{svParsed.nextPatch}</strong></div>
              <div className="jk-kv-card" onClick={() => setSemver(svParsed.nextMinor)}><span>Bump Minor</span><strong>{svParsed.nextMinor}</strong></div>
              <div className="jk-kv-card" onClick={() => setSemver(svParsed.nextMajor)}><span>Bump Major</span><strong>{svParsed.nextMajor}</strong></div>
            </div>
          ) : <div className="jk-alert-error">Invalid SemVer format</div>}
        </div>
      )}

      {tab === 'http' && (
        <div className="jk-result-list">
          {HTTP_STATUSES.map(([code, desc]) => (
            <div key={code} className="jk-result-row"><strong>{code}</strong><span className="jk-muted">{desc}</span></div>
          ))}
        </div>
      )}

      {tab === 'mime' && (
        <div className="jk-kv-grid">
          {MIME_LIST.map(([ext, mime]) => (
            <div key={ext} className="jk-kv-card" onClick={() => copyText(mime)}><span>{ext}</span><strong>{mime}</strong></div>
          ))}
        </div>
      )}

      {tab === 'ascii' && (
        <div className="jk-kv-grid">
          {Array.from({ length: 95 }, (_, i) => i + 32).map((code) => (
            <div key={code} className="jk-kv-card"><span>Dec {code} · 0x{code.toString(16).toUpperCase()}</span><strong>{code === 32 ? 'SPACE' : String.fromCharCode(code)}</strong></div>
          ))}
        </div>
      )}

      {tab === 'browser' && (
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>User-Agent</span><strong>{navigator.userAgent}</strong></div>
          <div className="jk-kv-card"><span>Language</span><strong>{navigator.language}</strong></div>
          <div className="jk-kv-card"><span>Viewport</span><strong>{window.innerWidth} × {window.innerHeight}</strong></div>
          <div className="jk-kv-card"><span>Keyboard Inspector</span><strong>{lastKey}</strong></div>
        </div>
      )}
    </div>
  );
}

// ─── 11. HTML / CSS / JS Live Playground ──────────────────────────────────────
export function DevPlaygroundTool() {
  const [html, setHtml] = useState('<div class="card">\n  <h2>Hello CutOutAI</h2>\n  <button id="btn">Click me</button>\n  <p id="out" style="margin-top:10px;opacity:.8"></p>\n</div>');
  const [css, setCss] = useState('body { font-family: sans-serif; background: #161513; color: #e6e2da; padding: 24px; }\n.card { padding: 20px; border: 1px solid #8ea2ff; border-radius: 12px; }\nbutton { background: #f6dc84; color: #111; border: 0; padding: 8px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; }');
  const [js, setJs] = useState('let clicks = 0;\ndocument.getElementById("btn").onclick = () => {\n  clicks += 1;\n  document.getElementById("out").textContent = "Clicked " + clicks + " times locally.";\n};');

  const srcDoc = `<!doctype html><html><head><style>${css}</style></head><body>${html}<script>${js}</${'script'}></body></html>`;

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-3">
        <div><label className="jk-mini-label">HTML</label><textarea className="jk-textarea jk-mono" rows={8} value={html} onChange={(e) => setHtml(e.target.value)} /></div>
        <div><label className="jk-mini-label">CSS</label><textarea className="jk-textarea jk-mono" rows={8} value={css} onChange={(e) => setCss(e.target.value)} /></div>
        <div><label className="jk-mini-label">JS</label><textarea className="jk-textarea jk-mono" rows={8} value={js} onChange={(e) => setJs(e.target.value)} /></div>
      </div>
      <iframe title="Playground" sandbox="allow-scripts" srcDoc={srcDoc} className="jk-playground-frame" />
    </div>
  );
}

// ─── 12. 100% In-Memory API Request Builder, Snippet Generator & Dry-Run ──────
export function DevHttpTool({ toolId, initialText }) {
  const [url, setUrl] = useState(initialText || 'https://api.example.com/v1/items?limit=25');
  const [method, setMethod] = useState('POST');
  const [headersText, setHeadersText] = useState('Accept: application/json\nContent-Type: application/json\nAuthorization: Bearer <TOKEN>');
  const [bodyText, setBodyText] = useState('{\n  "name": "CutOutAI Studio",\n  "local": true\n}');
  const [snippetTab, setSnippetTab] = useState(() => ({
    'axios-generator': 'axios',
    'fetch-generator': 'fetch',
    'httpie-generator': 'httpie',
    'curl-converter': 'fetch',
  })[toolId] ?? 'curl');
  const [dryRun, setDryRun] = useState(null);

  const parsedHeaders = useMemo(() => {
    const out = {};
    headersText.split('\n').forEach((line) => {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const k = line.slice(0, idx).trim();
        const v = line.slice(idx + 1).trim();
        if (k) out[k] = v;
      }
    });
    return out;
  }, [headersText]);

  const hasBody = ['POST', 'PUT', 'PATCH'].includes(method);

  const runLocalDryRun = () => {
    let parsedUrl = null;
    try {
      parsedUrl = new URL(url);
    } catch {
      setDryRun({ ok: false, error: 'Invalid URL format. Include https:// or http://' });
      return;
    }
    let bodyValid = true;
    let parsedBody = null;
    if (hasBody && bodyText.trim()) {
      try {
        parsedBody = JSON.parse(bodyText);
      } catch {
        bodyValid = false;
      }
    }
    const payloadBytes = new TextEncoder().encode(hasBody ? bodyText : '').length;
    setDryRun({
      ok: true,
      protocol: parsedUrl.protocol.replace(':', '').toUpperCase(),
      host: parsedUrl.host,
      path: parsedUrl.pathname + parsedUrl.search,
      queryCount: Array.from(parsedUrl.searchParams.keys()).length,
      headerCount: Object.keys(parsedHeaders).length,
      bodyValid,
      payloadBytes,
      mockResponse: JSON.stringify(
        {
          status: 200,
          mode: 'in-memory-dry-run',
          echo: { method, endpoint: parsedUrl.pathname, headers: Object.keys(parsedHeaders), body: parsedBody },
        },
        null,
        2
      ),
    });
  };

  const hdrFlags = Object.entries(parsedHeaders).map(([k, v]) => `-H "${k}: ${v}"`).join(' ');
  const snippet =
    snippetTab === 'curl'
      ? `curl -X ${method} "${url}"${hdrFlags ? ` ${hdrFlags}` : ''}${hasBody ? ` -d '${bodyText.replace(/\n/g, ' ')}'` : ''}`
      : snippetTab === 'fetch'
        ? `const res = await fetch("${url}", {\n  method: "${method}",\n  headers: ${JSON.stringify(parsedHeaders, null, 2)}${hasBody ? `,\n  body: JSON.stringify(${bodyText})` : ''}\n});\nconst data = await res.json();`
        : snippetTab === 'axios'
          ? `const { data } = await axios({\n  method: "${method.toLowerCase()}",\n  url: "${url}",\n  headers: ${JSON.stringify(parsedHeaders)}${hasBody ? `,\n  data: ${bodyText}` : ''}\n});`
          : snippetTab === 'python'
            ? `import requests\nres = requests.request(\n  "${method}",\n  "${url}",\n  headers=${JSON.stringify(parsedHeaders)}${hasBody ? `,\n  json=${bodyText}` : ''}\n)\nprint(res.json())`
            : `http ${method} "${url}" ${Object.entries(parsedHeaders).map(([k, v]) => `"${k}:${v}"`).join(' ')}`;

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <select className="jk-select" style={{ width: 110 }} value={method} onChange={(e) => setMethod(e.target.value)}>
          {['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
        </select>
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="jk-btn-primary" onClick={runLocalDryRun}><Play size={14} /> Validate &amp; Dry-Run</button>
      </div>
      <div className={hasBody ? 'jk-split-2' : ''}>
        <div>
          <label className="jk-mini-label">Headers (Key: Value per line)</label>
          <textarea className="jk-textarea jk-mono" rows={3} value={headersText} onChange={(e) => setHeadersText(e.target.value)} />
        </div>
        {hasBody && (
          <div>
            <label className="jk-mini-label">Request Body (JSON)</label>
            <textarea className="jk-textarea jk-mono" rows={3} value={bodyText} onChange={(e) => setBodyText(e.target.value)} />
          </div>
        )}
      </div>
      <div className="jk-row-actions">
        {['curl', 'fetch', 'axios', 'python', 'httpie'].map((s) => (
          <button key={s} className={`jk-chip-btn ${snippetTab === s ? 'is-active' : ''}`} onClick={() => setSnippetTab(s)}>{s}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => copyText(snippet)}><Copy size={14} /> Copy Snippet</button>
      </div>
      <pre className="jk-ascii-box">{snippet}</pre>
      {dryRun && !dryRun.ok && <div className="jk-alert-error">{dryRun.error}</div>}
      {dryRun?.ok && (
        <>
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Protocol / Host</span><strong>{dryRun.protocol} · {dryRun.host}</strong></div>
            <div className="jk-kv-card"><span>Headers / Query</span><strong>{dryRun.headerCount} hdr · {dryRun.queryCount} params</strong></div>
            <div className="jk-kv-card"><span>Body Validation</span><strong>{hasBody ? (dryRun.bodyValid ? `Valid JSON (${dryRun.payloadBytes} B)` : 'Non-JSON / Raw') : 'None'}</strong></div>
          </div>
          <pre className="jk-ascii-box">{dryRun.mockResponse}</pre>
        </>
      )}
    </div>
  );
}

// ─── 13. Code to Image ────────────────────────────────────────────────────────
export function DevCodeImgTool() {
  const [code, setCode] = useState('const greet = (name) => {\n  return `Hello, ${name}!`;\n};\n\nconsole.log(greet("CutOutAI"));');
  const [cardTheme, setCardTheme] = useState('dark');
  const [pad, setPad] = useState(44);
  const canvasRef = useRef(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    const lines = code.split('\n');
    const winW = 680;
    const winH = Math.max(180, lines.length * 24 + 80);
    c.width = winW + pad * 2;
    c.height = winH + pad * 2;

    const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
    if (cardTheme === 'nord') { grad.addColorStop(0, '#3b4252'); grad.addColorStop(1, '#5e81ac'); }
    else if (cardTheme === 'light') { grad.addColorStop(0, '#f6dc84'); grad.addColorStop(1, '#aee3c6'); }
    else { grad.addColorStop(0, '#3554f5'); grad.addColorStop(1, '#12804a'); }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.beginPath();
    ctx.roundRect(pad, pad, winW, winH, 14);
    ctx.fillStyle = cardTheme === 'light' ? '#fdfcf9' : cardTheme === 'nord' ? '#2e3440' : '#161513';
    ctx.fill();

    ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((col, i) => {
      ctx.beginPath();
      ctx.arc(pad + 22 + i * 18, pad + 22, 6, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
    });

    ctx.font = '15px monospace';
    ctx.fillStyle = cardTheme === 'light' ? '#2a2723' : '#e6e2da';
    lines.forEach((l, i) => ctx.fillText(l.slice(0, 72), pad + 24, pad + 64 + i * 24));
  }, [code, cardTheme, pad]);

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box"><canvas ref={canvasRef} className="jk-canvas-preview" /></div>
      <div className="jk-controls-col">
        <div className="jk-seg-row">
          {['dark', 'nord', 'light'].map((tName) => (
            <button key={tName} className={cardTheme === tName ? 'is-active' : ''} onClick={() => setCardTheme(tName)}>{tName}</button>
          ))}
        </div>
        <div className="jk-control-group"><label>Padding: {pad}px</label><input type="range" min={16} max={88} value={pad} onChange={(e) => setPad(Number(e.target.value))} /></div>
        <textarea className="jk-textarea jk-mono" rows={10} value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'code-snippet.png'), 'image/png')}>
          <Download size={15} /> Export PNG
        </button>
      </div>
    </div>
  );
}
