import React, { useState, useMemo, useRef, useEffect } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  Copy,
  Download,
  Plus,
  Trash2,
  Play,
  Square,
  Upload,
  CheckCircle2,
  AlertTriangle,
  Video,
} from 'lucide-react';
import { copyText, downloadBlob, downloadText, emitToast } from '../utils/storage';

// ─── 1. OpenAPI / Swagger Previewer ───────────────────────────────────────────
const SAMPLE_OPENAPI = JSON.stringify(
  {
    openapi: '3.0.3',
    info: { title: 'Studio Commerce API', version: '1.4.0', description: 'Orders, products, and webhooks.' },
    servers: [{ url: 'https://api.example.com/v1' }],
    paths: {
      '/products': {
        get: {
          tags: ['Products'],
          summary: 'List all catalog products',
          parameters: [{ name: 'limit', in: 'query', required: false, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Paginated list of products' } },
        },
        post: {
          tags: ['Products'],
          summary: 'Create a new product',
          responses: { '201': { description: 'Product created' }, '400': { description: 'Validation error' } },
        },
      },
      '/products/{id}': {
        get: {
          tags: ['Products'],
          summary: 'Get product by ID',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '200': { description: 'Product details' }, '404': { description: 'Not found' } },
        },
        delete: {
          tags: ['Products'],
          summary: 'Archive a product',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
          responses: { '204': { description: 'Deleted' } },
        },
      },
      '/orders': {
        post: {
          tags: ['Orders'],
          summary: 'Create checkout order',
          responses: { '201': { description: 'Order created' } },
        },
      },
    },
  },
  null,
  2
);

export function OpenApiViewerTool({ initialText, onStatus }) {
  const [raw, setRaw] = useState(initialText || SAMPLE_OPENAPI);
  const [search, setSearch] = useState('');

  const parsed = useMemo(() => {
    try {
      const doc = JSON.parse(raw);
      const baseUrl = doc.servers?.[0]?.url || 'https://api.example.com';
      const endpoints = [];
      Object.entries(doc.paths || {}).forEach(([path, methods]) => {
        Object.entries(methods || {}).forEach(([method, def]) => {
          if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(method.toLowerCase())) return;
          endpoints.push({
            id: `${method}-${path}`,
            method: method.toUpperCase(),
            path,
            tag: def.tags?.[0] || 'Default',
            summary: def.summary || def.operationId || path,
            parameters: def.parameters || [],
            responses: Object.entries(def.responses || {}),
            curl: `curl -X ${method.toUpperCase()} "${baseUrl}${path}" -H "Accept: application/json"`,
          });
        });
      });
      return { ok: true, info: doc.info || {}, baseUrl, endpoints };
    } catch (e) {
      return { ok: false, error: e.message, endpoints: [] };
    }
  }, [raw]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return parsed.endpoints;
    return parsed.endpoints.filter(
      (ep) =>
        ep.path.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.method.toLowerCase().includes(q) ||
        ep.tag.toLowerCase().includes(q)
    );
  }, [parsed.endpoints, search]);

  return (
    <div className="jk-split-2">
      <div className="jk-panel-stack">
        <label className="jk-mini-label">OpenAPI 3.x JSON Specification</label>
        <textarea className="jk-textarea jk-mono" rows={18} value={raw} onChange={(e) => setRaw(e.target.value)} />
      </div>

      <div className="jk-panel-stack">
        {!parsed.ok ? (
          <div className="jk-alert-error">Invalid OpenAPI JSON: {parsed.error}</div>
        ) : (
          <>
            <div className="jk-card-box">
              <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
                <div>
                  <strong>{parsed.info.title || 'Untitled API'}</strong>{' '}
                  <span className="jk-mono jk-muted">v{parsed.info.version || '1.0.0'}</span>
                </div>
                <span className="jk-mono jk-muted">{filtered.length} endpoints</span>
              </div>
              <p className="jk-muted" style={{ marginTop: 4 }}>{parsed.baseUrl}</p>
            </div>

            <input
              className="jk-input"
              placeholder="Filter endpoints by path, method, or tag..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            <div className="jk-result-list">
              {filtered.map((ep) => (
                <div key={ep.id} className="jk-card-box jk-panel-stack" style={{ gap: 8 }}>
                  <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
                    <div className="jk-row-actions">
                      <span className="jk-meta-tag jk-mono">{ep.method}</span>
                      <strong className="jk-mono">{ep.path}</strong>
                    </div>
                    <button
                      className="jk-btn-secondary"
                      onClick={() => {
                        copyText(ep.curl);
                        onStatus?.(`Copied cURL for ${ep.method} ${ep.path}`);
                      }}
                    >
                      <Copy size={13} /> cURL
                    </button>
                  </div>
                  <p className="jk-muted">{ep.summary} · {ep.tag}</p>
                  {ep.parameters.length > 0 && (
                    <div className="jk-muted jk-mono" style={{ fontSize: 11.5 }}>
                      Params: {ep.parameters.map((p) => `${p.name} (${p.in}${p.required ? '*' : ''})`).join(', ')}
                    </div>
                  )}
                  <div className="jk-row-actions">
                    {ep.responses.map(([code, res]) => (
                      <span key={code} className="jk-meta-tag jk-mono">{code}: {res.description || 'OK'}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ─── 2. GraphQL Formatter & Schema Viewer ─────────────────────────────────────
const SAMPLE_GQL = `type Product { id: ID! name: String! price: Float! inStock: Boolean! }
type Query { products(limit: Int = 20): [Product!]! product(id: ID!): Product }
query GetCatalog($limit: Int) { products(limit: $limit) { id name price inStock } }`;

function formatGraphQl(source) {
  const clean = source.replace(/\s+/g, ' ').replace(/\s*([{}():,])\s*/g, '$1 ').replace(/\s+/g, ' ').trim();
  let indent = 0;
  let out = '';
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '{') {
      out = out.trimEnd() + ' {\n';
      indent++;
      out += '  '.repeat(indent);
    } else if (ch === '}') {
      indent = Math.max(0, indent - 1);
      out = out.trimEnd() + '\n' + '  '.repeat(indent) + '}\n' + '  '.repeat(indent);
    } else {
      out += ch;
    }
  }
  return out
    .split('\n')
    .map((l) => l.replace(/\s+$/g, ''))
    .filter((l, idx, arr) => l || (idx > 0 && arr[idx - 1]))
    .join('\n')
    .trim();
}

export function GraphQlFormatterTool({ initialText, onStatus }) {
  const [src, setSrc] = useState(initialText || SAMPLE_GQL);
  const [mode, setMode] = useState('pretty');

  const formatted = useMemo(() => {
    if (mode === 'minify') {
      return src.replace(/#[^\n]*/g, '').replace(/\s+/g, ' ').replace(/\s*([{}():,])\s*/g, '$1').trim();
    }
    return formatGraphQl(src);
  }, [src, mode]);

  const symbols = useMemo(() => {
    const found = [];
    const re = /\b(type|input|enum|interface|union|query|mutation|subscription|fragment)\s+([A-Za-z_][A-Za-z0-9_]*)/g;
    let m;
    while ((m = re.exec(src))) found.push({ kind: m[1], name: m[2] });
    return found;
  }, [src]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <div className="jk-seg-row">
          <button className={mode === 'pretty' ? 'is-active' : ''} onClick={() => setMode('pretty')}>Pretty Print</button>
          <button className={mode === 'minify' ? 'is-active' : ''} onClick={() => setMode('minify')}>Minify</button>
        </div>
        <button className="jk-btn-primary" onClick={() => { copyText(formatted); onStatus?.('Copied formatted GraphQL'); }}>
          <Copy size={14} /> Copy Output
        </button>
        <button className="jk-btn-secondary" onClick={() => downloadText(formatted, 'schema.graphql')}>
          <Download size={14} /> Download .graphql
        </button>
      </div>

      {symbols.length > 0 && (
        <div className="jk-row-actions">
          {symbols.map((s, i) => (
            <span key={`${s.kind}-${s.name}-${i}`} className="jk-meta-tag jk-mono">{s.kind} {s.name}</span>
          ))}
        </div>
      )}

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Input GraphQL Query or Schema</label>
          <textarea className="jk-textarea jk-mono" rows={14} value={src} onChange={(e) => setSrc(e.target.value)} />
        </div>
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Formatted Output</label>
          <pre className="jk-code-out jk-mono" style={{ minHeight: 300 }}>{formatted}</pre>
        </div>
      </div>
    </div>
  );
}

// ─── 3. .env Diff & Validator ─────────────────────────────────────────────────
const SAMPLE_ENV_EXAMPLE = `APP_ENV=production
PORT=3000
DATABASE_URL=
JWT_SECRET=
STRIPE_KEY=`;

const SAMPLE_ENV_LOCAL = `APP_ENV=development
PORT=3000
DATABASE_URL=postgres://localhost:5432/app
JWT_SECRET=super_secret_local_key_123
DEBUG_SQL=true
PORT=8080`;

function parseEnv(text) {
  const map = new Map();
  const duplicates = [];
  const empty = [];
  text.split(/\r?\n/).forEach((line, idx) => {
    const clean = line.trim();
    if (!clean || clean.startsWith('#')) return;
    const eq = clean.indexOf('=');
    if (eq === -1) return;
    const key = clean.slice(0, eq).trim();
    const val = clean.slice(eq + 1).trim();
    if (map.has(key)) duplicates.push({ key, line: idx + 1 });
    map.set(key, val);
    if (!val) empty.push(key);
  });
  return { map, duplicates, empty };
}

export function EnvDiffTool({ onStatus }) {
  const [left, setLeft] = useState(SAMPLE_ENV_EXAMPLE);
  const [right, setRight] = useState(SAMPLE_ENV_LOCAL);

  const report = useMemo(() => {
    const a = parseEnv(left);
    const b = parseEnv(right);
    const missing = [...a.map.keys()].filter((k) => !b.map.has(k));
    const extra = [...b.map.keys()].filter((k) => !a.map.has(k));
    const shared = [...a.map.keys()].filter((k) => b.map.has(k));
    const secretPattern = /(sk_live|pk_live|ghp_|AIza|AKIA|secret|password|token)/i;
    const sensitive = [...b.map.entries()].filter(([k, v]) => v && (secretPattern.test(k) || secretPattern.test(v))).map(([k]) => k);
    const maskedTemplate = Array.from(new Set([...a.map.keys(), ...b.map.keys()])).map((k) => `${k}=`).join('\n');
    return { missing, extra, shared, duplicates: b.duplicates, empty: b.empty, sensitive, maskedTemplate };
  }, [left, right]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Missing in Target</span><strong>{report.missing.length}</strong></div>
        <div className="jk-kv-card"><span>Extra Keys</span><strong>{report.extra.length}</strong></div>
        <div className="jk-kv-card"><span>Duplicate Keys</span><strong>{report.duplicates.length}</strong></div>
        <div className="jk-kv-card"><span>Empty Values</span><strong>{report.empty.length}</strong></div>
        <div className="jk-kv-card"><span>Sensitive Keys</span><strong>{report.sensitive.length}</strong></div>
      </div>

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">.env.example (Expected Schema)</label>
          <textarea className="jk-textarea jk-mono" rows={9} value={left} onChange={(e) => setLeft(e.target.value)} />
        </div>
        <div className="jk-panel-stack">
          <label className="jk-mini-label">.env.local (Target Environment)</label>
          <textarea className="jk-textarea jk-mono" rows={9} value={right} onChange={(e) => setRight(e.target.value)} />
        </div>
      </div>

      <div className="jk-card-box jk-panel-stack">
        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <strong>Validation Report</strong>
          <button
            className="jk-btn-primary"
            onClick={() => {
              copyText(report.maskedTemplate);
              onStatus?.('Copied sanitized .env.example template');
            }}
          >
            <Copy size={14} /> Copy Masked .env.example
          </button>
        </div>
        {report.missing.length > 0 && <div className="jk-alert-error">Missing keys: {report.missing.join(', ')}</div>}
        {report.duplicates.length > 0 && <div className="jk-alert-error">Duplicate keys: {report.duplicates.map((d) => `${d.key} (line ${d.line})`).join(', ')}</div>}
        {report.extra.length > 0 && <p className="jk-muted">Extra keys only in target: <code className="jk-mono">{report.extra.join(', ')}</code></p>}
        {report.sensitive.length > 0 && <p className="jk-muted">Sensitive keys detected (do not commit): <code className="jk-mono">{report.sensitive.join(', ')}</code></p>}
        {report.missing.length === 0 && report.duplicates.length === 0 && (
          <p className="jk-muted">All required keys from .env.example are present with zero duplicates.</p>
        )}
      </div>
    </div>
  );
}

// ─── 4. CSS Grid & Flexbox Visual Playground ──────────────────────────────────
export function CssLayoutPlaygroundTool({ onStatus }) {
  const [layout, setLayout] = useState('grid');
  const [cols, setCols] = useState(3);
  const [gap, setGap] = useState(14);
  const [direction, setDirection] = useState('row');
  const [wrap, setWrap] = useState('wrap');
  const [justify, setJustify] = useState('flex-start');
  const [align, setAlign] = useState('stretch');
  const [items, setItems] = useState(6);

  const containerStyle =
    layout === 'grid'
      ? { display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap, alignItems: align }
      : { display: 'flex', flexDirection: direction, flexWrap: wrap, justifyContent: justify, alignItems: align, gap };

  const cssCode =
    layout === 'grid'
      ? `.container {\n  display: grid;\n  grid-template-columns: repeat(${cols}, minmax(0, 1fr));\n  gap: ${gap}px;\n  align-items: ${align};\n}`
      : `.container {\n  display: flex;\n  flex-direction: ${direction};\n  flex-wrap: ${wrap};\n  justify-content: ${justify};\n  align-items: ${align};\n  gap: ${gap}px;\n}`;

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div
          className="jk-card-box"
          style={{ minHeight: 280, ...containerStyle }}
        >
          {Array.from({ length: items }).map((_, i) => (
            <div
              key={i}
              style={{
                minWidth: layout === 'flex' ? 88 : undefined,
                minHeight: 68,
                borderRadius: 10,
                background: 'var(--accent-soft)',
                border: '1px solid var(--accent)',
                display: 'grid',
                placeItems: 'center',
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                color: 'var(--ink)',
              }}
            >
              {String(i + 1).padStart(2, '0')}
            </div>
          ))}
        </div>

        <pre className="jk-code-out jk-mono">{cssCode}</pre>
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Layout Engine</label>
          <div className="jk-seg-row">
            <button className={layout === 'grid' ? 'is-active' : ''} onClick={() => setLayout('grid')}>CSS Grid</button>
            <button className={layout === 'flex' ? 'is-active' : ''} onClick={() => setLayout('flex')}>Flexbox</button>
          </div>
        </div>

        {layout === 'grid' ? (
          <div className="jk-control-group">
            <label>Columns: {cols}</label>
            <input type="range" min={1} max={6} value={cols} onChange={(e) => setCols(Number(e.target.value))} />
          </div>
        ) : (
          <>
            <div className="jk-control-group">
              <label>flex-direction</label>
              <select className="jk-select" value={direction} onChange={(e) => setDirection(e.target.value)}>
                {['row', 'row-reverse', 'column', 'column-reverse'].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="jk-control-group">
              <label>flex-wrap</label>
              <select className="jk-select" value={wrap} onChange={(e) => setWrap(e.target.value)}>
                {['nowrap', 'wrap', 'wrap-reverse'].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
            <div className="jk-control-group">
              <label>justify-content</label>
              <select className="jk-select" value={justify} onChange={(e) => setJustify(e.target.value)}>
                {['flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'].map((v) => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>
          </>
        )}

        <div className="jk-control-group">
          <label>align-items</label>
          <select className="jk-select" value={align} onChange={(e) => setAlign(e.target.value)}>
            {['stretch', 'flex-start', 'center', 'flex-end'].map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>

        <div className="jk-control-group">
          <label>Gap: {gap}px</label>
          <input type="range" min={0} max={40} value={gap} onChange={(e) => setGap(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Child Items: {items}</label>
          <input type="range" min={2} max={12} value={items} onChange={(e) => setItems(Number(e.target.value))} />
        </div>

        <button className="jk-btn-primary" onClick={() => { copyText(cssCode); onStatus?.('Copied layout CSS'); }}>
          <Copy size={14} /> Copy CSS
        </button>
      </div>
    </div>
  );
}

// ─── 5. JWT Generator & Signature Verifier (Web Crypto HMAC) ──────────────────
function toBase64Url(bytes) {
  let bin = '';
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hmacSign(alg, secret, data) {
  const hashName = alg === 'HS512' ? 'SHA-512' : alg === 'HS384' ? 'SHA-384' : 'SHA-256';
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: hashName }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export function JwtSignerTool({ onStatus }) {
  const [alg, setAlg] = useState('HS256');
  const [secret, setSecret] = useState('my-studio-hmac-secret-2026');
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify({ sub: 'user_42', name: 'Aarav Sharma', role: 'admin', iat: Math.floor(Date.now() / 1000) }, null, 2)
  );
  const [token, setToken] = useState('');
  const [verifyState, setVerifyState] = useState(null);

  const signToken = async () => {
    try {
      const payloadObj = JSON.parse(payloadText);
      const headerB64 = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg, typ: 'JWT' })));
      const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payloadObj)));
      const sig = await hmacSign(alg, secret, `${headerB64}.${payloadB64}`);
      const jwt = `${headerB64}.${payloadB64}.${sig}`;
      setToken(jwt);
      setVerifyState({ valid: true, message: `Valid ${alg} signature` });
      onStatus?.(`Signed ${alg} JWT token locally via Web Crypto`);
    } catch (e) {
      setVerifyState({ valid: false, message: `Invalid payload JSON: ${e.message}` });
    }
  };

  const verifyToken = async (candidate = token) => {
    const parts = (candidate || '').trim().split('.');
    if (parts.length !== 3) {
      setVerifyState({ valid: false, message: 'Token must have 3 dot-separated parts (header.payload.signature)' });
      return;
    }
    try {
      const hdr = JSON.parse(atob(parts[0].replace(/-/g, '+').replace(/_/g, '/')));
      const expected = await hmacSign(hdr.alg || alg, secret, `${parts[0]}.${parts[1]}`);
      const ok = expected === parts[2];
      setVerifyState({
        valid: ok,
        message: ok ? `Signature Verified (${hdr.alg || alg})` : 'Signature Mismatch — wrong secret or tampered payload',
      });
    } catch (e) {
      setVerifyState({ valid: false, message: `Verification error: ${e.message}` });
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <div className="jk-seg-row">
          {['HS256', 'HS384', 'HS512'].map((a) => (
            <button key={a} className={alg === a ? 'is-active' : ''} onClick={() => setAlg(a)}>{a}</button>
          ))}
        </div>
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="HMAC Secret Key" />
        <button className="jk-btn-primary" onClick={signToken}>Sign JWT</button>
        <button className="jk-btn-secondary" onClick={() => verifyToken(token)}>Verify Signature</button>
      </div>

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Payload JSON</label>
          <textarea className="jk-textarea jk-mono" rows={10} value={payloadText} onChange={(e) => setPayloadText(e.target.value)} />
        </div>
        <div className="jk-panel-stack">
          <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
            <label className="jk-mini-label">Signed / Paste JWT to Verify</label>
            {token && <button className="jk-btn-secondary" onClick={() => copyText(token)}><Copy size={13} /> Copy JWT</button>}
          </div>
          <textarea
            className="jk-textarea jk-mono"
            rows={7}
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Click 'Sign JWT' or paste any HS256/384/512 JWT to verify..."
          />
          {verifyState && (
            <div className={verifyState.valid ? 'jk-card-box' : 'jk-alert-error'} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {verifyState.valid ? <CheckCircle2 size={16} className="jk-green-icon" /> : <AlertTriangle size={16} />}
              <strong>{verifyState.message}</strong>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 6. Audio Waveform & Podcast Visualizer Video Maker ───────────────────────
export function AudioVisualizerMakerTool({ initialFile, onFileRecord, onStatus }) {
  const [audioUrl, setAudioUrl] = useState(() => (initialFile?.type?.startsWith('audio/') ? URL.createObjectURL(initialFile) : null));
  const [title, setTitle] = useState('Midnight Studio Session');
  const [subtitle, setSubtitle] = useState('Episode 12 · Recorded Locally');
  const [styleMode, setStyleMode] = useState('bars'); // bars | wave | circle
  const [aspect, setAspect] = useState('16:9');
  const [accent, setAccent] = useState('#7c8cff');
  const [bg, setBg] = useState('#0b0d12');
  const [playing, setPlaying] = useState(false);
  const [recording, setRecording] = useState(false);
  const canvasRef = useRef(null);
  const audioElRef = useRef(null);
  const rafRef = useRef(null);
  const recorderRef = useRef(null);
  const ctxRef = useRef(null);
  const analyserRef = useRef(null);
  const inputRef = useRef(null);

  const dims = aspect === '9:16' ? { w: 540, h: 960 } : aspect === '1:1' ? { w: 720, h: 720 } : { w: 960, h: 540 };

  const generateSampleWav = () => {
    const sr = 44100;
    const dur = 5;
    const len = sr * dur;
    const buf = new ArrayBuffer(44 + len * 2);
    const view = new DataView(buf);
    const writeStr = (o, s) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF'); view.setUint32(4, 36 + len * 2, true); writeStr(8, 'WAVE');
    writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
    view.setUint16(22, 1, true); view.setUint32(24, sr, true); view.setUint32(28, sr * 2, true);
    view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeStr(36, 'data'); view.setUint32(40, len * 2, true);
    const notes = [220, 277.18, 329.63, 440, 329.63];
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const f = notes[Math.floor(t) % notes.length];
      const beat = Math.exp(-((t % 0.5) * 6));
      const val = (Math.sin(2 * Math.PI * f * t) * 0.45 + Math.sin(2 * Math.PI * f * 0.5 * t) * 0.35 * beat) * 0.7;
      view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, val)) * 32767, true);
    }
    const blob = new Blob([buf], { type: 'audio/wav' });
    setAudioUrl(URL.createObjectURL(blob));
    onStatus?.('Generated 5s sample synth track');
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    let phase = 0;

    const draw = () => {
      phase += 0.04;
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, dims.w, dims.h);

      // Subtle glow
      const glow = ctx.createRadialGradient(dims.w / 2, dims.h / 2, 10, dims.w / 2, dims.h / 2, Math.max(dims.w, dims.h) * 0.55);
      glow.addColorStop(0, `${accent}33`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, dims.w, dims.h);

      const bins = 48;
      let data = new Uint8Array(bins);
      if (analyserRef.current && playing) {
        const freq = new Uint8Array(analyserRef.current.frequencyBinCount);
        analyserRef.current.getByteFrequencyData(freq);
        for (let i = 0; i < bins; i++) data[i] = freq[Math.floor((i / bins) * freq.length * 0.6)] || 0;
      } else {
        for (let i = 0; i < bins; i++) {
          data[i] = Math.round(40 + Math.abs(Math.sin(phase + i * 0.28)) * 90);
        }
      }

      ctx.fillStyle = accent;
      ctx.strokeStyle = accent;

      if (styleMode === 'bars') {
        const bw = (dims.w * 0.72) / bins;
        const startX = dims.w * 0.14;
        const baseY = dims.h * 0.62;
        for (let i = 0; i < bins; i++) {
          const h = Math.max(6, (data[i] / 255) * dims.h * 0.32);
          ctx.fillRect(startX + i * bw + 2, baseY - h / 2, Math.max(2, bw - 5), h);
        }
      } else if (styleMode === 'wave') {
        ctx.lineWidth = 4;
        ctx.beginPath();
        for (let i = 0; i < bins; i++) {
          const x = dims.w * 0.1 + (i / (bins - 1)) * dims.w * 0.8;
          const y = dims.h * 0.56 + ((data[i] - 100) / 255) * dims.h * 0.35;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else {
        const cx = dims.w / 2;
        const cy = dims.h * 0.56;
        const r = Math.min(dims.w, dims.h) * 0.18;
        ctx.lineWidth = 4;
        for (let i = 0; i < bins; i++) {
          const ang = (i / bins) * Math.PI * 2;
          const len = 10 + (data[i] / 255) * r * 0.85;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
          ctx.lineTo(cx + Math.cos(ang) * (r + len), cy + Math.sin(ang) * (r + len));
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(dims.w * 0.044)}px "Bricolage Grotesque", sans-serif`;
      ctx.fillText(title, dims.w / 2, dims.h * 0.18);
      ctx.fillStyle = '#94a3b8';
      ctx.font = `500 ${Math.round(dims.w * 0.024)}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText(subtitle, dims.w / 2, dims.h * 0.24);

      rafRef.current = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(rafRef.current);
  }, [dims.w, dims.h, bg, accent, styleMode, title, subtitle, playing]);

  const ensureAudioGraph = () => {
    const audioEl = audioElRef.current;
    if (!audioEl) return null;
    if (!ctxRef.current) {
      const AC = window.AudioContext || window.webkitAudioContext;
      const ac = new AC();
      const src = ac.createMediaElementSource(audioEl);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 256;
      const dest = ac.createMediaStreamDestination();
      src.connect(analyser);
      analyser.connect(ac.destination);
      analyser.connect(dest);
      ctxRef.current = { ac, dest };
      analyserRef.current = analyser;
    }
    if (ctxRef.current.ac.state === 'suspended') ctxRef.current.ac.resume();
    return ctxRef.current;
  };

  const togglePlay = () => {
    if (!audioElRef.current) return;
    ensureAudioGraph();
    if (playing) {
      audioElRef.current.pause();
      setPlaying(false);
    } else {
      audioElRef.current.play();
      setPlaying(true);
    }
  };

  const toggleRecordVideo = () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    const graph = ensureAudioGraph();
    const canvasStream = canvasRef.current.captureStream(30);
    const tracks = [...canvasStream.getVideoTracks(), ...(graph ? graph.dest.stream.getAudioTracks() : [])];
    const combined = new MediaStream(tracks);
    const rec = new MediaRecorder(combined, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
    rec.onstop = () => {
      downloadBlob(new Blob(chunks, { type: 'video/webm' }), 'audio-visualizer.webm');
      onStatus?.('Exported visualizer video (.webm)');
    };
    rec.start();
    recorderRef.current = rec;
    setRecording(true);
    if (audioElRef.current) {
      audioElRef.current.currentTime = 0;
      audioElRef.current.play();
      setPlaying(true);
    }
  };

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div className="jk-preview-box" style={{ minHeight: 340 }}>
          <canvas ref={canvasRef} className="jk-canvas-preview" style={{ maxHeight: 380, borderRadius: 12 }} />
        </div>
        {audioUrl && (
          <audio ref={audioElRef} src={audioUrl} onEnded={() => { setPlaying(false); if (recording) toggleRecordVideo(); }} controls style={{ width: '100%' }} />
        )}
      </div>

      <div className="jk-controls-col">
        <input ref={inputRef} type="file" accept="audio/*" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) { setAudioUrl(URL.createObjectURL(f)); onFileRecord?.(f); }
        }} />
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Load Audio</button>
          <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={generateSampleWav}>Sample Track</button>
        </div>
        <div className="jk-control-group"><label>Title</label><input className="jk-input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="jk-control-group"><label>Subtitle</label><input className="jk-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></div>
        <div className="jk-control-group">
          <label>Visualizer Style</label>
          <div className="jk-seg-row">
            {[['bars', 'Bars'], ['wave', 'Wave'], ['circle', 'Radial']].map(([k, l]) => (
              <button key={k} className={styleMode === k ? 'is-active' : ''} onClick={() => setStyleMode(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="jk-control-group">
          <label>Aspect Ratio</label>
          <div className="jk-seg-row">
            {['16:9', '9:16', '1:1'].map((a) => (
              <button key={a} className={aspect === a ? 'is-active' : ''} onClick={() => setAspect(a)}>{a}</button>
            ))}
          </div>
        </div>
        <div className="jk-row-actions">
          <label className="jk-inline-label">Wave <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} /></label>
          <label className="jk-inline-label">BG <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
        </div>
        <div className="jk-btn-stack" style={{ marginTop: 6 }}>
          <button className="jk-btn-secondary" disabled={!audioUrl} onClick={togglePlay}>
            {playing ? <><Square size={14} /> Pause Preview</> : <><Play size={14} /> Play Visualizer</>}
          </button>
          <button className="jk-btn-primary" disabled={!audioUrl} onClick={toggleRecordVideo}>
            <Download size={14} /> {recording ? 'Stop & Download WebM' : 'Record & Export Video (.webm)'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── 7. Subtitle Editor (.SRT / .VTT) ─────────────────────────────────────────
const SAMPLE_SRT = `1
00:00:00,500 --> 00:00:03,200
Welcome to CutOutAI browser studio.

2
00:00:03,500 --> 00:00:06,800
Edit, shift timestamps, and convert SRT or VTT files locally.

3
00:00:07,100 --> 00:00:10,400
Everything runs directly in memory with zero uploads.`;

function parseTimeMs(str) {
  const m = (str || '').trim().replace(',', '.').match(/(?:(\d+):)?(\d+):(\d+)\.(\d+)/);
  if (!m) return 0;
  const h = Number(m[1] || 0), min = Number(m[2] || 0), s = Number(m[3] || 0), ms = Number((m[4] || '0').padEnd(3, '0').slice(0, 3));
  return ((h * 3600 + min * 60 + s) * 1000) + ms;
}

function fmtTime(ms, sep = ',') {
  const clamped = Math.max(0, Math.round(ms));
  const h = Math.floor(clamped / 3600000);
  const m = Math.floor((clamped % 3600000) / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const rem = clamped % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}${sep}${String(rem).padStart(3, '0')}`;
}

function parseSubtitles(raw) {
  const blocks = raw.replace(/^WEBVTT\s*/i, '').trim().split(/\r?\n\r?\n+/);
  const cues = [];
  blocks.forEach((blk, idx) => {
    const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) return;
    const [startRaw, endRaw] = lines[timeIdx].split('-->').map((s) => s.trim().split(' ')[0]);
    cues.push({
      id: idx + 1,
      startMs: parseTimeMs(startRaw),
      endMs: parseTimeMs(endRaw),
      text: lines.slice(timeIdx + 1).join('\n'),
    });
  });
  return cues;
}

export function SubtitleEditorTool({ initialText, onStatus }) {
  const [cues, setCues] = useState(() => parseSubtitles(initialText || SAMPLE_SRT));
  const [shiftMs, setShiftMs] = useState(500);
  const inputRef = useRef(null);

  const applyShift = (delta) => {
    setCues((prev) => prev.map((c) => ({ ...c, startMs: Math.max(0, c.startMs + delta), endMs: Math.max(200, c.endMs + delta) })));
    onStatus?.(`Shifted all ${cues.length} cues by ${delta > 0 ? `+${delta}` : delta} ms`);
  };

  const buildSrt = () => cues.map((c, i) => `${i + 1}\n${fmtTime(c.startMs, ',')} --> ${fmtTime(c.endMs, ',')}\n${c.text}`).join('\n\n');
  const buildVtt = () => `WEBVTT\n\n` + cues.map((c) => `${fmtTime(c.startMs, '.')} --> ${fmtTime(c.endMs, '.')}\n${c.text}`).join('\n\n');

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".srt,.vtt,.txt" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setCues(parseSubtitles(await f.text()));
        }} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Import .SRT / .VTT</button>
        <label className="jk-inline-label">
          Shift (ms):
          <input className="jk-input jk-mono" type="number" step={100} value={shiftMs} onChange={(e) => setShiftMs(Number(e.target.value))} style={{ width: 92 }} />
        </label>
        <button className="jk-btn-secondary" onClick={() => applyShift(shiftMs)}>+ Delay</button>
        <button className="jk-btn-secondary" onClick={() => applyShift(-shiftMs)}>- Earlier</button>
        <button
          className="jk-btn-secondary"
          onClick={() => {
            const lastEnd = cues[cues.length - 1]?.endMs || 0;
            setCues((p) => [...p, { id: Date.now(), startMs: lastEnd + 300, endMs: lastEnd + 3000, text: 'New subtitle line' }]);
          }}
        >
          <Plus size={14} /> Add Cue
        </button>
        <button className="jk-btn-primary" onClick={() => downloadText(buildSrt(), 'subtitles.srt')}>
          <Download size={14} /> Export .SRT
        </button>
        <button className="jk-btn-secondary" onClick={() => downloadText(buildVtt(), 'subtitles.vtt', 'text/vtt')}>
          <Download size={14} /> Export .VTT
        </button>
      </div>

      <div className="jk-result-list">
        {cues.map((c, idx) => (
          <div key={c.id} className="jk-card-box jk-panel-stack" style={{ gap: 8 }}>
            <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
              <div className="jk-row-actions">
                <strong className="jk-mono">#{idx + 1}</strong>
                <input
                  className="jk-input jk-mono"
                  style={{ width: 132 }}
                  value={fmtTime(c.startMs, ',')}
                  onChange={(e) => setCues((p) => p.map((x, i) => (i === idx ? { ...x, startMs: parseTimeMs(e.target.value) } : x)))}
                />
                <span className="jk-muted">→</span>
                <input
                  className="jk-input jk-mono"
                  style={{ width: 132 }}
                  value={fmtTime(c.endMs, ',')}
                  onChange={(e) => setCues((p) => p.map((x, i) => (i === idx ? { ...x, endMs: parseTimeMs(e.target.value) } : x)))}
                />
              </div>
              <button className="jk-icon-btn" onClick={() => setCues((p) => p.filter((_, i) => i !== idx))} aria-label="Delete cue">
                <Trash2 size={14} />
              </button>
            </div>
            <textarea
              className="jk-textarea"
              rows={2}
              value={c.text}
              onChange={(e) => setCues((p) => p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)))}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 8. Screen + Webcam Picture-in-Picture Recorder ───────────────────────────
export function PipRecorderTool({ onStatus }) {
  const [corner, setCorner] = useState('br');
  const [shape, setShape] = useState('circle');
  const [pipSize, setPipSize] = useState(22);
  const [recording, setRecording] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const canvasRef = useRef(null);
  const stateRef = useRef({ screenStream: null, camStream: null, recorder: null, raf: null });

  const stopAll = () => {
    const s = stateRef.current;
    if (s.recorder && s.recorder.state !== 'inactive') s.recorder.stop();
    if (s.raf) cancelAnimationFrame(s.raf);
    s.screenStream?.getTracks().forEach((t) => t.stop());
    s.camStream?.getTracks().forEach((t) => t.stop());
    stateRef.current = { screenStream: null, camStream: null, recorder: null, raf: null };
    setRecording(false);
  };

  useEffect(() => () => stopAll(), []);

  const startRecording = async () => {
    setErrorMsg('');
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      let camStream = null;
      try {
        camStream = await navigator.mediaDevices.getUserMedia({ video: { width: 480, height: 480 }, audio: true });
      } catch {
        emitToast('Webcam unavailable — recording screen only', 'info');
      }

      const screenVid = document.createElement('video');
      screenVid.srcObject = screenStream;
      screenVid.muted = true;
      await screenVid.play();

      const camVid = document.createElement('video');
      if (camStream) {
        camVid.srcObject = camStream;
        camVid.muted = true;
        await camVid.play();
      }

      const canvas = canvasRef.current;
      canvas.width = 1280;
      canvas.height = 720;
      const ctx = canvas.getContext('2d');

      const drawFrame = () => {
        ctx.fillStyle = '#0b0d12';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (screenVid.readyState >= 2) {
          ctx.drawImage(screenVid, 0, 0, canvas.width, canvas.height);
        }
        if (camStream && camVid.readyState >= 2) {
          const size = Math.round((pipSize / 100) * canvas.height);
          const pad = 28;
          const x = corner.includes('l') ? pad : canvas.width - size - pad;
          const y = corner.includes('t') ? pad : canvas.height - size - pad;
          ctx.save();
          ctx.beginPath();
          if (shape === 'circle') {
            ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
          } else {
            ctx.roundRect(x, y, size, size, 18);
          }
          ctx.clip();
          ctx.drawImage(camVid, x, y, size, size);
          ctx.restore();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          if (shape === 'circle') ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
          else ctx.roundRect(x, y, size, size, 18);
          ctx.stroke();
        }
        stateRef.current.raf = requestAnimationFrame(drawFrame);
      };
      drawFrame();

      const outStream = canvas.captureStream(30);
      const audioTracks = [...screenStream.getAudioTracks(), ...(camStream ? camStream.getAudioTracks() : [])];
      if (audioTracks[0]) outStream.addTrack(audioTracks[0]);

      const chunks = [];
      const rec = new MediaRecorder(outStream, { mimeType: MediaRecorder.isTypeSupported('video/webm') ? 'video/webm' : undefined });
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        setRecordedUrl(URL.createObjectURL(blob));
        downloadBlob(blob, 'screen-pip-recording.webm');
        onStatus?.('Saved Screen + Webcam PiP recording (.webm)');
      };
      rec.start();
      screenStream.getVideoTracks()[0].onended = () => stopAll();
      stateRef.current = { screenStream, camStream, recorder: rec, raf: stateRef.current.raf };
      setRecording(true);
    } catch (e) {
      setErrorMsg(`Screen capture unavailable in this context: ${e.message}`);
    }
  };

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div className="jk-preview-box" style={{ minHeight: 340 }}>
          {recordedUrl && !recording ? (
            <video src={recordedUrl} controls style={{ width: '100%', maxHeight: 380, borderRadius: 10 }} />
          ) : (
            <canvas ref={canvasRef} className="jk-canvas-preview" style={{ maxHeight: 380, width: '100%', background: '#0b0d12', borderRadius: 10 }} />
          )}
        </div>
        {errorMsg && <div className="jk-alert-error">{errorMsg}</div>}
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Webcam Corner</label>
          <div className="jk-seg-row">
            {[['tl', 'Top Left'], ['tr', 'Top Right'], ['bl', 'Bottom Left'], ['br', 'Bottom Right']].map(([k, l]) => (
              <button key={k} className={corner === k ? 'is-active' : ''} onClick={() => setCorner(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="jk-control-group">
          <label>Webcam Frame</label>
          <div className="jk-seg-row">
            <button className={shape === 'circle' ? 'is-active' : ''} onClick={() => setShape('circle')}>Circle</button>
            <button className={shape === 'rounded' ? 'is-active' : ''} onClick={() => setShape('rounded')}>Rounded</button>
          </div>
        </div>
        <div className="jk-control-group">
          <label>Webcam Overlay Size: {pipSize}%</label>
          <input type="range" min={14} max={36} value={pipSize} onChange={(e) => setPipSize(Number(e.target.value))} />
        </div>
        <button className="jk-btn-primary" onClick={recording ? stopAll : startRecording}>
          {recording ? <><Square size={14} /> Stop &amp; Save WebM</> : <><Video size={14} /> Start Screen + PiP Recording</>}
        </button>
      </div>
    </div>
  );
}

// ─── 9. ATS Resume / CV Builder (Direct Vector PDF) ───────────────────────────
const DEFAULT_RESUME = {
  name: 'Aarav Sharma',
  title: 'Senior Full-Stack Product Engineer',
  contact: 'aarav@example.com  ·  +91 98765 43210  ·  Bengaluru, India  ·  github.com/aarav',
  summary: 'Product-focused engineer with 6+ years building high-speed browser-native web apps, PDF/media engines, and design systems serving 2M+ monthly users.',
  skills: 'TypeScript, React, Next.js, Node.js, HTML5 Canvas, Web Crypto, PostgreSQL, Tailwind CSS, Design Systems',
  experience: [
    {
      id: 1,
      role: 'Staff Frontend Engineer',
      company: 'Studio Obsidian',
      period: '2023 – Present',
      bullets: 'Architected 100% client-side PDF & image studio with zero server costs.\nReduced bundle load latency by 48% and lifted conversion by 22%.',
    },
    {
      id: 2,
      role: 'Product Engineer',
      company: 'LinearFlow Tech',
      period: '2020 – 2023',
      bullets: 'Built real-time CSV/JSON data workspace handling 100k+ rows in browser memory.\nLed accessibility overhaul achieving WCAG AA compliance across 40+ screens.',
    },
  ],
  education: 'B.Tech in Computer Science — IIT Delhi (2016 – 2020)',
};

function wrapLines(text, maxChars = 84) {
  const out = [];
  (text || '').split('\n').forEach((para) => {
    const words = para.split(/\s+/);
    let line = '';
    words.forEach((w) => {
      if ((line + ' ' + w).trim().length > maxChars) {
        if (line) out.push(line.trim());
        line = w;
      } else {
        line = (line + ' ' + w).trim();
      }
    });
    if (line) out.push(line.trim());
  });
  return out;
}

export function ResumeBuilderTool({ onStatus }) {
  const [cv, setCv] = useState(() => {
    try {
      const saved = localStorage.getItem('cutoutai_resume_draft');
      return saved ? JSON.parse(saved) : DEFAULT_RESUME;
    } catch {
      return DEFAULT_RESUME;
    }
  });

  useEffect(() => {
    try { localStorage.setItem('cutoutai_resume_draft', JSON.stringify(cv)); } catch { /* ignore */ }
  }, [cv]);

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595, 842]);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let y = 788;

    page.drawText(cv.name || 'Your Name', { x: 48, y, size: 22, font: bold, color: rgb(0.08, 0.1, 0.16) });
    y -= 20;
    page.drawText(cv.title || '', { x: 48, y, size: 12, font: bold, color: rgb(0.24, 0.34, 0.72) });
    y -= 16;
    page.drawText(cv.contact || '', { x: 48, y, size: 9.5, font, color: rgb(0.35, 0.4, 0.48) });
    y -= 14;
    page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rgb(0.82, 0.85, 0.9) });
    y -= 22;

    const sectionHead = (label) => {
      page.drawText(label.toUpperCase(), { x: 48, y, size: 10, font: bold, color: rgb(0.24, 0.34, 0.72) });
      y -= 15;
    };

    sectionHead('Summary');
    wrapLines(cv.summary, 88).forEach((l) => { page.drawText(l, { x: 48, y, size: 10, font, color: rgb(0.16, 0.2, 0.28) }); y -= 14; });
    y -= 10;

    sectionHead('Experience');
    cv.experience.forEach((exp) => {
      if (y < 90) return;
      page.drawText(`${exp.role} — ${exp.company}`, { x: 48, y, size: 11, font: bold, color: rgb(0.1, 0.12, 0.18) });
      page.drawText(exp.period, { x: 440, y, size: 9.5, font, color: rgb(0.4, 0.45, 0.52) });
      y -= 15;
      wrapLines(exp.bullets, 84).forEach((b) => {
        page.drawText(`•  ${b}`, { x: 56, y, size: 9.8, font, color: rgb(0.18, 0.22, 0.3) });
        y -= 14;
      });
      y -= 8;
    });

    sectionHead('Skills');
    wrapLines(cv.skills, 88).forEach((l) => { page.drawText(l, { x: 48, y, size: 10, font, color: rgb(0.16, 0.2, 0.28) }); y -= 14; });
    y -= 10;

    sectionHead('Education');
    page.drawText(cv.education || '', { x: 48, y, size: 10, font, color: rgb(0.16, 0.2, 0.28) });

    const out = await doc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), `${(cv.name || 'resume').toLowerCase().replace(/\s+/g, '-')}-resume.pdf`);
    onStatus?.('Exported ATS-ready vector PDF resume');
  };

  return (
    <div className="jk-split-2">
      <div className="jk-card-box jk-panel-stack">
        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <strong>Resume Editor (Auto-Saved Locally)</strong>
          <button className="jk-btn-primary" onClick={exportPdf}><Download size={14} /> Export Vector PDF</button>
        </div>
        <div className="jk-control-group"><label>Full Name</label><input className="jk-input" value={cv.name} onChange={(e) => setCv({ ...cv, name: e.target.value })} /></div>
        <div className="jk-control-group"><label>Headline / Role</label><input className="jk-input" value={cv.title} onChange={(e) => setCv({ ...cv, title: e.target.value })} /></div>
        <div className="jk-control-group"><label>Contact Line</label><input className="jk-input" value={cv.contact} onChange={(e) => setCv({ ...cv, contact: e.target.value })} /></div>
        <div className="jk-control-group"><label>Professional Summary</label><textarea className="jk-textarea" rows={3} value={cv.summary} onChange={(e) => setCv({ ...cv, summary: e.target.value })} /></div>
        <div className="jk-control-group"><label>Skills (comma-separated)</label><input className="jk-input" value={cv.skills} onChange={(e) => setCv({ ...cv, skills: e.target.value })} /></div>
        <div className="jk-control-group"><label>Education</label><input className="jk-input" value={cv.education} onChange={(e) => setCv({ ...cv, education: e.target.value })} /></div>

        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <label className="jk-mini-label">Experience</label>
          <button
            className="jk-btn-secondary"
            onClick={() => setCv({ ...cv, experience: [...cv.experience, { id: Date.now(), role: 'Role', company: 'Company', period: '2025 – Present', bullets: 'Key achievement here.' }] })}
          >
            <Plus size={13} /> Add Role
          </button>
        </div>
        {cv.experience.map((exp, idx) => (
          <div key={exp.id} className="jk-card-box jk-panel-stack" style={{ gap: 8 }}>
            <div className="jk-row-actions">
              <input className="jk-input" style={{ flex: 1 }} value={exp.role} onChange={(e) => setCv({ ...cv, experience: cv.experience.map((x, i) => (i === idx ? { ...x, role: e.target.value } : x)) })} />
              <input className="jk-input" style={{ flex: 1 }} value={exp.company} onChange={(e) => setCv({ ...cv, experience: cv.experience.map((x, i) => (i === idx ? { ...x, company: e.target.value } : x)) })} />
              <input className="jk-input" style={{ width: 120 }} value={exp.period} onChange={(e) => setCv({ ...cv, experience: cv.experience.map((x, i) => (i === idx ? { ...x, period: e.target.value } : x)) })} />
              <button className="jk-icon-btn" onClick={() => setCv({ ...cv, experience: cv.experience.filter((_, i) => i !== idx) })}><Trash2 size={14} /></button>
            </div>
            <textarea className="jk-textarea" rows={2} value={exp.bullets} onChange={(e) => setCv({ ...cv, experience: cv.experience.map((x, i) => (i === idx ? { ...x, bullets: e.target.value } : x)) })} />
          </div>
        ))}
      </div>

      <div className="jk-card-box" style={{ background: '#ffffff', color: '#111827', padding: 28, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: 12 }}>
          <h2 style={{ fontSize: 24, margin: 0, color: '#0f172a' }}>{cv.name}</h2>
          <div style={{ color: '#3b5bdb', fontWeight: 600, fontSize: 13.5, marginTop: 2 }}>{cv.title}</div>
          <div style={{ color: '#64748b', fontSize: 12, marginTop: 4 }}>{cv.contact}</div>
        </div>
        <div>
          <strong style={{ fontSize: 11, letterSpacing: '0.08em', color: '#3b5bdb' }}>SUMMARY</strong>
          <p style={{ fontSize: 13, lineHeight: 1.55, marginTop: 4, color: '#334155' }}>{cv.summary}</p>
        </div>
        <div>
          <strong style={{ fontSize: 11, letterSpacing: '0.08em', color: '#3b5bdb' }}>EXPERIENCE</strong>
          {cv.experience.map((exp) => (
            <div key={exp.id} style={{ marginTop: 8 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                <strong style={{ color: '#0f172a' }}>{exp.role} — {exp.company}</strong>
                <span style={{ color: '#64748b', fontSize: 12 }}>{exp.period}</span>
              </div>
              <ul style={{ margin: '4px 0 0 18px', padding: 0, fontSize: 12.5, color: '#334155', lineHeight: 1.5 }}>
                {exp.bullets.split('\n').filter(Boolean).map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </div>
          ))}
        </div>
        <div>
          <strong style={{ fontSize: 11, letterSpacing: '0.08em', color: '#3b5bdb' }}>SKILLS</strong>
          <p style={{ fontSize: 12.5, marginTop: 4, color: '#334155' }}>{cv.skills}</p>
        </div>
        <div>
          <strong style={{ fontSize: 11, letterSpacing: '0.08em', color: '#3b5bdb' }}>EDUCATION</strong>
          <p style={{ fontSize: 12.5, marginTop: 4, color: '#334155' }}>{cv.education}</p>
        </div>
      </div>
    </div>
  );
}

// ─── 10. NDA & Freelance Contract Generator (Vector PDF) ──────────────────────
export function ContractGeneratorTool({ onStatus }) {
  const [template, setTemplate] = useState('nda');
  const [partyA, setPartyA] = useState('Studio Obsidian Labs');
  const [partyB, setPartyB] = useState('Acme Digital Pvt. Ltd.');
  const [scope, setScope] = useState('Design and engineering of web application modules and deliverables.');
  const [fee, setFee] = useState('$4,500 USD (50% upfront, 50% upon delivery)');
  const [jurisdiction, setJurisdiction] = useState('Delaware, USA');
  const [effectiveDate, setEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));

  const docText = useMemo(() => {
    if (template === 'nda') {
      return `MUTUAL NON-DISCLOSURE AGREEMENT (NDA)

Effective Date: ${effectiveDate}
Between: ${partyA} ("Party A") and ${partyB} ("Party B")

1. PURPOSE
The parties wish to explore a business relationship regarding: ${scope}

2. CONFIDENTIAL INFORMATION
Each party agrees to hold all non-public technical, financial, product, and client information disclosed by the other party in strict confidence and use it solely for evaluating and performing the stated purpose.

3. TERM & SURVIVAL
Confidentiality obligations remain in effect for three (3) years from the Effective Date.

4. GOVERNING LAW
This Agreement shall be governed by and construed under the laws of ${jurisdiction}.

SIGNATURES
${partyA}: ___________________________    Date: ${effectiveDate}
${partyB}: ___________________________    Date: ${effectiveDate}`;
    }
    if (template === 'ip') {
      return `INTELLECTUAL PROPERTY ASSIGNMENT AGREEMENT

Effective Date: ${effectiveDate}
Assignor: ${partyA}
Assignee: ${partyB}

1. DELIVERABLES & ASSIGNMENT
Upon receipt of full payment (${fee}), Assignor irrevocably assigns to Assignee all right, title, and interest worldwide in the deliverables created for: ${scope}

2. MORAL RIGHTS & FURTHER ASSURANCES
Assignor agrees to execute reasonable instruments necessary to confirm Assignee's ownership under the laws of ${jurisdiction}.

SIGNATURES
${partyA}: ___________________________    Date: ${effectiveDate}
${partyB}: ___________________________    Date: ${effectiveDate}`;
    }
    return `FREELANCE SERVICE AGREEMENT

Effective Date: ${effectiveDate}
Service Provider: ${partyA}
Client: ${partyB}

1. SCOPE OF SERVICES
Provider agrees to perform the following services: ${scope}

2. COMPENSATION & PAYMENT TERMS
Client agrees to pay Provider: ${fee}. Invoices are payable within 14 days of issue.

3. OWNERSHIP & CONFIDENTIALITY
Upon full payment, final deliverables transfer to Client. Both parties agree to keep proprietary project materials confidential.

4. GOVERNING LAW
This Agreement is governed by the laws of ${jurisdiction}.

SIGNATURES
${partyA}: ___________________________    Date: ${effectiveDate}
${partyB}: ___________________________    Date: ${effectiveDate}`;
  }, [template, partyA, partyB, scope, fee, jurisdiction, effectiveDate]);

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([595, 842]);
    let y = 785;
    docText.split('\n').forEach((rawLine, idx) => {
      if (y < 60) return;
      const isHeading = idx === 0 || /^\d+\.\s/.test(rawLine) || rawLine === 'SIGNATURES';
      const wrapped = wrapLines(rawLine, 82);
      if (wrapped.length === 0) {
        y -= 12;
        return;
      }
      wrapped.forEach((l) => {
        page.drawText(l, {
          x: 52,
          y,
          size: idx === 0 ? 15 : isHeading ? 11 : 10,
          font: isHeading ? bold : font,
          color: isHeading ? rgb(0.1, 0.14, 0.26) : rgb(0.2, 0.24, 0.32),
        });
        y -= idx === 0 ? 22 : 15;
      });
    });
    const out = await doc.save();
    downloadBlob(new Blob([out], { type: 'application/pdf' }), `${template}-agreement.pdf`);
    onStatus?.(`Exported ${template.toUpperCase()} vector PDF`);
  };

  return (
    <div className="jk-split-2">
      <div className="jk-card-box jk-panel-stack">
        <div className="jk-seg-row">
          {[['nda', 'Mutual NDA'], ['freelance', 'Freelance Contract'], ['ip', 'IP Assignment']].map(([k, l]) => (
            <button key={k} className={template === k ? 'is-active' : ''} onClick={() => setTemplate(k)}>{l}</button>
          ))}
        </div>
        <div className="jk-control-group"><label>Party A / Service Provider</label><input className="jk-input" value={partyA} onChange={(e) => setPartyA(e.target.value)} /></div>
        <div className="jk-control-group"><label>Party B / Client</label><input className="jk-input" value={partyB} onChange={(e) => setPartyB(e.target.value)} /></div>
        <div className="jk-control-group"><label>Project Scope / Purpose</label><textarea className="jk-textarea" rows={3} value={scope} onChange={(e) => setScope(e.target.value)} /></div>
        {template !== 'nda' && (
          <div className="jk-control-group"><label>Compensation / Fee</label><input className="jk-input" value={fee} onChange={(e) => setFee(e.target.value)} /></div>
        )}
        <div className="jk-row-actions">
          <div className="jk-control-group" style={{ flex: 1 }}><label>Governing Law</label><input className="jk-input" value={jurisdiction} onChange={(e) => setJurisdiction(e.target.value)} /></div>
          <div className="jk-control-group" style={{ width: 150 }}><label>Effective Date</label><input className="jk-input" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} /></div>
        </div>
        <div className="jk-row-actions">
          <button className="jk-btn-primary" onClick={exportPdf}><Download size={14} /> Download PDF</button>
          <button className="jk-btn-secondary" onClick={() => copyText(docText)}><Copy size={14} /> Copy Text</button>
        </div>
      </div>

      <pre className="jk-code-out" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, fontFamily: 'var(--font-sans)', fontSize: 13 }}>{docText}</pre>
    </div>
  );
}
