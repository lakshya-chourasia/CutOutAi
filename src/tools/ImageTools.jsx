import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import { Upload, Download, RotateCw, FlipHorizontal, FlipVertical, Copy, Trash2 } from 'lucide-react';
import { downloadBlob, copyText, formatBytes } from '../utils/storage';
import { encodeAnimatedGif } from '../utils/gifEncoder';
import { generateSamplePhotoFile, generateSampleLogoFile } from '../utils/sampleGenerators';

function loadImageEl(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ─── 1. Photo Editor, Cropper & 20+ Effects Studio ────────────────────────────
export function ImageEditorTool({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [fileName, setFileName] = useState(() => (hasInitImg ? initialFile.name.replace(/\.[^.]+$/, '') : 'edited-image'));
  const [rotate, setRotate] = useState(preset === 'rotate' ? 90 : 0);
  const [flipH, setFlipH] = useState(preset === 'flip');
  const [flipV, setFlipV] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturate, setSaturate] = useState(100);
  const [hue, setHue] = useState(preset === 'hue' ? 90 : 0);
  const [blur, setBlur] = useState(preset === 'blur' ? 6 : 0);
  const [gamma, setGamma] = useState(preset === 'gamma' ? 135 : 100);
  const [effect, setEffect] = useState(
    ['grayscale', 'sepia', 'invert', 'duotone', 'posterize', 'threshold', 'pixelate', 'solarize', 'emboss', 'edge', 'sketch', 'halftone', 'sharpen', 'colorize'].includes(preset)
      ? preset
      : preset === 'effects'
        ? 'grayscale'
        : 'none'
  );
  const [cropShape, setCropShape] = useState(preset === 'circle' || preset === 'crop' ? 'circle' : preset === 'rounded' ? 'rounded' : 'rect');
  const [aspect, setAspect] = useState('original');
  const [vignette, setVignette] = useState(preset === 'vignette' ? 50 : 0);
  const [grain, setGrain] = useState(preset === 'grain' ? 30 : 0);
  const [drawMode, setDrawMode] = useState(false);
  const [brushColor, setBrushColor] = useState('#ef4444');
  const [strokes, setStrokes] = useState([]);
  const [drawing, setDrawing] = useState(false);
  const [curStroke, setCurStroke] = useState(null);
  const [exportFmt, setExportFmt] = useState('image/png');
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    setImgSrc(URL.createObjectURL(file));
    setStrokes([]);
    onFileRecord?.(file);
    onStatus?.(`Loaded ${file.name}`);
  };

  useEffect(() => {
    if (hasInitImg) {
      onFileRecord?.(initialFile);
      onStatus?.(`Loaded ${initialFile.name}`);
    }
  }, [hasInitImg, initialFile, onFileRecord, onStatus]);

  useEffect(() => {
    if (!imgSrc) return;
    let cancelled = false;
    loadImageEl(imgSrc).then((img) => {
      if (cancelled || !canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const rad = (rotate * Math.PI) / 180;
      const swap = rotate % 180 !== 0;
      let w = swap ? img.height : img.width;
      let h = swap ? img.width : img.height;

      if (aspect === '1:1') { const m = Math.min(w, h); w = m; h = m; }
      else if (aspect === '16:9') { h = Math.min(h, Math.round((w * 9) / 16)); }
      else if (aspect === '4:3') { h = Math.min(h, Math.round((w * 3) / 4)); }
      else if (aspect === '9:16') { w = Math.min(w, Math.round((h * 9) / 16)); }

      const scale = Math.min(1, 1400 / Math.max(w, h));
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();

      if (cropShape === 'circle') {
        const r = Math.min(canvas.width, canvas.height) / 2;
        ctx.beginPath();
        ctx.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
        ctx.clip();
      } else if (cropShape === 'rounded') {
        const r = Math.min(canvas.width, canvas.height) * 0.08;
        ctx.beginPath();
        ctx.roundRect(0, 0, canvas.width, canvas.height, r);
        ctx.clip();
      }

      const filters = [
        `brightness(${brightness}%)`,
        `contrast(${contrast}%)`,
        `saturate(${saturate}%)`,
        `hue-rotate(${hue}deg)`,
        blur > 0 ? `blur(${blur}px)` : '',
        effect === 'grayscale' ? 'grayscale(100%)' : '',
        effect === 'sepia' ? 'sepia(100%)' : '',
        effect === 'invert' ? 'invert(100%)' : '',
      ].filter(Boolean).join(' ');
      ctx.filter = filters || 'none';

      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate(rad);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, (-img.width * scale) / 2, (-img.height * scale) / 2, img.width * scale, img.height * scale);
      ctx.restore();

      const pixelEffects = ['posterize', 'threshold', 'pixelate', 'solarize', 'duotone', 'emboss', 'edge', 'sketch', 'halftone', 'colorize', 'sharpen'];
      if (pixelEffects.includes(effect) || grain > 0 || gamma !== 100) {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        if (effect === 'pixelate') {
          const block = Math.max(4, Math.round(canvas.width / 60));
          for (let y = 0; y < canvas.height; y += block) {
            for (let x = 0; x < canvas.width; x += block) {
              const i = (y * canvas.width + x) * 4;
              ctx.fillStyle = `rgba(${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3] / 255})`;
              ctx.fillRect(x, y, block, block);
            }
          }
        } else if (effect === 'halftone') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = '#111111';
          const step = Math.max(6, Math.round(canvas.width / 90));
          for (let y = 0; y < canvas.height; y += step) {
            for (let x = 0; x < canvas.width; x += step) {
              const i = (y * canvas.width + x) * 4;
              const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
              const radDot = ((1 - lum) * step) / 2;
              if (radDot > 0.4) {
                ctx.beginPath();
                ctx.arc(x + step / 2, y + step / 2, radDot, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
        } else if (['emboss', 'edge', 'sketch', 'sharpen'].includes(effect)) {
          const copy = new Uint8ClampedArray(d);
          const cw = canvas.width;
          const kernel =
            effect === 'emboss' ? [-2, -1, 0, -1, 1, 1, 0, 1, 2]
            : effect === 'sharpen' ? [0, -1, 0, -1, 5, -1, 0, -1, 0]
            : [-1, -1, -1, -1, 8, -1, -1, -1, -1];
          for (let y = 1; y < canvas.height - 1; y++) {
            for (let x = 1; x < cw - 1; x++) {
              let r = 0, g = 0, b = 0;
              for (let ky = -1; ky <= 1; ky++) {
                for (let kx = -1; kx <= 1; kx++) {
                  const idx = ((y + ky) * cw + (x + kx)) * 4;
                  const k = kernel[(ky + 1) * 3 + (kx + 1)];
                  r += copy[idx] * k;
                  g += copy[idx + 1] * k;
                  b += copy[idx + 2] * k;
                }
              }
              const outIdx = (y * cw + x) * 4;
              if (effect === 'sketch') {
                const v = 255 - Math.min(255, Math.max(0, 0.299 * r + 0.587 * g + 0.114 * b));
                d[outIdx] = d[outIdx + 1] = d[outIdx + 2] = v;
              } else {
                d[outIdx] = Math.min(255, Math.max(0, r));
                d[outIdx + 1] = Math.min(255, Math.max(0, g));
                d[outIdx + 2] = Math.min(255, Math.max(0, b));
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } else {
          const gamPow = 100 / gamma;
          for (let i = 0; i < d.length; i += 4) {
            let r = d[i], g = d[i + 1], b = d[i + 2];
            if (gamma !== 100) {
              r = Math.pow(r / 255, gamPow) * 255;
              g = Math.pow(g / 255, gamPow) * 255;
              b = Math.pow(b / 255, gamPow) * 255;
            }
            if (effect === 'threshold') {
              const v = 0.299 * r + 0.587 * g + 0.114 * b > 128 ? 255 : 0;
              r = g = b = v;
            } else if (effect === 'posterize') {
              r = Math.round(r / 64) * 64;
              g = Math.round(g / 64) * 64;
              b = Math.round(b / 64) * 64;
            } else if (effect === 'solarize') {
              if (r > 128) r = 255 - r;
              if (g > 128) g = 255 - g;
              if (b > 128) b = 255 - b;
            } else if (effect === 'duotone') {
              const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              r = Math.round(24 + lum * 140);
              g = Math.round(16 + lum * 210);
              b = Math.round(70 + lum * 185);
            } else if (effect === 'colorize') {
              const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
              r = Math.round(lum * 220);
              g = Math.round(lum * 160);
              b = Math.round(lum * 255);
            }
            if (grain > 0) {
              const n = (Math.random() - 0.5) * grain * 1.5;
              r = Math.min(255, Math.max(0, r + n));
              g = Math.min(255, Math.max(0, g + n));
              b = Math.min(255, Math.max(0, b + n));
            }
            d[i] = r; d[i + 1] = g; d[i + 2] = b;
          }
          ctx.putImageData(imgData, 0, 0);
        }
      }

      if (vignette > 0) {
        const grad = ctx.createRadialGradient(
          canvas.width / 2, canvas.height / 2, canvas.width * 0.25,
          canvas.width / 2, canvas.height / 2, canvas.width * 0.72
        );
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(0,0,0,${vignette / 100})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // Draw freehand strokes
      const allStrokes = curStroke ? [...strokes, curStroke] : strokes;
      for (const st of allStrokes) {
        ctx.strokeStyle = st.color;
        ctx.lineWidth = Math.max(3, canvas.width * 0.006);
        ctx.lineCap = 'round';
        ctx.beginPath();
        st.pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
        ctx.stroke();
      }
    });
    return () => { cancelled = true; };
  }, [imgSrc, rotate, flipH, flipV, brightness, contrast, saturate, hue, blur, gamma, effect, cropShape, aspect, vignette, grain, strokes, curStroke]);

  const getPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) * canvasRef.current.width) / r.width, ((e.clientY - r.top) * canvasRef.current.height) / r.height];
  };

  const exportImg = () => {
    if (!canvasRef.current) return;
    const ext = exportFmt === 'image/png' ? 'png' : exportFmt === 'image/webp' ? 'webp' : 'jpg';
    canvasRef.current.toBlob((blob) => blob && downloadBlob(blob, `${fileName}-edited.${ext}`), exportFmt, 0.92);
  };

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files[0])} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop an image to edit</h3>
        <p>Crop, rotate, adjust light/gamma, apply 18+ filters, freehand draw &amp; export PNG/JPG/WebP</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            handleFile(await generateSamplePhotoFile());
          }}>Try Sample Photo</button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box jk-checkerboard">
        <canvas
          ref={canvasRef}
          className="jk-canvas-preview"
          style={{ cursor: drawMode ? 'crosshair' : 'default' }}
          onMouseDown={(e) => {
            if (!drawMode) return;
            setDrawing(true);
            setCurStroke({ color: brushColor, pts: [getPt(e)] });
          }}
          onMouseMove={(e) => {
            if (!drawMode || !drawing || !curStroke) return;
            setCurStroke({ ...curStroke, pts: [...curStroke.pts, getPt(e)] });
          }}
          onMouseUp={() => {
            if (drawing && curStroke) setStrokes([...strokes, curStroke]);
            setDrawing(false);
            setCurStroke(null);
          }}
        />
      </div>
      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Quick Look Presets</label>
          <div className="jk-chip-grid">
            <button className="jk-chip-btn" onClick={() => { setBrightness(100); setContrast(100); setSaturate(100); setHue(0); setBlur(0); setGamma(100); setEffect('none'); setVignette(0); setGrain(0); }}>Reset</button>
            <button className="jk-chip-btn" onClick={() => { setBrightness(108); setContrast(118); setSaturate(135); setVignette(20); }}>Vivid</button>
            <button className="jk-chip-btn" onClick={() => { setBrightness(104); setContrast(106); setSaturate(115); setEffect('none'); setVignette(30); }}>Warm</button>
            <button className="jk-chip-btn" onClick={() => { setEffect('grayscale'); setContrast(132); setVignette(45); setGrain(18); }}>Noir</button>
          </div>
        </div>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={() => setRotate((r) => (r + 90) % 360)}><RotateCw size={14} /> 90°</button>
          <button className="jk-btn-secondary" onClick={() => setFlipH(!flipH)}><FlipHorizontal size={14} /></button>
          <button className="jk-btn-secondary" onClick={() => setFlipV(!flipV)}><FlipVertical size={14} /></button>
          <button className={`jk-chip-btn ${drawMode ? 'is-active' : ''}`} onClick={() => setDrawMode(!drawMode)}>Draw</button>
          {drawMode && <input type="color" value={brushColor} onChange={(e) => setBrushColor(e.target.value)} />}
        </div>

        <div className="jk-control-group">
          <label>Crop &amp; Shape</label>
          <div className="jk-seg-row">
            {['original', '1:1', '16:9', '4:3'].map((a) => (
              <button key={a} className={aspect === a ? 'is-active' : ''} onClick={() => setAspect(a)}>{a}</button>
            ))}
          </div>
          <div className="jk-seg-row" style={{ marginTop: 6 }}>
            {['rect', 'rounded', 'circle'].map((s) => (
              <button key={s} className={cropShape === s ? 'is-active' : ''} onClick={() => setCropShape(s)}>{s}</button>
            ))}
          </div>
        </div>

        <div className="jk-control-group">
          <label>Effect Preset (18 filters)</label>
          <select value={effect} onChange={(e) => setEffect(e.target.value)} className="jk-select">
            {['none', 'grayscale', 'sepia', 'invert', 'duotone', 'posterize', 'threshold', 'pixelate', 'solarize', 'emboss', 'edge', 'sketch', 'halftone', 'sharpen', 'colorize'].map((ef) => (
              <option key={ef} value={ef}>{ef.toUpperCase()}</option>
            ))}
          </select>
        </div>

        {[
          ['Brightness', brightness, setBrightness, 20, 200, '%'],
          ['Contrast', contrast, setContrast, 20, 200, '%'],
          ['Saturation', saturate, setSaturate, 0, 200, '%'],
          ['Gamma', gamma, setGamma, 40, 200, '%'],
          ['Hue Shift', hue, setHue, -180, 180, '°'],
          ['Blur', blur, setBlur, 0, 20, 'px'],
          ['Vignette', vignette, setVignette, 0, 90, '%'],
          ['Film Grain', grain, setGrain, 0, 60, ''],
        ].map(([label, val, setter, min, max, unit]) => (
          <div key={label} className="jk-control-group">
            <label>{label}: {val}{unit}</label>
            <input type="range" min={min} max={max} value={val} onChange={(e) => setter(Number(e.target.value))} />
          </div>
        ))}

        <div className="jk-control-group">
          <label>Export Format</label>
          <select value={exportFmt} onChange={(e) => setExportFmt(e.target.value)} className="jk-select">
            <option value="image/png">PNG (Lossless / Transparent)</option>
            <option value="image/jpeg">JPEG</option>
            <option value="image/webp">WebP</option>
          </select>
        </div>

        <div className="jk-btn-stack">
          <button className="jk-btn-primary" onClick={exportImg}><Download size={15} /> Export Image</button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>Change Image</button>
        </div>
      </div>
    </div>
  );
}

