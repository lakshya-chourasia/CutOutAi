import React, { useState, useMemo } from 'react';
import { Copy, Download, RefreshCw } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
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

// ─── 1. Color Picker, Harmonies & Scale ───────────────────────────────────────
export function DesignColorTool() {
  const [hex, setHex] = useState('#8b5cf6');
  const rgb = useMemo(() => hexToRgb(hex), [hex]);
  const hsl = useMemo(() => rgbToHsl(rgb.r, rgb.g, rgb.b), [rgb]);

  const randomize = () => {
    const c = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0');
    setHex(c);
  };

  const scale = [95, 88, 78, 66, 54, 44, 34, 24, 15, 8].map((l, i) => ({
    step: [50, 100, 200, 300, 400, 500, 600, 700, 800, 900][i],
    css: `hsl(${hsl.h}, ${hsl.s}%, ${l}%)`,
  }));

  const harmonies = [
    ['Base', `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`],
    ['Complementary', `hsl(${(hsl.h + 180) % 360}, ${hsl.s}%, ${hsl.l}%)`],
    ['Analogous -30°', `hsl(${(hsl.h + 330) % 360}, ${hsl.s}%, ${hsl.l}%)`],
    ['Analogous +30°', `hsl(${(hsl.h + 30) % 360}, ${hsl.s}%, ${hsl.l}%)`],
    ['Triadic 1', `hsl(${(hsl.h + 120) % 360}, ${hsl.s}%, ${hsl.l}%)`],
    ['Triadic 2', `hsl(${(hsl.h + 240) % 360}, ${hsl.s}%, ${hsl.l}%)`],
  ];

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input type="color" value={hex} onChange={(e) => setHex(e.target.value)} style={{ width: 52, height: 38 }} />
        <input className="jk-input jk-mono" style={{ width: 130 }} value={hex} onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && setHex(e.target.value)} />
        <button className="jk-btn-secondary" onClick={randomize}><RefreshCw size={14} /> Random</button>
      </div>

      <div className="jk-kv-grid">
        <div className="jk-kv-card" onClick={() => copyText(hex.toUpperCase())}><span>HEX</span><strong>{hex.toUpperCase()}</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`)}><span>RGB</span><strong>{rgb.r}, {rgb.g}, {rgb.b}</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`)}><span>HSL</span><strong>{hsl.h}°, {hsl.s}%, {hsl.l}%</strong></div>
        <div className="jk-kv-card" onClick={() => copyText(`--color-primary: ${hex.toUpperCase()};`)}><span>CSS Var</span><strong>--color-primary</strong></div>
      </div>

      <label className="jk-mini-label">Color Harmonies (click to copy)</label>
      <div className="jk-swatch-grid">
        {harmonies.map(([lbl, css]) => (
          <button key={lbl} className="jk-swatch-card" onClick={() => copyText(css)}>
            <div className="jk-swatch-color" style={{ background: css }} />
            <span>{lbl}</span>
          </button>
        ))}
      </div>

      <label className="jk-mini-label">50–900 Shade Scale (click to copy)</label>
      <div className="jk-swatch-grid">
        {scale.map((s) => (
          <button key={s.step} className="jk-swatch-card" onClick={() => copyText(s.css)}>
            <div className="jk-swatch-color" style={{ background: s.css }} />
            <span>{s.step}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── 2. Gradient Generator ────────────────────────────────────────────────────
export function DesignGradientTool() {
  const [type, setType] = useState('linear');
  const [angle, setAngle] = useState(135);
  const [c1, setC1] = useState('#8b5cf6');
  const [c2, setC2] = useState('#10b981');

  const cssVal =
    type === 'linear'
      ? `linear-gradient(${angle}deg, ${c1}, ${c2})`
      : type === 'radial'
        ? `radial-gradient(circle, ${c1}, ${c2})`
        : `conic-gradient(from ${angle}deg, ${c1}, ${c2}, ${c1})`;

  const exportPng = () => {
    const c = document.createElement('canvas');
    c.width = 1600; c.height = 900;
    const ctx = c.getContext('2d');
    const grad = type === 'radial'
      ? ctx.createRadialGradient(800, 450, 50, 800, 450, 800)
      : ctx.createLinearGradient(0, 0, 1600, 900);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1600, 900);
    c.toBlob((b) => b && downloadBlob(b, 'gradient.png'), 'image/png');
  };

  return (
    <div className="jk-panel-stack">
      <div style={{ height: 220, borderRadius: 16, background: cssVal, border: '1px solid var(--border)' }} />
      <div className="jk-row-actions">
        {['linear', 'radial', 'conic'].map((t) => (
          <button key={t} className={`jk-chip-btn ${type === t ? 'is-active' : ''}`} onClick={() => setType(t)}>{t}</button>
        ))}
        <input type="color" value={c1} onChange={(e) => setC1(e.target.value)} />
        <input type="color" value={c2} onChange={(e) => setC2(e.target.value)} />
        {type !== 'radial' && <label className="jk-inline-label">Angle: {angle}° <input type="range" min={0} max={360} value={angle} onChange={(e) => setAngle(Number(e.target.value))} /></label>}
        <button className="jk-btn-secondary" onClick={() => copyText(`background: ${cssVal};`)}><Copy size={14} /> Copy CSS</button>
        <button className="jk-btn-primary" onClick={exportPng}><Download size={14} /> Export PNG</button>
      </div>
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

// ─── 4. WCAG Contrast Checker & Type Scale ────────────────────────────────────
export function DesignA11yTool() {
  const [fg, setFg] = useState('#f8fafc');
  const [bg, setBg] = useState('#0e0e1a');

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

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <label className="jk-inline-label">Foreground <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
        <label className="jk-inline-label">Background <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
      </div>
      <div style={{ padding: 24, borderRadius: 14, background: bg, color: fg, border: '1px solid var(--border)' }}>
        <h3 style={{ marginBottom: 6 }}>Sample Heading — Contrast {ratio.toFixed(2)}:1</h3>
        <p>Normal body text (AA requires 4.5:1, AAA requires 7.0:1).</p>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Ratio</span><strong>{ratio.toFixed(2)}:1</strong></div>
        <div className="jk-kv-card"><span>WCAG AA Normal</span><strong>{ratio >= 4.5 ? 'PASS ✓' : 'FAIL ✕'}</strong></div>
        <div className="jk-kv-card"><span>WCAG AAA Normal</span><strong>{ratio >= 7 ? 'PASS ✓' : 'FAIL ✕'}</strong></div>
      </div>
      <hr className="jk-divider" />
      <h3>Color Blindness Simulation Preview</h3>
      <div className="jk-kv-grid">
        {[
          ['Normal Vision', 'none'],
          ['Protanopia', 'sepia(35%) saturate(70%) hue-rotate(-15deg)'],
          ['Deuteranopia', 'sepia(40%) saturate(65%) hue-rotate(15deg)'],
          ['Tritanopia', 'hue-rotate(140deg) saturate(85%)'],
          ['Achromatopsia', 'grayscale(100%)'],
        ].map(([label, filt]) => (
          <div key={label} style={{ padding: 12, borderRadius: 10, background: bg, color: fg, border: '1px solid var(--edge)', filter: filt }}>
            <strong>{label}</strong>
            <div style={{ fontSize: 12 }}>Sample text</div>
          </div>
        ))}
      </div>
      <hr className="jk-divider" />
      <h3>Golden Ratio Type Scale (Base 16px × 1.25 / 1.618)</h3>
      <div className="jk-kv-grid">
        {['xs (12px)', 'sm (14px)', 'base (16px)', 'lg (20px)', 'xl (25px)', '2xl (32px)', '3xl (40px)'].map((lbl) => (
          <div key={lbl} className="jk-kv-card"><span>Step</span><strong>{lbl}</strong></div>
        ))}
      </div>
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
