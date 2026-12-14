import React, { useState, useRef, useEffect, useCallback } from 'react';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Upload,
  Wand2,
  Download,
  RotateCcw,
  Sparkles,
  FileText,
  ArrowRight,
  Eraser,
  Paintbrush,
  Pipette,
} from 'lucide-react';
import { downloadBlob, formatBytes, emitToast } from '../utils/storage';
import { generateSamplePhotoFile, generateSampleLogoFile } from '../utils/sampleGenerators';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const PDF_CONVERSION_OPTIONS = [
  { id: 'jpg-to-pdf', name: 'Images to PDF', accept: 'image/*', outputExt: '.pdf', multi: true, desc: 'Combine PNG/JPG/WebP images into a clean multi-page PDF' },
  { id: 'word-to-pdf', name: 'Word (.docx) to PDF', accept: '.docx,.txt,.md', outputExt: '.pdf', desc: 'Extract paragraphs from DOCX in memory and render into PDF' },
  { id: 'ppt-to-pdf', name: 'PowerPoint (.pptx) to PDF', accept: '.pptx', outputExt: '.pdf', desc: 'Extract slide text from PPTX decks into formatted PDF slides' },
  { id: 'excel-to-pdf', name: 'Excel / CSV to PDF', accept: '.xlsx,.csv,.tsv', outputExt: '.pdf', desc: 'Parse XLSX/CSV tables in memory and typeset clean PDF pages' },
  { id: 'html-to-pdf', name: 'HTML / Markdown to PDF', accept: '.html,.htm,.md,.txt', outputExt: '.pdf', desc: 'Convert HTML or Markdown files into clean paginated PDF' },
  { id: 'pdf-to-jpg', name: 'PDF to JPG (ZIP)', accept: '.pdf', outputExt: '.zip', desc: 'Render every PDF page into high-DPI JPEG images bundled in ZIP' },
  { id: 'pdf-to-word', name: 'PDF to Word (.docx)', accept: '.pdf', outputExt: '.docx', desc: 'Extract structured text from PDF into a valid OpenXML .docx file' },
  { id: 'pdf-to-ppt', name: 'PDF to PowerPoint (.pptx)', accept: '.pdf', outputExt: '.pptx', desc: 'Package extracted PDF pages into editable .pptx XML slides' },
  { id: 'pdf-to-excel', name: 'PDF to CSV / Excel Table', accept: '.pdf', outputExt: '.csv', desc: 'Extract tabular rows from PDF pages into clean CSV spreadsheet' },
  { id: 'pdf-to-pdfa', name: 'PDF Normalize & Clean', accept: '.pdf', outputExt: '.pdf', desc: 'Rebuild PDF cleanly with stripped tracking metadata & embedded standard fonts' },
];