// ─── 2. Screenshot Studio (macOS, Windows, Browser, Phone, Laptop) ────────────
export function ScreenshotStudioTool({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [frame, setFrame] = useState(['macos', 'windows', 'browser', 'phone', 'laptop', 'none'].includes(preset) ? preset : 'macos');
  const [padding, setPadding] = useState(48);
  const [radius, setRadius] = useState(14);
  const [bg, setBg] = useState('linear-gradient(135deg, #6366f1, #ec4899)');
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const GRADIENTS = [
    ['Purple Pink', 'linear-gradient(135deg, #6366f1, #ec4899)'],
    ['Ocean', 'linear-gradient(135deg, #0ea5e9, #10b981)'],
    ['Sunset', 'linear-gradient(135deg, #f97316, #db2777)'],
    ['Midnight', 'linear-gradient(135deg, #0f172a, #334155)'],
    ['Mint', 'linear-gradient(135deg, #34d399, #3b82f6)'],
  ];

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    loadImageEl(imgSrc).then((img) => {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const maxW = 1200;
      const scale = Math.min(1, maxW / img.width);
      const iw = Math.round(img.width * scale);
      const ih = Math.round(img.height * scale);
      const topBar = ['macos', 'windows', 'browser'].includes(frame) ? 34 : frame === 'phone' ? 24 : 0;
      const bezel = frame === 'phone' ? 14 : frame === 'laptop' ? 18 : 0;
      const baseH = frame === 'laptop' ? 22 : frame === 'phone' ? 24 : 0;

      canvas.width = iw + bezel * 2 + padding * 2;
      canvas.height = ih + topBar + bezel * 2 + baseH + padding * 2;

      const colors = bg.match(/#[0-9a-fA-F]{6}/g) || ['#6366f1', '#ec4899'];
      const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(1, colors[1] || colors[0]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 18;
      ctx.beginPath();
      ctx.roundRect(padding, padding, iw + bezel * 2, ih + topBar + bezel * 2, frame === 'phone' ? 32 : radius);
      ctx.fillStyle = '#14141f';
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padding + bezel, padding + bezel, iw, ih + topBar, frame === 'phone' ? 20 : radius);
      ctx.clip();

      if (topBar > 0 && frame !== 'phone') {
        ctx.fillStyle = '#181825';
        ctx.fillRect(padding + bezel, padding + bezel, iw, topBar);
        if (frame === 'windows') {
          ctx.fillStyle = '#94a3b8';
          ctx.font = '13px monospace';
          ctx.fillText('—   □   ✕', padding + iw - 76, padding + 21);
        } else {
          ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((c, idx) => {
            ctx.beginPath();
            ctx.arc(padding + 18 + idx * 18, padding + topBar / 2, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = c;
            ctx.fill();
          });
        }
      }
      ctx.drawImage(img, padding + bezel, padding + bezel + topBar, iw, ih);
      ctx.restore();

      if (frame === 'laptop') {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(Math.max(12, padding - 24), padding + ih + bezel * 2, iw + bezel * 2 + 48, 16, 8);
        ctx.fill();
      }
      onStatus?.(`Rendered ${canvas.width}×${canvas.height}px (${frame})`);
    });
  }, [imgSrc, frame, padding, radius, bg, onStatus]);

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setImgSrc(URL.createObjectURL(f)); onFileRecord?.(f); }
        }} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop a screenshot to frame</h3>
        <p>macOS, Windows, Browser, Phone &amp; Laptop frames with gradient backgrounds &amp; shadows</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Screenshot</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePhotoFile('sample-screenshot.png');
            setImgSrc(URL.createObjectURL(f));
            onFileRecord?.(f);
          }}>Try Sample Screenshot</button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box"><canvas ref={canvasRef} className="jk-canvas-preview" /></div>
      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Device / Window Frame</label>
          <div className="jk-chip-grid">
            {['macos', 'windows', 'browser', 'phone', 'laptop', 'none'].map((f) => (
              <button key={f} className={`jk-chip-btn ${frame === f ? 'is-active' : ''}`} onClick={() => setFrame(f)}>{f}</button>
            ))}
          </div>
        </div>
        <div className="jk-control-group">
          <label>Background Gradient</label>
          <div className="jk-chip-grid">
            {GRADIENTS.map(([name, val]) => (
              <button key={name} className={`jk-chip-btn ${bg === val ? 'is-active' : ''}`} onClick={() => setBg(val)}>{name}</button>
            ))}
          </div>
        </div>
        <div className="jk-control-group"><label>Padding: {padding}px</label><input type="range" min={0} max={120} value={padding} onChange={(e) => setPadding(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Corner Radius: {radius}px</label><input type="range" min={0} max={36} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></div>
        <div className="jk-btn-stack">
          <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'screenshot-studio.png'), 'image/png')}>
            <Download size={15} /> Download PNG
          </button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>New Screenshot</button>
        </div>
      </div>
    </div>
  );
}

