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

// ─── 2. Diff Checker ──────────────────────────────────────────────────────────
export function DevDiffTool() {
  const [a, setA] = useState('const port = 3000;\nconst env = "dev";\nconsole.log(port);');
  const [b, setB] = useState('const port = 8080;\nconst env = "production";\nconsole.log(port);');

  const lines = useMemo(() => {
    const la = a.split('\n');
    const lb = b.split('\n');
    const max = Math.max(la.length, lb.length);
    const out = [];
    for (let i = 0; i < max; i++) {
      if (la[i] === lb[i]) out.push({ type: 'same', text: la[i] ?? '' });
      else {
        if (la[i] !== undefined) out.push({ type: 'del', text: la[i] });
        if (lb[i] !== undefined) out.push({ type: 'add', text: lb[i] });
      }
    }
    return out;
  }, [a, b]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={8} value={a} onChange={(e) => setA(e.target.value)} />
        <textarea className="jk-textarea jk-mono" rows={8} value={b} onChange={(e) => setB(e.target.value)} />
      </div>
      <div className="jk-diff-box">
        {lines.map((l, i) => (
          <div key={i} className={`jk-diff-line is-${l.type}`}>
            <span>{l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' '}</span>
            <code>{l.text}</code>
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

export function DevIdsTool() {
  const [count, setCount] = useState(5);
  const [type, setType] = useState('uuid4');
  const [ids, setIds] = useState(() => generateIdsList('uuid4', 5));

  const generate = (nextType = type, nextCount = count) => {
    setIds(generateIdsList(nextType, nextCount));
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['uuid4', 'nanoid', 'hex'].map((t) => (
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

// ─── 9. Cron Expression Helper ────────────────────────────────────────────────
export function DevCronTool() {
  const [expr, setExpr] = useState('*/15 * * * *');
  const parts = expr.trim().split(/\s+/);
  const labels = ['Minute (0-59)', 'Hour (0-23)', 'Day of Month (1-31)', 'Month (1-12)', 'Day of Week (0-6)'];

  return (
    <div className="jk-panel-stack">
      <input className="jk-input jk-mono" value={expr} onChange={(e) => setExpr(e.target.value)} />
      <div className="jk-chip-grid">
        {[
          ['Every 5 min', '*/5 * * * *'],
          ['Hourly', '0 * * * *'],
          ['Daily 9 AM', '0 9 * * *'],
          ['Weekdays 9 AM', '0 9 * * 1-5'],
          ['Monthly 1st', '0 0 1 * *'],
        ].map(([name, val]) => (
          <button key={name} className="jk-chip-btn" onClick={() => setExpr(val)}>{name}</button>
        ))}
      </div>
      <div className="jk-kv-grid">
        {labels.map((l, i) => (
          <div key={l} className="jk-kv-card"><span>{l}</span><strong>{parts[i] || '—'}</strong></div>
        ))}
      </div>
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

export function DevSysTool({ preset }) {
  const [tab, setTab] = useState(['cidr', 'chmod', 'semver', 'http', 'mime', 'ascii', 'browser'].includes(preset) ? preset : 'cidr');
  const [cidr, setCidr] = useState('192.168.1.0/24');
  const [chmod, setChmod] = useState(0o755);
  const [semver, setSemver] = useState('2.4.1-beta.1');
  const [lastKey, setLastKey] = useState('Press any key...');

  const cidrInfo = useMemo(() => {
    const [ip, maskStr] = cidr.split('/');
    const mask = Number(maskStr);
    if (!ip || Number.isNaN(mask) || mask < 0 || mask > 32) return null;
    const total = 2 ** (32 - mask);
    return { ip, mask: `/${mask}`, hosts: Math.max(0, total - 2), totalAddresses: total };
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

  return (
    <div className="jk-panel-stack" tabIndex={0} onKeyDown={(e) => setLastKey(`${e.key} (code: ${e.code}, keyCode: ${e.keyCode})`)}>
      <div className="jk-chip-grid">
        {['cidr', 'chmod', 'semver', 'http', 'mime', 'ascii', 'browser'].map((tName) => (
          <button key={tName} className={`jk-chip-btn ${tab === tName ? 'is-active' : ''}`} onClick={() => setTab(tName)}>{tName.toUpperCase()}</button>
        ))}
      </div>

      {tab === 'cidr' && (
        <>
          <input className="jk-input jk-mono" value={cidr} onChange={(e) => setCidr(e.target.value)} />
          {cidrInfo && (
            <div className="jk-kv-grid">
              <div className="jk-kv-card"><span>Network</span><strong>{cidrInfo.ip}</strong></div>
              <div className="jk-kv-card"><span>Prefix</span><strong>{cidrInfo.mask}</strong></div>
              <div className="jk-kv-card"><span>Usable Hosts</span><strong>{cidrInfo.hosts.toLocaleString()}</strong></div>
              <div className="jk-kv-card"><span>Total IPs</span><strong>{cidrInfo.totalAddresses.toLocaleString()}</strong></div>
            </div>
          )}
        </>
      )}

      {tab === 'chmod' && (
        <div className="jk-row-actions">
          {[0o755, 0o644, 0o700, 0o777, 0o600].map((m) => (
            <button key={m} className={`jk-chip-btn ${chmod === m ? 'is-active' : ''}`} onClick={() => setChmod(m)}>{m.toString(8)}</button>
          ))}
          <strong>chmod {chmod.toString(8)}</strong>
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
  const [html, setHtml] = useState('<div class="card">\n  <h2>Hello CutOutAI</h2>\n  <button id="btn">Click me</button>\n</div>');
  const [css, setCss] = useState('body { font-family: sans-serif; background: #161513; color: #e6e2da; padding: 24px; }\n.card { padding: 20px; border: 1px solid #8ea2ff; border-radius: 12px; }\nbutton { background: #f6dc84; color: #111; border: 0; padding: 8px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; }');
  const [js, setJs] = useState('document.getElementById("btn").onclick = () => alert("Works locally!");');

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

// ─── 12. HTTP Client & cURL / fetch() / Axios / HTTPie Generator ─────────────
export function DevHttpTool({ initialText }) {
  const [url, setUrl] = useState(initialText || 'https://httpbin.org/get');
  const [method, setMethod] = useState('GET');
  const [snippetTab, setSnippetTab] = useState('curl');
  const [resp, setResp] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async () => {
    setLoading(true);
    try {
      const r = await fetch(url, { method });
      const text = await r.text();
      setResp(`HTTP ${r.status} ${r.statusText}\n\n${text.slice(0, 5000)}`);
    } catch (e) {
      setResp(`Request error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  const snippet =
    snippetTab === 'curl' ? `curl -X ${method} "${url}"`
    : snippetTab === 'fetch' ? `const res = await fetch("${url}", { method: "${method}" });\nconst data = await res.json();`
    : snippetTab === 'axios' ? `const { data } = await axios({ method: "${method.toLowerCase()}", url: "${url}" });`
    : `http ${method} "${url}"`;

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <select className="jk-select" style={{ width: 110 }} value={method} onChange={(e) => setMethod(e.target.value)}>
          {['GET', 'POST', 'PUT', 'DELETE'].map((m) => <option key={m}>{m}</option>)}
        </select>
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={url} onChange={(e) => setUrl(e.target.value)} />
        <button className="jk-btn-primary" onClick={send} disabled={loading}><Play size={14} /> {loading ? 'Sending...' : 'Send'}</button>
      </div>
      <div className="jk-row-actions">
        {['curl', 'fetch', 'axios', 'httpie'].map((s) => (
          <button key={s} className={`jk-chip-btn ${snippetTab === s ? 'is-active' : ''}`} onClick={() => setSnippetTab(s)}>{s}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => copyText(snippet)}><Copy size={14} /> Copy Snippet</button>
      </div>
      <pre className="jk-ascii-box">{snippet}</pre>
      {resp && <pre className="jk-ascii-box">{resp}</pre>}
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