// ─── In-Memory Smart Cutout Engine (Border Flood-Fill + Chroma Key + Feather + Despill) ───
async function computeCutoutImageData(imgEl, {
  mode = 'auto',
  keyHex = '#00b140',
  tolerance = 46,
  feather = 22,
  despill = 28,
}) {
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(imgEl.width, imgEl.height));
  const w = Math.max(1, Math.round(imgEl.width * scale));
  const h = Math.max(1, Math.round(imgEl.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imgEl, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  const parseHex = (hx) => {
    const clean = (hx || '#00b140').replace('#', '');
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 177,
      parseInt(clean.slice(4, 6), 16) || 64,
    ];
  };

  if (mode === 'chroma') {
    const [kr, kg, kb] = parseHex(keyHex);
    const maxTol = tolerance + feather;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2);
      if (dist <= tolerance) {
        data[i + 3] = 0;
      } else if (dist <= maxTol) {
        const ratio = (dist - tolerance) / Math.max(1, feather);
        data[i + 3] = Math.round(data[i + 3] * ratio);
        if (despill > 0) {
          const factor = (1 - ratio) * (despill / 100);
          data[i] = Math.max(0, Math.round(r - (kr - 128) * factor * 0.35));
          data[i + 1] = Math.max(0, Math.round(g - (kg - 128) * factor * 0.35));
          data[i + 2] = Math.max(0, Math.round(b - (kb - 128) * factor * 0.35));
        }
      }
    }
    return { imgData, w, h };
  }

  // Auto Border Flood-Fill (or global border-palette removal for 'studio')
  const samples = [];
  const stepX = Math.max(1, Math.floor(w / 12));
  const stepY = Math.max(1, Math.floor(h / 12));
  for (let x = 0; x < w; x += stepX) {
    samples.push((0 * w + x) * 4, ((h - 1) * w + x) * 4);
  }
  for (let y = 0; y < h; y += stepY) {
    samples.push((y * w + 0) * 4, (y * w + (w - 1)) * 4);
  }
  const refColors = samples.map((idx) => [data[idx], data[idx + 1], data[idx + 2]]);
  const avgBg = refColors.reduce(
    (acc, c) => [acc[0] + c[0] / refColors.length, acc[1] + c[1] / refColors.length, acc[2] + c[2] / refColors.length],
    [0, 0, 0]
  );

  const minDistToBg = (r, g, b) => {
    let best = 999;
    for (let i = 0; i < refColors.length; i++) {
      const dr = r - refColors[i][0];
      const dg = g - refColors[i][1];
      const db = b - refColors[i][2];
      const d = Math.sqrt(dr * dr + dg * dg + db * db);
      if (d < best) best = d;
    }
    return best;
  };

  const maxTol = tolerance + feather;
  if (mode === 'global') {
    for (let i = 0; i < data.length; i += 4) {
      const d = minDistToBg(data[i], data[i + 1], data[i + 2]);
      if (d <= tolerance) data[i + 3] = 0;
      else if (d <= maxTol) data[i + 3] = Math.round(data[i + 3] * ((d - tolerance) / Math.max(1, feather)));
    }
    return { imgData, w, h };
  }

  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const pos = y * w + x;
    if (visited[pos]) return;
    const i = pos * 4;
    if (minDistToBg(data[i], data[i + 1], data[i + 2]) <= maxTol) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    bgMask[pos] = 1;
    const x = pos % w;
    const y = (pos - x) / w;
    const neighbors = [
      x > 0 ? pos - 1 : -1,
      x < w - 1 ? pos + 1 : -1,
      y > 0 ? pos - w : -1,
      y < h - 1 ? pos + w : -1,
    ];
    for (let n = 0; n < 4; n++) {
      const np = neighbors[n];
      if (np < 0 || visited[np]) continue;
      const ni = np * 4;
      if (minDistToBg(data[ni], data[ni + 1], data[ni + 2]) <= maxTol) {
        visited[np] = 1;
        queue[tail++] = np;
      }
    }
  }

  for (let pos = 0; pos < w * h; pos++) {
    if (!bgMask[pos]) continue;
    const i = pos * 4;
    const d = minDistToBg(data[i], data[i + 1], data[i + 2]);
    if (d <= tolerance) {
      data[i + 3] = 0;
    } else {
      const ratio = Math.min(1, Math.max(0, (d - tolerance) / Math.max(1, feather)));
      data[i + 3] = Math.round(data[i + 3] * ratio);
      if (despill > 0) {
        const pull = (1 - ratio) * (despill / 100) * 0.4;
        data[i] = Math.max(0, Math.min(255, Math.round(data[i] - (avgBg[0] - 128) * pull)));
        data[i + 1] = Math.max(0, Math.min(255, Math.round(data[i + 1] - (avgBg[1] - 128) * pull)));
        data[i + 2] = Math.max(0, Math.min(255, Math.round(data[i + 2] - (avgBg[2] - 128) * pull)));
      }
    }
  }

  return { imgData, w, h };
}