// ─── 3. Batch Image Compressor, Converter, Resizer & Exact Target KB Solver ───
async function encodeCanvasToBlob(canvas, format, quality) {
  return new Promise((res) => canvas.toBlob(res, format, quality));
}

async function compressToTargetKb(img, initialW, initialH, preferredFormat, targetKb) {
  const targetBytes = Math.max(4, targetKb) * 1024;
  // Lossy encoding is required to reliably hit tight KB targets
  const effectiveFormat = preferredFormat === 'image/png' ? 'image/jpeg' : preferredFormat;
  let w = initialW;
  let h = initialH;
  let bestBlob = null;
  let bestW = w;
  let bestH = h;
  let bestQuality = 0.85;

  for (let pass = 0; pass < 7; pass++) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (effectiveFormat === 'image/jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);

    // Check highest quality first
    const hiBlob = await encodeCanvasToBlob(c, effectiveFormat, 0.94);
    if (hiBlob && hiBlob.size <= targetBytes) {
      return { blob: hiBlob, w, h, format: effectiveFormat, quality: 94 };
    }

    // Binary search quality between 0.08 and 0.94
    let lo = 0.08;
    let hi = 0.94;
    let passBest = null;
    let passQ = lo;
    for (let iter = 0; iter < 7; iter++) {
      const mid = (lo + hi) / 2;
      const b = await encodeCanvasToBlob(c, effectiveFormat, mid);
      if (!b) break;
      if (b.size <= targetBytes) {
        passBest = b;
        passQ = mid;
        lo = mid;
      } else {
        hi = mid;
      }
    }

    if (passBest) {
      return { blob: passBest, w, h, format: effectiveFormat, quality: Math.round(passQ * 100) };
    }

    // Even at minimum quality, still larger than targetBytes -> record lowest and scale down 0.82x
    const minBlob = await encodeCanvasToBlob(c, effectiveFormat, 0.08);
    if (minBlob && (!bestBlob || minBlob.size < bestBlob.size)) {
      bestBlob = minBlob;
      bestW = w;
      bestH = h;
      bestQuality = 0.08;
    }
    if (Math.max(w, h) <= 140) break;
    w = Math.max(80, Math.round(w * 0.82));
    h = Math.max(80, Math.round(h * 0.82));
  }

  return { blob: bestBlob, w: bestW, h: bestH, format: effectiveFormat, quality: Math.round(bestQuality * 100) };
}

