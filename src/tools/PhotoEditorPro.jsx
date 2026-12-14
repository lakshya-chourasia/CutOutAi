import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Download,
  Undo2,
  Redo2,
  RotateCcw,
  RotateCw,
  FlipHorizontal,
  FlipVertical,
  Crop,
  Sliders,
  Sparkles,
  Type,
  Square,
  Circle,
  ArrowUpRight,
  Minus,
  Paintbrush,
  Eraser,
  Frame,
  Layers,
  ImagePlus,
  MousePointer,
  Eye,
  ZoomIn,
  ZoomOut,
  Copy,
  X,
  Lock,
  Unlock,
  Trash2,
  ArrowUp,
  ArrowDown,
  Wand2,
  EyeOff,
  Columns2,
} from 'lucide-react';
import { downloadBlob, formatBytes, emitToast } from '../utils/storage';
import { generateSamplePhotoFile } from '../utils/sampleGenerators';

const DEFAULT_ADJ = {
  exposure: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  blur: 0,
  vignette: 0,
  grain: 0,
};

const FILTER_PRESETS = [
  { id: 'original', name: 'Original', adj: {} },
  { id: 'cinematic', name: 'Cinematic', adj: { contrast: 18, shadows: -12, temperature: -8, saturation: 12, vignette: 24 } },
  { id: 'warm', name: 'Warm', adj: { temperature: 28, saturation: 14, brightness: 6 } },
  { id: 'cool', name: 'Cool', adj: { temperature: -28, tint: 8, contrast: 10 } },
  { id: 'vintage', name: 'Vintage', adj: { contrast: -10, saturation: -20, temperature: 22, grain: 22, vignette: 28 } },
  { id: 'noir', name: 'Noir', adj: { saturation: -100, contrast: 34, vignette: 45, grain: 16 } },
  { id: 'fade', name: 'Fade', adj: { contrast: -22, brightness: 12, shadows: 24, saturation: -16 } },
  { id: 'dramatic', name: 'Dramatic', adj: { contrast: 32, highlights: -24, shadows: -18, saturation: 18, vignette: 35 } },
  { id: 'mono', name: 'Mono', adj: { saturation: -100, contrast: 10 } },
  { id: 'sepia', name: 'Sepia', adj: { temperature: 36, saturation: -40, contrast: 8 } },
  { id: 'film', name: 'Film', adj: { contrast: 12, grain: 26, temperature: 10, shadows: 8 } },
  { id: 'matte', name: 'Matte', adj: { contrast: -14, shadows: 28, highlights: -16, vignette: 18 } },
];

const PIXEL_EFFECTS = [
  'none', 'grayscale', 'sepia', 'invert', 'duotone', 'posterize',
  'threshold', 'emboss', 'edge', 'sketch', 'halftone', 'pixelate', 'solarize', 'colorize',
];

const FONT_MAP = {
  Sans: 'Inter, system-ui, sans-serif',
  Serif: 'Georgia, serif',
  Mono: 'ui-monospace, monospace',
  Rounded: 'ui-rounded, "Nunito", sans-serif',
  Condensed: '"Arial Narrow", sans-serif',
  Handwritten: 'cursive',
};

const WEIGHT_MAP = { Regular: 400, Semibold: 600, Bold: 700, Heavy: 800 };

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

