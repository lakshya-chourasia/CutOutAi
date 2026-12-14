import React, { useState, useMemo, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { Copy, Download, Play, Pause, RotateCcw, Upload, ScanLine } from 'lucide-react';
import { copyText, downloadBlob, emitToast } from '../utils/storage';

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

// ─── 2. QR Code, Wi-Fi, vCard, Scanner & Multi-Format Barcode Studio ─────────
const CODE39 = {
  '0':'nnnwwnwnn','1':'wnnwnnnnw','2':'nnwwnnnnw','3':'wnwwnnnnn','4':'nnnwwnnnw','5':'wnnwwnnnn','6':'nnwwwnnnn','7':'nnnwnnwnw','8':'wnnwnnwnn','9':'nnwwnnwnn',
  'A':'wnnnnwnnw','B':'nnwnnwnnw','C':'wnwnnwnnn','D':'nnnnwwnnw','E':'wnnnwwnnn','F':'nnwnwwnnn','G':'nnnnnwwnw','H':'wnnnnwwnn','I':'nnwnnwwnn','J':'nnnnwwwnn',
  'K':'wnnnnnnww','L':'nnwnnnnww','M':'wnwnnnnwn','N':'nnnnwnnww','O':'wnnnwnnwn','P':'nnwnwnnwn','Q':'nnnnnnwww','R':'wnnnnnwwn','S':'nnwnnnwwn','T':'nnnnwnwwn',
  'U':'wwnnnnnnw','V':'nwwnnnnnw','W':'wwwnnnnnn','X':'nwnnwnnnw','Y':'wwnnwnnnn','Z':'nwwnwnnnn','-':'nwnnnnwnw','.':'wwnnnnwnn',' ':'nwwnnnwnn','*':'nwnnwnwnn',
};

// Standard Code 128 patterns (indices 0..106)
const CODE128_PATTERNS = [
  '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
  '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
  '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
  '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
  '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
  '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
  '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
  '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
  '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
  '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
  '114131','311141','411131','211412','211214','211232','2331112',
];

const EAN_L = ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
const EAN_G = ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'];
const EAN_R = ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100'];
const EAN_PARITY = ['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];

function renderBitsBarcodeSvg(bits, caption, tallIndices = null) {
  const mw = 2.2;
  const pad = 16;
  const w = Math.round(bits.length * mw + pad * 2);
  const rects = [];
  for (let i = 0; i < bits.length; i++) {
    if (bits[i] === '1') {
      const h = tallIndices && tallIndices.has(i) ? 74 : 64;
      rects.push(`<rect x="${(pad + i * mw).toFixed(2)}" y="10" width="${mw}" height="${h}" fill="#111"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 100" width="${w}" height="100" style="background:#fff;max-width:100%;height:auto;">${rects.join('')}<text x="${w / 2}" y="94" text-anchor="middle" font-family="monospace" font-size="13" fill="#111">${caption.replace(/</g, '&lt;')}</text></svg>`;
}

function renderCode128Svg(raw) {
  const text = (raw || 'CUTOUT-2026').replace(/[^\x20-\x7E]/g, '').slice(0, 32) || 'CUTOUT-2026';
  const codes = [104]; // Start B
  for (let i = 0; i < text.length; i++) codes.push(text.charCodeAt(i) - 32);
  let sum = codes[0];
  for (let i = 1; i < codes.length; i++) sum += codes[i] * i;
  codes.push(sum % 103);
  codes.push(106); // Stop

  let bits = '';
  for (const c of codes) {
    const pat = CODE128_PATTERNS[c] || CODE128_PATTERNS[0];
    for (let i = 0; i < pat.length; i++) {
      bits += (i % 2 === 0 ? '1' : '0').repeat(Number(pat[i]));
    }
  }
  return renderBitsBarcodeSvg(bits, text);
}

function renderEan13Svg(raw) {
  const digits = (raw || '').replace(/\D/g, '').padEnd(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(digits[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  const full = digits + String(check);
  const parity = EAN_PARITY[Number(full[0])];
  let bits = '101';
  const tall = new Set([0, 1, 2]);
  for (let i = 1; i <= 6; i++) {
    bits += parity[i - 1] === 'L' ? EAN_L[Number(full[i])] : EAN_G[Number(full[i])];
  }
  const midStart = bits.length;
  bits += '01010';
  for (let k = midStart; k < midStart + 5; k++) tall.add(k);
  for (let i = 7; i <= 12; i++) bits += EAN_R[Number(full[i])];
  const endStart = bits.length;
  bits += '101';
  for (let k = endStart; k < endStart + 3; k++) tall.add(k);
  return renderBitsBarcodeSvg(bits, `${full[0]} ${full.slice(1, 7)} ${full.slice(7)}`, tall);
}

function renderUpcASvg(raw) {
  const digits = (raw || '').replace(/\D/g, '').padEnd(11, '0').slice(0, 11);
  let odd = 0, even = 0;
  for (let i = 0; i < 11; i++) {
    if (i % 2 === 0) odd += Number(digits[i]);
    else even += Number(digits[i]);
  }
  const check = (10 - ((odd * 3 + even) % 10)) % 10;
  const full = digits + String(check);
  let bits = '101';
  const tall = new Set([0, 1, 2]);
  for (let i = 0; i < 6; i++) bits += EAN_L[Number(full[i])];
  const midStart = bits.length;
  bits += '01010';
  for (let k = midStart; k < midStart + 5; k++) tall.add(k);
  for (let i = 6; i < 12; i++) bits += EAN_R[Number(full[i])];
  const endStart = bits.length;
  bits += '101';
  for (let k = endStart; k < endStart + 3; k++) tall.add(k);
  return renderBitsBarcodeSvg(bits, `${full[0]} ${full.slice(1, 6)} ${full.slice(6, 11)} ${full[11]}`, tall);
}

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

export function UtilQrTool({ initialText, initialFile, preset }) {
  const initialMode =
    preset === 'wifi' ? 'wifi'
    : preset === 'vcard' ? 'vcard'
    : preset === 'upi' ? 'upi'
    : preset === 'scanner' ? 'scanner'
    : ['code128', 'ean13', 'upca', 'code39'].includes(preset) ? 'barcode'
    : 'custom';

  const [qrMode, setQrMode] = useState(initialMode);
  const [barcodeFmt, setBarcodeFmt] = useState(
    ['code128', 'ean13', 'upca', 'code39'].includes(preset) ? preset : 'code128'
  );
  const [ssid, setSsid] = useState('StudioWiFi');
  const [wifiPass, setWifiPass] = useState('password123');
  const [vcName, setVcName] = useState('Alex Morgan');
  const [vcPhone, setVcPhone] = useState('+1 415 555 0199');
  const [vcEmail, setVcEmail] = useState('alex@studio.io');
  const [vcOrg, setVcOrg] = useState('CutOutAI Studio');
  const [upiId, setUpiId] = useState('studio@upi');
  const [upiName, setUpiName] = useState('CutOutAI Studio');
  const [upiAmount, setUpiAmount] = useState('499');
  const [upiNote, setUpiNote] = useState('Invoice Payment');
  const [text, setText] = useState(
    initialText || (preset === 'ean13' ? '590123412345' : preset === 'upca' ? '03600029145' : 'https://cutoutai.app')
  );
  const [fg, setFg] = useState('#000000');
  const [bg, setBg] = useState('#ffffff');
  const [ec, setEc] = useState('M');
  const [dataUrl, setDataUrl] = useState('');
  const [svgStr, setSvgStr] = useState('');
  const [scanResults, setScanResults] = useState([]);
  const [scanError, setScanError] = useState('');
  const scanInputRef = useRef(null);

  const payload = useMemo(() => {
    if (qrMode === 'wifi') return `WIFI:T:WPA;S:${ssid};P:${wifiPass};;`;
    if (qrMode === 'vcard') {
      return `BEGIN:VCARD\nVERSION:3.0\nFN:${vcName}\nORG:${vcOrg}\nTEL:${vcPhone}\nEMAIL:${vcEmail}\nEND:VCARD`;
    }
    if (qrMode === 'upi') {
      const params = new URLSearchParams();
      params.set('pa', upiId.trim() || 'merchant@upi');
      if (upiName.trim()) params.set('pn', upiName.trim());
      if (upiAmount.trim() && Number(upiAmount) > 0) params.set('am', String(Number(upiAmount)));
      if (upiNote.trim()) params.set('tn', upiNote.trim());
      params.set('cu', 'INR');
      return `upi://pay?${params.toString()}`;
    }
    return text || ' ';
  }, [qrMode, ssid, wifiPass, vcName, vcOrg, vcPhone, vcEmail, upiId, upiName, upiAmount, upiNote, text]);

  const barcodeSvg = useMemo(() => {
    if (qrMode !== 'barcode') return '';
    if (barcodeFmt === 'code128') return renderCode128Svg(text);
    if (barcodeFmt === 'ean13') return renderEan13Svg(text);
    if (barcodeFmt === 'upca') return renderUpcASvg(text);
    return renderCode39Svg(text);
  }, [qrMode, barcodeFmt, text]);

  useEffect(() => {
    if (qrMode === 'barcode' || qrMode === 'scanner') return;
    QRCode.toDataURL(payload, { width: 320, margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } }).then(setDataUrl).catch(() => {});
    QRCode.toString(payload, { type: 'svg', margin: 2, errorCorrectionLevel: ec, color: { dark: fg, light: bg } }).then(setSvgStr).catch(() => {});
  }, [payload, fg, bg, ec, qrMode]);

  const scanFile = async (file) => {
    if (!file) return;
    setScanError('');
    setScanResults([]);
    if (typeof window.BarcodeDetector === 'undefined') {
      setScanError('Your browser does not expose the native BarcodeDetector API (supported in Chromium-based browsers on desktop/Android).');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({
        formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'upc_a', 'data_matrix', 'pdf417'],
      });
      const bmp = await createImageBitmap(file);
      const found = await detector.detect(bmp);
      if (!found.length) {
        setScanError('No QR code or barcode was detected in that image.');
      } else {
        setScanResults(found.map((f) => ({ format: f.format, rawValue: f.rawValue })));
        emitToast(`Detected ${found.length} code(s)`, 'success');
      }
    } catch (e) {
      setScanError(e.message || 'Failed to scan image.');
    }
  };

  useEffect(() => {
    if (!initialFile?.type?.startsWith('image/') || qrMode !== 'scanner') return undefined;
    let active = true;
    const run = async () => {
      if (typeof window.BarcodeDetector === 'undefined') {
        if (active) setScanError('Your browser does not expose the native BarcodeDetector API.');
        return;
      }
      try {
        const detector = new window.BarcodeDetector({
          formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'upc_a', 'data_matrix', 'pdf417'],
        });
        const bmp = await createImageBitmap(initialFile);
        const found = await detector.detect(bmp);
        if (!active) return;
        if (!found.length) {
          setScanError('No QR code or barcode was detected in that image.');
          setScanResults([]);
        } else {
          setScanError('');
          setScanResults(found.map((f) => ({ format: f.format, rawValue: f.rawValue })));
          emitToast(`Detected ${found.length} code(s)`, 'success');
        }
      } catch (e) {
        if (active) setScanError(e.message || 'Failed to scan image.');
      }
    };
    run();
    return () => { active = false; };
  }, [initialFile, qrMode]);

  const downloadBarcodePng = () => {
    const blob = new Blob([barcodeSvg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width * 2;
      c.height = img.height * 2;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && downloadBlob(b, `barcode-${barcodeFmt}.png`), 'image/png');
    };
    img.src = url;
  };

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box">
        {qrMode === 'barcode' ? (
          <div style={{ background: '#fff', padding: 14, borderRadius: 10 }} dangerouslySetInnerHTML={{ __html: barcodeSvg }} />
        ) : qrMode === 'scanner' ? (
          <div className="jk-panel-stack" style={{ width: '100%' }}>
            <div className="jk-dropzone" onClick={() => scanInputRef.current?.click()}>
              <input ref={scanInputRef} type="file" accept="image/*" hidden onChange={(e) => scanFile(e.target.files[0])} />
              <ScanLine size={28} className="jk-drop-icon" />
              <h3>Upload an image containing a QR code or barcode</h3>
              <p>Decodes QR, Code 128, Code 39, EAN-13 &amp; UPC-A directly in browser memory</p>
              <button type="button" className="jk-btn-primary">Choose Image to Scan</button>
            </div>
            {scanError && <div className="jk-alert-error">{scanError}</div>}
            {scanResults.length > 0 && (
              <div className="jk-result-list">
                {scanResults.map((res, i) => (
                  <div key={i} className="jk-result-row">
                    <div>
                      <span className="jk-meta-tag" style={{ marginRight: 8 }}>{res.format}</span>
                      <code className="jk-wrap-code">{res.rawValue}</code>
                    </div>
                    <button className="jk-btn-secondary" onClick={() => copyText(res.rawValue)}><Copy size={13} /> Copy</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="jk-panel-stack" style={{ alignItems: 'center' }}>
            {dataUrl && <img src={dataUrl} alt="QR Code" style={{ width: 240, height: 240, borderRadius: 12 }} />}
            {qrMode === 'upi' && (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>{upiName || 'UPI Payee'}</div>
                <div className="jk-muted jk-mono" style={{ fontSize: 11 }}>{upiId} {upiAmount ? `· ₹${upiAmount}` : ''}</div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="jk-controls-col">
        <div className="jk-chip-grid">
          {[
            ['custom', 'Link / Text'],
            ['upi', 'UPI Pay'],
            ['wifi', 'Wi-Fi QR'],
            ['vcard', 'vCard'],
            ['barcode', 'Barcodes'],
            ['scanner', 'Scanner'],
          ].map(([id, label]) => (
            <button key={id} className={`jk-chip-btn ${qrMode === id ? 'is-active' : ''}`} onClick={() => setQrMode(id)}>
              {label}
            </button>
          ))}
        </div>

        {qrMode === 'upi' && (
          <>
            <div className="jk-control-group"><label>UPI ID (VPA)</label><input className="jk-input jk-mono" placeholder="merchant@upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} /></div>
            <div className="jk-control-group"><label>Payee Name</label><input className="jk-input" placeholder="Shop or Person Name" value={upiName} onChange={(e) => setUpiName(e.target.value)} /></div>
            <div className="jk-controls-row">
              <div className="jk-control-group"><label>Amount (₹ INR, optional)</label><input type="number" className="jk-input jk-mono" min="0" step="0.01" placeholder="Any" value={upiAmount} onChange={(e) => setUpiAmount(e.target.value)} /></div>
              <div className="jk-control-group"><label>Note (optional)</label><input className="jk-input" placeholder="Order #1024" value={upiNote} onChange={(e) => setUpiNote(e.target.value)} /></div>
            </div>
            <div className="jk-row-actions">
              <code className="jk-wrap-code jk-muted" style={{ fontSize: 11, flex: 1 }}>{payload}</code>
              <button type="button" className="jk-btn-secondary" onClick={() => copyText(payload)}><Copy size={13} /> Copy URI</button>
            </div>
          </>
        )}

        {qrMode === 'wifi' && (
          <>
            <div className="jk-control-group"><label>Wi-Fi SSID</label><input className="jk-input" value={ssid} onChange={(e) => setSsid(e.target.value)} /></div>
            <div className="jk-control-group"><label>Password</label><input className="jk-input" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} /></div>
          </>
        )}

        {qrMode === 'vcard' && (
          <>
            <div className="jk-control-group"><label>Full Name</label><input className="jk-input" value={vcName} onChange={(e) => setVcName(e.target.value)} /></div>
            <div className="jk-control-group"><label>Organization</label><input className="jk-input" value={vcOrg} onChange={(e) => setVcOrg(e.target.value)} /></div>
            <div className="jk-control-group"><label>Phone</label><input className="jk-input" value={vcPhone} onChange={(e) => setVcPhone(e.target.value)} /></div>
            <div className="jk-control-group"><label>Email</label><input className="jk-input" value={vcEmail} onChange={(e) => setVcEmail(e.target.value)} /></div>
          </>
        )}

        {qrMode === 'barcode' && (
          <>
            <div className="jk-seg-row">
              {[['code128', 'Code 128'], ['ean13', 'EAN-13'], ['upca', 'UPC-A'], ['code39', 'Code 39']].map(([id, label]) => (
                <button key={id} className={barcodeFmt === id ? 'is-active' : ''} onClick={() => setBarcodeFmt(id)}>{label}</button>
              ))}
            </div>
            <div className="jk-control-group">
              <label>{barcodeFmt === 'ean13' ? '12 Digits (check digit auto-added)' : barcodeFmt === 'upca' ? '11 Digits (check digit auto-added)' : 'Barcode Value'}</label>
              <input className="jk-input jk-mono" value={text} onChange={(e) => setText(e.target.value)} />
            </div>
          </>
        )}

        {qrMode === 'custom' && (
          <div className="jk-control-group">
            <label>Content (URL, Text, Email)</label>
            <textarea className="jk-textarea" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
        )}

        {['custom', 'upi', 'wifi', 'vcard'].includes(qrMode) && (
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

        {qrMode !== 'scanner' && (
          <div className="jk-btn-stack">
            {qrMode === 'barcode' ? (
              <>
                <button className="jk-btn-primary" onClick={() => downloadBlob(new Blob([barcodeSvg], { type: 'image/svg+xml' }), `barcode-${barcodeFmt}.svg`)}>
                  <Download size={14} /> Download SVG
                </button>
                <button className="jk-btn-secondary" onClick={downloadBarcodePng}>
                  <Download size={14} /> Download PNG
                </button>
              </>
            ) : (
              <>
                <button className="jk-btn-primary" onClick={() => {
                  const a = document.createElement('a'); a.href = dataUrl; a.download = 'qrcode.png'; a.click();
                }}><Download size={14} /> Download PNG</button>
                <button className="jk-btn-secondary" onClick={() => downloadBlob(new Blob([svgStr], { type: 'image/svg+xml' }), 'qrcode.svg')}><Download size={14} /> Download SVG</button>
              </>
            )}
          </div>
        )}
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