async function processBatchFilesAsync(targetFiles, format, quality, maxDim, targetKb = 0) {
  const out = [];
  for (const file of targetFiles) {
    const url = URL.createObjectURL(file);
    const img = await loadImageEl(url);
    let w = img.width;
    let h = img.height;
    if (maxDim > 0 && Math.max(w, h) > maxDim) {
      const s = maxDim / Math.max(w, h);
      w = Math.round(w * s);
      h = Math.round(h * s);
    }

    let blob;
    let finalFmt = format;
    let solvedQuality = quality;
    if (targetKb > 0) {
      const solved = await compressToTargetKb(img, w, h, format, targetKb);
      blob = solved.blob;
      w = solved.w;
      h = solved.h;
      finalFmt = solved.format;
      solvedQuality = solved.quality;
    } else {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (format === 'image/jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      blob = await encodeCanvasToBlob(c, format, quality / 100);
    }

    const ext = finalFmt === 'image/png' ? 'png' : finalFmt === 'image/webp' ? 'webp' : 'jpg';
    const base = file.name.replace(/\.[^.]+$/, '');
    out.push({
      name: `${base}${targetKb > 0 ? `-${targetKb}kb` : ''}.${ext}`,
      origSize: file.size,
      newSize: blob.size,
      blob,
      w,
      h,
      origW: img.width,
      origH: img.height,
      solvedQuality,
      url: URL.createObjectURL(blob),
    });
    URL.revokeObjectURL(url);
  }
  return out;
}

export function ImageBatchTool({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [files, setFiles] = useState(() => (hasInitImg ? [initialFile] : []));
  const [format, setFormat] = useState(
    preset === 'png'
      ? 'image/png'
      : preset === 'jpeg' || preset === 'compress' || preset === 'exam-kb'
        ? 'image/jpeg'
        : 'image/webp'
  );
  const [quality, setQuality] = useState(75);
  const [maxDim, setMaxDim] = useState(preset === 'resize' ? 1280 : 0);
  const [targetKb, setTargetKb] = useState(preset === 'exam-kb' ? 50 : 0);
  const [results, setResults] = useState([]);
  const [origPreview, setOrigPreview] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [compPreview, setCompPreview] = useState(null);
  const [divider, setDivider] = useState(50);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  const processAll = async (targetFiles = files) => {
    if (!targetFiles.length) return;
    setBusy(true);
    const out = await processBatchFilesAsync(targetFiles, format, quality, maxDim, targetKb);
    setResults(out);
    if (out[0]) {
      setOrigPreview(URL.createObjectURL(targetFiles[0]));
      setCompPreview(out[0].url);
    }
    setBusy(false);
    onStatus?.(
      targetKb > 0
        ? `Compressed ${out.length} image(s) to <= ${targetKb} KB locally`
        : `Processed ${out.length} image(s) locally`
    );
  };

  useEffect(() => {
    if (files.length !== 1) return;
    let cancelled = false;
    processBatchFilesAsync(files, format, quality, maxDim, targetKb).then((out) => {
      if (cancelled) return;
      setResults(out);
      if (out[0]) {
        setOrigPreview(URL.createObjectURL(files[0]));
        setCompPreview(out[0].url);
      }
      onStatus?.(
        targetKb > 0
          ? `Solved ${formatBytes(out[0]?.newSize || 0)} for ${targetKb} KB target`
          : `Processed ${out.length} image(s)`
      );
    });
    return () => { cancelled = true; };
  }, [files, format, quality, maxDim, targetKb, onStatus]);

  const downloadZip = async () => {
    const zip = new JSZip();
    results.forEach((r) => zip.file(r.name, r.blob));
    const zBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zBlob, 'images-processed.zip');
  };

  const first = results[0];
  const savingsPct = first ? Math.round((1 - first.newSize / first.origSize) * 100) : 0;

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => {
          const list = Array.from(e.target.files || []);
          setFiles(list);
          setResults([]);
          if (list[0]) setOrigPreview(URL.createObjectURL(list[0]));
          list.forEach((f) => onFileRecord?.(f));
          if (list.length === 1) processAll(list);
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{files.length ? `${files.length} image(s) selected` : 'Drop one or multiple images'}</h3>
        <p>Exact Target KB solver (20 KB / 50 KB / 100 KB for forms &amp; exams), quality slider, max dimensions, EXIF strip &amp; batch ZIP</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-secondary">Select Images</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePhotoFile();
            setFiles([f]);
            setOrigPreview(URL.createObjectURL(f));
            processAll([f]);
          }}>Try Sample Photo</button>
        </div>
      </div>

      {/* Exact Target KB Presets (Signature Exam / Portal Form Compressor) */}
      <div className="jk-card-box">
        <div className="jk-control-group">
          <label>Exact Target File Size (Exam / Visa / Portal Forms)</label>
          <div className="jk-row-actions" style={{ flexWrap: 'wrap' }}>
            {[
              [0, 'Manual Quality'],
              [20, '20 KB'],
              [50, '50 KB'],
              [100, '100 KB'],
              [200, '200 KB'],
              [500, '500 KB'],
            ].map(([kb, label]) => (
              <button
                key={kb}
                type="button"
                className={`jk-chip-btn ${targetKb === kb ? 'is-active' : ''}`}
                onClick={() => {
                  setTargetKb(kb);
                  if (kb > 0 && format === 'image/png') setFormat('image/jpeg');
                }}
              >
                {label}
              </button>
            ))}
            <label className="jk-inline-label" style={{ marginLeft: 4 }}>
              Custom KB:
              <input
                type="number"
                className="jk-input jk-mono"
                style={{ width: 92 }}
                min={0}
                max={10000}
                placeholder="e.g. 50"
                value={targetKb || ''}
                onChange={(e) => {
                  const val = Math.max(0, Number(e.target.value) || 0);
                  setTargetKb(val);
                  if (val > 0 && format === 'image/png') setFormat('image/jpeg');
                }}
              />
            </label>
          </div>
          {targetKb > 0 && (
            <span className="jk-muted">
              Auto-solves optimal quality and gracefully steps down dimensions if needed so output fits under <strong>{targetKb} KB</strong> in browser memory.
            </span>
          )}
        </div>
      </div>

      {origPreview && compPreview && (
        <div className="jk-split-workspace">
          <div className="jk-panel-stack">
            <div style={{ position: 'relative', height: 340, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--edge)' }}>
              <img src={compPreview} alt="Compressed" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', background: 'var(--surface-2)' }} />
              <div style={{ position: 'absolute', inset: 0, width: `${divider}%`, overflow: 'hidden', borderRight: '2px solid var(--yellow)' }}>
                <img src={origPreview} alt="Original" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </div>
            </div>
            <label className="jk-inline-label">Comparison divider: {divider}% <input type="range" min={0} max={100} value={divider} onChange={(e) => setDivider(Number(e.target.value))} style={{ flex: 1 }} /></label>
          </div>
          {first && (
            <div className="jk-card-box jk-controls-col">
              <div className="jk-mini-label">Result</div>
              <div className="jk-kv-card"><span>Original → Output</span><strong>{formatBytes(first.origSize)} → {formatBytes(first.newSize)}</strong></div>
              <div className="jk-kv-card">
                <span>{targetKb > 0 ? `Target (${targetKb} KB)` : 'Savings'}</span>
                <strong>
                  {targetKb > 0
                    ? `${(first.newSize / 1024).toFixed(1)} KB (Q${first.solvedQuality}%)`
                    : savingsPct >= 0 ? `${savingsPct}% smaller` : `${-savingsPct}% larger`}
                </strong>
              </div>
              <div className="jk-kv-card"><span>Dimensions</span><strong>{first.origW}×{first.origH} → {first.w}×{first.h} px</strong></div>
              <p className="jk-muted">Re-encoding strips EXIF metadata, including camera model and GPS coordinates.</p>
              <button className="jk-btn-primary" onClick={() => downloadBlob(first.blob, first.name)}><Download size={14} /> Download</button>
            </div>
          )}
        </div>
      )}

      <div className="jk-controls-row">
        <div className="jk-control-group">
          <label>Output Format</label>
          <select value={format} onChange={(e) => setFormat(e.target.value)} className="jk-select">
            <option value="image/jpeg">JPEG</option>
            <option value="image/webp">WebP</option>
            <option value="image/png" disabled={targetKb > 0}>PNG {targetKb > 0 ? '(Manual mode only)' : ''}</option>
          </select>
        </div>
        <div className="jk-control-group">
          <label>{targetKb > 0 ? 'Quality: Auto-solved for target KB' : `Quality: ${quality}%`}</label>
          <input type="range" min={1} max={100} value={quality} disabled={targetKb > 0} onChange={(e) => setQuality(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Max Dimension</label>
          <select value={maxDim} onChange={(e) => setMaxDim(Number(e.target.value))} className="jk-select">
            <option value={0}>Original Size</option>
            <option value={4096}>4096 px</option>
            <option value={2560}>2560 px</option>
            <option value={1920}>1920 px</option>
            <option value={1280}>1280 px</option>
            <option value={800}>800 px</option>
          </select>
        </div>
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-primary" disabled={!files.length || busy} onClick={() => processAll(files)}>
          {busy ? 'Processing...' : `Process ${files.length || 0} Image(s)`}
        </button>
        {results.length > 1 && <button className="jk-btn-success" onClick={downloadZip}><Download size={15} /> Download All (ZIP)</button>}
      </div>

      {results.length > 1 && (
        <div className="jk-result-list">
          {results.map((r, i) => {
            const pct = Math.round((1 - r.newSize / r.origSize) * 100);
            return (
              <div key={i} className="jk-result-row">
                <div><strong>{r.name}</strong><span className="jk-muted"> · {r.w}×{r.h} · {formatBytes(r.origSize)} → {formatBytes(r.newSize)} ({pct >= 0 ? `-${pct}%` : `+${-pct}%`})</span></div>
                <button className="jk-btn-secondary" onClick={() => downloadBlob(r.blob, r.name)}><Download size={14} /> Save</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── 4. Remove Solid / White / Green Screen Background ────────────────────────
export function ImageChromaTool({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [targetHex, setTargetHex] = useState(preset === 'green' ? '#00ff00' : '#ffffff');
  const [tolerance, setTolerance] = useState(38);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    loadImageEl(imgSrc).then((img) => {
      const c = canvasRef.current;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      c.width = img.width; c.height = img.height;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      const tr = parseInt(targetHex.slice(1, 3), 16);
      const tg = parseInt(targetHex.slice(3, 5), 16);
      const tb = parseInt(targetHex.slice(5, 7), 16);
      const maxDist = tolerance * 2.55;
      for (let i = 0; i < d.length; i += 4) {
        const dist = Math.sqrt((d[i] - tr) ** 2 + (d[i + 1] - tg) ** 2 + (d[i + 2] - tb) ** 2);
        if (dist < maxDist) d[i + 3] = 0;
        else if (dist < maxDist + 24) d[i + 3] = Math.round(((dist - maxDist) / 24) * 255);
      }
      ctx.putImageData(data, 0, 0);
      onStatus?.(`Keyed ${targetHex} at tolerance ${tolerance}%`);
    });
  }, [imgSrc, targetHex, tolerance, onStatus]);

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setImgSrc(URL.createObjectURL(f)); onFileRecord?.(f); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop an image with a solid or white background</h3>
        <p>Great for signatures, logos, product shots &amp; green screens</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose Image</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSampleLogoFile();
            setImgSrc(URL.createObjectURL(f));
            onFileRecord?.(f);
          }}>Try Sample Signature</button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box jk-checkerboard"><canvas ref={canvasRef} className="jk-canvas-preview" /></div>
      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Key Color</label>
          <div className="jk-row-actions">
            <input type="color" value={targetHex} onChange={(e) => setTargetHex(e.target.value)} />
            <button className="jk-chip-btn" onClick={() => setTargetHex('#ffffff')}>White</button>
            <button className="jk-chip-btn" onClick={() => setTargetHex('#00ff00')}>Green</button>
            <button className="jk-chip-btn" onClick={() => setTargetHex('#000000')}>Black</button>
          </div>
        </div>
        <div className="jk-control-group"><label>Tolerance: {tolerance}%</label><input type="range" min={1} max={100} value={tolerance} onChange={(e) => setTolerance(Number(e.target.value))} /></div>
        <div className="jk-btn-stack">
          <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'transparent.png'), 'image/png')}><Download size={15} /> Download PNG</button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>Change Image</button>
        </div>
      </div>
    </div>
  );
}

// ─── 5. Blur & Pixelate Redact Image ──────────────────────────────────────────
export function ImageRedactTool({ toolId, initialFile, onFileRecord }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [mode, setMode] = useState(toolId === 'blur-redact' ? 'blur' : 'pixelate'); // blur | pixelate | black
  const [boxes, setBoxes] = useState([]);
  const [dragBox, setDragBox] = useState(null);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    loadImageEl(imgSrc).then((img) => {
      const c = canvasRef.current;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      c.width = img.width; c.height = img.height;
      ctx.drawImage(img, 0, 0);
      const all = dragBox ? [...boxes, dragBox] : boxes;
      for (const b of all) {
        const x = Math.min(b.x, b.x + b.w), y = Math.min(b.y, b.y + b.h);
        const w = Math.abs(b.w), h = Math.abs(b.h);
        if (w < 3 || h < 3) continue;
        if (b.mode === 'black') {
          ctx.fillStyle = '#000';
          ctx.fillRect(x, y, w, h);
        } else if (b.mode === 'blur') {
          ctx.save();
          ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
          ctx.filter = 'blur(14px)';
          ctx.drawImage(img, 0, 0);
          ctx.restore();
        } else {
          const block = Math.max(8, Math.round(w / 10));
          const data = ctx.getImageData(x, y, w, h).data;
          for (let py = 0; py < h; py += block) {
            for (let px = 0; px < w; px += block) {
              const i = (py * w + px) * 4;
              ctx.fillStyle = `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`;
              ctx.fillRect(x + px, y + py, block, block);
            }
          }
        }
      }
    });
  }, [imgSrc, boxes, dragBox]);

  const getPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) * canvasRef.current.width) / r.width, ((e.clientY - r.top) * canvasRef.current.height) / r.height];
  };

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgSrc(URL.createObjectURL(e.target.files[0]))} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop an image to blur, pixelate, or redact sensitive areas</h3>
        <button type="button" className="jk-btn-primary">Choose Image</button>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        {['pixelate', 'blur', 'black'].map((m) => (
          <button key={m} className={`jk-chip-btn ${mode === m ? 'is-active' : ''}`} onClick={() => setMode(m)}>{m.toUpperCase()}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => setBoxes(boxes.slice(0, -1))}>Undo</button>
        <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'redacted.png'), 'image/png')}><Download size={14} /> Export PNG</button>
        <button className="jk-btn-secondary" onClick={() => { setImgSrc(null); setBoxes([]); }}>New Image</button>
      </div>
      <div className="jk-preview-box">
        <canvas
          ref={canvasRef}
          className="jk-canvas-preview"
          style={{ cursor: 'crosshair' }}
          onMouseDown={(e) => {
            const [x, y] = getPt(e);
            setDragBox({ x, y, w: 0, h: 0, mode });
          }}
          onMouseMove={(e) => {
            if (!dragBox) return;
            const [x, y] = getPt(e);
            setDragBox({ ...dragBox, w: x - dragBox.x, h: y - dragBox.y });
          }}
          onMouseUp={() => {
            if (dragBox) setBoxes([...boxes, dragBox]);
            setDragBox(null);
          }}
        />
      </div>
    </div>
  );
}

