import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Upload,
  Download,
  Undo2,
  Redo2,
  Sliders,
  MousePointer,
  ArrowUpRight,
  Type,
  Square,
  Highlighter,
  EyeOff,
  Grid,
  Copy,
  X,
  Lock,
  Unlock,
  Trash2,
} from 'lucide-react';
import { downloadBlob, emitToast, formatBytes } from '../utils/storage';
import { generateSamplePhotoFile } from '../utils/sampleGenerators';

const GRAD_PRESETS = [
  ['Dusk', '#7c3aed', '#06b6d4'],
  ['Ocean', '#0ea5e9', '#10b981'],
  ['Ember', '#f97316', '#db2777'],
  ['Mint', '#34d399', '#3b82f6'],
  ['Slate', '#0f172a', '#475569'],
  ['Aurora', '#a855f7', '#ec4899'],
];

const SOLID_SWATCHES = ['#0d0e10', '#f5f5f7', '#1e293b', '#fef3c7', '#e0e7ff', '#fce7f3'];

function loadImg(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

export default function ScreenshotStudioPro({ initialFile, preset, onFileRecord, onStatus }) {
  const hasInit = Boolean(initialFile?.type?.startsWith('image/'));
  const [imgSrc, setImgSrc] = useState(() => (hasInit ? URL.createObjectURL(initialFile) : null));
  const [origImg, setOrigImg] = useState(null);
  const [toolMode, setToolMode] = useState('design');

  // Background
  const [bgType, setBgType] = useState('gradient'); // gradient | solid | blur | none
  const [gradStart, setGradStart] = useState('#7c3aed');
  const [gradEnd, setGradEnd] = useState('#06b6d4');
  const [gradAngle, setGradAngle] = useState(135);
  const [solidColor, setSolidColor] = useState('#1d1f24');

  // Frame
  const [frame, setFrame] = useState(
    ['none', 'macos', 'windows', 'browser', 'phone', 'laptop'].includes(preset) ? preset : 'macos'
  );
  const [frameTheme, setFrameTheme] = useState('dark');
  const [cornerRadius, setCornerRadius] = useState(14);

  // Layout & Perspective
  const [paddingPct, setPaddingPct] = useState(9);
  const [shadowAmt, setShadowAmt] = useState(55);
  const [canvasAspect, setCanvasAspect] = useState('Auto');
  const [rotDeg, setRotDeg] = useState(0);
  const [tiltV, setTiltV] = useState(0);
  const [tiltH, setTiltH] = useState(0);

  // Annotations
  const [annos, setAnnos] = useState([]);
  const [history, setHistory] = useState({ past: [], future: [] });
  const [annoColor, setAnnoColor] = useState('#ff3b30');
  const [annoWidth, setAnnoWidth] = useState(5);
  const [annoOpacity, setAnnoOpacity] = useState(100);
  const [textInput, setTextInput] = useState('Highlight');
  const [boxFill, setBoxFill] = useState(false);

  const [drawing, setDrawing] = useState(false);
  const [curDraft, setCurDraft] = useState(null);

  // Export Modal
  const [exportOpen, setExportOpen] = useState(false);
  const [expFormat, setExpFormat] = useState('image/png');
  const [expQuality, setExpQuality] = useState(92);
  const [expW, setExpW] = useState(1200);
  const [expH, setExpH] = useState(800);
  const [expLock, setExpLock] = useState(true);
  const [estBytes, setEstBytes] = useState(0);

  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const loadFile = useCallback((f) => {
    if (!f || !f.type.startsWith('image/')) return;
    const url = URL.createObjectURL(f);
    setImgSrc(url);
    setAnnos([]);
    setHistory({ past: [], future: [] });
    onFileRecord?.(f);
    onStatus?.(`Loaded ${f.name}`);
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (!imgSrc) return;
    let cancelled = false;
    loadImg(imgSrc).then((im) => {
      if (!cancelled) setOrigImg(im);
    });
    return () => { cancelled = true; };
  }, [imgSrc]);

  useEffect(() => {
    if (hasInit) {
      onFileRecord?.(initialFile);
      onStatus?.(`Loaded ${initialFile.name}`);
    }
  }, [hasInit, initialFile, onFileRecord, onStatus]);

  const commitAnnos = (next) => {
    setHistory((h) => ({ past: [...h.past.slice(-20), annos], future: [] }));
    setAnnos(next);
  };

  const undo = () => {
    if (!history.past.length) return;
    const prev = history.past[history.past.length - 1];
    setHistory({ past: history.past.slice(0, -1), future: [annos, ...history.future] });
    setAnnos(prev);
  };

  const redo = () => {
    if (!history.future.length) return;
    const next = history.future[0];
    setHistory({ past: [...history.past, annos], future: history.future.slice(1) });
    setAnnos(next);
  };

  const renderCanvas = useCallback((target, maxW = 1280) => {
    if (!origImg || !target) return;
    const ctx = target.getContext('2d', { willReadFrequently: true });
    const scale = maxW > 0 ? Math.min(1, maxW / origImg.width) : 1;
    const iw = Math.round(origImg.width * scale);
    const ih = Math.round(origImg.height * scale);
    const topBar = ['macos', 'windows', 'browser'].includes(frame) ? 34 : frame === 'phone' ? 22 : 0;
    const bezel = frame === 'phone' ? 14 : frame === 'laptop' ? 18 : 0;
    const baseH = frame === 'laptop' ? 20 : frame === 'phone' ? 22 : 0;

    const cardW = iw + bezel * 2;
    const cardH = ih + topBar + bezel * 2 + baseH;
    const padPx = Math.round((Math.max(cardW, cardH) * paddingPct) / 100);

    let cw = cardW + padPx * 2;
    let ch = cardH + padPx * 2;

    if (canvasAspect !== 'Auto') {
      const [rw, rh] = canvasAspect.split(':').map(Number);
      const targetRatio = rw / rh;
      if (cw / ch < targetRatio) cw = Math.round(ch * targetRatio);
      else ch = Math.round(cw / targetRatio);
    }

    target.width = cw;
    target.height = ch;
    ctx.clearRect(0, 0, cw, ch);

    // Background
    if (bgType === 'gradient') {
      const rad = (gradAngle * Math.PI) / 180;
      const dx = Math.cos(rad) * cw * 0.5, dy = Math.sin(rad) * ch * 0.5;
      const g = ctx.createLinearGradient(cw / 2 - dx, ch / 2 - dy, cw / 2 + dx, ch / 2 + dy);
      g.addColorStop(0, gradStart);
      g.addColorStop(1, gradEnd);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    } else if (bgType === 'solid') {
      ctx.fillStyle = solidColor;
      ctx.fillRect(0, 0, cw, ch);
    } else if (bgType === 'blur') {
      ctx.save();
      ctx.filter = 'blur(36px) saturate(1.25)';
      ctx.drawImage(origImg, -40, -40, cw + 80, ch + 80);
      ctx.restore();
    }

    // Center & Perspective Transform
    const fx = (cw - cardW) / 2;
    const fy = (ch - cardH) / 2;

    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.transform(1, tiltV / 220, tiltH / 220, 1, 0, 0);
    ctx.translate(-cw / 2, -ch / 2);

    // Shadow
    if (shadowAmt > 0) {
      ctx.save();
      ctx.shadowColor = `rgba(0,0,0,${(shadowAmt / 100) * 0.65})`;
      ctx.shadowBlur = shadowAmt * 0.85;
      ctx.shadowOffsetY = shadowAmt * 0.35;
      ctx.beginPath();
      ctx.roundRect(fx, fy, cardW, cardH - baseH, frame === 'phone' ? 30 : cornerRadius);
      ctx.fillStyle = frameTheme === 'light' ? '#f8fafc' : '#14141c';
      ctx.fill();
      ctx.restore();
    }

    // Clip card
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(fx, fy, cardW, cardH - baseH, frame === 'phone' ? 30 : cornerRadius);
    ctx.clip();

    const barBg = frameTheme === 'light' ? '#f1f5f9' : '#1b1b26';
    const barFg = frameTheme === 'light' ? '#334155' : '#94a3b8';

    if (bezel > 0) {
      ctx.fillStyle = frameTheme === 'light' ? '#e2e8f0' : '#111118';
      ctx.fillRect(fx, fy, cardW, cardH - baseH);
    }

    if (topBar > 0 && frame !== 'phone') {
      ctx.fillStyle = barBg;
      ctx.fillRect(fx + bezel, fy + bezel, iw, topBar);
      if (frame === 'windows') {
        ctx.fillStyle = barFg;
        ctx.font = '13px monospace';
        ctx.fillText('—   □   ✕', fx + bezel + iw - 78, fy + bezel + 21);
      } else {
        ['#ff5f56', '#ffbd2e', '#27c93f'].forEach((c, idx) => {
          ctx.beginPath();
          ctx.arc(fx + bezel + 18 + idx * 18, fy + bezel + topBar / 2, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = c;
          ctx.fill();
        });
        if (frame === 'browser') {
          ctx.fillStyle = frameTheme === 'light' ? '#e2e8f0' : '#262636';
          ctx.beginPath();
          ctx.roundRect(fx + bezel + 84, fy + bezel + 6, Math.max(120, iw - 168), 22, 6);
          ctx.fill();
        }
      }
    }

    const imgX = fx + bezel;
    const imgY = fy + bezel + topBar;
    ctx.drawImage(origImg, imgX, imgY, iw, ih);

    // Annotations inside screenshot coordinate space
    const allAnnos = curDraft ? [...annos, curDraft] : annos;
    for (const a of allAnnos) {
      ctx.save();
      ctx.globalAlpha = (a.opacity ?? 100) / 100;
      const x1 = imgX + a.x1 * iw, y1 = imgY + a.y1 * ih;
      const x2 = imgX + a.x2 * iw, y2 = imgY + a.y2 * ih;

      if (a.type === 'redact') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      } else if (a.type === 'pixelate') {
        const rx = Math.max(imgX, Math.round(Math.min(x1, x2)));
        const ry = Math.max(imgY, Math.round(Math.min(y1, y2)));
        const rw = Math.max(4, Math.round(Math.abs(x2 - x1)));
        const rh = Math.max(4, Math.round(Math.abs(y2 - y1)));
        const block = Math.max(8, Math.round(rw / 10));
        const pData = ctx.getImageData(rx, ry, rw, rh).data;
        for (let py = 0; py < rh; py += block) {
          for (let px = 0; px < rw; px += block) {
            const idx = (py * rw + px) * 4;
            ctx.fillStyle = `rgb(${pData[idx]},${pData[idx + 1]},${pData[idx + 2]})`;
            ctx.fillRect(rx + px, ry + py, block, block);
          }
        }
      } else if (a.type === 'highlight') {
        ctx.fillStyle = 'rgba(255, 225, 77, 0.42)';
        ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
      } else if (a.type === 'box') {
        ctx.strokeStyle = a.color;
        ctx.fillStyle = a.color;
        ctx.lineWidth = a.width || 4;
        ctx.beginPath();
        ctx.roundRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1), 8);
        if (a.fill) ctx.fill();
        ctx.stroke();
      } else if (a.type === 'arrow') {
        ctx.strokeStyle = a.color;
        ctx.lineWidth = a.width || 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        const ang = Math.atan2(y2 - y1, x2 - x1);
        const head = Math.max(14, (a.width || 5) * 3);
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(ang - 0.45), y2 - head * Math.sin(ang - 0.45));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(ang + 0.45), y2 - head * Math.sin(ang + 0.45));
        ctx.stroke();
      } else if (a.type === 'text') {
        ctx.font = '700 28px Inter, sans-serif';
        ctx.fillStyle = a.color;
        ctx.shadowColor = 'rgba(0,0,0,0.45)';
        ctx.shadowBlur = 8;
        ctx.fillText(a.text || 'Label', x1, y1);
      }
      ctx.restore();
    }
    ctx.restore();

    if (frame === 'laptop') {
      ctx.fillStyle = frameTheme === 'light' ? '#cbd5e1' : '#334155';
      ctx.beginPath();
      ctx.roundRect(Math.max(12, fx - 24), fy + cardH - baseH, cardW + 48, 16, 8);
      ctx.fill();
    }
    ctx.restore();

    onStatus?.(`${cw} × ${ch} px · ${frame} (${frameTheme})`);
  }, [origImg, frame, frameTheme, cornerRadius, paddingPct, shadowAmt, canvasAspect, rotDeg, tiltV, tiltH, bgType, gradStart, gradEnd, gradAngle, solidColor, annos, curDraft, onStatus]);

  useEffect(() => {
    renderCanvas(canvasRef.current, 1280);
  }, [renderCanvas]);

  const getNormPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  };

  const onDown = (e) => {
    if (!['arrow', 'text', 'box', 'highlight', 'redact', 'pixelate'].includes(toolMode)) return;
    const [nx, ny] = getNormPt(e);
    if (toolMode === 'text') {
      commitAnnos([...annos, { id: Date.now(), type: 'text', text: textInput, color: annoColor, opacity: annoOpacity, x1: nx, y1: ny, x2: nx, y2: ny }]);
      return;
    }
    setDrawing(true);
    setCurDraft({ id: Date.now(), type: toolMode, color: annoColor, width: annoWidth, opacity: annoOpacity, fill: boxFill, x1: nx, y1: ny, x2: nx, y2: ny });
  };

  const onMove = (e) => {
    if (!drawing || !curDraft) return;
    const [nx, ny] = getNormPt(e);
    setCurDraft({ ...curDraft, x2: nx, y2: ny });
  };

  const onUp = () => {
    if (!drawing || !curDraft) return;
    commitAnnos([...annos, curDraft]);
    setCurDraft(null);
    setDrawing(false);
  };

  const openExport = () => {
    if (!canvasRef.current) return;
    setExpW(canvasRef.current.width);
    setExpH(canvasRef.current.height);
    canvasRef.current.toBlob((b) => b && setEstBytes(b.size), expFormat, expQuality / 100);
    setExportOpen(true);
  };

  const runExport = async (toClipboard = false) => {
    const out = document.createElement('canvas');
    renderCanvas(out, 0);
    const fin = document.createElement('canvas');
    fin.width = Math.max(1, expW);
    fin.height = Math.max(1, expH);
    fin.getContext('2d').drawImage(out, 0, 0, fin.width, fin.height);
    const blob = await new Promise((res) => fin.toBlob(res, expFormat, expQuality / 100));
    if (!blob) return;
    if (toClipboard && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      emitToast('Copied mockup to clipboard');
    } else {
      const ext = expFormat === 'image/png' ? 'png' : expFormat === 'image/webp' ? 'webp' : 'jpg';
      downloadBlob(blob, `screenshot-studio.${ext}`);
    }
    setExportOpen(false);
  };

  if (!imgSrc) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => loadFile(e.target.files[0])} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop a screenshot to frame &amp; annotate</h3>
        <p>macOS/Windows/Browser/Phone/Laptop frames, 3D tilt, gradients, shadows, arrows, blur/pixelate &amp; export</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose file</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            loadFile(await generateSamplePhotoFile('sample-screenshot.png'));
          }}>Try Sample Screenshot</button>
        </div>
      </div>
    );
  }

  const RAIL = [
    ['design', 'Design', Sliders],
    ['select', 'Annotations', MousePointer],
    ['arrow', 'Arrow', ArrowUpRight],
    ['text', 'Text', Type],
    ['box', 'Box', Square],
    ['highlight', 'Highlight', Highlighter],
    ['redact', 'Redact', EyeOff],
    ['pixelate', 'Pixelate', Grid],
  ];

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={undo} disabled={!history.past.length}><Undo2 size={14} /> Undo</button>
          <button className="jk-btn-secondary" onClick={redo} disabled={!history.future.length}><Redo2 size={14} /> Redo</button>
        </div>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={() => setImgSrc(null)}>New</button>
          <button className="jk-btn-primary" onClick={openExport}><Download size={14} /> Export</button>
        </div>
      </div>

      <div className="jk-editor-3pane">
        <nav className="jk-tool-rail">
          {RAIL.map((item) => {
            const [id, lbl, RailIcon] = item;
            return (
              <button key={id} className={`jk-rail-btn ${toolMode === id ? 'is-active' : ''}`} onClick={() => setToolMode(id)}>
                <RailIcon size={16} />
                <span>{lbl}</span>
              </button>
            );
          })}
        </nav>

        <div className="jk-preview-box jk-checkerboard" style={{ minHeight: 440 }}>
          <canvas
            ref={canvasRef}
            className="jk-canvas-preview"
            style={{ cursor: ['arrow', 'text', 'box', 'highlight', 'redact', 'pixelate'].includes(toolMode) ? 'crosshair' : 'default' }}
            onMouseDown={onDown}
            onMouseMove={onMove}
            onMouseUp={onUp}
            onMouseLeave={onUp}
          />
        </div>

        <div className="jk-card-box jk-inspector-scroll">
          {toolMode === 'design' ? (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Background</div>
              <div className="jk-seg-row">
                {['gradient', 'solid', 'blur', 'none'].map((tName) => (
                  <button key={tName} className={bgType === tName ? 'is-active' : ''} onClick={() => setBgType(tName)}>{tName}</button>
                ))}
              </div>
              {bgType === 'gradient' && (
                <>
                  <div className="jk-chip-grid">
                    {GRAD_PRESETS.map(([name, c1, c2]) => (
                      <button key={name} className="jk-chip-btn" onClick={() => { setGradStart(c1); setGradEnd(c2); }}>{name}</button>
                    ))}
                  </div>
                  <div className="jk-row-actions">
                    <input type="color" value={gradStart} onChange={(e) => setGradStart(e.target.value)} />
                    <input type="color" value={gradEnd} onChange={(e) => setGradEnd(e.target.value)} />
                  </div>
                  <div className="jk-control-group"><label>Angle: {gradAngle}°</label><input type="range" min={0} max={360} value={gradAngle} onChange={(e) => setGradAngle(Number(e.target.value))} /></div>
                </>
              )}
              {bgType === 'solid' && (
                <div className="jk-row-actions">
                  {SOLID_SWATCHES.map((sw) => (
                    <button key={sw} onClick={() => setSolidColor(sw)} style={{ width: 24, height: 24, borderRadius: 6, background: sw, border: '1px solid var(--edge)' }} />
                  ))}
                  <input type="color" value={solidColor} onChange={(e) => setSolidColor(e.target.value)} />
                </div>
              )}

              <div className="jk-mini-label" style={{ marginTop: 6 }}>Frame &amp; Theme</div>
              <div className="jk-chip-grid">
                {['none', 'macos', 'windows', 'browser', 'phone', 'laptop'].map((f) => (
                  <button key={f} className={`jk-chip-btn ${frame === f ? 'is-active' : ''}`} onClick={() => setFrame(f)}>{f}</button>
                ))}
              </div>
              <div className="jk-seg-row">
                {['dark', 'light'].map((ft) => (
                  <button key={ft} className={frameTheme === ft ? 'is-active' : ''} onClick={() => setFrameTheme(ft)}>{ft}</button>
                ))}
              </div>
              <div className="jk-control-group"><label>Corner radius: {cornerRadius}px</label><input type="range" min={0} max={40} value={cornerRadius} onChange={(e) => setCornerRadius(Number(e.target.value))} /></div>

              <div className="jk-mini-label" style={{ marginTop: 6 }}>Layout</div>
              <div className="jk-control-group"><label>Padding: {paddingPct}%</label><input type="range" min={0} max={30} value={paddingPct} onChange={(e) => setPaddingPct(Number(e.target.value))} /></div>
              <div className="jk-control-group"><label>Shadow: {shadowAmt}</label><input type="range" min={0} max={100} value={shadowAmt} onChange={(e) => setShadowAmt(Number(e.target.value))} /></div>
              <div className="jk-chip-grid">
                {['Auto', '16:9', '4:3', '1:1', '4:5', '9:16'].map((ar) => (
                  <button key={ar} className={`jk-chip-btn ${canvasAspect === ar ? 'is-active' : ''}`} onClick={() => setCanvasAspect(ar)}>{ar}</button>
                ))}
              </div>

              <div className="jk-mini-label" style={{ marginTop: 6 }}>Perspective (3D Tilt)</div>
              <div className="jk-control-group"><label>Rotate: {rotDeg}°</label><input type="range" min={-20} max={20} step={0.5} value={rotDeg} onChange={(e) => setRotDeg(Number(e.target.value))} /></div>
              <div className="jk-control-group"><label>Tilt vertical: {tiltV}°</label><input type="range" min={-35} max={35} value={tiltV} onChange={(e) => setTiltV(Number(e.target.value))} /></div>
              <div className="jk-control-group"><label>Tilt horizontal: {tiltH}°</label><input type="range" min={-35} max={35} value={tiltH} onChange={(e) => setTiltH(Number(e.target.value))} /></div>
            </div>
          ) : (
            <div className="jk-controls-col">
              <div className="jk-mini-label">Annotate ({toolMode.toUpperCase()})</div>
              {toolMode === 'text' && <input className="jk-input" value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Click screenshot to place" />}
              {['arrow', 'box', 'text'].includes(toolMode) && (
                <div className="jk-row-actions">
                  <input type="color" value={annoColor} onChange={(e) => setAnnoColor(e.target.value)} />
                  <input className="jk-input jk-mono" style={{ width: 96 }} value={annoColor} onChange={(e) => setAnnoColor(e.target.value)} />
                  {toolMode === 'box' && <label className="jk-inline-label"><input type="checkbox" checked={boxFill} onChange={(e) => setBoxFill(e.target.checked)} /> Fill</label>}
                </div>
              )}
              {['arrow', 'box'].includes(toolMode) && (
                <div className="jk-control-group"><label>Width: {annoWidth}px</label><input type="range" min={2} max={24} value={annoWidth} onChange={(e) => setAnnoWidth(Number(e.target.value))} /></div>
              )}
              <div className="jk-control-group"><label>Opacity: {annoOpacity}%</label><input type="range" min={20} max={100} value={annoOpacity} onChange={(e) => setAnnoOpacity(Number(e.target.value))} /></div>
              <div className="jk-mini-label" style={{ marginTop: 8 }}>Annotations ({annos.length})</div>
              <div className="jk-mini-list">
                {annos.map((a, i) => (
                  <div key={a.id} className="jk-mini-row">
                    <span>{i + 1}. {a.type}</span>
                    <button className="jk-icon-btn" onClick={() => commitAnnos(annos.filter((x) => x.id !== a.id))}><Trash2 size={12} /></button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {exportOpen && (
        <div className="jk-modal-backdrop" onClick={() => setExportOpen(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <h3>Export screenshot</h3>
              <button className="jk-icon-btn" onClick={() => setExportOpen(false)}><X size={16} /></button>
            </div>
            <div className="jk-controls-col">
              <div className="jk-seg-row">
                {[['image/png', 'PNG'], ['image/webp', 'WebP'], ['image/jpeg', 'JPEG']].map(([m, l]) => (
                  <button key={m} className={expFormat === m ? 'is-active' : ''} onClick={() => setExpFormat(m)}>{l}</button>
                ))}
              </div>
              {expFormat !== 'image/png' && (
                <div className="jk-control-group"><label>Quality: {expQuality}%</label><input type="range" min={10} max={100} value={expQuality} onChange={(e) => setExpQuality(Number(e.target.value))} /></div>
              )}
              <div className="jk-row-actions">
                <input type="number" className="jk-input" style={{ width: 100 }} value={expW} onChange={(e) => {
                  const w = Number(e.target.value); setExpW(w);
                  if (expLock && canvasRef.current) setExpH(Math.max(1, Math.round((w * canvasRef.current.height) / canvasRef.current.width)));
                }} />
                <button className="jk-icon-btn" onClick={() => setExpLock(!expLock)}>{expLock ? <Lock size={14} /> : <Unlock size={14} />}</button>
                <input type="number" className="jk-input" style={{ width: 100 }} value={expH} onChange={(e) => setExpH(Number(e.target.value))} />
              </div>
              <div className="jk-muted">Estimated size ≈ {formatBytes(estBytes)}</div>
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
