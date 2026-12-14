import React, { useState, useEffect, useRef, useMemo } from 'react';
import QRCode from 'qrcode';
import { Copy, RefreshCw, Lock, Unlock, Download, Upload } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

// ─── 1. Password & Passphrase Generator ───────────────────────────────────────
const WORDS = ['amber', 'brave', 'cedar', 'delta', 'ember', 'frost', 'glide', 'haven', 'ivory', 'jade', 'krypton', 'lunar', 'maple', 'nova', 'orbit', 'prism', 'quartz', 'river', 'solar', 'tiger', 'umbra', 'velvet', 'willow', 'zenith'];

function buildPasswords({ mode, length, upper, digits, symbols, noAmbiguous, count }) {
  const out = [];
  for (let n = 0; n < Math.min(25, Math.max(1, count)); n++) {
    if (mode === 'passphrase') {
      const arr = crypto.getRandomValues(new Uint32Array(Math.min(10, Math.max(3, Math.round(length / 4)))));
      out.push([...arr].map((v) => WORDS[v % WORDS.length]).join('-'));
    } else if (mode === 'pin') {
      const arr = crypto.getRandomValues(new Uint32Array(Math.min(12, Math.max(4, length))));
      out.push([...arr].map((v) => v % 10).join(''));
    } else {
      let pool = 'abcdefghijklmnopqrstuvwxyz';
      if (upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      if (digits) pool += '0123456789';
      if (symbols) pool += '!@#$%^&*()-_=+[]{}';
      if (noAmbiguous) pool = pool.replace(/[Il1O0]/g, '');
      const arr = crypto.getRandomValues(new Uint32Array(length));
      out.push([...arr].map((v) => pool[v % pool.length]).join(''));
    }
  }
  return out;
}

export function SecPasswordTool({ preset }) {
  const initialMode = ['password', 'passphrase', 'pin'].includes(preset) ? preset : 'password';
  const [opts, setOpts] = useState({
    mode: initialMode,
    length: 20,
    upper: true,
    digits: true,
    symbols: true,
    noAmbiguous: false,
    count: 5,
  });
  const [list, setList] = useState(() => buildPasswords({ mode: initialMode, length: 20, upper: true, digits: true, symbols: true, noAmbiguous: false, count: 5 }));

  const updateOpts = (patch) => {
    const next = { ...opts, ...patch };
    setOpts(next);
    setList(buildPasswords(next));
  };

  const { mode, length, upper, digits, symbols, noAmbiguous, count } = opts;
  const bits = mode === 'passphrase' ? Math.round((length / 4) * Math.log2(WORDS.length)) : Math.round(length * Math.log2(mode === 'pin' ? 10 : 26 + (upper ? 26 : 0) + (digits ? 10 : 0) + (symbols ? 18 : 0)));
  const crackTime = bits >= 100 ? 'Centuries+' : bits >= 75 ? 'Millennia (10¹⁰ guesses/s)' : bits >= 55 ? 'Years' : bits >= 38 ? 'Days' : 'Minutes';

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['password', 'passphrase', 'pin'].map((m) => (
          <button key={m} className={`jk-chip-btn ${mode === m ? 'is-active' : ''}`} onClick={() => updateOpts({ mode: m })}>{m.toUpperCase()}</button>
        ))}
        <span className="jk-status-pill is-local">~{bits} bits · {crackTime}</span>
      </div>
      <div className="jk-row-actions">
        <label className="jk-inline-label">Length: {length} <input type="range" min={6} max={64} value={length} onChange={(e) => updateOpts({ length: Number(e.target.value) })} /></label>
        <label className="jk-inline-label">Count: <input type="number" className="jk-input" style={{ width: 70 }} value={count} onChange={(e) => updateOpts({ count: Number(e.target.value) })} /></label>
        {mode === 'password' && (
          <>
            <label className="jk-inline-label"><input type="checkbox" checked={upper} onChange={(e) => updateOpts({ upper: e.target.checked })} /> A-Z</label>
            <label className="jk-inline-label"><input type="checkbox" checked={digits} onChange={(e) => updateOpts({ digits: e.target.checked })} /> 0-9</label>
            <label className="jk-inline-label"><input type="checkbox" checked={symbols} onChange={(e) => updateOpts({ symbols: e.target.checked })} /> !@#</label>
            <label className="jk-inline-label"><input type="checkbox" checked={noAmbiguous} onChange={(e) => updateOpts({ noAmbiguous: e.target.checked })} /> Avoid Il1O0</label>
          </>
        )}
        <button className="jk-btn-primary" onClick={() => setList(buildPasswords(opts))}><RefreshCw size={14} /> New</button>
        <button className="jk-btn-secondary" onClick={() => copyText(list.join('\n'))}><Copy size={14} /> Copy All</button>
      </div>
      <div className="jk-result-list">
        {list.map((p, i) => (
          <div key={i} className="jk-result-row">
            <code className="jk-wrap-code">{p}</code>
            <button className="jk-icon-btn" onClick={() => copyText(p)}><Copy size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 2. AES-256-GCM File & Text Encryptor / Decryptor ─────────────────────────
export function SecEncryptTool() {
  const [text, setText] = useState('Top secret local message');
  const [password, setPassword] = useState('strong-passphrase');
  const [output, setOutput] = useState('');
  const [err, setErr] = useState('');
  const encFileRef = useRef(null);
  const decFileRef = useRef(null);

  const deriveKey = async (pw, salt) => {
    const keyMat = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMat, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  };

  const encrypt = async () => {
    setErr('');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text));
    const combined = new Uint8Array(salt.length + iv.length + cipher.byteLength);
    combined.set(salt, 0);
    combined.set(iv, 16);
    combined.set(new Uint8Array(cipher), 28);
    setOutput(btoa(String.fromCharCode(...combined)));
  };

  const decrypt = async () => {
    setErr('');
    try {
      const raw = Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
      const salt = raw.slice(0, 16);
      const iv = raw.slice(16, 28);
      const data = raw.slice(28);
      const key = await deriveKey(password, salt);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
      setOutput(new TextDecoder().decode(plain));
    } catch {
      setErr('Decryption failed: wrong password or corrupted payload.');
    }
  };

  const encryptFile = async (file) => {
    if (!file) return;
    setErr('');
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await file.arrayBuffer());
    const combined = new Uint8Array(salt.length + iv.length + cipher.byteLength);
    combined.set(salt, 0);
    combined.set(iv, 16);
    combined.set(new Uint8Array(cipher), 28);
    downloadBlob(new Blob([combined], { type: 'application/octet-stream' }), `${file.name}.enc`);
  };

  const decryptFile = async (file) => {
    if (!file) return;
    setErr('');
    try {
      const raw = new Uint8Array(await file.arrayBuffer());
      const key = await deriveKey(password, raw.slice(0, 16));
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(16, 28) }, key, raw.slice(28));
      downloadBlob(new Blob([plain]), file.name.replace(/\.enc$/i, '') || 'decrypted-file');
    } catch {
      setErr('File decryption failed: wrong password or invalid .enc file.');
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input type="password" className="jk-input" style={{ maxWidth: 260 }} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Encryption password" />
        <button className="jk-btn-primary" onClick={encrypt}><Lock size={14} /> Encrypt Text</button>
        <button className="jk-btn-secondary" onClick={decrypt}><Unlock size={14} /> Decrypt Text</button>
        <input ref={encFileRef} type="file" hidden onChange={(e) => encryptFile(e.target.files[0])} />
        <input ref={decFileRef} type="file" accept=".enc" hidden onChange={(e) => decryptFile(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => encFileRef.current?.click()}><Upload size={14} /> Encrypt File (.enc)</button>
        <button className="jk-btn-secondary" onClick={() => decFileRef.current?.click()}><Download size={14} /> Decrypt .enc</button>
      </div>
      {err && <div className="jk-alert-error">{err}</div>}
      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Input plaintext or base64 ciphertext" />
        <textarea className="jk-textarea jk-mono" rows={8} readOnly value={output} placeholder="Result..." />
      </div>
    </div>
  );
}

// ─── 3. 2FA TOTP & Key Pair Generator ─────────────────────────────────────────
function base32ToBytes(str) {
  const alpha = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = '';
  for (const ch of clean) bits += alpha.indexOf(ch).toString(2).padStart(5, '0');
  const out = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return new Uint8Array(out);
}

export function SecKeysTool({ onStatus }) {
  const [secret, setSecret] = useState('JBSWY3DPEHPK3PXP');
  const [account, setAccount] = useState('user@cutoutai.app');
  const [totp, setTotp] = useState('------');
  const [rem, setRem] = useState(30);
  const [totpQr, setTotpQr] = useState('');
  const [algo, setAlgo] = useState('rsa');
  const [pubPem, setPubPem] = useState('');
  const [privPem, setPrivPem] = useState('');

  useEffect(() => {
    const update = async () => {
      const sec = Math.floor(Date.now() / 1000);
      setRem(30 - (sec % 30));
      const counter = Math.floor(sec / 30);
      const buf = new ArrayBuffer(8);
      new DataView(buf).setUint32(4, counter);
      try {
        const keyBytes = base32ToBytes(secret);
        const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
        const hmac = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
        const off = hmac[hmac.length - 1] & 0xf;
        const code = ((hmac[off] & 0x7f) << 24) | (hmac[off + 1] << 16) | (hmac[off + 2] << 8) | hmac[off + 3];
        setTotp(String(code % 1000000).padStart(6, '0'));
      } catch {
        setTotp('INVALID');
      }
    };
    update();
    const iv = setInterval(update, 1000);
    return () => clearInterval(iv);
  }, [secret]);

  useEffect(() => {
    const uri = `otpauth://totp/CutOutAI:${encodeURIComponent(account)}?secret=${encodeURIComponent(secret.replace(/\s+/g, ''))}&issuer=CutOutAI`;
    QRCode.toDataURL(uri, { width: 150, margin: 1 }).then(setTotpQr).catch(() => setTotpQr(''));
  }, [secret, account]);

  const toPem = (buf, label) => {
    const b64 = btoa(String.fromCharCode(...new Uint8Array(buf))).match(/.{1,64}/g).join('\n');
    return `-----BEGIN ${label}-----\n${b64}\n-----END ${label}-----`;
  };

  const genKeys = async () => {
    const params = algo === 'ecdsa'
      ? { name: 'ECDSA', namedCurve: 'P-256' }
      : { name: 'RSA-OAEP', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
    const usages = algo === 'ecdsa' ? ['sign', 'verify'] : ['encrypt', 'decrypt'];
    const kp = await crypto.subtle.generateKey(params, true, usages);
    const pub = await crypto.subtle.exportKey('spki', kp.publicKey);
    const priv = await crypto.subtle.exportKey('pkcs8', kp.privateKey);
    setPubPem(toPem(pub, 'PUBLIC KEY'));
    setPrivPem(toPem(priv, 'PRIVATE KEY'));
    onStatus?.(`Generated ${algo === 'ecdsa' ? 'ECDSA P-256' : 'RSA-2048'} key pair locally`);
  };

  return (
    <div className="jk-panel-stack">
      <h3>2FA TOTP Authenticator &amp; QR Setup</h3>
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ maxWidth: 240 }} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Base32 Secret" />
        <input className="jk-input" style={{ maxWidth: 220 }} value={account} onChange={(e) => setAccount(e.target.value)} placeholder="Account label" />
        <div className="jk-tabular" style={{ fontSize: 28, fontWeight: 700, fontFamily: 'var(--font-mono)', letterSpacing: 4 }}>{totp}</div>
        <span className="jk-muted jk-tabular">{rem}s</span>
        <button className="jk-btn-secondary" onClick={() => copyText(totp)}><Copy size={14} /></button>
      </div>
      {totpQr && (
        <div className="jk-row-actions">
          <img src={totpQr} alt="TOTP QR" style={{ width: 120, height: 120, borderRadius: 8, border: '1px solid var(--edge)' }} />
          <span className="jk-muted">Scan with Google Authenticator, 1Password, or Authy to test this secret.</span>
        </div>
      )}
      <hr className="jk-divider" />
      <h3>Asymmetric Key Pair Generator (PEM)</h3>
      <div className="jk-row-actions">
        <button className={`jk-chip-btn ${algo === 'rsa' ? 'is-active' : ''}`} onClick={() => setAlgo('rsa')}>RSA-2048</button>
        <button className={`jk-chip-btn ${algo === 'ecdsa' ? 'is-active' : ''}`} onClick={() => setAlgo('ecdsa')}>ECDSA P-256</button>
        <button className="jk-btn-primary" onClick={genKeys}>Generate Key Pair</button>
      </div>
      {(pubPem || privPem) && (
        <div className="jk-split-2">
          <div className="jk-panel-stack">
            <div className="jk-section-head">
              <label className="jk-mini-label">Public Key (SPKI PEM)</label>
              <button className="jk-btn-secondary" onClick={() => copyText(pubPem)}><Copy size={13} /> Copy</button>
            </div>
            <textarea className="jk-textarea jk-mono" rows={8} readOnly value={pubPem} />
          </div>
          <div className="jk-panel-stack">
            <div className="jk-section-head">
              <label className="jk-mini-label">Private Key (PKCS#8 PEM)</label>
              <button className="jk-btn-secondary" onClick={() => copyText(privPem)}><Copy size={13} /> Copy</button>
            </div>
            <textarea className="jk-textarea jk-mono" rows={8} readOnly value={privPem} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 4. Text Redactor & EXIF Stripper ─────────────────────────────────────────
const PII_RULES = [
  { id: 'email', label: 'Emails', tag: '[EMAIL]', re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g },
  { id: 'ip', label: 'IPv4', tag: '[IP]', re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  { id: 'ssn', label: 'SSN', tag: '[SSN]', re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { id: 'card', label: 'Credit Cards', tag: '[CARD]', re: /\b(?:\d[ -]*?){13,16}\b/g },
  { id: 'phone', label: 'Phones', tag: '[PHONE]', re: /\+?\d[\d\s()-]{6,}\d/g },
  { id: 'secret', label: 'API Keys / JWT', tag: '[SECRET]', re: /\b(?:sk-[a-zA-Z0-9]{16,}|eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,})\b/g },
];

export function SecRedactTool({ initialText, onStatus }) {
  const [text, setText] = useState(
    initialText || 'User john@example.com called +1-555-019-2834 from 192.168.1.42 with SSN 123-45-6789 and key sk-live9876543210abcdef.'
  );
  const [enabled, setEnabled] = useState({ email: true, ip: true, ssn: true, card: true, phone: true, secret: true });
  const [uniformMask, setUniformMask] = useState(false);
  const inputRef = useRef(null);

  const { redacted, counts, totalRedacted } = useMemo(() => {
    let out = text;
    const c = {};
    let total = 0;
    for (const rule of PII_RULES) {
      if (!enabled[rule.id]) { c[rule.id] = 0; continue; }
      const matches = out.match(rule.re) || [];
      c[rule.id] = matches.length;
      total += matches.length;
      out = out.replace(rule.re, uniformMask ? '[REDACTED]' : rule.tag);
    }
    return { redacted: out, counts: c, totalRedacted: total };
  }, [text, enabled, uniformMask]);

  const stripExif = (file) => {
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      c.getContext('2d').drawImage(img, 0, 0);
      c.toBlob((b) => {
        if (b) {
          downloadBlob(b, `clean-${file.name}`);
          onStatus?.(`Stripped EXIF/GPS metadata from ${file.name}`);
        }
      }, 'image/jpeg', 0.94);
    };
    img.src = URL.createObjectURL(file);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-section-head">
        <h3>PII Text Redactor</h3>
        <span className="jk-meta-tag">{totalRedacted} items redacted</span>
      </div>
      <div className="jk-chip-grid">
        {PII_RULES.map((r) => (
          <button
            key={r.id}
            className={`jk-chip-btn ${enabled[r.id] ? 'is-active' : ''}`}
            onClick={() => setEnabled((prev) => ({ ...prev, [r.id]: !prev[r.id] }))}
          >
            {r.label} ({counts[r.id] || 0})
          </button>
        ))}
        <label className="jk-inline-label">
          <input type="checkbox" checked={uniformMask} onChange={(e) => setUniformMask(e.target.checked)} /> Uniform [REDACTED]
        </label>
        <button className="jk-btn-secondary" onClick={() => { copyText(redacted); onStatus?.('Copied redacted text'); }}>
          <Copy size={14} /> Copy Clean Text
        </button>
      </div>
      <div className="jk-split-2">
        <textarea className="jk-textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
        <textarea className="jk-textarea" rows={6} readOnly value={redacted} />
      </div>
      <hr className="jk-divider" />
      <h3>Image EXIF / GPS Metadata Stripper</h3>
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => stripExif(e.target.files[0])} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Upload Image &amp; Download Clean Copy</button>
    </div>
  );
}