// ─── 6. Watermark & Meme Text Maker ───────────────────────────────────────────
export function ImageTextTool({ initialFile, onFileRecord }) {
  const hasInitImg = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [topText, setTopText] = useState('CUTOUT AI');
  const [bottomText, setBottomText] = useState('');
  const [fontSize, setFontSize] = useState(42);
  const [color, setColor] = useState('#ffffff');
  const [opacity, setOpacity] = useState(90);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitImg) onFileRecord?.(initialFile);
  }, [hasInitImg, initialFile, onFileRecord]);

  useEffect(() => {
    if (!imgSrc || !canvasRef.current) return;
    loadImageEl(imgSrc).then((img) => {
      const c = canvasRef.current;
      const ctx = c.getContext('2d');
      c.width = img.width; c.height = img.height;
      ctx.drawImage(img, 0, 0);
      ctx.save();
      ctx.globalAlpha = opacity / 100;
      ctx.font = `700 ${fontSize}px Impact, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(2, fontSize / 12);
      if (topText) { ctx.strokeText(topText, c.width / 2, fontSize + 20); ctx.fillText(topText, c.width / 2, fontSize + 20); }
      if (bottomText) { ctx.strokeText(bottomText, c.width / 2, c.height - 24); ctx.fillText(bottomText, c.width / 2, c.height - 24); }
      ctx.restore();
    });
  }, [imgSrc, topText, bottomText, fontSize, color, opacity]);

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setImgSrc(URL.createObjectURL(f)); onFileRecord?.(f); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop an image to add watermark or meme text</h3>
        <button type="button" className="jk-btn-primary">Choose Image</button>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box"><canvas ref={canvasRef} className="jk-canvas-preview" /></div>
      <div className="jk-controls-col">
        <div className="jk-control-group"><label>Top / Watermark Text</label><input className="jk-input" value={topText} onChange={(e) => setTopText(e.target.value)} /></div>
        <div className="jk-control-group"><label>Bottom Text</label><input className="jk-input" value={bottomText} onChange={(e) => setBottomText(e.target.value)} /></div>
        <div className="jk-control-group"><label>Font Size: {fontSize}px</label><input type="range" min={16} max={120} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Opacity: {opacity}%</label><input type="range" min={10} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Text Color</label><input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></div>
        <div className="jk-btn-stack">
          <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'watermarked.png'), 'image/png')}><Download size={15} /> Export PNG</button>
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>New Image</button>
        </div>
      </div>
    </div>
  );
}

// ─── 7. Image Combiner, Stitcher & Contact Sheet ──────────────────────────────
export function ImageCombineTool({ preset }) {
  const [files, setFiles] = useState([]);
  const [layout, setLayout] = useState(['vertical', 'horizontal', 'grid'].includes(preset) ? preset : 'vertical');
  const [gap, setGap] = useState(12);
  const [cols, setCols] = useState(3);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!files.length || !canvasRef.current) return;
    Promise.all(files.map((f) => loadImageEl(URL.createObjectURL(f)))).then((imgs) => {
      const c = canvasRef.current;
      const ctx = c.getContext('2d');
      if (layout === 'vertical') {
        const w = Math.max(...imgs.map((i) => i.width));
        const h = imgs.reduce((s, i) => s + i.height, 0) + gap * (imgs.length - 1);
        c.width = w; c.height = h;
        let y = 0;
        imgs.forEach((im) => { ctx.drawImage(im, (w - im.width) / 2, y); y += im.height + gap; });
      } else if (layout === 'horizontal') {
        const h = Math.max(...imgs.map((i) => i.height));
        const w = imgs.reduce((s, i) => s + i.width, 0) + gap * (imgs.length - 1);
        c.width = w; c.height = h;
        let x = 0;
        imgs.forEach((im) => { ctx.drawImage(im, x, (h - im.height) / 2); x += im.width + gap; });
      } else {
        const cellW = 320, cellH = 240;
        const rows = Math.ceil(imgs.length / cols);
        c.width = cols * cellW + (cols + 1) * gap;
        c.height = rows * cellH + (rows + 1) * gap;
        ctx.fillStyle = '#111827';
        ctx.fillRect(0, 0, c.width, c.height);
        imgs.forEach((im, idx) => {
          const col = idx % cols, row = Math.floor(idx / cols);
          const x = gap + col * (cellW + gap), y = gap + row * (cellH + gap);
          const s = Math.min(cellW / im.width, cellH / im.height);
          const dw = im.width * s, dh = im.height * s;
          ctx.drawImage(im, x + (cellW - dw) / 2, y + (cellH - dh) / 2, dw, dh);
        });
      }
    });
  }, [files, layout, gap, cols]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{files.length ? `${files.length} images loaded` : 'Select 2+ images to stitch or make a contact sheet'}</h3>
        <button type="button" className="jk-btn-secondary">Choose Images</button>
      </div>
      {files.length > 0 && (
        <>
          <div className="jk-row-actions">
            <button className={`jk-chip-btn ${layout === 'vertical' ? 'is-active' : ''}`} onClick={() => setLayout('vertical')}>Vertical Stitch</button>
            <button className={`jk-chip-btn ${layout === 'horizontal' ? 'is-active' : ''}`} onClick={() => setLayout('horizontal')}>Side by Side</button>
            <button className={`jk-chip-btn ${layout === 'grid' ? 'is-active' : ''}`} onClick={() => setLayout('grid')}>Contact Sheet</button>
            {layout === 'grid' && <label className="jk-inline-label">Cols: <input type="number" className="jk-input" style={{ width: 65 }} min={1} max={8} value={cols} onChange={(e) => setCols(Number(e.target.value))} /></label>}
            <label className="jk-inline-label">Gap: {gap}px <input type="range" min={0} max={60} value={gap} onChange={(e) => setGap(Number(e.target.value))} /></label>
            <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'stitched.png'), 'image/png')}><Download size={14} /> Download</button>
            <button className="jk-btn-secondary" onClick={() => setFiles([])}><Trash2 size={14} /></button>
          </div>
          <div className="jk-preview-box"><canvas ref={canvasRef} className="jk-canvas-preview" /></div>
        </>
      )}
    </div>
  );
}

// ─── 8. Image Splitter (Grid Slicer -> ZIP) ───────────────────────────────────
export function ImageSplitterTool({ initialFile }) {
  const [imgSrc, setImgSrc] = useState(() => (initialFile?.type?.startsWith('image/') ? URL.createObjectURL(initialFile) : null));
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const inputRef = useRef(null);

  const splitAndZip = async () => {
    if (!imgSrc) return;
    const img = await loadImageEl(imgSrc);
    const zip = new JSZip();
    const tw = Math.floor(img.width / cols), th = Math.floor(img.height / rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cv = document.createElement('canvas');
        cv.width = tw; cv.height = th;
        cv.getContext('2d').drawImage(img, c * tw, r * th, tw, th, 0, 0, tw, th);
        const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
        zip.file(`tile_${r + 1}_${c + 1}.png`, blob);
      }
    }
    downloadBlob(await zip.generateAsync({ type: 'blob' }), `split-${rows}x${cols}.zip`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgSrc(URL.createObjectURL(e.target.files[0]))} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Choose Image</button>
        <label className="jk-inline-label">Rows: <input type="number" className="jk-input" style={{ width: 70 }} min={1} max={10} value={rows} onChange={(e) => setRows(Number(e.target.value))} /></label>
        <label className="jk-inline-label">Cols: <input type="number" className="jk-input" style={{ width: 70 }} min={1} max={10} value={cols} onChange={(e) => setCols(Number(e.target.value))} /></label>
        <button className="jk-btn-success" disabled={!imgSrc} onClick={splitAndZip}><Download size={14} /> Split &amp; Download ZIP</button>
      </div>
      {imgSrc && <img src={imgSrc} alt="Grid source" style={{ maxHeight: 280, borderRadius: 10, objectFit: 'contain' }} />}
    </div>
  );
}

// ─── 9. Image Compare & Dimensions ─────────────────────────────────────────────
export function ImageCompareTool() {
  const [imgA, setImgA] = useState(null);
  const [imgB, setImgB] = useState(null);
  const [split, setSplit] = useState(50);
  const refA = useRef(null), refB = useRef(null);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={refA} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgA(URL.createObjectURL(e.target.files[0]))} />
        <input ref={refB} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgB(URL.createObjectURL(e.target.files[0]))} />
        <button className="jk-btn-secondary" onClick={() => refA.current?.click()}><Upload size={14} /> Image A (Left)</button>
        <button className="jk-btn-secondary" onClick={() => refB.current?.click()}><Upload size={14} /> Image B (Right)</button>
        <label className="jk-inline-label">Split: {split}% <input type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))} /></label>
      </div>
      {imgA && imgB && (
        <div style={{ position: 'relative', maxWidth: 680, height: 380, overflow: 'hidden', borderRadius: 12, border: '1px solid var(--edge)' }}>
          <img src={imgB} alt="B" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
          <div style={{ position: 'absolute', inset: 0, width: `${split}%`, overflow: 'hidden', borderRight: '2px solid var(--yellow)' }}>
            <img src={imgA} alt="A" style={{ width: 680, maxWidth: 'none', height: '100%', objectFit: 'contain' }} />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 10. Animated GIF Maker (Images -> GIF) ────────────────────────────────────
export function ImageGifTool() {
  const [files, setFiles] = useState([]);
  const [fps, setFps] = useState(6);
  const [width, setWidth] = useState(400);
  const [gifUrl, setGifUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const buildGif = async () => {
    if (files.length < 2) return;
    setBusy(true);
    try {
      const imgs = await Promise.all(files.map((f) => loadImageEl(URL.createObjectURL(f))));
      const h = Math.max(40, Math.round((imgs[0].height / imgs[0].width) * width));
      const c = document.createElement('canvas');
      c.width = width; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const frames = imgs.map((im) => {
        ctx.clearRect(0, 0, width, h);
        ctx.drawImage(im, 0, 0, width, h);
        return ctx.getImageData(0, 0, width, h);
      });
      const blob = encodeAnimatedGif(frames, width, h, Math.round(1000 / fps));
      setGifUrl(URL.createObjectURL(blob));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Select 2+ Images ({files.length})</button>
        <label className="jk-inline-label">FPS: {fps} <input type="range" min={1} max={20} value={fps} onChange={(e) => setFps(Number(e.target.value))} /></label>
        <label className="jk-inline-label">Width: <input type="number" className="jk-input" style={{ width: 90 }} value={width} onChange={(e) => setWidth(Number(e.target.value))} /></label>
        <button className="jk-btn-primary" disabled={files.length < 2 || busy} onClick={buildGif}>{busy ? 'Encoding GIF...' : 'Create Animated GIF'}</button>
        {gifUrl && <a href={gifUrl} download="animated.gif" className="jk-btn-success"><Download size={14} /> Download GIF</a>}
      </div>
      {gifUrl && <img src={gifUrl} alt="Animated GIF" style={{ maxWidth: 420, borderRadius: 12, border: '1px solid var(--edge)' }} />}
    </div>
  );
}

// ─── 11. Image to ASCII Art ───────────────────────────────────────────────────
export function ImageAsciiTool({ initialFile }) {
  const [ascii, setAscii] = useState('');
  const [cols, setCols] = useState(80);
  const [imgSrc, setImgSrc] = useState(() => (initialFile?.type?.startsWith('image/') ? URL.createObjectURL(initialFile) : null));
  const inputRef = useRef(null);

  useEffect(() => {
    if (!imgSrc) return;
    loadImageEl(imgSrc).then((img) => {
      const chars = '@%#*+=-:. ';
      const rows = Math.max(10, Math.round((img.height / img.width) * cols * 0.5));
      const c = document.createElement('canvas');
      c.width = cols; c.height = rows;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, cols, rows);
      const d = ctx.getImageData(0, 0, cols, rows).data;
      let out = '';
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 4;
          const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
          out += chars[Math.min(chars.length - 1, Math.floor(lum * chars.length))];
        }
        out += '\n';
      }
      setAscii(out);
    });
  }, [imgSrc, cols]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgSrc(URL.createObjectURL(e.target.files[0]))} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Choose Image</button>
        <label className="jk-inline-label">Width: {cols} chars <input type="range" min={40} max={140} value={cols} onChange={(e) => setCols(Number(e.target.value))} /></label>
        {ascii && <button className="jk-btn-secondary" onClick={() => copyText(ascii)}><Copy size={14} /> Copy ASCII</button>}
      </div>
      {ascii && <pre className="jk-ascii-box">{ascii}</pre>}
    </div>
  );
}

// ─── 12. Color Extractor / Palette from Image ─────────────────────────────────
export function ImagePaletteTool({ initialFile }) {
  const [palette, setPalette] = useState([]);
  const [imgSrc, setImgSrc] = useState(() => (initialFile?.type?.startsWith('image/') ? URL.createObjectURL(initialFile) : null));
  const inputRef = useRef(null);

  useEffect(() => {
    if (!imgSrc) return;
    loadImageEl(imgSrc).then((img) => {
      const c = document.createElement('canvas');
      c.width = 48; c.height = 48;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, 48, 48);
      const d = ctx.getImageData(0, 0, 48, 48).data;
      const buckets = {};
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        const r = Math.round(d[i] / 24) * 24;
        const g = Math.round(d[i + 1] / 24) * 24;
        const b = Math.round(d[i + 2] / 24) * 24;
        const hex = `#${[r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
        buckets[hex] = (buckets[hex] || 0) + 1;
      }
      setPalette(Object.entries(buckets).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([hex]) => hex));
    });
  }, [imgSrc]);

  return (
    <div className="jk-panel-stack">
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setImgSrc(URL.createObjectURL(e.target.files[0]))} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Upload Image</button>
      {imgSrc && <img src={imgSrc} alt="Source" style={{ maxHeight: 240, borderRadius: 12, objectFit: 'contain' }} />}
      {palette.length > 0 && (
        <div className="jk-swatch-grid">
          {palette.map((hex) => (
            <button key={hex} className="jk-swatch-card" onClick={() => copyText(hex)}>
              <div className="jk-swatch-color" style={{ background: hex }} />
              <span>{hex.toUpperCase()}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 13. Favicon & App Icon Generator (Image or Emoji/Letter + ZIP) ───────────
export function ImageFaviconTool() {
  const [emoji, setEmoji] = useState('✦');
  const [bg, setBg] = useState('#7c3aed');
  const [fg, setFg] = useState('#ffffff');
  const [srcImg, setSrcImg] = useState(null);
  const inputRef = useRef(null);

  const renderSizeBlob = async (size) => {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    if (srcImg) {
      const im = await loadImageEl(srcImg);
      ctx.drawImage(im, 0, 0, size, size);
    } else {
      ctx.beginPath(); ctx.roundRect(0, 0, size, size, size * 0.22);
      ctx.fillStyle = bg; ctx.fill();
      ctx.fillStyle = fg;
      ctx.font = `700 ${Math.round(size * 0.56)}px sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(emoji || '✦', size / 2, size / 2 + size * 0.04);
    }
    return new Promise((res) => c.toBlob(res, 'image/png'));
  };

  const downloadZip = async () => {
    const zip = new JSZip();
    for (const s of [16, 32, 64, 192, 512]) zip.file(`favicon-${s}x${s}.png`, await renderSizeBlob(s));
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'app-icons.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Letter / Emoji</label><input className="jk-input" value={emoji} maxLength={4} onChange={(e) => { setSrcImg(null); setEmoji(e.target.value); }} /></div>
        <div className="jk-control-group"><label>Background</label><input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></div>
        <div className="jk-control-group"><label>Text Color</label><input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></div>
      </div>
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && setSrcImg(URL.createObjectURL(e.target.files[0]))} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Or Upload Image</button>
        {[16, 32, 64, 192, 512].map((s) => (
          <button key={s} className="jk-btn-secondary" onClick={async () => downloadBlob(await renderSizeBlob(s), `favicon-${s}x${s}.png`)}><Download size={14} /> {s}×{s}</button>
        ))}
        <button className="jk-btn-primary" onClick={downloadZip}><Download size={14} /> All (ZIP)</button>
      </div>
    </div>
  );
}

// ─── 14. Image to Base64 & Placeholder ────────────────────────────────────────
export function ImageBase64Tool({ initialFile }) {
  const [b64, setB64] = useState('');
  const [w, setW] = useState(800);
  const [h, setH] = useState(450);
  const [bg, setBg] = useState('#1c1c30');
  const inputRef = useRef(null);

  const readB64 = (file) => {
    const reader = new FileReader();
    reader.onload = () => setB64(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (initialFile?.type?.startsWith('image/')) readB64(initialFile);
  }, [initialFile]);

  const genPlaceholder = () => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#94a3b8';
    ctx.font = `600 ${Math.max(18, Math.round(w / 18))}px monospace`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(`${w} × ${h}`, w / 2, h / 2);
    c.toBlob((b) => b && downloadBlob(b, `placeholder-${w}x${h}.png`), 'image/png');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files[0] && readB64(e.target.files[0])} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Image → Base64</button>
        {b64 && <button className="jk-btn-secondary" onClick={() => copyText(b64)}><Copy size={14} /> Copy Data URL</button>}
      </div>
      {b64 && <textarea className="jk-textarea jk-mono" rows={5} readOnly value={b64} />}
      <hr className="jk-divider" />
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Placeholder Width</label><input type="number" className="jk-input" value={w} onChange={(e) => setW(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Height</label><input type="number" className="jk-input" value={h} onChange={(e) => setH(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Color</label><input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></div>
      </div>
      <button className="jk-btn-secondary" style={{ width: 'fit-content' }} onClick={genPlaceholder}><Download size={14} /> Generate Placeholder PNG</button>
    </div>
  );
}