export default function PhotoEditorPro({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInit = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInit ? URL.createObjectURL(initialFile) : null));
  const [origImg, setOrigImg] = useState(null);
  const [fileName, setFileName] = useState(() => (hasInit ? initialFile.name.replace(/\.[^.]+$/, '') : 'photo'));

  // Active studio tool
  const [activeTool, setActiveTool] = useState(
    preset === 'crop' || preset === 'rotate' || preset === 'flip' ? 'crop'
      : ['effects', 'grayscale', 'sepia', 'invert', 'duotone', 'posterize', 'threshold', 'emboss', 'edge', 'sketch', 'halftone', 'pixelate', 'solarize', 'colorize'].includes(preset) ? 'filters'
      : ['vignette', 'grain', 'blur', 'gamma', 'hue', 'sharpen'].includes(preset) ? 'adjust'
      : preset === 'circle' || preset === 'rounded' ? 'frame'
      : 'adjust'
  );

  // Transform state
  const [aspect, setAspect] = useState('Free');
  const [rotate90, setRotate90] = useState(preset === 'rotate' ? 90 : 0);
  const [flipH, setFlipH] = useState(preset === 'flip');
  const [flipV, setFlipV] = useState(false);
  const [straighten, setStraighten] = useState(0);
  const [perspV, setPerspV] = useState(0);
  const [perspH, setPerspH] = useState(0);

  // 13 Adjustments + Filter + Pixel Effect
  const [adj, setAdj] = useState(() => ({
    ...DEFAULT_ADJ,
    blur: preset === 'blur' ? 20 : 0,
    vignette: preset === 'vignette' ? 45 : 0,
    grain: preset === 'grain' ? 30 : 0,
    sharpness: preset === 'sharpen' ? 45 : 0,
  }));
  const [activePreset, setActivePreset] = useState('original');
  const [pixelEffect, setPixelEffect] = useState(
    PIXEL_EFFECTS.includes(preset) ? preset : 'none'
  );

  // Frame & Border
  const [frameStyle, setFrameStyle] = useState(
    preset === 'circle' || preset === 'rounded' ? 'border' : 'none'
  );
  const [cornerRadius, setCornerRadius] = useState(preset === 'circle' ? 50 : preset === 'rounded' ? 12 : 0);
  const [borderColor, setBorderColor] = useState('#ffffff');
  const [polaroidCaption, setPolaroidCaption] = useState('CutOutAI · 2026');

  // Layers (brush, shape, text, image)
  const [layers, setLayers] = useState([]);
  const [history, setHistory] = useState({ past: [], future: [] });

  // Brush / Shape / Text tool settings
  const [brushColor, setBrushColor] = useState('#ffd43b');
  const [brushSize, setBrushSize] = useState(16);
  const [shapeFill, setShapeFill] = useState(false);
  const [shapeStroke, setShapeStroke] = useState(true);
  const [shapeColor, setShapeColor] = useState('#ff4d4f');
  const [shapeWidth, setShapeWidth] = useState(8);
  const [shapeRadius, setShapeRadius] = useState(12);

  const [textVal, setTextVal] = useState('CutOutAI');
  const [textFont, setTextFont] = useState('Sans');
  const [textWeight, setTextWeight] = useState('Bold');
  const [textColor, setTextColor] = useState('#ffffff');
  const [textAlign, setTextAlign] = useState('Center');
  const [textItalic, setTextItalic] = useState(false);
  const [textShadow, setTextShadow] = useState(true);
  const [textBg, setTextBg] = useState(false);
  const [textOutline, setTextOutline] = useState(false);
  const [textSize, setTextSize] = useState(48);

  // View & UI state
  const [zoom, setZoom] = useState('fit'); // 'fit' or number %
  const [compareOrig, setCompareOrig] = useState(false);
  const [splitCompare, setSplitCompare] = useState(false);
  const [splitPct, setSplitPct] = useState(50);
  const [selectedLayerId, setSelectedLayerId] = useState(null);
  const [dragLayer, setDragLayer] = useState(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [expFormat, setExpFormat] = useState('image/png');
  const [expQuality, setExpQuality] = useState(92);
  const [expWidth, setExpWidth] = useState(960);
  const [expHeight, setExpHeight] = useState(640);
  const [expLock, setExpLock] = useState(true);
  const [estBytes, setEstBytes] = useState(0);

  // Drawing interaction
  const [drawing, setDrawing] = useState(false);
  const [curDraft, setCurDraft] = useState(null);

  const canvasRef = useRef(null);
  const inputRef = useRef(null);
  const layerImgRef = useRef(null);

  const loadFile = useCallback((file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setFileName(file.name.replace(/\.[^.]+$/, ''));
    const url = URL.createObjectURL(file);
    setImgSrc(url);
    setLayers([]);
    setHistory({ past: [], future: [] });
    onFileRecord?.(file);
    onStatus?.(`Loaded ${file.name}`);
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (!imgSrc) return;
    let cancelled = false;
    loadImg(imgSrc).then((im) => {
      if (cancelled) return;
      setOrigImg(im);
      setExpWidth(im.width);
      setExpHeight(im.height);
    });
    return () => { cancelled = true; };
  }, [imgSrc]);

  useEffect(() => {
    if (hasInit) {
      onFileRecord?.(initialFile);
      onStatus?.(`Loaded ${initialFile.name}`);
    }
  }, [hasInit, initialFile, onFileRecord, onStatus]);

  const commitLayers = useCallback((nextLayers) => {
    setLayers((prev) => {
      setHistory((h) => ({ past: [...h.past.slice(-20), prev], future: [] }));
      return nextLayers;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.past.length) return h;
      const prev = h.past[h.past.length - 1];
      setLayers(prev);
      return { past: h.past.slice(0, -1), future: [layers, ...h.future] };
    });
  }, [layers]);

  const redo = useCallback(() => {
    setHistory((h) => {
      if (!h.future.length) return h;
      const next = h.future[0];
      setLayers(next);
      return { past: [...h.past, layers], future: h.future.slice(1) };
    });
  }, [layers]);

  useEffect(() => {
    if (!imgSrc) return undefined;
    const onKey = (e) => {
      const el = document.activeElement;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedLayerId) {
        e.preventDefault();
        commitLayers(layers.filter((l) => l.id !== selectedLayerId));
        setSelectedLayerId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [imgSrc, undo, redo, selectedLayerId, layers, commitLayers]);

  const applyAutoEnhance = () => {
    setAdj((prev) => ({
      ...prev,
      exposure: 6,
      contrast: 14,
      highlights: -10,
      shadows: 12,
      vibrance: 16,
      sharpness: 18,
    }));
    emitToast('Applied Auto Enhance');
  };

  const renderToCanvas = useCallback((targetCanvas, maxSize = 1400, forceOrig = false) => {
    if (!origImg || !targetCanvas) return;
    const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });

    const swap = rotate90 % 180 !== 0;
    let w = swap ? origImg.height : origImg.width;
    let h = swap ? origImg.width : origImg.height;

    if (aspect === '1:1') { const m = Math.min(w, h); w = m; h = m; }
    else if (aspect === '4:3') h = Math.min(h, Math.round((w * 3) / 4));
    else if (aspect === '3:2') h = Math.min(h, Math.round((w * 2) / 3));
    else if (aspect === '16:9') h = Math.min(h, Math.round((w * 9) / 16));
    else if (aspect === '4:5') w = Math.min(w, Math.round((h * 4) / 5));
    else if (aspect === '9:16') w = Math.min(w, Math.round((h * 9) / 16));

    const scale = maxSize > 0 ? Math.min(1, maxSize / Math.max(w, h)) : 1;
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const framePad = frameStyle === 'polaroid' ? Math.round(cw * 0.045) : frameStyle === 'border' ? Math.round(cw * 0.028) : 0;
    const bottomExtra = frameStyle === 'polaroid' ? Math.round(cw * 0.12) : 0;

    targetCanvas.width = cw + framePad * 2;
    targetCanvas.height = ch + framePad * 2 + bottomExtra;
    ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);

    if (framePad > 0) {
      ctx.fillStyle = borderColor;
      ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
      if (frameStyle === 'polaroid' && polaroidCaption.trim()) {
        ctx.fillStyle = '#2a2723';
        ctx.font = `600 ${Math.max(14, Math.round(cw * 0.032))}px Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.fillText(polaroidCaption, targetCanvas.width / 2, targetCanvas.height - bottomExtra * 0.42);
        ctx.textAlign = 'left';
      }
    }

    ctx.save();
    if (cornerRadius > 0) {
      const r = (Math.min(cw, ch) * cornerRadius) / 100;
      ctx.beginPath();
      ctx.roundRect(framePad, framePad, cw, ch, r);
      ctx.clip();
    } else if (framePad > 0) {
      ctx.beginPath();
      ctx.rect(framePad, framePad, cw, ch);
      ctx.clip();
    }

    if (forceOrig) {
      ctx.drawImage(origImg, framePad, framePad, cw, ch);
      ctx.restore();
      return;
    }

    const totalB = Math.max(10, 100 + adj.brightness + adj.exposure * 0.65 + adj.shadows * 0.18 - adj.highlights * 0.1);
    const totalC = Math.max(10, 100 + adj.contrast + adj.highlights * 0.15);
    const totalS = Math.max(0, 100 + adj.saturation + adj.vibrance * 0.6);
    const filters = [
      `brightness(${totalB}%)`,
      `contrast(${totalC}%)`,
      `saturate(${totalS}%)`,
      adj.blur > 0 ? `blur(${(adj.blur / 5).toFixed(1)}px)` : '',
      pixelEffect === 'grayscale' ? 'grayscale(100%)' : '',
      pixelEffect === 'sepia' ? 'sepia(100%)' : '',
      pixelEffect === 'invert' ? 'invert(100%)' : '',
    ].filter(Boolean).join(' ');
    ctx.filter = filters || 'none';

    ctx.translate(framePad + cw / 2, framePad + ch / 2);
    ctx.rotate(((rotate90 + straighten) * Math.PI) / 180);
    ctx.transform(1, perspV / 400, perspH / 400, 1, 0, 0);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    const extraScale = straighten !== 0 ? 1 + Math.abs(straighten) * 0.018 : 1;
    ctx.drawImage(
      origImg,
      (-origImg.width * scale * extraScale) / 2,
      (-origImg.height * scale * extraScale) / 2,
      origImg.width * scale * extraScale,
      origImg.height * scale * extraScale
    );
    ctx.restore();

    // Temperature, Tint, Sharpness, Grain & Pixel Effects
    const needPixelPass =
      adj.temperature !== 0 || adj.tint !== 0 || adj.grain > 0 || adj.sharpness > 0 ||
      ['posterize', 'threshold', 'pixelate', 'solarize', 'duotone', 'emboss', 'edge', 'sketch', 'halftone', 'colorize'].includes(pixelEffect);

    if (needPixelPass) {
      const imgData = ctx.getImageData(framePad, framePad, cw, ch);
      const d = imgData.data;

      if (pixelEffect === 'pixelate') {
        const block = Math.max(4, Math.round(cw / 56));
        for (let y = 0; y < ch; y += block) {
          for (let x = 0; x < cw; x += block) {
            const i = (y * cw + x) * 4;
            ctx.fillStyle = `rgba(${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3] / 255})`;
            ctx.fillRect(framePad + x, framePad + y, block, block);
          }
        }
      } else if (pixelEffect === 'halftone') {
        ctx.fillStyle = '#fff';
        ctx.fillRect(framePad, framePad, cw, ch);
        ctx.fillStyle = '#111';
        const step = Math.max(6, Math.round(cw / 84));
        for (let y = 0; y < ch; y += step) {
          for (let x = 0; x < cw; x += step) {
            const i = (y * cw + x) * 4;
            const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
            const r = ((1 - lum) * step) / 2;
            if (r > 0.4) {
              ctx.beginPath();
              ctx.arc(framePad + x + step / 2, framePad + y + step / 2, r, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      } else {
        if (['emboss', 'edge', 'sketch'].includes(pixelEffect) || adj.sharpness > 0) {
          const copy = new Uint8ClampedArray(d);
          const sAmt = adj.sharpness / 100;
          const kernel =
            pixelEffect === 'emboss' ? [-2, -1, 0, -1, 1, 1, 0, 1, 2]
            : pixelEffect === 'edge' || pixelEffect === 'sketch' ? [-1, -1, -1, -1, 8, -1, -1, -1, -1]
            : [0, -sAmt, 0, -sAmt, 1 + 4 * sAmt, -sAmt, 0, -sAmt, 0];
          for (let y = 1; y < ch - 1; y++) {
            for (let x = 1; x < cw - 1; x++) {
              let r = 0, g = 0, b = 0;
              for (let ky = -1; ky <= 1; ky++) {
                for (let kx = -1; kx <= 1; kx++) {
                  const idx = ((y + ky) * cw + (x + kx)) * 4;
                  const k = kernel[(ky + 1) * 3 + (kx + 1)];
                  r += copy[idx] * k; g += copy[idx + 1] * k; b += copy[idx + 2] * k;
                }
              }
              const oi = (y * cw + x) * 4;
              if (pixelEffect === 'sketch') {
                const v = 255 - Math.min(255, Math.max(0, 0.299 * r + 0.587 * g + 0.114 * b));
                d[oi] = d[oi + 1] = d[oi + 2] = v;
              } else {
                d[oi] = Math.min(255, Math.max(0, r));
                d[oi + 1] = Math.min(255, Math.max(0, g));
                d[oi + 2] = Math.min(255, Math.max(0, b));
              }
            }
          }
        }
        for (let i = 0; i < d.length; i += 4) {
          let r = d[i], g = d[i + 1], b = d[i + 2];
          if (adj.temperature !== 0) { r += adj.temperature * 0.7; b -= adj.temperature * 0.7; }
          if (adj.tint !== 0) { g += adj.tint * 0.55; }
          if (pixelEffect === 'threshold') {
            const v = 0.299 * r + 0.587 * g + 0.114 * b > 128 ? 255 : 0;
            r = g = b = v;
          } else if (pixelEffect === 'posterize') {
            r = Math.round(r / 64) * 64; g = Math.round(g / 64) * 64; b = Math.round(b / 64) * 64;
          } else if (pixelEffect === 'solarize') {
            if (r > 128) r = 255 - r; if (g > 128) g = 255 - g; if (b > 128) b = 255 - b;
          } else if (pixelEffect === 'duotone') {
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            r = 24 + lum * 140; g = 16 + lum * 210; b = 70 + lum * 185;
          } else if (pixelEffect === 'colorize') {
            const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            r = lum * 215; g = lum * 150; b = lum * 255;
          }
          if (adj.grain > 0) {
            const n = (Math.random() - 0.5) * adj.grain * 1.4;
            r += n; g += n; b += n;
          }
          d[i] = Math.min(255, Math.max(0, r));
          d[i + 1] = Math.min(255, Math.max(0, g));
          d[i + 2] = Math.min(255, Math.max(0, b));
        }
        ctx.putImageData(imgData, framePad, framePad);
      }
    }

    // Vignette
    if (adj.vignette !== 0) {
      const grad = ctx.createRadialGradient(
        framePad + cw / 2, framePad + ch / 2, cw * 0.24,
        framePad + cw / 2, framePad + ch / 2, cw * 0.72
      );
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      const col = adj.vignette > 0 ? '0,0,0' : '255,255,255';
      grad.addColorStop(1, `rgba(${col},${Math.abs(adj.vignette) / 100})`);
      ctx.fillStyle = grad;
      ctx.fillRect(framePad, framePad, cw, ch);
    }

    // Render annotation & image layers
    const allLayers = curDraft ? [...layers, curDraft] : layers;
    for (const l of allLayers) {
      ctx.save();
      if (l.type === 'brush') {
        ctx.strokeStyle = l.color;
        ctx.lineWidth = l.size * (cw / 960);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        l.pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(framePad + px * cw, framePad + py * ch) : ctx.lineTo(framePad + px * cw, framePad + py * ch)));
        ctx.stroke();
      } else if (l.type === 'rect' || l.type === 'ellipse' || l.type === 'line' || l.type === 'arrow') {
        const x1 = framePad + l.x1 * cw, y1 = framePad + l.y1 * ch;
        const x2 = framePad + l.x2 * cw, y2 = framePad + l.y2 * ch;
        ctx.strokeStyle = l.color;
        ctx.fillStyle = l.color;
        ctx.lineWidth = l.width * (cw / 960);
        if (l.type === 'rect') {
          const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
          ctx.beginPath();
          ctx.roundRect(rx, ry, rw, rh, l.radius || 0);
          if (l.fill) ctx.fill();
          if (l.stroke) ctx.stroke();
        } else if (l.type === 'ellipse') {
          ctx.beginPath();
          ctx.ellipse((x1 + x2) / 2, (y1 + y2) / 2, Math.abs(x2 - x1) / 2, Math.abs(y2 - y1) / 2, 0, 0, Math.PI * 2);
          if (l.fill) ctx.fill();
          if (l.stroke) ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          if (l.type === 'arrow') {
            const ang = Math.atan2(y2 - y1, x2 - x1);
            const head = Math.max(12, ctx.lineWidth * 3);
            ctx.beginPath();
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
            ctx.moveTo(x2, y2);
            ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
            ctx.stroke();
          }
        }
      } else if (l.type === 'text') {
        const px = framePad + l.x * cw, py = framePad + l.y * ch;
        const fSize = Math.round((l.size || 48) * (cw / 960));
        ctx.font = `${l.italic ? 'italic ' : ''}${WEIGHT_MAP[l.weight] || 700} ${fSize}px ${FONT_MAP[l.font] || 'sans-serif'}`;
        ctx.textAlign = l.align.toLowerCase();
        ctx.textBaseline = 'middle';
        if (l.bg) {
          const m = ctx.measureText(l.text);
          const bx = l.align === 'Center' ? px - m.width / 2 - 10 : l.align === 'Right' ? px - m.width - 10 : px - 10;
          ctx.fillStyle = 'rgba(0,0,0,0.65)';
          ctx.fillRect(bx, py - fSize * 0.7, m.width + 20, fSize * 1.4);
        }
        if (l.shadow) {
          ctx.shadowColor = 'rgba(0,0,0,0.6)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = 3;
        }
        if (l.outline) {
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = Math.max(2, fSize / 12);
          ctx.strokeText(l.text, px, py);
        }
        ctx.fillStyle = l.color;
        ctx.fillText(l.text, px, py);
      } else if (l.type === 'redact') {
        const x1 = framePad + Math.min(l.x1, l.x2) * cw;
        const y1 = framePad + Math.min(l.y1, l.y2) * ch;
        const rw = Math.max(8, Math.abs(l.x2 - l.x1) * cw);
        const rh = Math.max(8, Math.abs(l.y2 - l.y1) * ch);
        const block = Math.max(8, Math.round(cw / 64));
        const sub = ctx.getImageData(Math.max(0, Math.round(x1)), Math.max(0, Math.round(y1)), Math.min(cw, Math.round(rw)), Math.min(ch, Math.round(rh)));
        for (let py = 0; py < sub.height; py += block) {
          for (let px = 0; px < sub.width; px += block) {
            const idx = (py * sub.width + px) * 4;
            ctx.fillStyle = `rgb(${sub.data[idx]},${sub.data[idx + 1]},${sub.data[idx + 2]})`;
            ctx.fillRect(x1 + px, y1 + py, block, block);
          }
        }
      } else if (l.type === 'image' && l.el) {
        ctx.globalAlpha = l.opacity ?? 0.9;
        const iw = cw * (l.scale ?? 0.35);
        const ih = (l.el.height / l.el.width) * iw;
        const cx = framePad + (l.x ?? 0.5) * cw;
        const cy = framePad + (l.y ?? 0.5) * ch;
        ctx.drawImage(l.el, cx - iw / 2, cy - ih / 2, iw, ih);
      }
      ctx.restore();
    }

    // Rule-of-thirds overlay in Crop mode (preview only)
    if (maxSize > 0 && activeTool === 'crop') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let t = 1; t <= 2; t++) {
        ctx.beginPath();
        ctx.moveTo(framePad + (cw * t) / 3, framePad);
        ctx.lineTo(framePad + (cw * t) / 3, framePad + ch);
        ctx.moveTo(framePad, framePad + (ch * t) / 3);
        ctx.lineTo(framePad + cw, framePad + (ch * t) / 3);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Split before/after comparison overlay (preview only)
    if (maxSize > 0 && splitCompare) {
      const splitX = Math.round(framePad + (cw * splitPct) / 100);
      ctx.save();
      ctx.beginPath();
      ctx.rect(framePad, framePad, splitX - framePad, ch);
      ctx.clip();
      ctx.drawImage(origImg, framePad, framePad, cw, ch);
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = '#e8cd72';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(splitX, framePad);
      ctx.lineTo(splitX, framePad + ch);
      ctx.stroke();
      ctx.restore();
    }

    onStatus?.(`${origImg.width} × ${origImg.height} → ${targetCanvas.width} × ${targetCanvas.height} px`);
  }, [origImg, aspect, rotate90, flipH, flipV, straighten, perspV, perspH, adj, pixelEffect, frameStyle, cornerRadius, borderColor, polaroidCaption, layers, curDraft, activeTool, splitCompare, splitPct, onStatus]);

  useEffect(() => {
    renderToCanvas(canvasRef.current, 1400, compareOrig);
  }, [renderToCanvas, compareOrig]);

  const getNormPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  const onCanvasDown = (e) => {
    if (!origImg) return;
    const [nx, ny] = getNormPt(e);

    if (activeTool === 'select') {
      // Pick topmost movable layer (text, image, shape)
      let hit = null;
      for (let i = layers.length - 1; i >= 0; i--) {
        const l = layers[i];
        if (l.type === 'text' && Math.hypot(nx - l.x, ny - l.y) < 0.14) { hit = l; break; }
        if (l.type === 'image' && Math.hypot(nx - (l.x ?? 0.5), ny - (l.y ?? 0.5)) < 0.2) { hit = l; break; }
        if (['rect', 'ellipse', 'arrow', 'line', 'redact'].includes(l.type)) {
          const minX = Math.min(l.x1, l.x2) - 0.03, maxX = Math.max(l.x1, l.x2) + 0.03;
          const minY = Math.min(l.y1, l.y2) - 0.03, maxY = Math.max(l.y1, l.y2) + 0.03;
          if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY) { hit = l; break; }
        }
      }
      setSelectedLayerId(hit ? hit.id : null);
      if (hit) setDragLayer({ id: hit.id, lastX: nx, lastY: ny });
      return;
    }

    if (activeTool === 'text') {
      const id = Date.now();
      commitLayers([
        ...layers,
        {
          id, type: 'text', text: textVal || 'Text', x: nx, y: ny,
          font: textFont, weight: textWeight, color: textColor, align: textAlign,
          italic: textItalic, shadow: textShadow, bg: textBg, outline: textOutline, size: textSize,
        },
      ]);
      setSelectedLayerId(id);
      return;
    }
    if (activeTool === 'eraser') {
      const idx = layers.map((l) => l.type).lastIndexOf('brush');
      if (idx !== -1) commitLayers(layers.filter((_, i) => i !== idx));
      return;
    }
    if (['brush', 'rect', 'ellipse', 'arrow', 'line', 'redact'].includes(activeTool)) {
      setDrawing(true);
      if (activeTool === 'brush') {
        setCurDraft({ id: Date.now(), type: 'brush', color: brushColor, size: brushSize, pts: [[nx, ny]] });
      } else {
        setCurDraft({ id: Date.now(), type: activeTool, color: shapeColor, width: shapeWidth, radius: shapeRadius, fill: shapeFill, stroke: shapeStroke, x1: nx, y1: ny, x2: nx, y2: ny });
      }
    }
  };

  const onCanvasMove = (e) => {
    if (dragLayer) {
      const [nx, ny] = getNormPt(e);
      const dx = nx - dragLayer.lastX;
      const dy = ny - dragLayer.lastY;
      setLayers((prev) => prev.map((l) => {
        if (l.id !== dragLayer.id) return l;
        if (l.type === 'text' || l.type === 'image') {
          return { ...l, x: (l.x ?? 0.5) + dx, y: (l.y ?? 0.5) + dy };
        }
        return { ...l, x1: l.x1 + dx, y1: l.y1 + dy, x2: l.x2 + dx, y2: l.y2 + dy };
      }));
      setDragLayer({ ...dragLayer, lastX: nx, lastY: ny });
      return;
    }
    if (!drawing || !curDraft) return;
    const [nx, ny] = getNormPt(e);
    if (curDraft.type === 'brush') {
      setCurDraft({ ...curDraft, pts: [...curDraft.pts, [nx, ny]] });
    } else {
      setCurDraft({ ...curDraft, x2: nx, y2: ny });
    }
  };

  const onCanvasUp = () => {
    if (dragLayer) {
      setDragLayer(null);
      return;
    }
    if (!drawing || !curDraft) return;
    commitLayers([...layers, curDraft]);
    setCurDraft(null);
    setDrawing(false);
  };

  const openExport = () => {
    if (!canvasRef.current) return;
    setExpWidth(canvasRef.current.width);
    setExpHeight(canvasRef.current.height);
    canvasRef.current.toBlob((b) => b && setEstBytes(b.size), expFormat, expQuality / 100);
    setExportOpen(true);
  };

  useEffect(() => {
    if (exportOpen && canvasRef.current) {
      canvasRef.current.toBlob((b) => b && setEstBytes(b.size), expFormat, expQuality / 100);
    }
  }, [exportOpen, expFormat, expQuality]);

  const runExport = async (toClipboard = false) => {
    const out = document.createElement('canvas');
    renderToCanvas(out, 0, false);
    const finalC = document.createElement('canvas');
    finalC.width = Math.max(1, expWidth);
    finalC.height = Math.max(1, expHeight);
    finalC.getContext('2d').drawImage(out, 0, 0, finalC.width, finalC.height);
    const blob = await new Promise((res) => finalC.toBlob(res, expFormat, expQuality / 100));
    if (!blob) return;
    if (toClipboard && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      emitToast('Copied image to clipboard');
    } else {
      const ext = expFormat === 'image/png' ? 'png' : expFormat === 'image/webp' ? 'webp' : 'jpg';
      downloadBlob(blob, `${fileName}-edited.${ext}`);
    }
    setExportOpen(false);
  };

  const applyScalePreset = (pct) => {
    if (!canvasRef.current) return;
    setExpWidth(Math.max(1, Math.round((canvasRef.current.width * pct) / 100)));
    setExpHeight(Math.max(1, Math.round((canvasRef.current.height * pct) / 100)));
  };

  const handleAddImageLayer = async (f) => {
    if (!f) return;
    const el = await loadImg(URL.createObjectURL(f));
    commitLayers([...layers, { id: Date.now(), type: 'image', name: f.name, el, opacity: 0.9 }]);
  };

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files[0])} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop an image to edit</h3>
        <p>JPEG, PNG, WebP, AVIF, GIF — 13 Light &amp; Color sliders, Crop &amp; Perspective, 12 Filters, 14 Effects, Text, Shapes, Brush &amp; Layers</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose file</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            loadFile(await generateSamplePhotoFile());
          }}>Try Sample Photo</button>
        </div>
      </div>
    );
  }

  const TOOLS_RAIL = [
    ['select', 'Select / Move', MousePointer],
    ['crop', 'Crop & Grid', Crop],
    ['adjust', 'Adjust (13)', Sliders],
    ['filters', 'Filters & Effects', Sparkles],
    ['text', 'Text', Type],
    ['rect', 'Rectangle', Square],
    ['ellipse', 'Ellipse', Circle],
    ['arrow', 'Arrow', ArrowUpRight],
    ['line', 'Line', Minus],
    ['brush', 'Brush', Paintbrush],
    ['redact', 'Pixelate Redact', EyeOff],
    ['eraser', 'Eraser', Eraser],
    ['frame', 'Frame & Border', Frame],
  ];

  const SLIDER_GROUPS = [
    ['Light', [['exposure', 'Exposure', -100, 100], ['brightness', 'Brightness', -100, 100], ['contrast', 'Contrast', -100, 100], ['highlights', 'Highlights', -100, 100], ['shadows', 'Shadows', -100, 100]]],
    ['Color', [['saturation', 'Saturation', -100, 100], ['vibrance', 'Vibrance', -100, 100], ['temperature', 'Temperature', -100, 100], ['tint', 'Tint', -100, 100]]],
    ['Detail', [['sharpness', 'Sharpness', 0, 100], ['blur', 'Blur', 0, 100]]],
    ['Effects', [['vignette', 'Vignette', -100, 100], ['grain', 'Grain', 0, 100]]],
  ];

  return (
    <div className="jk-panel-stack">
      {/* Top Action Bar */}
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={undo} disabled={!history.past.length} title="Undo (⌘Z)"><Undo2 size={14} /> Undo</button>
          <button className="jk-btn-secondary" onClick={redo} disabled={!history.future.length} title="Redo (⌘⇧Z)"><Redo2 size={14} /> Redo</button>
          <button className="jk-chip-btn" onClick={applyAutoEnhance}><Wand2 size={13} /> Auto Enhance</button>
          <button
            className={`jk-chip-btn ${splitCompare ? 'is-active' : ''}`}
            onClick={() => { setSplitCompare((s) => !s); setCompareOrig(false); }}
          >
            <Columns2 size={13} /> Split Compare
          </button>
          <button
            className={`jk-chip-btn ${compareOrig ? 'is-active' : ''}`}
            onMouseDown={() => setCompareOrig(true)}
            onMouseUp={() => setCompareOrig(false)}
            onMouseLeave={() => setCompareOrig(false)}
            onClick={() => { setCompareOrig(!compareOrig); setSplitCompare(false); }}
          >
            <Eye size={13} /> {compareOrig ? 'Showing Original' : 'Original'}
          </button>
          <input ref={layerImgRef} type="file" accept="image/*" hidden onChange={(e) => handleAddImageLayer(e.target.files[0])} />
          <button className="jk-btn-secondary" onClick={() => layerImgRef.current?.click()}><ImagePlus size={14} /> Add Image</button>
        </div>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>New Photo</button>
          <button className="jk-btn-primary" onClick={openExport}><Download size={14} /> Export</button>
        </div>
      </div>

      {splitCompare && (
        <div className="jk-card-box" style={{ padding: '10px 14px' }}>
          <label className="jk-inline-label" style={{ width: '100%' }}>
            <span>Before / After Split: {splitPct}%</span>
            <input type="range" min={0} max={100} value={splitPct} onChange={(e) => setSplitPct(Number(e.target.value))} style={{ flex: 1 }} />
          </label>
        </div>
      )}

      {/* 3-Pane Studio: Left Tool Rail | Canvas | Right Inspector */}
      <div className="jk-editor-3pane">
        <nav className="jk-tool-rail" aria-label="Tools">
          {TOOLS_RAIL.map((item) => {
            const [id, label, RailIcon] = item;
            return (
              <button
                key={id}
                className={`jk-rail-btn ${activeTool === id ? 'is-active' : ''}`}
                onClick={() => setActiveTool(id)}
                title={label}
              >
                <RailIcon size={16} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="jk-editor-center">
          <div className="jk-preview-box jk-checkerboard" style={{ minHeight: 420, overflow: 'auto' }}>
            <canvas
              ref={canvasRef}
              className="jk-canvas-preview"
              style={{
                cursor: ['brush', 'rect', 'ellipse', 'arrow', 'line', 'text', 'redact'].includes(activeTool) ? 'crosshair' : activeTool === 'select' ? (dragLayer ? 'grabbing' : 'grab') : 'default',
                width: zoom === 'fit' ? undefined : `${zoom}%`,
                maxWidth: zoom === 'fit' ? '100%' : 'none',
                maxHeight: zoom === 'fit' ? 480 : 'none',
              }}
              onMouseDown={onCanvasDown}
              onMouseMove={onCanvasMove}
              onMouseUp={onCanvasUp}
              onMouseLeave={onCanvasUp}
            />
          </div>
          <div className="jk-zoom-bar">
            <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.max(25, (z === 'fit' ? 100 : z) - 25))}><ZoomOut size={14} /></button>
            {[25, 50, 100, 200].map((pct) => (
              <button key={pct} className={`jk-chip-btn ${zoom === pct ? 'is-active' : ''}`} onClick={() => setZoom(pct)}>{pct}%</button>
            ))}
            <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.min(400, (z === 'fit' ? 100 : z) + 25))}><ZoomIn size={14} /></button>
            <button className={`jk-chip-btn ${zoom === 'fit' ? 'is-active' : ''}`} onClick={() => setZoom('fit')}>Fit to screen</button>
          </div>
        </div>

        <div className="jk-card-box jk-inspector-scroll">
          {activeTool === 'select' && (
            <div className="jk-controls-col">
              <div className="jk-mini-label"><Layers size={13} /> Layers ({layers.length})</div>
              {layers.length === 0 ? <p className="jk-muted">No overlay layers added yet. Use Text, Shapes, Brush, or Add Image Layer.</p> : (
                <div className="jk-mini-list">
                  {layers.map((l, idx) => (
                    <div key={l.id} className="jk-mini-row">
                      <span>{idx + 1}. {l.type}{l.text ? `: ${l.text}` : ''}</span>
                      <span className="jk-row-actions">
                        <button
                          className="jk-icon-btn"
                          title="Move backward"
                          disabled={idx === 0}
                          onClick={() => {
                            const next = [...layers];
                            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                            commitLayers(next);
                          }}
                        ><ArrowUp size={12} /></button>
                        <button
                          className="jk-icon-btn"
                          title="Move forward"
                          disabled={idx === layers.length - 1}
                          onClick={() => {
                            const next = [...layers];
                            [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                            commitLayers(next);
                          }}
                        ><ArrowDown size={12} /></button>
                        <button className="jk-icon-btn" title="Delete layer" onClick={() => commitLayers(layers.filter((x) => x.id !== l.id))}><Trash2 size={12} /></button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTool === 'crop' && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Aspect Ratio</div>
              <div className="jk-chip-grid">
                {['Free', 'Original', '1:1', '4:3', '3:2', '16:9', '4:5', '9:16'].map((r) => (
                  <button key={r} className={`jk-chip-btn ${aspect === r ? 'is-active' : ''}`} onClick={() => setAspect(r)}>{r}</button>
                ))}
              </div>
              <div className="jk-mini-label" style={{ marginTop: 6 }}>Rotate &amp; Flip</div>
              <div className="jk-row-actions">
                <button className="jk-btn-secondary" onClick={() => setRotate90((r) => (r + 270) % 360)}><RotateCcw size={14} /></button>
                <button className="jk-btn-secondary" onClick={() => setRotate90((r) => (r + 90) % 360)}><RotateCw size={14} /></button>
                <button className="jk-btn-secondary" onClick={() => setFlipH(!flipH)}><FlipHorizontal size={14} /></button>
                <button className="jk-btn-secondary" onClick={() => setFlipV(!flipV)}><FlipVertical size={14} /></button>
              </div>
              <div className="jk-control-group"><label>Straighten: {straighten}°</label><input type="range" min={-45} max={45} step={0.5} value={straighten} onChange={(e) => setStraighten(Number(e.target.value))} /></div>
              <div className="jk-control-group"><label>Perspective V: {perspV}</label><input type="range" min={-100} max={100} value={perspV} onChange={(e) => setPerspV(Number(e.target.value))} /></div>
              <div className="jk-control-group"><label>Perspective H: {perspH}</label><input type="range" min={-100} max={100} value={perspH} onChange={(e) => setPerspH(Number(e.target.value))} /></div>
              <button className="jk-btn-secondary" onClick={() => { setAspect('Free'); setRotate90(0); setFlipH(false); setFlipV(false); setStraighten(0); setPerspV(0); setPerspH(0); }}>Reset Transform</button>
            </div>
          )}

          {activeTool === 'adjust' && (
            <div className="jk-controls-col">
              <div className="jk-section-head">
                <span className="jk-mini-label">Double-click label to reset</span>
                <button className="jk-link-btn" onClick={() => setAdj(DEFAULT_ADJ)}>Reset all</button>
              </div>
              {SLIDER_GROUPS.map(([grpName, sliders]) => (
                <div key={grpName} className="jk-controls-col">
                  <div className="jk-mini-label" style={{ marginTop: 4 }}>{grpName}</div>
                  {sliders.map(([key, label, min, max]) => (
                    <div key={key} className="jk-control-group">
                      <label onDoubleClick={() => setAdj((a) => ({ ...a, [key]: 0 }))} style={{ cursor: 'pointer' }}>
                        {label}: {adj[key]}
                      </label>
                      <input type="range" min={min} max={max} value={adj[key]} onChange={(e) => setAdj((a) => ({ ...a, [key]: Number(e.target.value) }))} />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {activeTool === 'filters' && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">12 One-Tap Filters</div>
              <div className="jk-chip-grid">
                {FILTER_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    className={`jk-chip-btn ${activePreset === p.id ? 'is-active' : ''}`}
                    onClick={() => { setActivePreset(p.id); setAdj({ ...DEFAULT_ADJ, ...p.adj }); }}
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="jk-mini-label" style={{ marginTop: 8 }}>Pixel Effects</div>
              <div className="jk-chip-grid">
                {PIXEL_EFFECTS.map((ef) => (
                  <button key={ef} className={`jk-chip-btn ${pixelEffect === ef ? 'is-active' : ''}`} onClick={() => setPixelEffect(ef)}>
                    {ef}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeTool === 'text' && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Click anywhere on canvas to place text</div>
              <input className="jk-input" value={textVal} onChange={(e) => setTextVal(e.target.value)} placeholder="Text content" />
              <div className="jk-controls-row">
                <select className="jk-select" value={textFont} onChange={(e) => setTextFont(e.target.value)}>
                  {Object.keys(FONT_MAP).map((f) => <option key={f}>{f}</option>)}
                </select>
                <select className="jk-select" value={textWeight} onChange={(e) => setTextWeight(e.target.value)}>
                  {Object.keys(WEIGHT_MAP).map((w) => <option key={w}>{w}</option>)}
                </select>
              </div>
              <div className="jk-control-group"><label>Size: {textSize}px</label><input type="range" min={14} max={140} value={textSize} onChange={(e) => setTextSize(Number(e.target.value))} /></div>
              <div className="jk-row-actions">
                <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} />
                <div className="jk-seg-row">
                  {['Left', 'Center', 'Right'].map((al) => (
                    <button key={al} className={textAlign === al ? 'is-active' : ''} onClick={() => setTextAlign(al)}>{al}</button>
                  ))}
                </div>
              </div>
              <div className="jk-chip-grid">
                <label className="jk-inline-label"><input type="checkbox" checked={textItalic} onChange={(e) => setTextItalic(e.target.checked)} /> Italic</label>
                <label className="jk-inline-label"><input type="checkbox" checked={textShadow} onChange={(e) => setTextShadow(e.target.checked)} /> Shadow</label>
                <label className="jk-inline-label"><input type="checkbox" checked={textBg} onChange={(e) => setTextBg(e.target.checked)} /> Background</label>
                <label className="jk-inline-label"><input type="checkbox" checked={textOutline} onChange={(e) => setTextOutline(e.target.checked)} /> Outline</label>
              </div>
            </div>
          )}

          {['rect', 'ellipse', 'arrow', 'line'].includes(activeTool) && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Drag on canvas to draw {activeTool}</div>
              <div className="jk-row-actions">
                <input type="color" value={shapeColor} onChange={(e) => setShapeColor(e.target.value)} />
                <label className="jk-inline-label"><input type="checkbox" checked={shapeFill} onChange={(e) => setShapeFill(e.target.checked)} /> Fill</label>
                <label className="jk-inline-label"><input type="checkbox" checked={shapeStroke} onChange={(e) => setShapeStroke(e.target.checked)} /> Stroke</label>
              </div>
              <div className="jk-control-group"><label>Stroke width: {shapeWidth}px</label><input type="range" min={1} max={80} value={shapeWidth} onChange={(e) => setShapeWidth(Number(e.target.value))} /></div>
              {activeTool === 'rect' && <div className="jk-control-group"><label>Corner radius: {shapeRadius}px</label><input type="range" min={0} max={200} value={shapeRadius} onChange={(e) => setShapeRadius(Number(e.target.value))} /></div>}
            </div>
          )}

          {(activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'redact') && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">
                {activeTool === 'eraser' ? 'Click canvas to remove last brush stroke' : activeTool === 'redact' ? 'Drag box on canvas to pixelate sensitive area' : 'Freehand Brush'}
              </div>
              {activeTool === 'brush' && (
                <>
                  <div className="jk-row-actions">
                    <input type="color" value={brushColor} onChange={(e) => setBrushColor(e.target.value)} />
                    <input className="jk-input jk-mono" style={{ width: 100 }} value={brushColor} onChange={(e) => setBrushColor(e.target.value)} />
                  </div>
                  <div className="jk-control-group"><label>Brush size: {brushSize}px</label><input type="range" min={1} max={200} value={brushSize} onChange={(e) => setBrushSize(Number(e.target.value))} /></div>
                </>
              )}
            </div>
          )}

          {activeTool === 'frame' && (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Frame Style</div>
              <div className="jk-seg-row">
                {['none', 'border', 'polaroid'].map((fs) => (
                  <button key={fs} className={frameStyle === fs ? 'is-active' : ''} onClick={() => setFrameStyle(fs)}>{fs}</button>
                ))}
              </div>
              <div className="jk-control-group"><label>Border Color</label><input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} /></div>
              {frameStyle === 'polaroid' && (
                <div className="jk-control-group"><label>Polaroid Caption</label><input className="jk-input" value={polaroidCaption} onChange={(e) => setPolaroidCaption(e.target.value)} /></div>
              )}
              <div className="jk-control-group"><label>Corner radius: {cornerRadius}%</label><input type="range" min={0} max={50} value={cornerRadius} onChange={(e) => setCornerRadius(Number(e.target.value))} /></div>
            </div>
          )}
        </div>
      </div>

      {/* Export Modal */}
      {exportOpen && (
        <div className="jk-modal-backdrop" onClick={() => setExportOpen(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <h3>Export image</h3>
              <button className="jk-icon-btn" onClick={() => setExportOpen(false)}><X size={16} /></button>
            </div>
            <div className="jk-controls-col">
              <div className="jk-mini-label">Format</div>
              <div className="jk-seg-row">
                {[['image/png', 'PNG'], ['image/jpeg', 'JPEG'], ['image/webp', 'WebP']].map(([mime, lbl]) => (
                  <button key={mime} className={expFormat === mime ? 'is-active' : ''} onClick={() => setExpFormat(mime)}>{lbl}</button>
                ))}
              </div>
              {expFormat !== 'image/png' && (
                <div className="jk-control-group"><label>Quality: {expQuality}%</label><input type="range" min={10} max={100} value={expQuality} onChange={(e) => setExpQuality(Number(e.target.value))} /></div>
              )}
              <div className="jk-mini-label">Dimensions (px)</div>
              <div className="jk-row-actions">
                <input
                  type="number"
                  className="jk-input"
                  style={{ width: 100 }}
                  value={expWidth}
                  onChange={(e) => {
                    const w = Number(e.target.value);
                    setExpWidth(w);
                    if (expLock && canvasRef.current) {
                      setExpHeight(Math.max(1, Math.round((w * canvasRef.current.height) / canvasRef.current.width)));
                    }
                  }}
                />
                <button className="jk-icon-btn" onClick={() => setExpLock(!expLock)} title="Toggle aspect lock">
                  {expLock ? <Lock size={14} /> : <Unlock size={14} />}
                </button>
                <input type="number" className="jk-input" style={{ width: 100 }} value={expHeight} onChange={(e) => setExpHeight(Number(e.target.value))} />
              </div>
              <div className="jk-chip-grid">
                {[25, 50, 100, 200].map((s) => (
                  <button key={s} className="jk-chip-btn" onClick={() => applyScalePreset(s)}>{s}%</button>
                ))}
              </div>
              <div className="jk-muted">Preview size ≈ {formatBytes(estBytes)}</div>
            </div>
            <div className="jk-modal-actions">
              <button className="jk-btn-secondary" onClick={() => runExport(true)}><Copy size={14} /> Copy</button>
              <button className="jk-btn-primary" onClick={() => runExport(false)}><Download size={14} /> Download</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