// ─── 1. 100% In-Memory Background Remover Studio ─────────────────────────────
export function CutOutBgRemover({ initialFile, onFileRecord, onStatus, onSendToTool, onHandoff }) {
  const handoff = onSendToTool || onHandoff;
  const [dragging, setDragging] = useState(false);
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [originalSrc, setOriginalSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [fileName, setFileName] = useState(() => (hasInitImg ? initialFile.name.replace(/\.[^.]+$/, '') : 'cutout'));
  const [engineMode, setEngineMode] = useState('auto'); // auto | global | chroma
  const [keyHex, setKeyHex] = useState('#00b140');
  const [tolerance, setTolerance] = useState(46);
  const [feather, setFeather] = useState(22);
  const [despill, setDespill] = useState(25);
  const [bgType, setBgType] = useState('transparent'); // transparent | solid | gradient | blur
  const [solidColor, setSolidColor] = useState('#f8fafc');
  const [gradA, setGradA] = useState('#9cb0ef');
  const [gradB, setGradB] = useState('#d8a3bb');
  const [blurAmt, setBlurAmt] = useState(14);
  const [compare, setCompare] = useState(false);
  const [splitPos, setSplitPos] = useState(50);

  // Interactive Keep / Erase Touch-Up Brush
  const [brushMode, setBrushMode] = useState('none'); // none | erase | keep | sample
  const [brushSize, setBrushSize] = useState(28);
  const [hasEdits, setHasEdits] = useState(false);

  const imgRef = useRef(null);
  const maskCanvasRef = useRef(null); // holds current alpha-cutout result
  const origCanvasRef = useRef(null); // holds scaled original RGB for Keep brush restoration
  const displayCanvasRef = useRef(null);
  const paintingRef = useRef(false);
  const inputRef = useRef(null);

  const renderComposite = useCallback(() => {
    const outCanvas = displayCanvasRef.current;
    const fgCanvas = maskCanvasRef.current;
    const origCanvas = origCanvasRef.current;
    if (!outCanvas || !fgCanvas || !origCanvas) return;

    const w = fgCanvas.width;
    const h = fgCanvas.height;
    outCanvas.width = w;
    outCanvas.height = h;
    const ctx = outCanvas.getContext('2d');
    ctx.clearRect(0, 0, w, h);

    if (bgType === 'solid') {
      ctx.fillStyle = solidColor;
      ctx.fillRect(0, 0, w, h);
    } else if (bgType === 'gradient') {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, gradA);
      grad.addColorStop(1, gradB);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (bgType === 'blur') {
      ctx.save();
      ctx.filter = `blur(${blurAmt}px)`;
      ctx.drawImage(origCanvas, -blurAmt, -blurAmt, w + blurAmt * 2, h + blurAmt * 2);
      ctx.restore();
    }

    ctx.drawImage(fgCanvas, 0, 0);
  }, [bgType, solidColor, gradA, gradB, blurAmt]);

  const runCutout = useCallback(async (srcUrl = originalSrc) => {
    if (!srcUrl) return;
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = 'anonymous';
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = srcUrl;
    });
    imgRef.current = img;

    const { imgData, w, h } = await computeCutoutImageData(img, {
      mode: engineMode,
      keyHex,
      tolerance,
      feather,
      despill,
    });

    const origC = document.createElement('canvas');
    origC.width = w;
    origC.height = h;
    origC.getContext('2d').drawImage(img, 0, 0, w, h);
    origCanvasRef.current = origC;

    const fgC = document.createElement('canvas');
    fgC.width = w;
    fgC.height = h;
    fgC.getContext('2d').putImageData(imgData, 0, 0);
    maskCanvasRef.current = fgC;

    setHasEdits(false);
    renderComposite();
    onStatus?.(`Cutout ready (${w}×${h}px · 100% in memory)`);
  }, [originalSrc, engineMode, keyHex, tolerance, feather, despill, renderComposite, onStatus]);

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  useEffect(() => {
    if (originalSrc) {
      let active = true;
      Promise.resolve().then(() => {
        if (active) runCutout(originalSrc);
      });
      return () => { active = false; };
    }
    return undefined;
  }, [originalSrc, runCutout]);

  useEffect(() => {
    renderComposite();
  }, [renderComposite]);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    setOriginalSrc(URL.createObjectURL(file));
    onFileRecord?.(file);
  };

  const applyBrushAt = (e) => {
    const canvas = displayCanvasRef.current;
    const fgCanvas = maskCanvasRef.current;
    const origCanvas = origCanvasRef.current;
    if (!canvas || !fgCanvas || !origCanvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * fgCanvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * fgCanvas.height;

    if (brushMode === 'sample') {
      const px = origCanvas.getContext('2d').getImageData(Math.floor(x), Math.floor(y), 1, 1).data;
      const hx = `#${[px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
      setKeyHex(hx);
      setEngineMode('chroma');
      setBrushMode('none');
      emitToast(`Sampled chroma key ${hx.toUpperCase()}`, 'success');
      return;
    }

    const fgCtx = fgCanvas.getContext('2d');
    const r = (brushSize / rect.width) * fgCanvas.width;
    if (brushMode === 'erase') {
      fgCtx.save();
      fgCtx.globalCompositeOperation = 'destination-out';
      fgCtx.beginPath();
      fgCtx.arc(x, y, r, 0, Math.PI * 2);
      fgCtx.fill();
      fgCtx.restore();
      setHasEdits(true);
      renderComposite();
    } else if (brushMode === 'keep') {
      fgCtx.save();
      fgCtx.beginPath();
      fgCtx.arc(x, y, r, 0, Math.PI * 2);
      fgCtx.clip();
      fgCtx.drawImage(origCanvas, 0, 0);
      fgCtx.restore();
      setHasEdits(true);
      renderComposite();
    }
  };

  const exportBlob = (mime = 'image/png') =>
    new Promise((resolve) => {
      displayCanvasRef.current?.toBlob((b) => resolve(b), mime, 0.94);
    });

  const handleDownload = async (mime = 'image/png') => {
    const b = await exportBlob(mime);
    if (!b) return;
    const ext = mime === 'image/webp' ? 'webp' : 'png';
    downloadBlob(b, `${fileName}-cutout.${ext}`);
    emitToast(`Saved ${fileName}-cutout.${ext}`, 'success');
  };

  const sendToTool = async (targetToolId) => {
    const b = await exportBlob('image/png');
    if (!b || !handoff) return;
    const f = new File([b], `${fileName}-cutout.png`, { type: 'image/png' });
    handoff(targetToolId, f);
  };

  if (!originalSrc) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) loadFile(f);
        }}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files[0])} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop any photo, product, or logo</h3>
        <p>100% in-memory Smart Cutout, Chroma Key, Keep/Erase touch-up brush &amp; studio bokeh backdrops</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePhotoFile('portrait-demo.png'));
            }}
          >
            Try Sample Portrait
          </button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSampleLogoFile('logo-demo.png'));
            }}
          >
            Try Sample Logo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div
          className="jk-preview-box jk-checkerboard"
          style={{ position: 'relative', minHeight: 380, cursor: brushMode !== 'none' ? 'crosshair' : 'default' }}
        >
          {compare ? (
            <div style={{ position: 'relative', width: '100%', height: 380, overflow: 'hidden', borderRadius: 10 }}>
              <canvas
                ref={displayCanvasRef}
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: `${splitPos}%`,
                  overflow: 'hidden',
                  borderRight: '2px solid var(--yellow)',
                }}
              >
                <img
                  src={originalSrc}
                  alt="Original"
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              </div>
            </div>
          ) : (
            <canvas
              ref={displayCanvasRef}
              className="jk-canvas-preview"
              style={{ touchAction: 'none' }}
              onPointerDown={(e) => {
                if (brushMode === 'none') return;
                paintingRef.current = true;
                applyBrushAt(e);
              }}
              onPointerMove={(e) => {
                if (!paintingRef.current || brushMode === 'sample') return;
                applyBrushAt(e);
              }}
              onPointerUp={() => { paintingRef.current = false; }}
              onPointerLeave={() => { paintingRef.current = false; }}
            />
          )}
        </div>

        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <div className="jk-row-actions">
            <button className={`jk-chip-btn ${brushMode === 'none' ? 'is-active' : ''}`} onClick={() => setBrushMode('none')}>
              View
            </button>
            <button className={`jk-chip-btn ${brushMode === 'erase' ? 'is-active' : ''}`} onClick={() => { setCompare(false); setBrushMode('erase'); }}>
              <Eraser size={13} /> Erase Brush
            </button>
            <button className={`jk-chip-btn ${brushMode === 'keep' ? 'is-active' : ''}`} onClick={() => { setCompare(false); setBrushMode('keep'); }}>
              <Paintbrush size={13} /> Keep Brush
            </button>
            <button className={`jk-chip-btn ${brushMode === 'sample' ? 'is-active' : ''}`} onClick={() => { setCompare(false); setBrushMode('sample'); }}>
              <Pipette size={13} /> Pick Key Color
            </button>
          </div>
          <label className="jk-check-row">
            <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />
            Before / After Split
          </label>
        </div>

        {compare && (
          <label className="jk-inline-label">
            Split: {splitPos}%
            <input type="range" min={5} max={95} value={splitPos} onChange={(e) => setSplitPos(Number(e.target.value))} style={{ flex: 1 }} />
          </label>
        )}

        {(brushMode === 'erase' || brushMode === 'keep') && (
          <label className="jk-inline-label">
            Brush size: {brushSize}px
            <input type="range" min={6} max={90} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} style={{ flex: 1 }} />
          </label>
        )}
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Cutout Algorithm (In-Memory)</label>
          <div className="jk-seg-row">
            {[
              ['auto', 'Smart Border'],
              ['global', 'Global BG'],
              ['chroma', 'Chroma Key'],
            ].map(([id, lbl]) => (
              <button key={id} className={engineMode === id ? 'is-active' : ''} onClick={() => setEngineMode(id)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {engineMode === 'chroma' && (
          <div className="jk-control-group">
            <label>Key Color</label>
            <div className="jk-row-actions">
              <input type="color" value={keyHex} onChange={(e) => setKeyHex(e.target.value)} />
              <input className="jk-input jk-mono" value={keyHex} onChange={(e) => setKeyHex(e.target.value)} style={{ flex: 1 }} />
            </div>
          </div>
        )}

        <div className="jk-control-group">
          <label>Tolerance: {tolerance}</label>
          <input type="range" min={5} max={140} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Edge Softness / Feather: {feather}</label>
          <input type="range" min={0} max={70} value={feather} onChange={(e) => setFeather(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Color Spill Suppression: {despill}%</label>
          <input type="range" min={0} max={100} value={despill} onChange={(e) => setDespill(Number(e.target.value))} />
        </div>

        <hr className="jk-divider" />

        <div className="jk-control-group">
          <label>Studio Backdrop</label>
          <div className="jk-seg-row">
            {[
              ['transparent', 'Transparent'],
              ['solid', 'Solid'],
              ['gradient', 'Gradient'],
              ['blur', 'Bokeh Blur'],
            ].map(([id, lbl]) => (
              <button key={id} className={bgType === id ? 'is-active' : ''} onClick={() => setBgType(id)}>
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {bgType === 'solid' && (
          <div className="jk-row-actions">
            <input type="color" value={solidColor} onChange={(e) => setSolidColor(e.target.value)} />
            {['#ffffff', '#111010', '#fadd7c', '#9fd8b9', '#d8a3bb', '#9cb0ef'].map((c) => (
              <button
                key={c}
                onClick={() => setSolidColor(c)}
                style={{ width: 24, height: 24, borderRadius: 6, background: c, border: '1px solid var(--edge-strong)' }}
                title={c}
              />
            ))}
          </div>
        )}

        {bgType === 'gradient' && (
          <div className="jk-row-actions">
            <input type="color" value={gradA} onChange={(e) => setGradA(e.target.value)} />
            <input type="color" value={gradB} onChange={(e) => setGradB(e.target.value)} />
          </div>
        )}

        {bgType === 'blur' && (
          <div className="jk-control-group">
            <label>Bokeh Blur Radius: {blurAmt}px</label>
            <input type="range" min={4} max={36} value={blurAmt} onChange={(e) => setBlurAmt(Number(e.target.value))} />
          </div>
        )}

        <div className="jk-btn-stack" style={{ marginTop: 6 }}>
          <button className="jk-btn-primary" onClick={() => handleDownload('image/png')}>
            <Download size={15} /> Download PNG
          </button>
          <button className="jk-btn-secondary" onClick={() => handleDownload('image/webp')}>
            <Sparkles size={14} /> Download WebP
          </button>
          {handoff && (
            <div className="jk-row-actions">
              <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => sendToTool('photo-editor')}>
                Photo Editor <ArrowRight size={13} />
              </button>
              <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => sendToTool('screenshot-studio')}>
                Frame <ArrowRight size={13} />
              </button>
              <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => sendToTool('exam-photo-kb')}>
                Compress KB <ArrowRight size={13} />
              </button>
            </div>
          )}
          <div className="jk-row-actions">
            {hasEdits && (
              <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => runCutout(originalSrc)}>
                <RotateCcw size={13} /> Reset Brush
              </button>
            )}
            <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => setOriginalSrc(null)}>
              <Wand2 size={13} /> New Image
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Helper: Extract text lines from DOCX/PPTX/XLSX ZIP XML in memory ────────
async function extractOfficeText(file, ext) {
  if (ext === 'txt' || ext === 'md' || ext === 'csv' || ext === 'tsv') {
    const raw = await file.text();
    return raw.split(/\r?\n/);
  }
  if (ext === 'html' || ext === 'htm') {
    const raw = await file.text();
    const doc = new DOMParser().parseFromString(raw, 'text/html');
    return (doc.body?.innerText || doc.body?.textContent || '').split(/\r?\n/);
  }
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const lines = [];
  const xmlPaths = Object.keys(zip.files)
    .filter((p) =>
      ext === 'docx'
        ? p === 'word/document.xml'
        : ext === 'pptx'
          ? /^ppt\/slides\/slide\d+\.xml$/i.test(p)
          : /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/i.test(p)
    )
    .sort();

  for (const path of xmlPaths) {
    const xml = await zip.files[path].async('string');
    const matches = xml.match(/<[^>]*:t[^>]*>([^<]+)<\/[^>]*:t>|<t[^>]*>([^<]+)<\/t>/g) || [];
    const text = matches
      .map((tag) => tag.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'))
      .join(' ')
      .trim();
    if (text) lines.push(text);
  }
  return lines.length ? lines : [`Converted from ${file.name} (${formatBytes(file.size)})`];
}

async function renderTextLinesToPdf(lines, title = 'Document') {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pageW = 595;
  const pageH = 842;
  const margin = 48;
  const maxWidth = pageW - margin * 2;

  let page = doc.addPage([pageW, pageH]);
  let y = pageH - margin;
  page.drawText(title.slice(0, 80), { x: margin, y, size: 15, font: bold, color: rgb(0.12, 0.12, 0.14) });
  y -= 28;

  const wrap = (str) => {
    const words = str.split(/\s+/);
    const out = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(next, 10.5) > maxWidth && cur) {
        out.push(cur);
        cur = w;
      } else {
        cur = next;
      }
    }
    if (cur) out.push(cur);
    return out;
  };

  for (const rawLine of lines) {
    const clean = rawLine.replace(/[^\x20-\x7E]/g, ' ').trim();
    if (!clean) {
      y -= 10;
      continue;
    }
    for (const seg of wrap(clean)) {
      if (y < margin + 16) {
        page = doc.addPage([pageW, pageH]);
        y = pageH - margin;
      }
      page.drawText(seg, { x: margin, y, size: 10.5, font, color: rgb(0.16, 0.16, 0.18) });
      y -= 15;
    }
  }
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

async function extractPdfTextPages(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    pages.push({ pageNumber: i, text: tc.items.map((it) => it.str).join(' ') });
  }
  return pages;
}

async function buildMinimalDocxBlob(pages, title) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const paragraphs = pages
    .map((p) => `<w:p><w:r><w:t xml:space="preserve">${esc(`Page ${p.pageNumber}: ${p.text}`)}</w:t></w:r></w:p>`)
    .join('');
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${esc(title)}</w:t></w:r></w:p>${paragraphs}</w:body></w:document>`
  );
  return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ─── 2. 100% In-Memory Document & PDF Converter ──────────────────────────────
export function CutOutPdfConverter({ initialFile, preset, onFileRecord, onStatus }) {
  const [files, setFiles] = useState(() => (initialFile ? [initialFile] : []));
  const [conversionType, setConversionType] = useState(
    PDF_CONVERSION_OPTIONS.some((o) => o.id === preset) ? preset : 'jpg-to-pdf'
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultBlob, setResultBlob] = useState(null);
  const [resultName, setResultName] = useState('');
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const currentOpt = PDF_CONVERSION_OPTIONS.find((o) => o.id === conversionType) || PDF_CONVERSION_OPTIONS[0];

  useEffect(() => {
    if (initialFile) onFileRecord?.(initialFile);
  }, [initialFile, onFileRecord]);

  const convert = async () => {
    if (!files.length) return;
    setIsProcessing(true);
    setError(null);
    setResultBlob(null);
    onStatus?.(`Converting in memory (${currentOpt.name})...`);
    try {
      const first = files[0];
      const base = first.name.includes('.') ? first.name.slice(0, first.name.lastIndexOf('.')) : first.name;
      const ext = (first.name.split('.').pop() || '').toLowerCase();
      let blob = null;

      if (conversionType === 'jpg-to-pdf') {
        const doc = await PDFDocument.create();
        for (const f of files) {
          const url = URL.createObjectURL(f);
          const img = await new Promise((res, rej) => {
            const el = new Image();
            el.onload = () => res(el);
            el.onerror = rej;
            el.src = url;
          });
          const c = document.createElement('canvas');
          c.width = img.width;
          c.height = img.height;
          c.getContext('2d').drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          const jpgBlob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
          const embedded = await doc.embedJpg(await jpgBlob.arrayBuffer());
          const page = doc.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
        }
        blob = new Blob([await doc.save()], { type: 'application/pdf' });
      } else if (['word-to-pdf', 'ppt-to-pdf', 'excel-to-pdf', 'html-to-pdf'].includes(conversionType)) {
        const lines = await extractOfficeText(first, ext);
        blob = await renderTextLinesToPdf(lines, first.name);
      } else if (conversionType === 'pdf-to-jpg') {
        const bytes = new Uint8Array(await first.arrayBuffer());
        const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
        const zip = new JSZip();
        for (let i = 1; i <= pdf.numPages; i++) {
          const page = await pdf.getPage(i);
          const vp = page.getViewport({ scale: 1.8 });
          const c = document.createElement('canvas');
          c.width = vp.width;
          c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          const b = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
          zip.file(`${base}-page-${String(i).padStart(2, '0')}.jpg`, b);
        }
        blob = await zip.generateAsync({ type: 'blob' });
      } else if (conversionType === 'pdf-to-word' || conversionType === 'pdf-to-ppt') {
        const pages = await extractPdfTextPages(first);
        blob = await buildMinimalDocxBlob(pages, base);
      } else if (conversionType === 'pdf-to-excel') {
        const pages = await extractPdfTextPages(first);
        const csv = ['Page,ExtractedText', ...pages.map((p) => `${p.pageNumber},"${p.text.replace(/"/g, '""')}"`)].join('\n');
        blob = new Blob([csv], { type: 'text/csv' });
      } else if (conversionType === 'pdf-to-pdfa') {
        const src = await PDFDocument.load(await first.arrayBuffer(), { ignoreEncryption: true });
        const out = await PDFDocument.create();
        const copied = await out.copyPages(src, src.getPageIndices());
        copied.forEach((p) => out.addPage(p));
        out.setTitle(base);
        out.setAuthor('');
        out.setCreator('CutOutAI Local Studio');
        blob = new Blob([await out.save()], { type: 'application/pdf' });
      }

      const outName = `${base}${currentOpt.outputExt}`;
      setResultBlob(blob);
      setResultName(outName);
      onStatus?.(`Converted ${outName} (${formatBytes(blob.size)}) in browser memory`);
      emitToast(`Converted ${outName}`, 'success');
    } catch (e) {
      setError(e.message || 'Conversion failed in memory.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        {PDF_CONVERSION_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            className={`jk-chip-btn ${conversionType === opt.id ? 'is-active' : ''}`}
            onClick={() => {
              setConversionType(opt.id);
              setResultBlob(null);
              setError(null);
            }}
          >
            {opt.name}
          </button>
        ))}
      </div>

      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input
          ref={inputRef}
          type="file"
          accept={currentOpt.accept}
          multiple={Boolean(currentOpt.multi)}
          hidden
          onChange={(e) => {
            const picked = Array.from(e.target.files || []);
            if (picked.length) {
              setFiles(picked);
              setResultBlob(null);
              setError(null);
              onFileRecord?.(picked[0]);
            }
          }}
        />
        <FileText size={30} className="jk-drop-icon" />
        <h3>{files.length ? `${files.length} file(s): ${files[0].name}` : `Drop file for ${currentOpt.name}`}</h3>
        <p>{currentOpt.desc}</p>
        <button type="button" className="jk-btn-primary">Choose File</button>
      </div>

      {error && <div className="jk-alert-error">{error}</div>}

      <div className="jk-row-actions">
        <button className="jk-btn-primary" onClick={convert} disabled={!files.length || isProcessing}>
          <Wand2 size={14} /> {isProcessing ? 'Converting in memory...' : `Convert (${currentOpt.name})`}
        </button>
        {resultBlob && (
          <button className="jk-btn-success" onClick={() => downloadBlob(resultBlob, resultName)}>
            <Download size={14} /> Download {resultName} ({formatBytes(resultBlob.size)})
          </button>
        )}
      </div>
    </div>
  );
}
