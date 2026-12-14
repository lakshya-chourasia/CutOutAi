import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Upload,
  Download,
  Copy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Plus,
  Trash2,
  Eye,
  Grid3X3,
} from 'lucide-react';
import { downloadBlob, copyText, formatBytes, emitToast } from '../utils/storage';
import { generateSamplePhotoFile } from '../utils/sampleGenerators';

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ─── 1. Passport & ID Photo Sheet Maker ───────────────────────────────────────
const PASSPORT_PRESETS = [
  { id: 'in-uk-eu', label: 'India / UK / EU (35 × 45 mm)', wMm: 35, hMm: 45 },
  { id: 'us', label: 'US Passport / Visa (51 × 51 mm / 2×2 in)', wMm: 50.8, hMm: 50.8 },
  { id: 'pan', label: 'India PAN / Exam (25 × 35 mm)', wMm: 25, hMm: 35 },
  { id: 'schengen', label: 'Schengen / JP (35 × 45 mm)', wMm: 35, hMm: 45 },
  { id: 'id-card', label: 'Wallet / ID Badge (54 × 85 mm)', wMm: 54, hMm: 85 },
];

const PAPER_PRESETS = [
  { id: '4x6', label: '4 × 6 in (Photo Print)', wMm: 152.4, hMm: 101.6 },
  { id: 'a4', label: 'A4 (210 × 297 mm)', wMm: 210, hMm: 297 },
  { id: 'letter', label: 'US Letter (215.9 × 279.4 mm)', wMm: 215.9, hMm: 279.4 },
];

