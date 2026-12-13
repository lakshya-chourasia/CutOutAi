import React, { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Play, Pause, RotateCcw } from 'lucide-react';
import { copyText, downloadBlob } from '../utils/storage';

// ─── 1. Unit Converter (11 Categories) ────────────────────────────────────────
const UNIT_CATS = {
  Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
  Mass: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125, t: 1000 },
  Area: { 'm²': 1, 'km²': 1e6, 'cm²': 1e-4, 'ft²': 0.092903, acre: 4046.856, ha: 10000 },
  Volume: { L: 1, mL: 0.001, 'm³': 1000, gal: 3.78541, qt: 0.946353, cup: 0.236588 },
  Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, knot: 0.514444 },
  Time: { s: 1, ms: 0.001, min: 60, hr: 3600, day: 86400, week: 604800 },
  Data: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
  Pressure: { Pa: 1, kPa: 1000, bar: 100000, psi: 6894.757, atm: 101325 },
  Energy: { J: 1, kJ: 1000, cal: 4.184, kcal: 4184, Wh: 3600, kWh: 3600000 },
  Angle: { deg: 1, rad: 57.2957795, grad: 0.9 },
};

export function UtilUnitsTool({ preset }) {
  const [cat, setCat] = useState(
    preset && (UNIT_CATS[preset] || preset === 'Temperature') ? preset : 'Length'
  );
  const [val, setVal] = useState(1);
  const [fromUnit, setFromUnit] = useState(() =>
    preset && UNIT_CATS[preset] ? Object.keys(UNIT_CATS[preset])[0] : 'm'
  );
  const [tempUnit, setTempUnit] = useState('C');

  const units = useMemo(() => UNIT_CATS[cat] || {}, [cat]);

  const rows = useMemo(() => {
    if (cat === 'Temperature') {
      const c = tempUnit === 'C' ? val : tempUnit === 'F' ? ((val - 32) * 5) / 9 : val - 273.15;
      return [
        ['°C (Celsius)', c.toFixed(4)],
        ['°F (Fahrenheit)', ((c * 9) / 5 + 32).toFixed(4)],
        ['K (Kelvin)', (c + 273.15).toFixed(4)],
      ];
    }
    const base = val * (units[fromUnit] || 1);
    return Object.entries(units).map(([u, factor]) => [u, Number((base / factor).toPrecision(10)).toString()]);
  }, [cat, val, fromUnit, tempUnit, units]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        {[...Object.keys(UNIT_CATS), 'Temperature'].map((c) => (
          <button key={c} className={`jk-chip-btn ${cat === c ? 'is-active' : ''}`} onClick={() => {
            setCat(c);
            if (c !== 'Temperature') setFromUnit(Object.keys(UNIT_CATS[c])[0]);
          }}>{c}</button>
        ))}
      </div>
      <div className="jk-row-actions">
        <input type="number" className="jk-input" style={{ width: 160 }} value={val} onChange={(e) => setVal(Number(e.target.value))} />
        {cat === 'Temperature' ? (
          <select className="jk-select" style={{ width: 120 }} value={tempUnit} onChange={(e) => setTempUnit(e.target.value)}>
            <option value="C">°C</option><option value="F">°F</option><option value="K">K</option>
          </select>
        ) : (
          <select className="jk-select" style={{ width: 140 }} value={fromUnit} onChange={(e) => setFromUnit(e.target.value)}>
            {Object.keys(units).map((u) => <option key={u}>{u}</option>)}
          </select>
        )}
      </div>
      <div className="jk-kv-grid">
        {rows.map(([u, res]) => (
          <div key={u} className="jk-kv-card" onClick={() => copyText(res)}><span>{u}</span><strong>{res}</strong></div>
        ))}
      </div>
    </div>
  );
}

// ─── 2. QR Code, Wi-Fi QR & Barcode (Code 39) Generator ──────────────────────
const CODE39 = {
  '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn',
  'A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn',
  'K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn',
  'U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','*':'nwnnwnwnn',
};

function renderCode39Svg(val) {
  const clean = `*${val.toUpperCase().replace(/[^0-9A-Z. -]/g, '') || 'CUTOUT'}*`;
  let x = 12;
  const rects = [];
  for (const ch of clean) {
    const pat = CODE39[ch] || CODE39['-'];
    for (let i = 0; i < 9; i++) {
      const w = pat[i] === 'w' ? 5 : 2;
      if (i % 2 === 0) rects.push(`<rect x="${x}" y="10" width="${w}" height="64" fill="#111"/>`);
      x += w;
    }
    x += 2;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + 12} 96" width="${x + 12}" height="96" style="background:#fff;max-width:100%;height:auto;">${rects.join('')}<text x="${(x + 12) / 2}" y="90" text-anchor="middle" font-family="monospace" font-size="13" fill="#111">${clean}</text></svg>`;
}

