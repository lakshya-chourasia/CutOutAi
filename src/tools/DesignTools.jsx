import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Copy, Download, RefreshCw, Undo2, Trash2, Plus, ArrowLeftRight } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

function normalizeHex(raw) {
  const clean = (raw || '').trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean.split('').map((c) => c + c).join('').toLowerCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `#${clean.toLowerCase()}`;
  }
  return null;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

function hslToHex(h, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h: Math.round(h), s: Math.round(s * 100), v: Math.round(v * 100) };
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function rgbToOklch(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  const bv = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  const C = Math.sqrt(a * a + bv * bv);
  let H = (Math.atan2(bv, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return {
    l: Math.round(L * 100),
    c: Number(C.toFixed(3)),
    h: Math.round(C < 0.0005 ? 0 : H),
  };
}

function contrastRatio(rgbA, rgbB) {
  const lum = ({ r, g, b }) => 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  const l1 = lum(rgbA);
  const l2 = lum(rgbB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

// ─── 1. Color Picker, Harmonies & Scale ───────────────────────────────────────
export function DesignColorTool() {
  const [hex, setHex] = useState('#7c8cff');
  const [hexInput, setHexInput] = useState('#7C8CFF');
  const rgb = useMemo(() => hexToRgb(hex), [hex]);
  const hsl = useMemo(() => rgbToHsl(rgb.r, rgb.g, rgb.b), [rgb]);
  const hsv = useMemo(() => rgbToHsv(rgb.r, rgb.g, rgb.b), [rgb]);
  const oklch = useMemo(() => rgbToOklch(rgb.r, rgb.g, rgb.b), [rgb]);
  const contrastWhite = useMemo(() => contrastRatio(rgb, { r: 255, g: 255, b: 255 }), [rgb]);
  const contrastBlack = useMemo(() => contrastRatio(rgb, { r: 0, g: 0, b: 0 }), [rgb]);

  const applyHex = (nextHex) => {
    setHex(nextHex);
    setHexInput(nextHex.toUpperCase());
  };

  const handleHexTyping = (val) => {
    setHexInput(val);
    const parsed = normalizeHex(val);
    if (parsed) setHex(parsed);
  };

  const handleHslChange = (nextH, nextS, nextL) => {
    applyHex(hslToHex(nextH, nextS, nextL));
  };

  const randomize = () => {
    const c = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    applyHex(c);
  };

  const wcagLabel = (ratio) => (ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Large' : 'Fail');

  const scale = [95, 88, 78, 66, 54, 44, 34, 24, 15, 8].map((l, i) => ({
    step: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i],
    css: hslToHex(hsl.h, hsl.s, l).toUpperCase(),
  }));

  const harmonies = [
    ['Base', hex.toUpperCase()],
    ['Complementary', hslToHex((hsl.h + 180) % 360, hsl.s, hsl.l).toUpperCase()],
    ['Analogous -30°', hslToHex((hsl.h + 330) % 360, hsl.s, hsl.l).toUpperCase()],
    ['Analogous +30°', hslToHex((hsl.h + 30) % 360, hsl.s, hsl.l).toUpperCase()],
    ['Triadic 1', hslToHex((hsl.h + 120) % 360, hsl.s, hsl.l).toUpperCase()],
    ['Triadic 2', hslToHex((hsl.h + 240) % 360, hsl.s, hsl.l).toUpperCase()],
  ];

  const oklchStr = `oklch(${oklch.l}% ${oklch.c} ${oklch.h})`;

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <div
          style={{
            background: hex,
            borderRadius: 14,
            border: '1px solid var(--edge-strong)',
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            minHeight: 156,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span style={{ color: '#ffffff', fontWeight: 700, fontSize: 13 }}>
              White {contrastWhite.toFixed(2)}:1 · {wcagLabel(contrastWhite)}
            </span>
            <span style={{ color: '#0b0d12', fontWeight: 700, fontSize: 13 }}>
              Black {contrastBlack.toFixed(2)}:1 · {wcagLabel(contrastBlack)}
            </span>
          </div>
          <div className="jk-row-actions">
            <input
              type="color"
              value={hex}
              onChange={(e) => applyHex(e.target.value)}
              style={{ width: 46, height: 36 }}
              aria-label="Pick color"
            />
            <input
              className="jk-input jk-mono"
              style={{ width: 124, background: 'var(--surface)', color: 'var(--ink)' }}
              value={hexInput}
              onChange={(e) => handleHexTyping(e.target.value)}
              onBlur={() => setHexInput(hex.toUpperCase())}
              placeholder="#7C8CFF"
            />
            <button className="jk-btn-secondary" onClick={randomize}>
              <RefreshCw size={14} /> Random
            </button>
          </div>
        </div>

        <div className="jk-controls-col">
          <div className="jk-control-group">
            <label>Hue: {hsl.h}°</label>
            <input type="range" min={0} max={360} value={hsl.h} onChange={(e) => handleHslChange(Number(e.target.value), hsl.s, hsl.l)} />
          </div>
          <div className="jk-control-group">
            <label>Saturation: {hsl.s}%</label>
            <input type="range" min={0} max={100} value={hsl.s} onChange={(e) => handleHslChange(hsl.h, Number(e.target.value), hsl.l)} />
          </div>
          <div className="jk-control-group">
            <label>Lightness: {hsl.l}%</label>
            <input type="range" min={0} max={100} value={hsl.l} onChange={(e) => handleHslChange(hsl.h, hsl.s, Number(e.target.value))} />
          </div>
        </div>
      </div>

      <div className="jk-kv-grid">
        <div className="jk-kv-card" onClick={() => copyText(hex.toUpperCase())}><span>HEX</span><strong>{hex.toUpperCase()}</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`)}><span>RGB</span><strong>{rgb.r}, {rgb.g}, {rgb.b}</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`)}><span>HSL</span><strong>{hsl.h}°, {hsl.s}%, {hsl.l}%</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`)}><span>HSV</span><strong>{hsv.h}°, {hsv.s}%, {hsv.v}%</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(oklchStr)}><span>OKLCH</span><strong>{oklch.l}% {oklch.c} {oklch.h}</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`--color-primary: ${hex.toUpperCase()};`)}><span>CSS Var</span><strong>--color-primary</strong></div>
      </div>

      <label className="jk-mini-label">Color Harmonies (click to copy HEX)</label>
      <div className="jk-swatch-grid">
        {harmonies.map(([lbl, swatchHex]) => (
          <button key={lbl} className="jk-swatch-card" onClick={() => copyText(swatchHex)}>
            <div className="jk-swatch-color" style={{ background: swatchHex }} />
            <span>{lbl}</span>
            <small className="jk-mono jk-muted">{swatchHex}</small>
          </button>
        ))}
      </div>

      <label className="jk-mini-label">50–900 Shade Scale (click to copy HEX)</label>
      <div className="jk-swatch-grid">
        {scale.map((s) => (
          <button key={s.step} className="jk-swatch-card" onClick={() => copyText(s.css)}>
            <div className="jk-swatch-color" style={{ background: s.css }} />
            <span>{s.step}</span>
            <small className="jk-mono jk-muted">{s.css}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

const GRADIENT_PRESETS = [
  { name: 'Studio Indigo', type: 'linear', angle: 135, stops: [{ color: '#7c8cff', pos: 0 }, { color: '#38bdf8', pos: 100 }] },
  { name: 'Mint Emerald', type: 'linear', angle: 120, stops: [{ color: '#34d399', pos: 0 }, { color: '#0ea5e9', pos: 100 }] },
  { name: 'Sunset Coral', type: 'linear', angle: 135, stops: [{ color: '#fb7185', pos: 0 }, { color: '#f59e0b', pos: 100 }] },
  { name: 'Obsidian Silk', type: 'linear', angle: 145, stops: [{ color: '#1e293b', pos: 0 }, { color: '#4f46e5', pos: 55 }, { color: '#ec4899', pos: 100 }] },
  { name: 'Aurora Glow', type: 'radial', angle: 0, stops: [{ color: '#a78bfa', pos: 0 }, { color: '#3b82f6', pos: 55 }, { color: '#0f172a', pos: 100 }] },
  { name: 'Prism Wheel', type: 'conic', angle: 45, stops: [{ color: '#7c8cff', pos: 0 }, { color: '#34d399', pos: 50 }, { color: '#f472b6', pos: 100 }] },
];

// ─── 2. Gradient Generator ────────────────────────────────────────────────────
export function DesignGradientTool() {
  const [type, setType] = useState('linear');
  const [angle, setAngle] = useState(135);
  const [stops, setStops] = useState([
    { id: 1, color: '#7c8cff', pos: 0 },
    { id: 2, color: '#38bdf8', pos: 100 },
  ]);

  const sortedStops = useMemo(() => [...stops].sort((a, b) => a.pos - b.pos), [stops]);
  const stopCss = sortedStops.map((s) => `${s.color} ${s.pos}%`).join(', ');

  const cssVal =
    type === 'linear'
      ? `linear-gradient(${angle}deg, ${stopCss})`
      : type === 'radial'
        ? `radial-gradient(circle, ${stopCss})`
        : `conic-gradient(from ${angle}deg, ${stopCss}, ${sortedStops[0]?.color || '#7c8cff'} 100%)`;

  const updateStop = (id, patch) => {
    setStops((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const addStop = () => {
    if (stops.length >= 4) return;
    setStops((prev) => [
      ...prev,
      { id: Date.now(), color: '#f472b6', pos: 50 },
    ]);
  };

  const removeStop = (id) => {
    if (stops.length <= 2) return;
    setStops((prev) => prev.filter((s) => s.id !== id));
  };

  const reverseStops = () => {
    setStops((prev) => prev.map((s) => ({ ...s, pos: 100 - s.pos })));
  };

  const applyPreset = (p) => {
    setType(p.type);
    setAngle(p.angle);
    setStops(p.stops.map((s, idx) => ({ id: Date.now() + idx, ...s })));
  };

  const exportPng = () => {
    const w = 1600;
    const h = 900;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    let grad;

    if (type === 'radial') {
      grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w / 2, h / 2));
      sortedStops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.pos / 100)), s.color));
    } else if (type === 'conic' && typeof ctx.createConicGradient === 'function') {
      const startRad = ((angle - 90) * Math.PI) / 180;
      grad = ctx.createConicGradient(startRad, w / 2, h / 2);
      sortedStops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.pos / 100)), s.color));
      if (sortedStops.length > 0 && sortedStops[sortedStops.length - 1].pos < 100) {
        grad.addColorStop(1, sortedStops[0].color);
      }
    } else {
      const rad = ((angle - 90) * Math.PI) / 180;
      const halfLen = (Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
      const dx = Math.cos(rad) * halfLen;
      const dy = Math.sin(rad) * halfLen;
      grad = ctx.createLinearGradient(w / 2 - dx, h / 2 - dy, w / 2 + dx, h / 2 + dy);
      sortedStops.forEach((s) => grad.addColorStop(Math.max(0, Math.min(1, s.pos / 100)), s.color));
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    c.toBlob((b) => b && downloadBlob(b, `gradient-${type}.png`), 'image/png');
  };

  return (
    <div className="jk-panel-stack">
      <div style={{ height: 220, borderRadius: 16, background: cssVal, border: '1px solid var(--edge-strong)' }} />

      <div className="jk-row-actions">
        {['linear', 'radial', 'conic'].map((t) => (
          <button key={t} className={`jk-chip-btn ${type === t ? 'is-active' : ''}`} onClick={() => setType(t)}>{t}</button>
        ))}
        {type !== 'radial' && (
          <label className="jk-inline-label">
            Angle: {angle}°
            <input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} />
          </label>
        )}
        <button className="jk-btn-secondary" onClick={reverseStops} title="Reverse color stops">
          <ArrowLeftRight size={14} /> Reverse
        </button>
        <button className="jk-btn-secondary" onClick={addStop} disabled={stops.length >= 4}>
          <Plus size={14} /> Add Stop ({stops.length}/4)
        </button>
        <button className="jk-btn-secondary" onClick={() => copyText(`background: ${cssVal};`)}>
          <Copy size={14} /> Copy CSS
        </button>
        <button className="jk-btn-primary" onClick={exportPng}>
          <Download size={14} /> Export PNG
        </button>
      </div>

      <div className="jk-result-list">
        {stops.map((s, idx) => (
          <div key={s.id} className="jk-result-row">
            <div className="jk-row-actions" style={{ flex: 1 }}>
              <input type="color" value={s.color} onChange={(e) => updateStop(s.id, { color: e.target.value })} />
              <span className="jk-mono" style={{ minWidth: 72 }}>{s.color.toUpperCase()}</span>
              <label className="jk-inline-label" style={{ flex: 1 }}>
                Stop {idx + 1}: {s.pos}%
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={s.pos}
                  onChange={(e) => updateStop(s.id, { pos: Number(e.target.value) })}
                  style={{ flex: 1 }}
                />
              </label>
            </div>
            {stops.length > 2 && (
              <button className="jk-icon-btn" onClick={() => removeStop(s.id)} title="Remove stop">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>

      <label className="jk-mini-label">Curated Presets</label>
      <div className="jk-row-actions">
        {GRADIENT_PRESETS.map((p) => (
          <button key={p.name} className="jk-chip-btn" onClick={() => applyPreset(p)}>
            {p.name}
          </button>
        ))}
      </div>

      <pre className="jk-code-out jk-mono">{`background: ${cssVal};`}</pre>
    </div>
  );
}

// ─── 3. CSS Generators (Shadow, Glassmorphism, Radius, clamp()) ───────────────
export function DesignCssTool() {
  const [blur, setBlur] = useState(24);
  const [spread, setSpread] = useState(0);
  const [radius, setRadius] = useState(18);
  const [glassBlur, setGlassBlur] = useState(16);
  const [minPx, setMinPx] = useState(16);
  const [maxPx, setMaxPx] = useState(40);

  const shadowCss = `box-shadow: 0 12px ${blur}px ${spread}px rgba(139, 92, 246, 0.35);\nborder-radius: ${radius}px;\nbackdrop-filter: blur(${glassBlur}px);`;
  const clampCss = `font-size: clamp(${minPx}px, ${((maxPx - minPx) / 8).toFixed(2)}vw + ${(minPx / 16).toFixed(2)}rem, ${maxPx}px);`;

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <div style={{ display: 'grid', placeItems: 'center', minHeight: 200, background: 'linear-gradient(135deg, #1e1b4b, #064e3b)', borderRadius: 16 }}>
          <div style={{ width: 160, height: 100, background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: radius, boxShadow: `0 12px ${blur}px ${spread}px rgba(139,92,246,0.4)`, backdropFilter: `blur(${glassBlur}px)`, display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 600 }}>
            Preview
          </div>
        </div>
        <div className="jk-controls-col">
          <div className="jk-control-group"><label>Shadow Blur: {blur}px</label><input type="range" min={0} max={80} value={blur} onChange={(e) => setBlur(Number(e.target.value))} /></div>
          <div className="jk-control-group"><label>Spread: {spread}px</label><input type="range" min={-20} max={40} value={spread} onChange={(e) => setSpread(Number(e.target.value))} /></div>
          <div className="jk-control-group"><label>Border Radius: {radius}px</label><input type="range" min={0} max={50} value={radius} onChange={(e) => setRadius(Number(e.target.value))} /></div>
          <div className="jk-control-group"><label>Glass Blur: {glassBlur}px</label><input type="range" min={0} max={40} value={glassBlur} onChange={(e) => setGlassBlur(Number(e.target.value))} /></div>
          <button className="jk-btn-secondary" onClick={() => copyText(shadowCss)}><Copy size={14} /> Copy CSS</button>
        </div>
      </div>
      <hr className="jk-divider" />
      <div className="jk-row-actions">
        <label className="jk-inline-label">clamp() Min px: <input type="number" className="jk-input" style={{ width: 80 }} value={minPx} onChange={(e) => setMinPx(Number(e.target.value))} /></label>
        <label className="jk-inline-label">Max px: <input type="number" className="jk-input" style={{ width: 80 }} value={maxPx} onChange={(e) => setMaxPx(Number(e.target.value))} /></label>
        <code className="jk-wrap-code">{clampCss}</code>
        <button className="jk-btn-secondary" onClick={() => copyText(clampCss)}><Copy size={14} /></button>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card" onClick={() => copyText(`${(minPx / 16).toFixed(4)}rem`)}><span>{minPx}px → rem</span><strong>{(minPx / 16).toFixed(3)}rem</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`${(maxPx / 16).toFixed(4)}rem`)}><span>{maxPx}px → rem</span><strong>{(maxPx / 16).toFixed(3)}rem</strong></div>
      </div>
    </div>
  );
}

// ─── 4. WCAG Contrast Checker, Color Blindness Image Simulator & Type Scale ───
const CB_MATRICES = {
  normal: {
    label: 'Normal Vision',
    desc: 'Trichromatic baseline',
    m: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  },
  protanopia: {
    label: 'Protanopia',
    desc: 'Red-blind (~1% of males)',
    m: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  },
  deuteranopia: {
    label: 'Deuteranopia',
    desc: 'Green-blind (~1% of males)',
    m: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  },
  tritanopia: {
    label: 'Tritanopia',
    desc: 'Blue-yellow blind (rare)',
    m: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
  },
  protanomaly: {
    label: 'Protanomaly',
    desc: 'Red-weak (~1% of males)',
    m: [0.817, 0.183, 0, 0.333, 0.667, 0, 0, 0.125, 0.875],
  },
  deuteranomaly: {
    label: 'Deuteranomaly',
    desc: 'Green-weak (~5% of males)',
    m: [0.8, 0.2, 0, 0.258, 0.742, 0, 0, 0.142, 0.858],
  },
  achromatopsia: {
    label: 'Achromatopsia',
    desc: 'Monochromacy (no color)',
    m: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
  },
};

function makeColorBlindSampleDataUrl() {
  const c = document.createElement('canvas');
  c.width = 720;
  c.height = 420;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fdfcf9';
  ctx.fillRect(0, 0, 720, 420);

  // Palette swatches row
  const colors = ['#e11d48', '#ea580c', '#eab308', '#16a34a', '#0284c7', '#4f46e5', '#9333ea'];
  colors.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(24 + i * 96, 24, 84, 96, 12);
    ctx.fill();
  });

  // Simulated dashboard status badges (red/green/amber)
  const badges = [
    { x: 24, y: 146, bg: '#16a34a', label: 'SUCCESS: 99.4%' },
    { x: 254, y: 146, bg: '#eab308', label: 'WARNING: 42ms' },
    { x: 484, y: 146, bg: '#dc2626', label: 'ERROR: 3 FAILED' },
  ];
  badges.forEach((b) => {
    ctx.fillStyle = b.bg;
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, 212, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(b.label, b.x + 18, b.y + 30);
  });

  // Bar chart with red/green/blue series
  const bars = [
    ['Q1', 110, '#dc2626'], ['Q2', 145, '#16a34a'], ['Q3', 130, '#2563eb'],
    ['Q4', 160, '#f59e0b'], ['Q5', 95, '#9333ea'], ['Q6', 170, '#0d9488'],
  ];
  bars.forEach(([lbl, h, col], i) => {
    const x = 44 + i * 108;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(x, 385 - h, 64, h, 8);
    ctx.fill();
    ctx.fillStyle = '#2a2723';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(lbl, x + 22, 405);
  });

  return c.toDataURL('image/png');
}

export function DesignA11yTool({ toolId, preset, initialFile, onFileRecord, onStatus }) {
  const [tab, setTab] = useState(['type-scale', 'golden-ratio-calc', 'font-preview', 'font-pairing'].includes(toolId) ? 'type' : preset === 'cb' ? 'cb' : 'contrast');
  const [fg, setFg] = useState('#f8fafc');
  const [bg, setBg] = useState('#0e0e1a');
  const [cbMode, setCbMode] = useState('deuteranopia');
  const [cbImgUrl, setCbImgUrl] = useState(() => (initialFile && initialFile.type?.startsWith('image/') ? URL.createObjectURL(initialFile) : makeColorBlindSampleDataUrl()));
  const [cbImgName, setCbImgName] = useState(() => (initialFile ? initialFile.name : 'sample-ui-palette.png'));
  const cbFileRef = React.useRef(null);
  const cbCanvasRef = React.useRef(null);

  const loadSample = () => {
    setCbImgUrl(makeColorBlindSampleDataUrl());
    setCbImgName('sample-ui-palette.png');
    onStatus?.('Loaded UI accessibility test chart');
  };

  const handleCbFile = (file) => {
    if (!file) return;
    setCbImgUrl(URL.createObjectURL(file));
    setCbImgName(file.name);
    onFileRecord?.(file);
    onStatus?.(`Simulating ${CB_MATRICES[cbMode].label} on ${file.name}`);
  };

  React.useEffect(() => {
    if (tab !== 'cb' || !cbImgUrl) return;
    const img = new Image();
    img.onload = () => {
      const c = cbCanvasRef.current;
      if (!c) return;
      const maxW = 900;
      const scale = Math.min(1, maxW / img.width);
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      if (cbMode !== 'normal') {
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        const m = CB_MATRICES[cbMode].m;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          d[i] = Math.min(255, Math.max(0, r * m[0] + g * m[1] + b * m[2]));
          d[i + 1] = Math.min(255, Math.max(0, r * m[3] + g * m[4] + b * m[5]));
          d[i + 2] = Math.min(255, Math.max(0, r * m[6] + g * m[7] + b * m[8]));
        }
        ctx.putImageData(imgData, 0, 0);
      }
    };
    img.src = cbImgUrl;
  }, [tab, cbImgUrl, cbMode]);

  const lum = (hex) => {
    const { r, g, b } = hexToRgb(hex);
    const [lr, lg, lb] = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
  };

  const ratio = useMemo(() => {
    const l1 = lum(fg), l2 = lum(bg);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }, [fg, bg]);

  const exportSimulated = () => {
    cbCanvasRef.current?.toBlob((b) => {
      if (b) {
        downloadBlob(b, `${cbMode}-${cbImgName.replace(/\.[^.]+$/, '')}.png`);
        onStatus?.(`Exported ${CB_MATRICES[cbMode].label} simulation PNG`);
      }
    }, 'image/png');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        <button className={`jk-chip-btn ${tab === 'contrast' ? 'is-active' : ''}`} onClick={() => setTab('contrast')}>WCAG Contrast</button>
        <button className={`jk-chip-btn ${tab === 'cb' ? 'is-active' : ''}`} onClick={() => setTab('cb')}>Color Blindness Photo Simulator</button>
        <button className={`jk-chip-btn ${tab === 'type' ? 'is-active' : ''}`} onClick={() => setTab('type')}>Type Scale</button>
      </div>

      {tab === 'contrast' && (
        <>
          <div className="jk-row-actions">
            <label className="jk-inline-label">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
            <input className="jk-input jk-mono" style={{ width: 105 }} value={fg} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && setFg(e.target.value)} />
            <label className="jk-inline-label">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
            <input className="jk-input jk-mono" style={{ width: 105 }} value={bg} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && setBg(e.target.value)} />
            <button className="jk-btn-secondary" onClick={() => { const t = fg; setFg(bg); setBg(t); }}>Swap</button>
          </div>
          <div style={{ padding: 24, borderRadius: 14, background: bg, color: fg, border: '1px solid var(--edge)' }}>
            <h3 style={{ marginBottom: 6, color: fg }}>Sample Heading — Contrast {ratio.toFixed(2)}:1</h3>
            <p>Normal body text (WCAG AA requires 4.5:1, AAA requires 7.0:1; large text requires 3.0:1).</p>
          </div>
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Contrast Ratio</span><strong>{ratio.toFixed(2)}:1</strong></div>
            <div className="jk-kv-card"><span>WCAG AA Normal</span><strong>{ratio >= 4.5 ? 'PASS ✓' : 'FAIL ✕'}</strong></div>
            <div className="jk-kv-card"><span>WCAG AA Large</span><strong>{ratio >= 3 ? 'PASS ✓' : 'FAIL ✕'}</strong></div>
            <div className="jk-kv-card"><span>WCAG AAA Normal</span><strong>{ratio >= 7 ? 'PASS ✓' : 'FAIL ✕'}</strong></div>
          </div>
        </>
      )}

      {tab === 'cb' && (
        <div className="jk-panel-stack">
          <div className="jk-row-actions">
            <input ref={cbFileRef} type="file" accept="image/*" hidden onChange={(e) => handleCbFile(e.target.files[0])} />
            <button className="jk-btn-secondary" onClick={() => cbFileRef.current?.click()}>Upload Image / Screenshot</button>
            <button className="jk-btn-secondary" onClick={loadSample}>Load UI Test Chart</button>
            <button className="jk-btn-primary" onClick={exportSimulated}><Download size={14} /> Export Simulated PNG</button>
          </div>
          <div className="jk-chip-grid">
            {Object.entries(CB_MATRICES).map(([key, info]) => (
              <button key={key} className={`jk-chip-btn ${cbMode === key ? 'is-active' : ''}`} onClick={() => setCbMode(key)}>
                {info.label}
              </button>
            ))}
          </div>
          <p className="jk-muted">
            <strong>{CB_MATRICES[cbMode].label}:</strong> {CB_MATRICES[cbMode].desc} — pixel-accurate LMS/Viénot matrix simulation running locally on canvas.
          </p>
          <div className="jk-split-2">
            <div className="jk-panel-stack">
              <label className="jk-mini-label">Original</label>
              <div className="jk-preview-box">
                {cbImgUrl && <img src={cbImgUrl} alt="Original" className="jk-canvas-preview" />}
              </div>
            </div>
            <div className="jk-panel-stack">
              <label className="jk-mini-label">{CB_MATRICES[cbMode].label} Preview</label>
              <div className="jk-preview-box">
                <canvas ref={cbCanvasRef} className="jk-canvas-preview" />
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'type' && (
        <div className="jk-panel-stack">
          <h3>Modular Type Scale (Base 16px × 1.25 Major Third)</h3>
          <div className="jk-kv-grid">
            {[
              ['xs', '12px', '0.75rem'],
              ['sm', '14px', '0.875rem'],
              ['base', '16px', '1rem'],
              ['lg', '20px', '1.25rem'],
              ['xl', '25px', '1.563rem'],
              ['2xl', '32px', '2rem'],
              ['3xl', '40px', '2.5rem'],
            ].map(([name, px, rem]) => (
              <div key={name} className="jk-kv-card" onClick={() => copyText(`font-size: ${rem}; /* ${px} */`)}>
                <span>{name} ({rem})</span>
                <strong>{px}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 5. SVG Viewer, Optimizer & SVG to PNG ────────────────────────────────────
export function DesignSvgTool({ initialText }) {
  const [svg, setSvg] = useState(
    initialText || '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><circle cx="100" cy="100" r="80" fill="#8b5cf6"/><text x="100" y="112" font-size="48" text-anchor="middle" fill="#fff">✦</text></svg>'
  );
  const safeSvg = useMemo(() => svg.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+="[^"]*"/gi, ''), [svg]);

  const exportPng = () => {
    const img = new Image();
    const blob = new Blob([safeSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width || 512;
      c.height = img.height || 512;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b && downloadBlob(b, 'vector.png'), 'image/png');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <button className="jk-btn-secondary" onClick={() => setSvg(svg.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim())}>Optimize SVG</button>
        <button className="jk-btn-secondary" onClick={() => copyText(safeSvg)}><Copy size={14} /> Copy</button>
        <button className="jk-btn-primary" onClick={exportPng}><Download size={14} /> Export PNG</button>
      </div>
      <div className="jk-split-2">
        <textarea className="jk-textarea jk-mono" rows={10} value={svg} onChange={(e) => setSvg(e.target.value)} />
        <div className="jk-preview-box jk-checkerboard" dangerouslySetInnerHTML={{ __html: safeSvg }} />
      </div>
    </div>
  );
}

// ─── 6. E-Signature Pad & Vector SVG / PNG Maker ──────────────────────────────
export function DesignSignatureTool({ onStatus }) {
  const canvasRef = useRef(null);
  const [strokes, setStrokes] = useState([]);
  const [currentStroke, setCurrentStroke] = useState(null);
  const [inkColor, setInkColor] = useState('#111827');
  const [lineWidth, setLineWidth] = useState(3.2);
  const [bgTransparent, setBgTransparent] = useState(true);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    if (!bgTransparent) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    const all = currentStroke ? [...strokes, currentStroke] : strokes;
    all.forEach((st) => {
      if (st.points.length < 2) return;
      ctx.beginPath();
      ctx.strokeStyle = st.color;
      ctx.lineWidth = st.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.moveTo(st.points[0].x, st.points[0].y);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo(st.points[i].x, st.points[i].y);
      }
      ctx.stroke();
    });
  }, [strokes, currentStroke, bgTransparent]);

  const getPt = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvasRef.current.width,
      y: ((clientY - rect.top) / rect.height) * canvasRef.current.height,
    };
  };

  const buildSvg = () => {
    const paths = strokes
      .filter((s) => s.points.length > 1)
      .map((s) => {
        const d = s.points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
        return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
      })
      .join('');
    const bgRect = bgTransparent ? '' : '<rect width="760" height="280" fill="#ffffff"/>';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 760 280" width="760" height="280">${bgRect}${paths}</svg>`;
  };

  const exportPng = () => {
    canvasRef.current?.toBlob((b) => {
      if (b) {
        downloadBlob(b, 'signature.png');
        onStatus?.('Exported signature PNG');
      }
    }, 'image/png');
  };

  const exportSvg = () => {
    const svg = buildSvg();
    downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), 'signature.svg');
    onStatus?.('Exported vector signature SVG');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-controls-row">
        <label className="jk-inline-label">Ink Color <input type="color" value={inkColor} onChange={(e) => setInkColor(e.target.value)} /></label>
        <div className="jk-control-group">
          <label>Stroke Width: {lineWidth}px</label>
          <input type="range" min={1} max={10} step={0.4} value={lineWidth} onChange={(e) => setLineWidth(Number(e.target.value))} />
        </div>
        <label className="jk-check-row">
          <input type="checkbox" checked={bgTransparent} onChange={(e) => setBgTransparent(e.target.checked)} />
          Transparent PNG / SVG Background
        </label>
      </div>

      <div className="jk-preview-box jk-checkerboard" style={{ padding: 12 }}>
        <canvas
          ref={canvasRef}
          width={760}
          height={280}
          style={{ width: '100%', maxWidth: 760, height: 'auto', cursor: 'crosshair', touchAction: 'none', borderRadius: 10, border: '1px dashed var(--edge-strong)' }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = getPt(e);
            setCurrentStroke({ color: inkColor, width: lineWidth, points: [pt] });
          }}
          onPointerMove={(e) => {
            if (!currentStroke) return;
            const pt = getPt(e);
            setCurrentStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
          }}
          onPointerUp={() => {
            if (!currentStroke) return;
            setStrokes((prev) => [...prev, currentStroke]);
            setCurrentStroke(null);
          }}
        />
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-secondary" disabled={!strokes.length} onClick={() => setStrokes((s) => s.slice(0, -1))}><Undo2 size={14} /> Undo</button>
        <button className="jk-btn-secondary" disabled={!strokes.length} onClick={() => setStrokes([])}><Trash2 size={14} /> Clear</button>
        <button className="jk-btn-primary" disabled={!strokes.length} onClick={exportPng}><Download size={14} /> Download PNG</button>
        <button className="jk-btn-secondary" disabled={!strokes.length} onClick={exportSvg}><Download size={14} /> Download SVG</button>
        <button className="jk-btn-secondary" disabled={!strokes.length} onClick={() => copyText(buildSvg())}><Copy size={14} /> Copy SVG</button>
      </div>
    </div>
  );
}