export function PassportSheetTool({ initialFile, onFileRecord, onStatus }) {
  const hasInit = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInit ? URL.createObjectURL(initialFile) : null));
  const [photoPresetId, setPhotoPresetId] = useState('in-uk-eu');
  const [paperPresetId, setPaperPresetId] = useState('4x6');
  const [gapMm, setGapMm] = useState(3);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [cutGuides, setCutGuides] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const photoPreset = PASSPORT_PRESETS.find((p) => p.id === photoPresetId) || PASSPORT_PRESETS[0];
  const paperPreset = PAPER_PRESETS.find((p) => p.id === paperPresetId) || PAPER_PRESETS[0];

  const layoutStats = useMemo(() => {
    const margin = 6;
    const availW = paperPreset.wMm - margin * 2;
    const availH = paperPreset.hMm - margin * 2;
    const cols = Math.max(1, Math.floor((availW + gapMm) / (photoPreset.wMm + gapMm)));
    const rows = Math.max(1, Math.floor((availH + gapMm) / (photoPreset.hMm + gapMm)));
    return { cols, rows, total: cols * rows };
  }, [photoPreset, paperPreset, gapMm]);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImgSrc(URL.createObjectURL(file));
    onFileRecord?.(file);
  };

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    let active = true;
    const dpi = 300;
    const mmToPx = (mm) => Math.round((mm / 25.4) * dpi);

    loadImageElement(imgSrc).then((img) => {
      if (!active || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const sheetW = mmToPx(paperPreset.wMm);
      const sheetH = mmToPx(paperPreset.hMm);
      canvas.width = sheetW;
      canvas.height = sheetH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, sheetW, sheetH);

      const cellW = mmToPx(photoPreset.wMm);
      const cellH = mmToPx(photoPreset.hMm);
      const gapPx = mmToPx(gapMm);
      const { cols, rows } = layoutStats;
      const gridW = cols * cellW + (cols - 1) * gapPx;
      const gridH = rows * cellH + (rows - 1) * gapPx;
      const startX = Math.floor((sheetW - gridW) / 2);
      const startY = Math.floor((sheetH - gridH) / 2);

      // Compute cover crop for photo
      const targetAspect = cellW / cellH;
      const srcAspect = img.naturalWidth / img.naturalHeight;
      let sw = img.naturalWidth;
      let sh = img.naturalHeight;
      if (srcAspect > targetAspect) {
        sw = sh * targetAspect;
      } else {
        sh = sw / targetAspect;
      }
      sw /= zoom;
      sh /= zoom;
      const sx = (img.naturalWidth - sw) / 2;
      const sy = Math.max(0, Math.min(img.naturalHeight - sh, (img.naturalHeight - sh) / 2 + (offsetY / 100) * sh));

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = startX + c * (cellW + gapPx);
          const y = startY + r * (cellH + gapPx);
          ctx.drawImage(img, sx, sy, sw, sh, x, y, cellW, cellH);
          if (cutGuides) {
            ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            ctx.strokeRect(x, y, cellW, cellH);
            ctx.setLineDash([]);
          }
        }
      }
      onStatus?.(`300 DPI sheet ready: ${cols}×${rows} (${cols * rows} photos) on ${paperPreset.label}`);
    });
    return () => { active = false; };
  }, [imgSrc, photoPreset, paperPreset, gapMm, bgColor, cutGuides, zoom, offsetY, layoutStats, onStatus]);

  const exportPng = () => {
    canvasRef.current?.toBlob((b) => {
      if (b) downloadBlob(b, `passport-sheet-${photoPreset.id}-${paperPreset.id}-300dpi.png`);
    }, 'image/png');
  };

  const exportPdf = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.96));
    if (!blob) return;
    const pdf = await PDFDocument.create();
    const wPt = (paperPreset.wMm / 25.4) * 72;
    const hPt = (paperPreset.hMm / 25.4) * 72;
    const page = pdf.addPage([wPt, hPt]);
    const jpg = await pdf.embedJpg(await blob.arrayBuffer());
    page.drawImage(jpg, { x: 0, y: 0, width: wPt, height: hPt });
    const bytes = await pdf.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `passport-sheet-${paperPreset.id}.pdf`);
  };

  if (!imgSrc) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop a portrait photo to build a printable ID sheet</h3>
        <p>Auto-tiles 300 DPI passport, visa, and exam photos onto 4×6, A4, or Letter with cut guides</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Portrait</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePhotoFile('portrait-passport.png'));
            }}
          >
            Try Sample Portrait
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div className="jk-preview-box" style={{ minHeight: 380, padding: 16 }}>
          <canvas ref={canvasRef} className="jk-canvas-preview" style={{ maxHeight: 460, boxShadow: '0 8px 24px rgba(0,0,0,0.28)' }} />
        </div>
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Copies per Sheet</span><strong>{layoutStats.total} ({layoutStats.cols} × {layoutStats.rows})</strong></div>
          <div className="jk-kv-card"><span>Print Resolution</span><strong>300 DPI</strong></div>
          <div className="jk-kv-card"><span>Photo Size</span><strong>{photoPreset.wMm} × {photoPreset.hMm} mm</strong></div>
          <div className="jk-kv-card"><span>Paper</span><strong>{paperPreset.id.toUpperCase()}</strong></div>
        </div>
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Photo Size Standard</label>
          <select className="jk-select" value={photoPresetId} onChange={(e) => setPhotoPresetId(e.target.value)}>
            {PASSPORT_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div className="jk-control-group">
          <label>Print Paper Size</label>
          <select className="jk-select" value={paperPresetId} onChange={(e) => setPaperPresetId(e.target.value)}>
            {PAPER_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <div className="jk-control-group">
          <label>Face Zoom: {zoom.toFixed(2)}×</label>
          <input type="range" min={1} max={2.2} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Vertical Framing: {offsetY > 0 ? `+${offsetY}` : offsetY}%</label>
          <input type="range" min={-35} max={35} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Gap Between Photos: {gapMm} mm</label>
          <input type="range" min={0} max={10} value={gapMm} onChange={(e) => setGapMm(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Sheet Background</label>
          <div className="jk-row-actions">
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
            <label className="jk-check-row">
              <input type="checkbox" checked={cutGuides} onChange={(e) => setCutGuides(e.target.checked)} />
              Dashed Cut Guides
            </label>
          </div>
        </div>
        <div className="jk-btn-stack" style={{ marginTop: 8 }}>
          <button className="jk-btn-primary" onClick={exportPng}><Download size={14} /> Download 300 DPI PNG</button>
          <button className="jk-btn-secondary" onClick={exportPdf}><Grid3X3 size={14} /> Download Print PDF</button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>Change Photo</button>
        </div>
      </div>
    </div>
  );
}

// ─── 2. Image Upscaler & Detail Sharpener ─────────────────────────────────────
export function ImageUpscalerTool({ initialFile, onFileRecord, onStatus }) {
  const hasInit = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInit ? URL.createObjectURL(initialFile) : null));
  const [fileName, setFileName] = useState(() => (hasInit ? initialFile.name.replace(/\.[^.]+$/, '') : 'upscaled'));
  const [scale, setScale] = useState(2);
  const [sharpen, setSharpen] = useState(45);
  const [denoise, setDenoise] = useState(10);
  const [splitPos, setSplitPos] = useState(50);
  const [dims, setDims] = useState({ inW: 0, inH: 0, outW: 0, outH: 0 });
  const [dragging, setDragging] = useState(false);
  const outCanvasRef = useRef(null);
  const inputRef = useRef(null);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    setImgSrc(URL.createObjectURL(file));
    onFileRecord?.(file);
  };

  useEffect(() => {
    if (!imgSrc || !outCanvasRef.current) return;
    let active = true;
    loadImageElement(imgSrc).then((img) => {
      if (!active || !outCanvasRef.current) return;
      const inW = img.naturalWidth;
      const inH = img.naturalHeight;
      const maxDim = 4096;
      let outW = Math.round(inW * scale);
      let outH = Math.round(inH * scale);
      if (Math.max(outW, outH) > maxDim) {
        const k = maxDim / Math.max(outW, outH);
        outW = Math.round(outW * k);
        outH = Math.round(outH * k);
      }

      const canvas = outCanvasRef.current;
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (denoise > 0) {
        ctx.filter = `blur(${(denoise / 100) * 0.9}px)`;
      }
      ctx.drawImage(img, 0, 0, outW, outH);
      ctx.filter = 'none';

      // Unsharp-mask detail enhancement pass
      if (sharpen > 0) {
        const amount = (sharpen / 100) * 1.4;
        const srcData = ctx.getImageData(0, 0, outW, outH);
        const s = srcData.data;
        const out = new Uint8ClampedArray(s);
        for (let y = 1; y < outH - 1; y++) {
          for (let x = 1; x < outW - 1; x++) {
            const idx = (y * outW + x) * 4;
            for (let ch = 0; ch < 3; ch++) {
              const c = s[idx + ch];
              const avg =
                (s[idx - 4 + ch] +
                  s[idx + 4 + ch] +
                  s[idx - outW * 4 + ch] +
                  s[idx + outW * 4 + ch]) *
                0.25;
              out[idx + ch] = Math.max(0, Math.min(255, c + (c - avg) * amount));
            }
          }
        }
        ctx.putImageData(new ImageData(out, outW, outH), 0, 0);
      }

      setDims({ inW, inH, outW, outH });
      onStatus?.(`Upscaled ${inW}×${inH} → ${outW}×${outH}px locally`);
    });
    return () => { active = false; };
  }, [imgSrc, scale, sharpen, denoise, onStatus]);

  const exportFile = (mime) => {
    outCanvasRef.current?.toBlob((b) => {
      if (b) downloadBlob(b, `${fileName}-${scale}x.${mime === 'image/webp' ? 'webp' : 'png'}`);
    }, mime, 0.95);
  };

  if (!imgSrc) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop an image to upscale 2×–4× locally</h3>
        <p>High-quality resampling with adaptive unsharp-mask detail sharpening &amp; before/after split</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePhotoFile('sample-lowres.png'));
            }}
          >
            Try Sample Image
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div className="jk-preview-box" style={{ position: 'relative', minHeight: 360 }}>
          <div style={{ position: 'relative', width: '100%', height: 360, overflow: 'hidden', borderRadius: 10 }}>
            <canvas ref={outCanvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
            <div style={{ position: 'absolute', inset: 0, width: `${splitPos}%`, overflow: 'hidden', borderRight: '2px solid var(--accent)' }}>
              <img src={imgSrc} alt="Original" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
            </div>
          </div>
        </div>
        <label className="jk-inline-label">
          Before / After Split: {splitPos}%
          <input type="range" min={5} max={95} value={splitPos} onChange={(e) => setSplitPos(Number(e.target.value))} style={{ flex: 1 }} />
        </label>
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Original</span><strong>{dims.inW} × {dims.inH} px</strong></div>
          <div className="jk-kv-card"><span>Upscaled</span><strong>{dims.outW} × {dims.outH} px</strong></div>
          <div className="jk-kv-card"><span>Factor</span><strong>{scale}×</strong></div>
        </div>
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Upscale Factor</label>
          <div className="jk-seg-row">
            {[2, 3, 4].map((s) => (
              <button key={s} className={scale === s ? 'is-active' : ''} onClick={() => setScale(s)}>{s}×</button>
            ))}
          </div>
        </div>
        <div className="jk-control-group">
          <label>Detail Sharpening: {sharpen}%</label>
          <input type="range" min={0} max={100} value={sharpen} onChange={(e) => setSharpen(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Pre-Denoise Smooth: {denoise}%</label>
          <input type="range" min={0} max={100} value={denoise} onChange={(e) => setDenoise(Number(e.target.value))} />
        </div>
        <div className="jk-btn-stack" style={{ marginTop: 8 }}>
          <button className="jk-btn-primary" onClick={() => exportFile('image/png')}><Download size={14} /> Download Upscaled PNG</button>
          <button className="jk-btn-secondary" onClick={() => exportFile('image/webp')}><Sparkles size={14} /> Download WebP</button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>New Image</button>
        </div>
      </div>
    </div>
  );
}

// ─── 3. EXIF & Camera Metadata Inspector + One-Click Stripper ─────────────────
const EXIF_TAG_NAMES = {
  0x010f: 'Camera Make',
  0x0110: 'Camera Model',
  0x0112: 'Orientation',
  0x0131: 'Software',
  0x0132: 'Date Modified',
  0x013b: 'Artist',
  0x8298: 'Copyright',
  0x829a: 'Exposure Time',
  0x829d: 'F-Number',
  0x8827: 'ISO Speed',
  0x9003: 'Date Taken',
  0x920a: 'Focal Length',
  0xa434: 'Lens Model',
};

function parseExifFromBuffer(buffer) {
  const view = new DataView(buffer);
  const tags = [];
  let hasGps = false;

  // JPEG APP1 EXIF parsing
  if (view.byteLength > 12 && view.getUint16(0, false) === 0xffd8) {
    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break;
      const size = view.getUint16(offset, false);
      if (marker === 0xffe1 && offset + 8 < view.byteLength) {
        const hdr = String.fromCharCode(
          view.getUint8(offset + 2),
          view.getUint8(offset + 3),
          view.getUint8(offset + 4),
          view.getUint8(offset + 5)
        );
        if (hdr === 'Exif') {
          const tiffStart = offset + 8;
          const little = view.getUint16(tiffStart, false) === 0x4949;
          const ifdOffset = view.getUint32(tiffStart + 4, little);
          const readIfd = (start) => {
            if (start + 2 >= view.byteLength) return;
            const entries = view.getUint16(start, little);
            for (let i = 0; i < entries; i++) {
              const entry = start + 2 + i * 12;
              if (entry + 12 > view.byteLength) break;
              const tagId = view.getUint16(entry, little);
              const type = view.getUint16(entry + 2, little);
              const count = view.getUint32(entry + 4, little);
              const valOffset = tiffStart + view.getUint32(entry + 8, little);
              if (tagId === 0x8769) {
                readIfd(valOffset);
                continue;
              }
              if (tagId === 0x8825) {
                hasGps = true;
                tags.push({ key: 'GPS Data', value: 'Present in EXIF header (recommend stripping)' });
                continue;
              }
              const name = EXIF_TAG_NAMES[tagId];
              if (!name) continue;
              if (type === 2 && count > 0) {
                const strStart = count <= 4 ? entry + 8 : valOffset;
                let s = '';
                for (let k = 0; k < Math.min(count - 1, 80) && strStart + k < view.byteLength; k++) {
                  const ch = view.getUint8(strStart + k);
                  if (ch === 0) break;
                  s += String.fromCharCode(ch);
                }
                if (s.trim()) tags.push({ key: name, value: s.trim() });
              } else if (type === 3) {
                tags.push({ key: name, value: String(view.getUint16(entry + 8, little)) });
              } else if (type === 5 && valOffset + 8 <= view.byteLength) {
                const num = view.getUint32(valOffset, little);
                const den = view.getUint32(valOffset + 4, little) || 1;
                tags.push({ key: name, value: tagId === 0x829a ? `${num}/${den} s` : `${(num / den).toFixed(2)}` });
              }
            }
          };
          readIfd(tiffStart + ifdOffset);
        }
      }
      offset += size;
    }
  }

  // PNG tEXt chunks
  if (view.byteLength > 24 && view.getUint32(0, false) === 0x89504e47) {
    let pos = 8;
    while (pos + 8 < view.byteLength) {
      const len = view.getUint32(pos, false);
      const chunkType = String.fromCharCode(
        view.getUint8(pos + 4),
        view.getUint8(pos + 5),
        view.getUint8(pos + 6),
        view.getUint8(pos + 7)
      );
      if (chunkType === 'tEXt' && pos + 8 + len <= view.byteLength) {
        const bytes = new Uint8Array(buffer, pos + 8, Math.min(len, 240));
        const str = new TextDecoder().decode(bytes);
        const [k, v] = str.split('\0');
        if (k && v) tags.push({ key: `PNG:${k}`, value: v });
      }
      pos += 12 + len;
    }
  }

  return { tags, hasGps };
}

