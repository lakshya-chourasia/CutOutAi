import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import JSZip from 'jszip';
import { PDFDocument, rgb, PageSizes } from 'pdf-lib';
import { Upload, Download, Copy, ZoomIn, ZoomOut, Maximize2, Sparkles } from 'lucide-react';
import { downloadBlob, copyText, formatBytes, emitToast } from '../utils/storage';

const MAGIC_SIGS = [
  ['89504E47', 'PNG Image (image/png)'],
  ['FFD8FFE0', 'JPEG Image (image/jpeg)'],
  ['FFD8FFE1', 'JPEG EXIF Image (image/jpeg)'],
  ['47494638', 'GIF Image (image/gif)'],
  ['25504446', 'PDF Document (application/pdf)'],
  ['504B0304', 'ZIP / DOCX / XLSX / PPTX Archive'],
  ['52494646', 'RIFF (WebP / WAV / AVI)'],
  ['494433', 'MP3 Audio (ID3)'],
];

async function inspectFileData(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const head = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
  const sigMatch = MAGIC_SIGS.find(([sig]) => head.startsWith(sig));
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  const sha256 = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');

  const slice = bytes.slice(0, 256);
  const hexLines = [];
  for (let i = 0; i < slice.length; i += 16) {
    const chunk = slice.slice(i, i + 16);
    const hex = [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(48, ' ');
    const ascii = [...chunk].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
    hexLines.push(`${i.toString(16).padStart(4, '0')}  ${hex}  ${ascii}`);
  }

  return {
    name: file.name,
    size: formatBytes(file.size),
    mime: file.type || 'unknown',
    detected: sigMatch ? sigMatch[1] : 'Plain text / Unknown binary',
    sha256,
    hexDump: hexLines.join('\n'),
  };
}

async function readZipEntries(f) {
  const zip = await JSZip.loadAsync(await f.arrayBuffer());
  const list = [];
  zip.forEach((relPath, entry) => {
    if (!entry.dir) list.push({ name: relPath, entry });
  });
  return list;
}

export function FilesInspectorTool({ initialFile, onFileRecord }) {
  const [info, setInfo] = useState(null);
  const inputRef = useRef(null);

  const inspect = async (file) => {
    if (!file) return;
    onFileRecord?.(file);
    setInfo(await inspectFileData(file));
  };

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    inspectFileData(initialFile).then((data) => {
      if (!cancelled) setInfo(data);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord]);

  return (
    <div className="jk-panel-stack">
      <input ref={inputRef} type="file" hidden onChange={(e) => inspect(e.target.files[0])} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Inspect Any File</button>
      {info && (
        <>
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>File</span><strong>{info.name}</strong></div>
            <div className="jk-kv-card"><span>Size</span><strong>{info.size}</strong></div>
            <div className="jk-kv-card"><span>Browser MIME</span><strong>{info.mime}</strong></div>
            <div className="jk-kv-card"><span>Magic Bytes</span><strong>{info.detected}</strong></div>
          </div>
          <div className="jk-result-row">
            <div><strong>SHA-256:</strong> <code className="jk-wrap-code">{info.sha256}</code></div>
            <button className="jk-icon-btn" onClick={() => copyText(info.sha256)}><Copy size={14} /></button>
          </div>
          <pre className="jk-ascii-box">{info.hexDump}</pre>
        </>
      )}
    </div>
  );
}

export function FilesZipTool({ initialFile }) {
  const [filesToZip, setFilesToZip] = useState([]);
  const [zipEntries, setZipEntries] = useState([]);
  const createRef = useRef(null);
  const extractRef = useRef(null);

  const openZip = async (f) => {
    if (!f) return;
    setZipEntries(await readZipEntries(f));
  };

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.zip')) return;
    let cancelled = false;
    readZipEntries(initialFile).then((list) => {
      if (!cancelled) setZipEntries(list);
    });
    return () => { cancelled = true; };
  }, [initialFile]);

  const buildZip = async () => {
    const zip = new JSZip();
    for (const f of filesToZip) zip.file(f.name, await f.arrayBuffer());
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'archive.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <div className="jk-card-box">
          <h3>Create ZIP Archive</h3>
          <input ref={createRef} type="file" multiple hidden onChange={(e) => setFilesToZip(Array.from(e.target.files || []))} />
          <div className="jk-row-actions" style={{ marginTop: 10 }}>
            <button className="jk-btn-secondary" onClick={() => createRef.current?.click()}><Upload size={14} /> Add Files ({filesToZip.length})</button>
            <button className="jk-btn-primary" disabled={!filesToZip.length} onClick={buildZip}><Download size={14} /> Download ZIP</button>
          </div>
        </div>
        <div className="jk-card-box">
          <h3>Extract ZIP Archive</h3>
          <input ref={extractRef} type="file" accept=".zip" hidden onChange={(e) => openZip(e.target.files[0])} />
          <button className="jk-btn-secondary" style={{ marginTop: 10 }} onClick={() => extractRef.current?.click()}><Upload size={14} /> Open .zip File</button>
        </div>
      </div>

      {zipEntries.length > 0 && (
        <div className="jk-result-list">
          {zipEntries.map((item) => (
            <div key={item.name} className="jk-result-row">
              <span>{item.name}</span>
              <button className="jk-btn-secondary" onClick={async () => downloadBlob(await item.entry.async('blob'), item.name.split('/').pop())}>
                <Download size={13} /> Extract
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FilesBatchTool() {
  const [items, setItems] = useState([]);
  const [prefix, setPrefix] = useState('renamed_');
  const inputRef = useRef(null);

  const scan = async (fileList) => {
    const out = [];
    const seen = {};
    for (const f of fileList) {
      const hashBuf = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
      const hash = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
      seen[hash] = (seen[hash] || 0) + 1;
      out.push({ file: f, name: f.name, size: f.size, hash, dup: seen[hash] > 1 });
    }
    setItems(out);
  };

  const downloadRenamedZip = async () => {
    const zip = new JSZip();
    for (const it of items) zip.file(`${prefix}${it.name}`, await it.file.arrayBuffer());
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'batch-renamed.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => scan(Array.from(e.target.files || []))} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Select Multiple Files</button>
        <input className="jk-input" style={{ width: 180 }} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Rename prefix..." />
        <button className="jk-btn-secondary" disabled={!items.length} onClick={downloadRenamedZip}><Download size={14} /> Export Renamed ZIP</button>
      </div>
      <div className="jk-result-list">
        {items.map((it, i) => (
          <div key={i} className="jk-result-row">
            <span><strong>{it.name}</strong> · {formatBytes(it.size)} · <code>{it.hash}</code></span>
            {it.dup && <span className="jk-badge-warn">Duplicate</span>}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 4. 2D CAD DXF Viewer & DXF to SVG / PNG / PDF Converter ─────────────────
const SAMPLE_DXF = `0
SECTION
2
ENTITIES
0
LWPOLYLINE
8
OUTLINE
70
1
10
0
20
0
10
220
20
0
10
220
20
130
10
160
20
130
10
160
20
85
10
60
20
85
10
60
20
130
10
0
20
130
0
CIRCLE
8
HOLES
10
30
20
30
40
12
0
CIRCLE
8
HOLES
10
190
20
30
40
12
0
CIRCLE
8
HOLES
10
110
20
42
40
22
0
ARC
8
DETAILS
10
110
20
42
40
34
50
200
51
340
0
LINE
8
DIMENSIONS
10
0
20
-18
11
220
21
-18
0
LINE
8
DIMENSIONS
10
0
20
-12
11
0
21
-24
0
LINE
8
DIMENSIONS
10
220
20
-12
11
220
21
-24
0
TEXT
8
LABELS
10
72
20
-32
40
9
1
MOUNTING BRACKET 220 x 130 mm
0
ENDSEC
0
EOF`;

const LAYER_COLORS = ['#1d4ed8', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#334155'];

function parseDxf(rawText) {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim());
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = parseInt(lines[i], 10);
    if (!Number.isNaN(code)) pairs.push([code, lines[i + 1]]);
  }

  let inEntities = false;
  let cur = null;
  const entities = [];

  const flush = () => {
    if (cur) {
      entities.push(cur);
      cur = null;
    }
  };

  for (let i = 0; i < pairs.length; i++) {
    const [code, val] = pairs[i];
    if (code === 0 && val === 'SECTION') {
      const next = pairs[i + 1];
      if (next && next[0] === 2 && next[1] === 'ENTITIES') inEntities = true;
      continue;
    }
    if (code === 0 && val === 'ENDSEC') {
      flush();
      inEntities = false;
      continue;
    }
    if (!inEntities) continue;

    if (code === 0) {
      if (val === 'VERTEX' && cur && cur.type === 'POLYLINE') {
        cur._vx = { x: 0, y: 0 };
        cur.points.push(cur._vx);
        continue;
      }
      if (val === 'SEQEND') {
        flush();
        continue;
      }
      flush();
      if (['LINE', 'CIRCLE', 'ARC', 'LWPOLYLINE', 'POLYLINE', 'TEXT', 'MTEXT', 'POINT'].includes(val)) {
        cur = { type: val, layer: '0', points: [], closed: false, x1: 0, y1: 0, x2: 0, y2: 0, r: 0, a1: 0, a2: 360, text: '', h: 10 };
      }
      continue;
    }

    if (!cur) continue;
    const num = parseFloat(val);
    if (code === 8) cur.layer = val || '0';
    else if (cur.type === 'LWPOLYLINE') {
      if (code === 70) cur.closed = (parseInt(val, 10) & 1) === 1;
      else if (code === 10) cur.points.push({ x: num, y: 0 });
      else if (code === 20 && cur.points.length) cur.points[cur.points.length - 1].y = num;
    } else if (cur.type === 'POLYLINE') {
      if (code === 70) cur.closed = (parseInt(val, 10) & 1) === 1;
      else if (code === 10 && cur._vx) cur._vx.x = num;
      else if (code === 20 && cur._vx) cur._vx.y = num;
    } else {
      if (code === 10) cur.x1 = num;
      else if (code === 20) cur.y1 = num;
      else if (code === 11) cur.x2 = num;
      else if (code === 21) cur.y2 = num;
      else if (code === 40) { cur.r = num; cur.h = num; }
      else if (code === 50) cur.a1 = num;
      else if (code === 51) cur.a2 = num;
      else if (code === 1) cur.text = val;
    }
  }
  flush();

  // Compute bounding box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expand = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };
  for (const e of entities) {
    if (e.type === 'LINE') { expand(e.x1, e.y1); expand(e.x2, e.y2); }
    else if (e.type === 'CIRCLE' || e.type === 'ARC') { expand(e.x1 - e.r, e.y1 - e.r); expand(e.x1 + e.r, e.y1 + e.r); }
    else if (e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') e.points.forEach((p) => expand(p.x, p.y));
    else expand(e.x1, e.y1);
  }
  if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 100; maxY = 100; }

  const layers = Array.from(new Set(entities.map((e) => e.layer)));
  return { entities, layers, bounds: { minX, minY, maxX, maxY } };
}

export function FilesDxfTool({ initialFile, initialText, onFileRecord, onStatus }) {
  const [raw, setRaw] = useState(initialText || SAMPLE_DXF);
  const [fileName, setFileName] = useState(initialFile?.name || 'mounting-bracket.dxf');
  const [hiddenLayers, setHiddenLayers] = useState({});
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState(true);
  const [darkCanvas, setDarkCanvas] = useState(false);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, px: 0, py: 0 });
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.dxf')) return;
    let cancelled = false;
    initialFile.text().then((txt) => {
      if (cancelled) return;
      setRaw(txt);
      setFileName(initialFile.name);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      onFileRecord?.(initialFile);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord]);

  const parsed = useMemo(() => parseDxf(raw), [raw]);

  const layerColorMap = useMemo(() => {
    const map = {};
    parsed.layers.forEach((l, idx) => {
      map[l] = LAYER_COLORS[idx % LAYER_COLORS.length];
    });
    return map;
  }, [parsed.layers]);

  const drawDxf = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    ctx.fillStyle = darkCanvas ? '#111317' : '#ffffff';
    ctx.fillRect(0, 0, W, H);

    if (showGrid) {
      ctx.strokeStyle = darkCanvas ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }

    const { minX, minY, maxX, maxY } = parsed.bounds;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const pad = 48;
    const baseScale = Math.min((W - pad * 2) / bw, (H - pad * 2) / bh);
    const s = baseScale * zoom;
    const cx = W / 2 + pan.x;
    const cy = H / 2 + pan.y;
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;

    const tx = (x) => cx + (x - midX) * s;
    const ty = (y) => cy - (y - midY) * s;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const e of parsed.entities) {
      if (hiddenLayers[e.layer]) continue;
      const col = layerColorMap[e.layer] || '#1d4ed8';
      ctx.strokeStyle = darkCanvas && col === '#334155' ? '#cbd5e1' : col;
      ctx.fillStyle = ctx.strokeStyle;
      ctx.lineWidth = 1.6;

      if (e.type === 'LINE') {
        ctx.beginPath();
        ctx.moveTo(tx(e.x1), ty(e.y1));
        ctx.lineTo(tx(e.x2), ty(e.y2));
        ctx.stroke();
      } else if (e.type === 'CIRCLE') {
        ctx.beginPath();
        ctx.arc(tx(e.x1), ty(e.y1), Math.max(1, e.r * s), 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'ARC') {
        const start = (-e.a2 * Math.PI) / 180;
        const end = (-e.a1 * Math.PI) / 180;
        ctx.beginPath();
        ctx.arc(tx(e.x1), ty(e.y1), Math.max(1, e.r * s), start, end);
        ctx.stroke();
      } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.points.length > 1) {
        ctx.beginPath();
        e.points.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(tx(pt.x), ty(pt.y)) : ctx.lineTo(tx(pt.x), ty(pt.y))));
        if (e.closed) ctx.closePath();
        ctx.stroke();
      } else if (e.type === 'TEXT' || e.type === 'MTEXT') {
        ctx.font = `600 ${Math.max(10, Math.min(28, (e.h || 8) * s))}px monospace`;
        ctx.fillText(e.text, tx(e.x1), ty(e.y1));
      } else if (e.type === 'POINT') {
        ctx.beginPath();
        ctx.arc(tx(e.x1), ty(e.y1), 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [parsed, hiddenLayers, layerColorMap, zoom, pan, showGrid, darkCanvas]);

  useEffect(() => {
    drawDxf();
  }, [drawDxf]);

  const exportSvg = () => {
    const { minX, minY, maxX, maxY } = parsed.bounds;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const pad = Math.max(bw, bh) * 0.08;
    const vbW = bw + pad * 2;
    const vbH = bh + pad * 2;
    const sx = (x) => (x - minX + pad).toFixed(2);
    const sy = (y) => (maxY - y + pad).toFixed(2);
    const sw = Math.max(0.4, Math.max(bw, bh) / 360).toFixed(2);

    const els = [];
    for (const e of parsed.entities) {
      if (hiddenLayers[e.layer]) continue;
      const col = layerColorMap[e.layer] || '#1d4ed8';
      if (e.type === 'LINE') {
        els.push(`<line x1="${sx(e.x1)}" y1="${sy(e.y1)}" x2="${sx(e.x2)}" y2="${sy(e.y2)}" stroke="${col}" stroke-width="${sw}" />`);
      } else if (e.type === 'CIRCLE') {
        els.push(`<circle cx="${sx(e.x1)}" cy="${sy(e.y1)}" r="${e.r.toFixed(2)}" fill="none" stroke="${col}" stroke-width="${sw}" />`);
      } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.points.length > 1) {
        const pts = e.points.map((p) => `${sx(p.x)},${sy(p.y)}`).join(' ');
        els.push(`<${e.closed ? 'polygon' : 'polyline'} points="${pts}" fill="none" stroke="${col}" stroke-width="${sw}" />`);
      } else if (e.type === 'TEXT' || e.type === 'MTEXT') {
        els.push(`<text x="${sx(e.x1)}" y="${sy(e.y1)}" font-size="${(e.h || 8).toFixed(1)}" font-family="monospace" fill="${col}">${e.text.replace(/</g, '&lt;')}</text>`);
      }
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vbW.toFixed(2)} ${vbH.toFixed(2)}" style="background:#fff">${els.join('')}</svg>`;
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${fileName.replace(/\.dxf$/i, '')}.svg`);
  };

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage(PageSizes.A4);
    const { width, height } = page.getSize();
    const { minX, minY, maxX, maxY } = parsed.bounds;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const pad = 42;
    const s = Math.min((width - pad * 2) / bw, (height - pad * 2) / bh);
    const ox = (width - bw * s) / 2 - minX * s;
    const oy = (height - bh * s) / 2 - minY * s;
    const px = (x) => ox + x * s;
    const py = (y) => oy + y * s;
    const strokeCol = rgb(0.1, 0.22, 0.56);

    for (const e of parsed.entities) {
      if (hiddenLayers[e.layer]) continue;
      if (e.type === 'LINE') {
        page.drawLine({ start: { x: px(e.x1), y: py(e.y1) }, end: { x: px(e.x2), y: py(e.y2) }, thickness: 1, color: strokeCol });
      } else if (e.type === 'CIRCLE') {
        page.drawCircle({ x: px(e.x1), y: py(e.y1), size: Math.max(1, e.r * s), borderColor: strokeCol, borderWidth: 1 });
      } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && e.points.length > 1) {
        const pts = e.closed ? [...e.points, e.points[0]] : e.points;
        for (let i = 0; i < pts.length - 1; i++) {
          page.drawLine({ start: { x: px(pts[i].x), y: py(pts[i].y) }, end: { x: px(pts[i + 1].x), y: py(pts[i + 1].y) }, thickness: 1, color: strokeCol });
        }
      }
    }
    const bytes = await doc.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${fileName.replace(/\.dxf$/i, '')}.pdf`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".dxf" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) {
            f.text().then((txt) => {
              setRaw(txt);
              setFileName(f.name);
              setZoom(1);
              setPan({ x: 0, y: 0 });
              onFileRecord?.(f);
              onStatus?.(`Loaded ${f.name}`);
            });
          }
        }} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Open .DXF</button>
        <button className="jk-btn-secondary" onClick={() => { setRaw(SAMPLE_DXF); setFileName('mounting-bracket.dxf'); setZoom(1); setPan({ x: 0, y: 0 }); emitToast('Loaded sample CAD bracket'); }}>
          <Sparkles size={14} /> Sample DXF
        </button>
        <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))))} title="Zoom out"><ZoomOut size={15} /></button>
        <button className="jk-chip-btn" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}><Maximize2 size={12} /> {Math.round(zoom * 100)}%</button>
        <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.min(6, Number((z + 0.25).toFixed(2))))} title="Zoom in"><ZoomIn size={15} /></button>
        <button className={`jk-chip-btn ${showGrid ? 'is-active' : ''}`} onClick={() => setShowGrid(!showGrid)}>Grid</button>
        <button className={`jk-chip-btn ${darkCanvas ? 'is-active' : ''}`} onClick={() => setDarkCanvas(!darkCanvas)}>Dark Sheet</button>
        <button className="jk-btn-secondary" onClick={exportSvg}><Download size={14} /> SVG</button>
        <button className="jk-btn-secondary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, `${fileName.replace(/\.dxf$/i, '')}.png`), 'image/png')}><Download size={14} /> PNG</button>
        <button className="jk-btn-success" onClick={exportPdf}><Download size={14} /> Vector PDF</button>
      </div>

      <div className="jk-split-workspace">
        <div className="jk-preview-box" style={{ padding: 0, overflow: 'hidden' }}>
          <canvas
            ref={canvasRef}
            width={760}
            height={480}
            style={{ width: '100%', height: 'auto', display: 'block', cursor: dragging ? 'grabbing' : 'grab', touchAction: 'none' }}
            onPointerDown={(e) => {
              setDragging(true);
              dragStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
            }}
            onPointerMove={(e) => {
              if (!dragging) return;
              setPan({
                x: dragStartRef.current.px + (e.clientX - dragStartRef.current.x),
                y: dragStartRef.current.py + (e.clientY - dragStartRef.current.y),
              });
            }}
            onPointerUp={() => setDragging(false)}
            onPointerLeave={() => setDragging(false)}
          />
        </div>

        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">CAD Drawing Info</div>
          <div className="jk-kv-card"><span>File</span><strong>{fileName}</strong></div>
          <div className="jk-kv-card"><span>Entities</span><strong>{parsed.entities.length}</strong></div>
          <div className="jk-kv-card">
            <span>Extents (W × H)</span>
            <strong>{(parsed.bounds.maxX - parsed.bounds.minX).toFixed(1)} × {(parsed.bounds.maxY - parsed.bounds.minY).toFixed(1)}</strong>
          </div>
          <div className="jk-mini-label" style={{ marginTop: 6 }}>Layers ({parsed.layers.length})</div>
          <div className="jk-mini-list">
            {parsed.layers.map((layer) => {
              const visible = !hiddenLayers[layer];
              return (
                <label key={layer} className="jk-mini-row" style={{ cursor: 'pointer' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={() => setHiddenLayers((prev) => ({ ...prev, [layer]: visible }))}
                    />
                    <span style={{ width: 10, height: 10, borderRadius: 2, background: layerColorMap[layer] }} />
                    <span>{layer}</span>
                  </span>
                  <span className="jk-muted">{parsed.entities.filter((e) => e.layer === layer).length}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