export function UtilQrTool({ initialText }) {
  const [qrMode, setQrMode] = useState('custom');
  const [ssid, setSsid] = useState('MyWiFi');
  const [wifiPass, setWifiPass] = useState('password123');
  const [text, setText] = useState(initialText || 'https://cutoutai.app');
  const [fg, setFg] = useState('#000000');
  const [bg, setBg] = useState('#ffffff');
  const [ec, setEc] = useState('M');
  const [dataUrl, setDataUrl] = useState('');
  const [svgStr, setSvgStr] = useState('');

  const payload = qrMode === 'wifi' ? `WIFI:T:WPA;S:${ssid};P:${wifiPass};;` : (text || ' ');
  const barcodeSvg = useMemo(() => (qrMode === 'barcode' ? renderCode39Svg(text) : ''), [qrMode, text]);

  useEffect(() => {
    if (qrMode === 'barcode') return;
    QRCode.toDataURL(payload, { width: 320, margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } }).then(setDataUrl).catch(() => {});
    QRCode.toString(payload, { type: 'svg', margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } }).then(setSvgStr).catch(() => {});
  }, [payload, fg, bg, ec, qrMode]);

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box">
        {qrMode === 'barcode' ? (
          <div style={{ background: '#fff', padding: 12, borderRadius: 10 }} dangerouslySetInnerHTML={{ __html: barcodeSvg }} />
        ) : (
          dataUrl && <img src={dataUrl} alt="QR Code" style={{ width: 240, height: 240, borderRadius: 12 }} />
        )}
      </div>
      <div className="jk-controls-col">
        <div className="jk-seg-row">
          <button className={qrMode === 'custom' ? 'is-active' : ''} onClick={() => setQrMode('custom')}>Link / Text</button>
          <button className={qrMode === 'wifi' ? 'is-active' : ''} onClick={() => setQrMode('wifi')}>Wi-Fi QR</button>
          <button className={qrMode === 'barcode' ? 'is-active' : ''} onClick={() => setQrMode('barcode')}>Barcode</button>
        </div>
        {qrMode === 'wifi' ? (
          <>
            <div className="jk-control-group"><label>Wi-Fi SSID</label><input className="jk-input" value={ssid} onChange={(e) => setSsid(e.target.value)} /></div>
            <div className="jk-control-group"><label>Password</label><input className="jk-input" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} /></div>
          </>
        ) : (
          <div className="jk-control-group"><label>{qrMode === 'barcode' ? 'Code 39 Text (A-Z, 0-9)' : 'Content (URL, Text, vCard, Email)'}</label><textarea className="jk-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} /></div>
        )}
        {qrMode !== 'barcode' && (
          <>
            <div className="jk-row-actions">
              {['L', 'M', 'Q', 'H'].map((lvl) => (
                <button key={lvl} className={`jk-chip-btn ${ec === lvl ? 'is-active' : ''}`} onClick={() => setEc(lvl)}>EC: {lvl}</button>
              ))}
            </div>
            <div className="jk-row-actions">
              <label className="jk-inline-label">FG <input type="color" value={fg} onChange={(e) => setFg(e.target.value)} /></label>
              <label className="jk-inline-label">BG <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} /></label>
            </div>
          </>
        )}
        <div className="jk-btn-stack">
          {qrMode === 'barcode' ? (
            <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob([barcodeSvg], { type: 'image/svg+xml' }), 'barcode.svg')}><Download size={14} /> Download Barcode SVG</button>
          ) : (
            <>
              <button className="jk-btn-primary" onClick={() => {
                const a = document.createElement('a'); a.href = dataUrl; a.download = 'qrcode.png'; a.click();
              }}><Download size={14} /> Download PNG</button>
              <button className="jk-btn-secondary" onClick={() => downloadBlob(new Blob([svgStr], { type: 'image/svg+xml' }), 'qrcode.svg')}><Download size={14} /> Download SVG</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── 3. Timestamp, World Clock, Date Diff & Pomodoro ──────────────────────────
export function UtilTimeTool() {
  const [epoch, setEpoch] = useState(() => Math.floor(Date.now() / 1000));
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [d1, setD1] = useState('2026-01-01');
  const [d2, setD2] = useState('2026-12-12');

  useEffect(() => {
    if (!running) return;
    const iv = setInterval(() => setPomoSec((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(iv);
  }, [running]);

  const dateStr = useMemo(() => {
    const d = new Date(epoch * 1000);
    return Number.isNaN(d.getTime()) ? 'Invalid' : d.toISOString();
  }, [epoch]);

  const diffDays = useMemo(() => {
    const t1 = Date.parse(d1), t2 = Date.parse(d2);
    if (Number.isNaN(t1) || Number.isNaN(t2)) return '—';
    return `${Math.round(Math.abs(t2 - t1) / 86400000)} days`;
  }, [d1, d2]);

  const zones = [
    ['UTC', 'UTC'],
    ['New York', 'America/New_York'],
    ['London', 'Europe/London'],
    ['Bengaluru', 'Asia/Kolkata'],
    ['Tokyo', 'Asia/Tokyo'],
  ];

  const mm = String(Math.floor(pomoSec / 60)).padStart(2, '0');
  const ss = String(pomoSec % 60).padStart(2, '0');

  return (
    <div className="jk-panel-stack">
      <h3>Unix Timestamp Converter</h3>
      <div className="jk-row-actions">
        <input type="number" className="jk-input jk-mono" style={{ width: 200 }} value={epoch} onChange={(e) => setEpoch(Number(e.target.value))} />
        <button className="jk-btn-secondary" onClick={() => setEpoch(Math.floor(Date.now() / 1000))}>Now</button>
        <code className="jk-wrap-code">{dateStr}</code>
      </div>
      <hr className="jk-divider" />
      <h3>World Clock</h3>
      <div className="jk-kv-grid">
        {zones.map(([city, tz]) => (
          <div key={city} className="jk-kv-card">
            <span>{city}</span>
            <strong>{new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: true }).format(new Date())}</strong>
          </div>
        ))}
      </div>
      <hr className="jk-divider" />
      <h3>Date Difference</h3>
      <div className="jk-row-actions">
        <input type="date" className="jk-input" style={{ width: 160 }} value={d1} onChange={(e) => setD1(e.target.value)} />
        <span>→</span>
        <input type="date" className="jk-input" style={{ width: 160 }} value={d2} onChange={(e) => setD2(e.target.value)} />
        <strong>{diffDays}</strong>
      </div>
      <hr className="jk-divider" />
      <h3>Pomodoro & Focus Timer</h3>
      <div className="jk-row-actions">
        <div style={{ fontSize: 36, fontWeight: 700, fontFamily: 'monospace' }}>{mm}:{ss}</div>
        <button className="jk-btn-primary" onClick={() => setRunning(!running)}>{running ? <Pause size={15} /> : <Play size={15} />} {running ? 'Pause' : 'Start'}</button>
        <button className="jk-btn-secondary" onClick={() => { setRunning(false); setPomoSec(25 * 60); }}><RotateCcw size={14} /> 25m</button>
        <button className="jk-btn-secondary" onClick={() => { setRunning(false); setPomoSec(5 * 60); }}>5m Break</button>
      </div>
    </div>
  );
}

// ─── 4. Finance, Math & Health Calculators ────────────────────────────────────
export function UtilCalcTool() {
  const [expr, setExpr] = useState('sqrt(144) + 2^5 * sin(pi / 2)');
  const [principal, setPrincipal] = useState(10000);
  const [rate, setRate] = useState(8);
  const [years, setYears] = useState(5);
  const [weightKg, setWeightKg] = useState(70);
  const [heightCm, setHeightCm] = useState(175);
  const [primeIn, setPrimeIn] = useState(97);

  const evalMath = useMemo(() => {
    try {
      const sanitized = expr
        .replace(/\^/g, '**')
        .replace(/\b(sin|cos|tan|sqrt|log|abs|round|floor|ceil)\b/g, 'Math.$1')
        .replace(/\bpi\b/gi, 'Math.PI')
        .replace(/\be\b/g, 'Math.E');
      if (/[^0-9+\-*/().,% MathPISQRTCOANLGBDFUCE]/.test(sanitized.replace(/Math\.\w+/g, ''))) {
        return 'Invalid expression';
      }
      const val = Function(`"use strict"; return (${sanitized})`)();
      return Number.isFinite(val) ? Number(val.toPrecision(12)).toString() : 'Error';
    } catch {
      return 'Syntax error';
    }
  }, [expr]);

  const isPrime = useMemo(() => {
    const n = Math.floor(primeIn);
    if (n < 2) return false;
    for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
    return true;
  }, [primeIn]);

  const compound = principal * Math.pow(1 + rate / 100, years);
  const monthlyRate = rate / 100 / 12;
  const months = years * 12;
  const emi = monthlyRate > 0 ? (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1) : principal / months;
  const bmi = weightKg / ((heightCm / 100) ** 2);

  return (
    <div className="jk-panel-stack">
      <h3>Scientific Expression Calculator</h3>
      <div className="jk-row-actions">
        <input className="jk-input jk-mono" style={{ flex: 1 }} value={expr} onChange={(e) => setExpr(e.target.value)} />
        <strong style={{ fontSize: 18, fontFamily: 'var(--font-mono)' }}>= {evalMath}</strong>
      </div>
      <div className="jk-row-actions">
        <label className="jk-inline-label">Prime Check: <input type="number" className="jk-input" style={{ width: 100 }} value={primeIn} onChange={(e) => setPrimeIn(Number(e.target.value))} /></label>
        <span className="jk-pill-outline">{Math.floor(primeIn)} is {isPrime ? 'Prime ✓' : 'Composite'}</span>
      </div>
      <hr className="jk-divider" />
      <h3>Compound Interest &amp; Loan EMI</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Principal</label><input type="number" className="jk-input" value={principal} onChange={(e) => setPrincipal(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Annual Rate (%)</label><input type="number" className="jk-input" value={rate} onChange={(e) => setRate(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Years</label><input type="number" className="jk-input" value={years} onChange={(e) => setYears(Number(e.target.value))} /></div>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Compound Value</span><strong>{compound.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>Monthly EMI</span><strong>{emi.toFixed(2)}</strong></div>
        <div className="jk-kv-card"><span>Rule of 72 (Doubling)</span><strong>{(72 / Math.max(0.1, rate)).toFixed(1)} yrs</strong></div>
      </div>
      <hr className="jk-divider" />
      <h3>BMI Calculator</h3>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Weight (kg)</label><input type="number" className="jk-input" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Height (cm)</label><input type="number" className="jk-input" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} /></div>
        <div className="jk-kv-card"><span>BMI</span><strong>{bmi.toFixed(1)}</strong></div>
      </div>
    </div>
  );
}

// ─── 5. Number Base, Roman Numerals & Randomizer ──────────────────────────────
export function UtilMiscTool() {
  const [num, setNum] = useState(42);
  const [dice, setDice] = useState(null);

  const numberToWords = (n) => {
    const x = Math.floor(Math.abs(n));
    if (x === 0) return 'zero';
    if (x > 999999999) return 'Max 999,999,999';
    const ones = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
    const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
    const under1000 = (k) => {
      let s = '';
      if (k >= 100) { s += ones[Math.floor(k / 100)] + ' hundred '; k %= 100; }
      if (k >= 20) { s += tens[Math.floor(k / 10)] + (k % 10 ? '-' + ones[k % 10] : ''); }
      else if (k > 0) s += ones[k];
      return s.trim();
    };
    const parts = [];
    const millions = Math.floor(x / 1000000);
    const thousands = Math.floor((x % 1000000) / 1000);
    const rest = x % 1000;
    if (millions) parts.push(`${under1000(millions)} million`);
    if (thousands) parts.push(`${under1000(thousands)} thousand`);
    if (rest) parts.push(under1000(rest));
    return (n < 0 ? 'minus ' : '') + parts.join(' ');
  };

  const toRoman = (n) => {
    if (n < 1 || n > 3999) return '1–3999 only';
    const map = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
    let r = '', x = Math.floor(n);
    for (const [v, s] of map) { while (x >= v) { r += s; x -= v; } }
    return r;
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <label className="jk-inline-label">Integer: <input type="number" className="jk-input" style={{ width: 120 }} value={num} onChange={(e) => setNum(Number(e.target.value))} /></label>
      </div>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Binary (2)</span><strong>{Math.floor(num).toString(2)}</strong></div>
        <div className="jk-kv-card"><span>Octal (8)</span><strong>{Math.floor(num).toString(8)}</strong></div>
        <div className="jk-kv-card"><span>Hex (16)</span><strong>{Math.floor(num).toString(16).toUpperCase()}</strong></div>
        <div className="jk-kv-card"><span>Roman</span><strong>{toRoman(num)}</strong></div>
        <div className="jk-kv-card"><span>In Words</span><strong>{numberToWords(num)}</strong></div>
      </div>
      <hr className="jk-divider" />
      <div className="jk-row-actions">
        {[6, 12, 20, 100].map((sides) => (
          <button key={sides} className="jk-btn-secondary" onClick={() => setDice(`d${sides}: ${Math.floor(Math.random() * sides) + 1}`)}>Roll d{sides}</button>
        ))}
        <button className="jk-btn-secondary" onClick={() => setDice(Math.random() < 0.5 ? 'Heads' : 'Tails')}>Flip Coin</button>
        {dice && <strong>{dice}</strong>}
      </div>
    </div>
  );
}