export function ExifInspectorTool({ initialFile, onFileRecord, onStatus }) {
  const [info, setInfo] = useState(null);
  const [srcUrl, setSrcUrl] = useState(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const inspectFile = useCallback(async (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    onFileRecord?.(file);
    const url = URL.createObjectURL(file);
    setSrcUrl(url);
    const [buf, img] = await Promise.all([file.arrayBuffer(), loadImageElement(url)]);
    const { tags, hasGps } = parseExifFromBuffer(buf);
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    const g = gcd(img.naturalWidth, img.naturalHeight) || 1;
    setInfo({
      file,
      width: img.naturalWidth,
      height: img.naturalHeight,
      megapixels: ((img.naturalWidth * img.naturalHeight) / 1e6).toFixed(2),
      ratio: `${img.naturalWidth / g}:${img.naturalHeight / g}`,
      tags,
      hasGps,
    });
    onStatus?.(`Inspected ${file.name} (${tags.length} embedded metadata tags found)`);
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (initialFile?.type?.startsWith('image/')) {
      let active = true;
      Promise.resolve().then(() => { if (active) inspectFile(initialFile); });
      return () => { active = false; };
    }
    return undefined;
  }, [initialFile, inspectFile]);

  const stripAndDownload = async () => {
    if (!srcUrl || !info) return;
    const img = await loadImageElement(srcUrl);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext('2d').drawImage(img, 0, 0);
    const mime = info.file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    c.toBlob((b) => {
      if (b) {
        downloadBlob(b, `clean-${info.file.name}`);
        emitToast('Stripped all EXIF & GPS metadata', 'success');
      }
    }, mime, 0.94);
  };

  if (!info) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); inspectFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => inspectFile(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop any JPG, PNG, or WebP to inspect EXIF &amp; camera data</h3>
        <p>Reads binary APP1 EXIF camera tags, GPS indicators, PNG text chunks, and strips metadata in one click</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              inspectFile(await generateSamplePhotoFile('camera-sample.png'));
            }}
          >
            Try Sample Image
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <div className="jk-preview-box" style={{ minHeight: 240 }}>
          <img src={srcUrl} alt={info.file.name} className="jk-canvas-preview" style={{ maxHeight: 240 }} />
        </div>
        <div className="jk-panel-stack">
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Dimensions</span><strong>{info.width} × {info.height} px</strong></div>
            <div className="jk-kv-card"><span>Aspect Ratio</span><strong>{info.ratio}</strong></div>
            <div className="jk-kv-card"><span>Megapixels</span><strong>{info.megapixels} MP</strong></div>
            <div className="jk-kv-card"><span>File Size</span><strong>{formatBytes(info.file.size)}</strong></div>
            <div className="jk-kv-card"><span>MIME Type</span><strong>{info.file.type}</strong></div>
            <div className="jk-kv-card"><span>GPS Status</span><strong>{info.hasGps ? 'GPS Present' : 'No GPS Found'}</strong></div>
          </div>
          <div className="jk-row-actions">
            <button className="jk-btn-primary" onClick={stripAndDownload}>
              <ShieldCheck size={14} /> Strip All Metadata &amp; Download Clean Copy
            </button>
            <button className="jk-btn-secondary" onClick={() => setInfo(null)}>Inspect Another</button>
          </div>
        </div>
      </div>

      <div className="jk-table-wrap">
        <table className="jk-table">
          <thead><tr><th>Metadata Field</th><th>Value</th></tr></thead>
          <tbody>
            {info.tags.length === 0 ? (
              <tr><td colSpan={2} className="jk-muted">No embedded EXIF/camera tags found — this image is already clean of camera metadata.</td></tr>
            ) : (
              info.tags.map((t, idx) => (
                <tr key={`${t.key}-${idx}`}><td><strong>{t.key}</strong></td><td className="jk-mono">{t.value}</td></tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── 4. Local Font Inspector & Pairing Studio ─────────────────────────────────
const BUILTIN_FONTS = [
  'Bricolage Grotesque',
  'Plus Jakarta Sans',
  'JetBrains Mono',
  'Georgia',
  'system-ui',
];

export function FontInspectorTool({ onStatus }) {
  const [loadedFonts, setLoadedFonts] = useState([]);
  const [headingFont, setHeadingFont] = useState('Bricolage Grotesque');
  const [bodyFont, setBodyFont] = useState('Plus Jakarta Sans');
  const [sampleHeading, setSampleHeading] = useState('Precision typography built for clarity.');
  const [sampleBody, setSampleBody] = useState('Inspect local TTF, OTF, WOFF, and WOFF2 font files right in your browser memory. Test optical sizes, tracking, weights, and pairing contrast before shipping.');
  const [sizePx, setSizePx] = useState(42);
  const [weight, setWeight] = useState(700);
  const [tracking, setTracking] = useState(-0.02);
  const [lineHeight, setLineHeight] = useState(1.15);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadFontFile = async (file) => {
    if (!file) return;
    try {
      const family = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
      const buf = await file.arrayBuffer();
      const face = new FontFace(family, buf);
      const loaded = await face.load();
      document.fonts.add(loaded);
      setLoadedFonts((prev) => [
        { family, fileName: file.name, size: file.size, ext: file.name.split('.').pop().toLowerCase() },
        ...prev.filter((f) => f.family !== family),
      ]);
      setHeadingFont(family);
      onStatus?.(`Loaded local font "${family}" (${formatBytes(file.size)})`);
    } catch (e) {
      onStatus?.(`Could not load font: ${e.message}`);
    }
  };

  const allFonts = [...loadedFonts.map((f) => f.family), ...BUILTIN_FONTS];

  const cssSnippet = `font-family: '${headingFont}', sans-serif;\nfont-size: ${sizePx}px;\nfont-weight: ${weight};\nletter-spacing: ${tracking}em;\nline-height: ${lineHeight};`;

  return (
    <div className="jk-panel-stack">
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        style={{ padding: 20 }}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFontFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={(e) => loadFontFile(e.target.files?.[0])} />
        <Upload size={22} className="jk-drop-icon" />
        <h3>Drop any .TTF, .OTF, .WOFF, or .WOFF2 font file</h3>
        <p>Loads locally via the browser FontFace API — or test built-in studio pairings below</p>
      </div>

      <div className="jk-split-2">
        <div className="jk-controls-col">
          <div className="jk-control-group">
            <label>Heading Font</label>
            <select className="jk-select" value={headingFont} onChange={(e) => setHeadingFont(e.target.value)}>
              {allFonts.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div className="jk-control-group">
            <label>Body Pairing Font</label>
            <select className="jk-select" value={bodyFont} onChange={(e) => setBodyFont(e.target.value)}>
              {allFonts.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div className="jk-control-group">
            <label>Heading Size: {sizePx}px</label>
            <input type="range" min={18} max={84} value={sizePx} onChange={(e) => setSizePx(Number(e.target.value))} />
          </div>
          <div className="jk-control-group">
            <label>Weight: {weight}</label>
            <input type="range" min={300} max={900} step={100} value={weight} onChange={(e) => setWeight(Number(e.target.value))} />
          </div>
          <div className="jk-control-group">
            <label>Tracking: {tracking}em</label>
            <input type="range" min={-0.06} max={0.12} step={0.005} value={tracking} onChange={(e) => setTracking(Number(e.target.value))} />
          </div>
          <div className="jk-control-group">
            <label>Line Height: {lineHeight}</label>
            <input type="range" min={0.95} max={1.8} step={0.05} value={lineHeight} onChange={(e) => setLineHeight(Number(e.target.value))} />
          </div>
        </div>

        <div className="jk-card-box jk-panel-stack" style={{ justifyContent: 'space-between' }}>
          <div>
            <input
              className="jk-input"
              style={{ marginBottom: 12 }}
              value={sampleHeading}
              onChange={(e) => setSampleHeading(e.target.value)}
            />
            <div
              style={{
                fontFamily: `'${headingFont}', sans-serif`,
                fontSize: sizePx,
                fontWeight: weight,
                letterSpacing: `${tracking}em`,
                lineHeight,
                color: 'var(--ink)',
                marginBottom: 16,
              }}
            >
              {sampleHeading}
            </div>
            <p style={{ fontFamily: `'${bodyFont}', sans-serif`, fontSize: 15, lineHeight: 1.65, color: 'var(--ink-2)' }}>
              {sampleBody}
            </p>
            <textarea
              className="jk-textarea"
              rows={2}
              style={{ marginTop: 12 }}
              value={sampleBody}
              onChange={(e) => setSampleBody(e.target.value)}
            />
          </div>
          <div style={{ fontFamily: `'${headingFont}', sans-serif`, fontSize: 16, color: 'var(--ink-3)', letterSpacing: '0.06em', borderTop: '1px solid var(--edge)', paddingTop: 12 }}>
            ABCDEFGHIJKLMNOPQRSTUVWXYZ · abcdefghijklmnopqrstuvwxyz · 0123456789
          </div>
        </div>
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-primary" onClick={() => copyText(cssSnippet)}><Copy size={14} /> Copy Typography CSS</button>
      </div>
      <pre className="jk-code-out jk-mono">{cssSnippet}</pre>
    </div>
  );
}

// ─── 5. Mesh Gradient Studio (PNG + SVG Export) ───────────────────────────────
const MESH_PRESETS = [
  { name: 'Obsidian Cobalt', bg: '#0b0f1f', orbs: [{ x: 18, y: 24, r: 58, color: '#6366f1' }, { x: 82, y: 20, r: 52, color: '#38bdf8' }, { x: 66, y: 82, r: 56, color: '#a855f7' }, { x: 22, y: 80, r: 48, color: '#0ea5e9' }] },
  { name: 'Aurora Mint', bg: '#081718', orbs: [{ x: 24, y: 30, r: 55, color: '#10b981' }, { x: 78, y: 26, r: 55, color: '#06b6d4' }, { x: 52, y: 78, r: 60, color: '#3b82f6' }, { x: 15, y: 82, r: 44, color: '#84cc16' }] },
  { name: 'Sunset Studio', bg: '#1c1018', orbs: [{ x: 20, y: 25, r: 56, color: '#fb7185' }, { x: 80, y: 22, r: 58, color: '#f59e0b' }, { x: 55, y: 80, r: 58, color: '#ec4899' }, { x: 85, y: 82, r: 45, color: '#8b5cf6' }] },
  { name: 'Alabaster Pastel', bg: '#f6f7fa', orbs: [{ x: 22, y: 26, r: 55, color: '#c7d2fe' }, { x: 78, y: 24, r: 54, color: '#fbcfe8' }, { x: 64, y: 78, r: 56, color: '#bae6fd' }, { x: 20, y: 80, r: 50, color: '#bbf7d0' }] },
];

export function MeshGradientTool({ onStatus }) {
  const [bg, setBg] = useState('#0b0f1f');
  const [orbs, setOrbs] = useState(() => MESH_PRESETS[0].orbs.map((o, i) => ({ id: i + 1, ...o })));
  const canvasRef = useRef(null);

  const renderMeshToCanvas = useCallback((canvas, w, h) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    orbs.forEach((orb) => {
      const cx = (orb.x / 100) * w;
      const cy = (orb.y / 100) * h;
      const rad = (orb.r / 100) * Math.max(w, h);
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, orb.color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    });
  }, [bg, orbs]);

  useEffect(() => {
    if (canvasRef.current) renderMeshToCanvas(canvasRef.current, 960, 540);
  }, [renderMeshToCanvas]);

  const buildSvg = () => {
    const defs = orbs
      .map(
        (o, idx) =>
          `<radialGradient id="g${idx}" cx="${o.x}%" cy="${o.y}%" r="${o.r}%"><stop offset="0%" stop-color="${o.color}" stop-opacity="0.95"/><stop offset="100%" stop-color="${o.color}" stop-opacity="0"/></radialGradient>`
      )
      .join('');
    const rects = orbs.map((_, idx) => `<rect width="1920" height="1080" fill="url(#g${idx})"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><defs>${defs}</defs><rect width="1920" height="1080" fill="${bg}"/>${rects}</svg>`;
  };

  const exportPng = () => {
    const c = document.createElement('canvas');
    renderMeshToCanvas(c, 1920, 1080);
    c.toBlob((b) => b && downloadBlob(b, 'mesh-gradient-1920x1080.png'), 'image/png');
    onStatus?.('Exported 1920×1080 mesh gradient PNG');
  };

  const exportSvg = () => {
    downloadBlob(new Blob([buildSvg()], { type: 'image/svg+xml' }), 'mesh-gradient.svg');
    onStatus?.('Exported scalable mesh gradient SVG');
  };

  const randomize = () => {
    const palette = ['#6366f1', '#38bdf8', '#10b981', '#f472b6', '#f59e0b', '#a855f7', '#fb7185', '#14b8a6'];
    setOrbs((prev) =>
      prev.map((o) => ({
        ...o,
        x: Math.round(12 + Math.random() * 76),
        y: Math.round(12 + Math.random() * 76),
        r: Math.round(42 + Math.random() * 26),
        color: palette[Math.floor(Math.random() * palette.length)],
      }))
    );
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-preview-box" style={{ padding: 0, overflow: 'hidden', borderRadius: 16 }}>
        <canvas ref={canvasRef} style={{ width: '100%', height: 280, objectFit: 'cover', display: 'block' }} />
      </div>

      <div className="jk-row-actions">
        <label className="jk-inline-label">Base <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
        <button className="jk-btn-secondary" onClick={randomize}><RefreshCw size={14} /> Randomize</button>
        <button
          className="jk-btn-secondary"
          disabled={orbs.length >= 6}
          onClick={() => setOrbs((prev) => [...prev, { id: Date.now(), x: 50, y: 50, r: 48, color: '#f472b6' }])}
        >
          <Plus size={14} /> Add Orb ({orbs.length}/6)
        </button>
        <button className="jk-btn-secondary" onClick={() => copyText(buildSvg())}><Copy size={14} /> Copy SVG</button>
        <button className="jk-btn-secondary" onClick={exportSvg}><Download size={14} /> Export SVG</button>
        <button className="jk-btn-primary" onClick={exportPng}><Download size={14} /> Export 1080p PNG</button>
      </div>

      <div className="jk-row-actions">
        {MESH_PRESETS.map((p) => (
          <button
            key={p.name}
            className="jk-chip-btn"
            onClick={() => {
              setBg(p.bg);
              setOrbs(p.orbs.map((o, i) => ({ id: Date.now() + i, ...o })));
            }}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="jk-result-list">
        {orbs.map((orb, idx) => (
          <div key={orb.id} className="jk-result-row">
            <div className="jk-row-actions" style={{ flex: 1 }}>
              <input type="color" value={orb.color} onChange={(e) => setOrbs((p) => p.map((o) => (o.id === orb.id ? { ...o, color: e.target.value } : o)))} />
              <label className="jk-inline-label">X {orb.x}% <input type="range" min={0} max={100} value={orb.x} onChange={(e) => setOrbs((p) => p.map((o) => (o.id === orb.id ? { ...o, x: Number(e.target.value) } : o)))} /></label>
              <label className="jk-inline-label">Y {orb.y}% <input type="range" min={0} max={100} value={orb.y} onChange={(e) => setOrbs((p) => p.map((o) => (o.id === orb.id ? { ...o, y: Number(e.target.value) } : o)))} /></label>
              <label className="jk-inline-label">Radius {orb.r}% <input type="range" min={20} max={90} value={orb.r} onChange={(e) => setOrbs((p) => p.map((o) => (o.id === orb.id ? { ...o, r: Number(e.target.value) } : o)))} /></label>
            </div>
            {orbs.length > 2 && (
              <button className="jk-icon-btn" onClick={() => setOrbs((p) => p.filter((o) => o.id !== orb.id))} aria-label={`Remove orb ${idx + 1}`}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 6. Color Blindness Image Simulator ───────────────────────────────────────
const CB_MATRICES = {
  protanopia: {
    label: 'Protanopia (Red-blind)',
    m: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  },
  deuteranopia: {
    label: 'Deuteranopia (Green-blind)',
    m: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  },
  tritanopia: {
    label: 'Tritanopia (Blue-blind)',
    m: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  },
  protanomaly: {
    label: 'Protanomaly (Weak red)',
    m: [0.817, 0.183, 0, 0.333, 0.667, 0, 0, 0.125, 0.875],
  },
  deuteranomaly: {
    label: 'Deuteranomaly (Weak green)',
    m: [0.8, 0.2, 0, 0.258, 0.742, 0, 0, 0.142, 0.858],
  },
  achromatopsia: {
    label: 'Achromatopsia (Monochrome)',
    m: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
  },
};

export function ColorBlindImageSimTool({ initialFile, onFileRecord, onStatus }) {
  const hasInit = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInit ? URL.createObjectURL(initialFile) : null));
  const [mode, setMode] = useState('deuteranopia');
  const [dragging, setDragging] = useState(false);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImgSrc(URL.createObjectURL(file));
    onFileRecord?.(file);
  };

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    let active = true;
    loadImageElement(imgSrc).then((img) => {
      if (!active || !canvasRef.current) return;
      const c = canvasRef.current;
      const max = 1400;
      const ratio = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      c.width = Math.round(img.naturalWidth * ratio);
      c.height = Math.round(img.naturalHeight * ratio);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const d = imgData.data;
      const m = CB_MATRICES[mode].m;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        d[i] = Math.min(255, r * m[0] + g * m[1] + b * m[2]);
        d[i + 1] = Math.min(255, r * m[3] + g * m[4] + b * m[5]);
        d[i + 2] = Math.min(255, r * m[6] + g * m[7] + b * m[8]);
      }
      ctx.putImageData(imgData, 0, 0);
      onStatus?.(`Simulating ${CB_MATRICES[mode].label}`);
    });
    return () => { active = false; };
  }, [imgSrc, mode, onStatus]);

  if (!imgSrc) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files?.[0])} />
        <Eye size={28} className="jk-drop-icon" />
        <h3>Drop any UI screenshot, chart, or image</h3>
        <p>Preview Protanopia, Deuteranopia, Tritanopia &amp; Achromatopsia side by side in real time</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePhotoFile('color-chart-sample.png'));
            }}
          >
            Try Sample Image
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {Object.entries(CB_MATRICES).map(([k, v]) => (
          <button key={k} className={`jk-chip-btn ${mode === k ? 'is-active' : ''}`} onClick={() => setMode(k)}>
            {v.label}
          </button>
        ))}
      </div>

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Original</label>
          <div className="jk-preview-box" style={{ minHeight: 300 }}>
            <img src={imgSrc} alt="Original" className="jk-canvas-preview" style={{ maxHeight: 320 }} />
          </div>
        </div>
        <div className="jk-panel-stack">
          <label className="jk-mini-label">{CB_MATRICES[mode].label}</label>
          <div className="jk-preview-box" style={{ minHeight: 300 }}>
            <canvas ref={canvasRef} className="jk-canvas-preview" style={{ maxHeight: 320 }} />
          </div>
        </div>
      </div>

      <div className="jk-row-actions">
        <button
          className="jk-btn-primary"
          onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, `sim-${mode}.png`), 'image/png')}
        >
          <Download size={14} /> Download Simulated PNG
        </button>
        <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>Change Image</button>
      </div>
    </div>
  );
}
