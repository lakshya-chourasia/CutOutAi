import React, { useState, useRef, useEffect, useCallback } from 'react';
import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Upload, Download, Undo2, Redo2, RotateCw, RotateCcw, Trash2, ArrowUp, ArrowDown,
  MousePointer, Type, Pen, Highlighter, Eraser, Square, Circle, Minus, ArrowUpRight,
  EyeOff, ImagePlus, PenTool, FilePlus, ZoomIn, ZoomOut, Settings, Search, X, Underline, Strikethrough,
} from 'lucide-react';
import { downloadBlob, emitToast } from '../utils/storage';
import { generateSamplePdfFile } from '../utils/sampleGenerators';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const PDF_TOOLS = [
  ['select', 'Select', MousePointer],
  ['text', 'Add text', Type],
  ['pen', 'Pen', Pen],
  ['highlighter', 'Highlighter pen', Highlighter],
  ['eraser', 'Eraser', Eraser],
  ['highlight', 'Highlight area', Highlighter],
  ['underline', 'Underline', Underline],
  ['strike', 'Strikethrough', Strikethrough],
  ['rect', 'Rectangle', Square],
  ['ellipse', 'Ellipse', Circle],
  ['line', 'Line', Minus],
  ['arrow', 'Arrow', ArrowUpRight],
  ['redact', 'Redact', EyeOff],
];

async function parsePdfFilesToPages(fileList) {
  const arr = Array.from(fileList || []);
  const loaded = [];
  const failed = [];
  for (const f of arr) {
    try {
      const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        const vp = p.getViewport({ scale: 1.25 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        const tc = await p.getTextContent();
        const str = tc.items.map((it) => it.str).join(' ');
        loaded.push({
          id: crypto.randomUUID(),
          width: vp.width,
          height: vp.height,
          rot: 0,
          crop: { top: 0, bottom: 0, left: 0, right: 0 },
          bgDataUrl: c.toDataURL('image/png'),
          ops: [],
          textContent: str,
        });
      }
    } catch (e) {
      failed.push(`Failed to open ${f.name}: ${e.message}`);
    }
  }
  return { loaded, failed };
}

export default function PdfEditorPro({ initialFile, onFileRecord, onStatus }) {
  const [pages, setPages] = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [tool, setTool] = useState('pen');
  const [zoom, setZoom] = useState(100);
  const [searchTerm, setSearchTerm] = useState('');

  // Tool Settings
  const [color, setColor] = useState('#1f3fbf');
  const [hlColor, setHlColor] = useState('#ffe14d');
  const [strokeW, setStrokeW] = useState(2);
  const [opacity, setOpacity] = useState(100);
  const [fillShape, setFillShape] = useState(false);
  const [textVal, setTextVal] = useState('Approved');
  const [textFont, setTextFont] = useState('Helvetica');
  const [textSize, setTextSize] = useState(16);

  // History
  const [history, setHistory] = useState({ past: [], future: [] });

  // Modals: signature, decorations, metadata, export
  const [sigModal, setSigModal] = useState(false);
  const [sigMode, setSigMode] = useState('draw'); // draw | type
  const [sigTyped, setSigTyped] = useState('Lakshya Chourasia');
  const [sigInk, setSigInk] = useState('#1a2b6d');
  const [sigDrawing, setSigDrawing] = useState(false);

  const [decoModal, setDecoModal] = useState(false);
  const [addPageNums, setAddPageNums] = useState(false);
  const [headerText, setHeaderText] = useState('');
  const [footerText, setFooterText] = useState('');
  const [watermarkText, setWatermarkText] = useState('');
  const [pageBorder, setPageBorder] = useState(false);

  const [metaModal, setMetaModal] = useState(false);
  const [metaTitle, setMetaTitle] = useState('Untitled Document');
  const [metaAuthor, setMetaAuthor] = useState('');
  const [metaSubject, setMetaSubject] = useState('');
  const [metaKeywords, setMetaKeywords] = useState('');
  const [stripMeta, setStripMeta] = useState(false);

  const [exportModal, setExportModal] = useState(false);
  const [exportRange, setExportRange] = useState('all'); // all | range | split
  const [pageRangeStr, setPageRangeStr] = useState('1-');

  const [drawing, setDrawing] = useState(false);
  const [curOp, setCurOp] = useState(null);

  const canvasRef = useRef(null);
  const sigPadRef = useRef(null);
  const inputRef = useRef(null);
  const mergeRef = useRef(null);
  const imgInsertRef = useRef(null);

  const activePage = pages[activeIdx] || null;

  const commitPages = useCallback((next) => {
    setPages((prev) => {
      setHistory((h) => ({ past: [...h.past.slice(-15), prev], future: [] }));
      return next;
    });
  }, []);

  const undo = () => {
    if (!history.past.length) return;
    const prev = history.past[history.past.length - 1];
    setHistory({ past: history.past.slice(0, -1), future: [pages, ...history.future] });
    setPages(prev);
  };

  const redo = () => {
    if (!history.future.length) return;
    const next = history.future[0];
    setHistory({ past: [...history.past, pages], future: history.future.slice(1) });
    setPages(next);
  };

  const startBlank = () => {
    commitPages([
      ...pages,
      { id: crypto.randomUUID(), width: 595.3, height: 841.9, rot: 0, crop: { top: 0, bottom: 0, left: 0, right: 0 }, bgDataUrl: null, ops: [], textContent: '' },
    ]);
    setActiveIdx(pages.length);
    onStatus?.('Added blank A4 page');
  };

  const loadFiles = useCallback(async (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    arr.forEach((f) => onFileRecord?.(f));
    const { loaded, failed } = await parsePdfFilesToPages(arr);
    failed.forEach((msg) => emitToast(msg, 'error'));
    if (loaded.length) {
      commitPages([...pages, ...loaded]);
      onStatus?.(`Loaded ${loaded.length} page(s)`);
    }
  }, [commitPages, onFileRecord, onStatus, pages]);

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.pdf')) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    parsePdfFilesToPages([initialFile]).then(({ loaded, failed }) => {
      if (cancelled) return;
      failed.forEach((msg) => emitToast(msg, 'error'));
      if (loaded.length) {
        setPages(loaded);
        onStatus?.(`Loaded ${loaded.length} page(s)`);
      }
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord, onStatus]);

  const drawPageToCanvas = useCallback(async (pg, idx, total, targetCanvas) => {
    if (!pg || !targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    const swap = (pg.rot || 0) % 180 !== 0;
    const cw = Math.max(100, (swap ? pg.height : pg.width) - (pg.crop?.left || 0) - (pg.crop?.right || 0));
    const ch = Math.max(100, (swap ? pg.width : pg.height) - (pg.crop?.top || 0) - (pg.crop?.bottom || 0));
    targetCanvas.width = cw;
    targetCanvas.height = ch;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);

    if (pg.bgDataUrl) {
      const img = await new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.src = pg.bgDataUrl; });
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(((pg.rot || 0) * Math.PI) / 180);
      ctx.drawImage(img, -pg.width / 2 - (pg.crop?.left || 0), -pg.height / 2 - (pg.crop?.top || 0), pg.width, pg.height);
      ctx.restore();
    }

    if (pageBorder) {
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(18, 18, cw - 36, ch - 36);
    }
    if (headerText) {
      ctx.fillStyle = '#475569';
      ctx.font = '12px sans-serif';
      ctx.fillText(headerText, 32, 28);
    }
    if (footerText) {
      ctx.fillStyle = '#475569';
      ctx.font = '12px sans-serif';
      ctx.fillText(footerText, 32, ch - 20);
    }
    if (addPageNums) {
      ctx.fillStyle = '#475569';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Page ${idx + 1} of ${total}`, cw / 2, ch - 20);
      ctx.textAlign = 'left';
    }
    if (watermarkText) {
      ctx.save();
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate(-0.55);
      ctx.fillStyle = 'rgba(53, 84, 245, 0.16)';
      ctx.font = '700 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(watermarkText, 0, 0);
      ctx.restore();
    }

    const allOps = idx === activeIdx && curOp ? [...pg.ops, curOp] : pg.ops;
    for (const op of allOps) {
      ctx.save();
      ctx.globalAlpha = (op.opacity ?? 100) / 100;
      if (op.type === 'pen' || op.type === 'highlighter') {
        ctx.strokeStyle = op.color;
        ctx.globalAlpha = op.type === 'highlighter' ? 0.35 : (op.opacity ?? 100) / 100;
        ctx.lineWidth = op.type === 'highlighter' ? Math.max(12, op.width * 3) : op.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        op.pts.forEach(([x, y], j) => (j === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();
      } else if (op.type === 'redact') {
        ctx.fillStyle = '#000000';
        ctx.fillRect(op.x, op.y, op.w, op.h);
      } else if (op.type === 'highlight') {
        ctx.fillStyle = op.color || '#ffe14d';
        ctx.globalAlpha = 0.38;
        ctx.fillRect(op.x, op.y, op.w, op.h);
      } else if (op.type === 'rect') {
        ctx.strokeStyle = op.color;
        ctx.fillStyle = op.color;
        ctx.lineWidth = op.width || 2;
        if (op.fill) ctx.fillRect(op.x, op.y, op.w, op.h);
        ctx.strokeRect(op.x, op.y, op.w, op.h);
      } else if (op.type === 'ellipse') {
        ctx.strokeStyle = op.color;
        ctx.fillStyle = op.color;
        ctx.lineWidth = op.width || 2;
        ctx.beginPath();
        ctx.ellipse(op.x + op.w / 2, op.y + op.h / 2, Math.abs(op.w / 2), Math.abs(op.h / 2), 0, 0, Math.PI * 2);
        if (op.fill) ctx.fill();
        ctx.stroke();
      } else if (op.type === 'line' || op.type === 'arrow' || op.type === 'underline' || op.type === 'strike') {
        ctx.strokeStyle = op.color;
        ctx.lineWidth = op.width || 2;
        ctx.beginPath();
        ctx.moveTo(op.x, op.y);
        ctx.lineTo(op.x + op.w, op.y + (op.type === 'underline' || op.type === 'strike' ? 0 : op.h));
        ctx.stroke();
        if (op.type === 'arrow') {
          const ex = op.x + op.w, ey = op.y + op.h;
          const ang = Math.atan2(op.h, op.w);
          const head = 12;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - head * Math.cos(ang - 0.45), ey - head * Math.sin(ang - 0.45));
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - head * Math.cos(ang + 0.45), ey - head * Math.sin(ang + 0.45));
          ctx.stroke();
        }
      } else if (op.type === 'text') {
        ctx.fillStyle = op.color;
        ctx.font = `600 ${op.size || 16}px ${op.font === 'Times' ? 'serif' : op.font === 'Courier' ? 'monospace' : 'sans-serif'}`;
        ctx.fillText(op.text, op.x, op.y);
      } else if (op.type === 'image' && op.imgUrl) {
        const im = await new Promise((res) => { const el = new Image(); el.onload = () => res(el); el.src = op.imgUrl; });
        ctx.drawImage(im, op.x, op.y, op.w, op.h);
      }
      ctx.restore();
    }
  }, [activeIdx, curOp, addPageNums, headerText, footerText, watermarkText, pageBorder]);

  useEffect(() => {
    if (activePage && canvasRef.current) {
      drawPageToCanvas(activePage, activeIdx, pages.length, canvasRef.current);
    }
  }, [activePage, activeIdx, pages.length, drawPageToCanvas]);

  const getPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) * canvasRef.current.width) / r.width, ((e.clientY - r.top) * canvasRef.current.height) / r.height];
  };

  const onDown = (e) => {
    if (!activePage || tool === 'select') return;
    const [x, y] = getPt(e);
    if (tool === 'text') {
      commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, { type: 'text', x, y, text: textVal || 'Text', color, font: textFont, size: textSize, opacity }] } : p)));
      return;
    }
    if (tool === 'eraser') {
      const idx = activePage.ops.map((o) => o.type === 'pen' || o.type === 'highlighter').lastIndexOf(true);
      if (idx !== -1) commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: p.ops.filter((_, j) => j !== idx) } : p)));
      return;
    }
    setDrawing(true);
    if (tool === 'pen' || tool === 'highlighter') {
      setCurOp({ type: tool, color: tool === 'highlighter' ? hlColor : color, width: strokeW, opacity, pts: [[x, y]] });
    } else {
      setCurOp({ type: tool, color: tool === 'highlight' ? hlColor : color, width: strokeW, opacity, fill: fillShape, x, y, w: 0, h: 0 });
    }
  };

  const onMove = (e) => {
    if (!drawing || !curOp) return;
    const [x, y] = getPt(e);
    if (curOp.type === 'pen' || curOp.type === 'highlighter') {
      setCurOp({ ...curOp, pts: [...curOp.pts, [x, y]] });
    } else {
      setCurOp({ ...curOp, w: x - curOp.x, h: y - curOp.y });
    }
  };

  const onUp = () => {
    if (!drawing || !curOp) return;
    commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, curOp] } : p)));
    setCurOp(null);
    setDrawing(false);
  };

  const placeSignature = () => {
    if (!activePage) return;
    let url = '';
    if (sigMode === 'draw' && sigPadRef.current) {
      url = sigPadRef.current.toDataURL('image/png');
    } else {
      const c = document.createElement('canvas');
      c.width = 360; c.height = 100;
      const ctx = c.getContext('2d');
      ctx.font = 'italic 700 38px Georgia, serif';
      ctx.fillStyle = sigInk;
      ctx.fillText(sigTyped || 'Signature', 14, 62);
      url = c.toDataURL('image/png');
    }
    commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, { type: 'image', imgUrl: url, x: 60, y: p.height - 150, w: 190, h: 65, opacity: 100 }] } : p)));
    setSigModal(false);
    emitToast('Signature placed on page');
  };

  const insertImageOnPage = (f) => {
    if (!f || !activePage) return;
    const url = URL.createObjectURL(f);
    commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, { type: 'image', imgUrl: url, x: 80, y: 120, w: 200, h: 150, opacity: 100 }] } : p)));
  };

  const updateCrop = (edge, val) => {
    commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, crop: { ...p.crop, [edge]: Math.max(0, Number(val)) } } : p)));
  };

  const applyCropAll = () => {
    if (!activePage) return;
    const curCrop = activePage.crop || { top: 0, bottom: 0, left: 0, right: 0 };
    commitPages(pages.map((p) => ({ ...p, crop: { ...curCrop } })));
    emitToast('Applied crop to all pages');
  };

  const movePage = (idx, dir) => {
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= pages.length) return;
    const next = [...pages];
    [next[idx], next[tgt]] = [next[tgt], next[idx]];
    commitPages(next);
    setActiveIdx(tgt);
  };

  const exportPdf = async () => {
    if (exportRange === 'split') {
      const zip = new JSZip();
      for (let idx = 0; idx < pages.length; idx++) {
        const single = await PDFDocument.create();
        const off = document.createElement('canvas');
        await drawPageToCanvas(pages[idx], idx, pages.length, off);
        const pngBlob = await new Promise((res) => off.toBlob(res, 'image/png'));
        const png = await single.embedPng(await pngBlob.arrayBuffer());
        const p = single.addPage([off.width, off.height]);
        p.drawImage(png, { x: 0, y: 0, width: off.width, height: off.height });
        zip.file(`${metaTitle || 'page'}-${idx + 1}.pdf`, await single.save());
      }
      downloadBlob(await zip.generateAsync({ type: 'blob' }), `${metaTitle || 'split'}-pages.zip`);
      setExportModal(false);
      return;
    }

    const doc = await PDFDocument.create();
    if (!stripMeta) {
      if (metaTitle) doc.setTitle(metaTitle);
      if (metaAuthor) doc.setAuthor(metaAuthor);
      if (metaSubject) doc.setSubject(metaSubject);
      if (metaKeywords) doc.setKeywords(metaKeywords.split(',').map((k) => k.trim()).filter(Boolean));
    }

    let indices = pages.map((_, i) => i);
    if (exportRange === 'range') {
      const picked = new Set();
      pageRangeStr.split(',').forEach((seg) => {
        const s = seg.trim();
        if (s.includes('-')) {
          const [aStr, bStr] = s.split('-');
          const a = Math.max(1, Number(aStr) || 1);
          const b = Math.min(pages.length, Number(bStr) || pages.length);
          for (let k = a; k <= b; k++) picked.add(k - 1);
        } else {
          const k = Number(s);
          if (k >= 1 && k <= pages.length) picked.add(k - 1);
        }
      });
      if (picked.size) indices = [...picked];
    }

    for (const idx of indices) {
      const off = document.createElement('canvas');
      await drawPageToCanvas(pages[idx], idx, pages.length, off);
      const pngBlob = await new Promise((res) => off.toBlob(res, 'image/png'));
      const png = await doc.embedPng(await pngBlob.arrayBuffer());
      const p = doc.addPage([off.width, off.height]);
      p.drawImage(png, { x: 0, y: 0, width: off.width, height: off.height });
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), `${metaTitle || 'edited'}.pdf`);
    setExportModal(false);
  };

  if (!pages.length) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" multiple hidden onChange={(e) => loadFiles(e.target.files)} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop a PDF to edit (or merge multiple)</h3>
        <p>13+ tools, Draw &amp; Type Signatures, Crop Margins, Headers/Footers/Watermarks, Redact &amp; Metadata Strip</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose files</button>
          <button type="button" className="jk-btn-secondary" onClick={(e) => { e.stopPropagation(); startBlank(); }}>
            Start with a blank page
          </button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            loadFiles([await generateSamplePdfFile()]);
          }}>Try Sample PDF</button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      {/* Top Bar */}
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={undo} disabled={!history.past.length}><Undo2 size={14} /></button>
          <button className="jk-btn-secondary" onClick={redo} disabled={!history.future.length}><Redo2 size={14} /></button>
          <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.max(40, z - 15))}><ZoomOut size={14} /></button>
          <button className="jk-chip-btn" onClick={() => setZoom(100)}>{zoom}%</button>
          <button className="jk-icon-btn" onClick={() => setZoom((z) => Math.min(200, z + 15))}><ZoomIn size={14} /></button>
          <input ref={imgInsertRef} type="file" accept="image/*" hidden onChange={(e) => insertImageOnPage(e.target.files[0])} />
          <button className="jk-btn-secondary" onClick={() => imgInsertRef.current?.click()}><ImagePlus size={14} /> Insert Image</button>
          <button className="jk-btn-secondary" onClick={() => setSigModal(true)}><PenTool size={14} /> Signature</button>
          <button className="jk-btn-secondary" onClick={() => setDecoModal(true)}>Header / Watermark</button>
          <button className="jk-btn-secondary" onClick={() => setMetaModal(true)}><Settings size={14} /> Metadata</button>
        </div>
        <div className="jk-row-actions">
          <button className="jk-btn-primary" onClick={() => setExportModal(true)}><Download size={14} /> Export PDF</button>
        </div>
      </div>

      {/* Tool Strip */}
      <div className="jk-chip-grid">
        {PDF_TOOLS.map((item) => {
          const [id, lbl, ToolIcon] = item;
          return (
            <button key={id} className={`jk-chip-btn ${tool === id ? 'is-active' : ''}`} onClick={() => setTool(id)}>
              <ToolIcon size={13} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              {lbl}
            </button>
          );
        })}
      </div>

      {/* 3-Pane Workspace */}
      <div className="jk-3pane">
        {/* Left Pages Rail */}
        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Pages ({pages.length})</div>
          <div className="jk-row-actions">
            <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={startBlank}><FilePlus size={13} /> Blank</button>
            <input ref={mergeRef} type="file" accept=".pdf" multiple hidden onChange={(e) => loadFiles(e.target.files)} />
            <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => mergeRef.current?.click()}>+ PDF</button>
          </div>
          {searchTerm && (
            <div className="jk-muted">
              Found on: {pages.map((p, i) => (p.textContent?.toLowerCase().includes(searchTerm.toLowerCase()) ? `p.${i + 1}` : null)).filter(Boolean).join(', ') || 'none'}
            </div>
          )}
          <div className="jk-mini-list">
            {pages.map((p, idx) => (
              <div key={p.id} className={`jk-mini-row ${idx === activeIdx ? 'is-active' : ''}`} onClick={() => setActiveIdx(idx)} style={{ cursor: 'pointer' }}>
                <span>Page {idx + 1}</span>
                <div className="jk-row-actions" style={{ gap: 2 }}>
                  <button className="jk-icon-btn" style={{ width: 22, height: 22 }} onClick={(e) => { e.stopPropagation(); movePage(idx, -1); }}><ArrowUp size={11} /></button>
                  <button className="jk-icon-btn" style={{ width: 22, height: 22 }} onClick={(e) => { e.stopPropagation(); movePage(idx, 1); }}><ArrowDown size={11} /></button>
                  {pages.length > 1 && (
                    <button className="jk-icon-btn" style={{ width: 22, height: 22 }} onClick={(e) => {
                      e.stopPropagation();
                      const next = pages.filter((_, j) => j !== idx);
                      commitPages(next);
                      setActiveIdx(Math.max(0, Math.min(activeIdx, next.length - 1)));
                    }}><Trash2 size={11} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Center Canvas */}
        <div className="jk-preview-box" style={{ background: 'var(--surface-2)', overflow: 'auto', minHeight: 480 }}>
          <canvas
            ref={canvasRef}
            style={{ width: `${zoom}%`, maxWidth: zoom <= 100 ? '100%' : 'none', boxShadow: 'var(--sh)', cursor: tool === 'select' ? 'default' : 'crosshair', background: '#fff' }}
            onMouseDown={onDown}
            onMouseMove={onMove}
            onMouseUp={onUp}
            onMouseLeave={onUp}
          />
        </div>

        {/* Right Inspector */}
        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Page {activeIdx + 1} of {pages.length}</div>
          <div className="jk-kv-card"><span>Dimensions</span><strong>{Math.round(activePage.width)} × {Math.round(activePage.height)} pt</strong></div>
          <div className="jk-row-actions">
            <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, rot: (p.rot + 270) % 360 } : p)))}><RotateCcw size={13} /> 90°</button>
            <button className="jk-btn-secondary" style={{ flex: 1 }} onClick={() => commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, rot: (p.rot + 90) % 360 } : p)))}><RotateCw size={13} /> 90°</button>
          </div>

          <div className="jk-mini-label" style={{ marginTop: 6 }}>Crop Margins (pt)</div>
          <div className="jk-controls-row">
            {['top', 'bottom', 'left', 'right'].map((edge) => (
              <div key={edge} className="jk-control-group">
                <label>{edge}</label>
                <input type="number" className="jk-input" value={activePage.crop?.[edge] || 0} onChange={(e) => updateCrop(edge, e.target.value)} />
              </div>
            ))}
          </div>
          <div className="jk-row-actions">
            <button className="jk-chip-btn" onClick={applyCropAll}>Apply all</button>
            <button className="jk-chip-btn" onClick={() => commitPages(pages.map((p, i) => (i === activeIdx ? { ...p, crop: { top: 0, bottom: 0, left: 0, right: 0 } } : p)))}>Reset</button>
          </div>

          <hr className="jk-divider" />
          <div className="jk-mini-label">Tool Settings ({tool})</div>
          {tool === 'text' && (
            <>
              <input className="jk-input" value={textVal} onChange={(e) => setTextVal(e.target.value)} placeholder="Click page to place" />
              <div className="jk-controls-row">
                <select className="jk-select" value={textFont} onChange={(e) => setTextFont(e.target.value)}>
                  <option>Helvetica</option><option>Times</option><option>Courier</option>
                </select>
                <input type="number" className="jk-input" value={textSize} onChange={(e) => setTextSize(Number(e.target.value))} />
              </div>
            </>
          )}
          <div className="jk-row-actions">
            <input type="color" value={tool === 'highlighter' || tool === 'highlight' ? hlColor : color} onChange={(e) => (tool === 'highlighter' || tool === 'highlight' ? setHlColor(e.target.value) : setColor(e.target.value))} />
            {['rect', 'ellipse'].includes(tool) && (
              <label className="jk-inline-label"><input type="checkbox" checked={fillShape} onChange={(e) => setFillShape(e.target.checked)} /> Fill</label>
            )}
          </div>
          <div className="jk-control-group"><label>Stroke Width: {strokeW} pt</label><input type="range" min={1} max={18} value={strokeW} onChange={(e) => setStrokeW(Number(e.target.value))} /></div>
          <div className="jk-control-group"><label>Opacity: {opacity}%</label><input type="range" min={15} max={100} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></div>

          <hr className="jk-divider" />
          <div className="jk-control-group">
            <label><Search size={12} /> Search text in PDF</label>
            <input className="jk-input" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
          </div>
          <button className="jk-btn-secondary" onClick={() => setPages([])}>Close Document</button>
        </div>
      </div>

      {/* Signature Modal */}
      {sigModal && (
        <div className="jk-modal-backdrop" onClick={() => setSigModal(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head"><h3>Add signature</h3><button className="jk-icon-btn" onClick={() => setSigModal(false)}><X size={16} /></button></div>
            <div className="jk-row-actions" style={{ marginBottom: 10 }}>
              <div className="jk-seg-row">
                <button className={sigMode === 'draw' ? 'is-active' : ''} onClick={() => setSigMode('draw')}>Draw</button>
                <button className={sigMode === 'type' ? 'is-active' : ''} onClick={() => setSigMode('type')}>Type</button>
              </div>
              <input type="color" value={sigInk} onChange={(e) => setSigInk(e.target.value)} />
            </div>
            {sigMode === 'draw' ? (
              <canvas
                ref={sigPadRef} width={380} height={140}
                style={{ background: '#fff', border: '1px solid var(--edge)', borderRadius: 10, cursor: 'crosshair', display: 'block', width: '100%' }}
                onMouseDown={(e) => {
                  const ctx = sigPadRef.current.getContext('2d');
                  const r = sigPadRef.current.getBoundingClientRect();
                  ctx.beginPath();
                  ctx.moveTo(((e.clientX - r.left) * 380) / r.width, ((e.clientY - r.top) * 140) / r.height);
                  ctx.strokeStyle = sigInk; ctx.lineWidth = 3;
                  setSigDrawing(true);
                }}
                onMouseMove={(e) => {
                  if (!sigDrawing) return;
                  const ctx = sigPadRef.current.getContext('2d');
                  const r = sigPadRef.current.getBoundingClientRect();
                  ctx.lineTo(((e.clientX - r.left) * 380) / r.width, ((e.clientY - r.top) * 140) / r.height);
                  ctx.stroke();
                }}
                onMouseUp={() => setSigDrawing(false)}
              />
            ) : (
              <input className="jk-input" value={sigTyped} onChange={(e) => setSigTyped(e.target.value)} placeholder="Type your name" />
            )}
            <div className="jk-modal-actions">
              {sigMode === 'draw' && <button className="jk-btn-secondary" onClick={() => sigPadRef.current?.getContext('2d').clearRect(0, 0, 380, 140)}>Clear</button>}
              <button className="jk-btn-primary" onClick={placeSignature}>Place signature</button>
            </div>
          </div>
        </div>
      )}

      {/* Header, Footer, Watermark Modal */}
      {decoModal && (
        <div className="jk-modal-backdrop" onClick={() => setDecoModal(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head"><h3>Header, footer &amp; watermark</h3><button className="jk-icon-btn" onClick={() => setDecoModal(false)}><X size={16} /></button></div>
            <div className="jk-controls-col">
              <label className="jk-check-row"><input type="checkbox" checked={addPageNums} onChange={(e) => setAddPageNums(e.target.checked)} /> Add page numbers</label>
              <label className="jk-check-row"><input type="checkbox" checked={pageBorder} onChange={(e) => setPageBorder(e.target.checked)} /> Draw page border</label>
              <div className="jk-control-group"><label>Header text</label><input className="jk-input" value={headerText} onChange={(e) => setHeaderText(e.target.value)} /></div>
              <div className="jk-control-group"><label>Footer text</label><input className="jk-input" value={footerText} onChange={(e) => setFooterText(e.target.value)} /></div>
              <div className="jk-control-group"><label>Watermark text</label><input className="jk-input" value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} /></div>
            </div>
            <div className="jk-modal-actions"><button className="jk-btn-primary" onClick={() => setDecoModal(false)}>Done</button></div>
          </div>
        </div>
      )}

      {/* Metadata Modal */}
      {metaModal && (
        <div className="jk-modal-backdrop" onClick={() => setMetaModal(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head"><h3>Document properties</h3><button className="jk-icon-btn" onClick={() => setMetaModal(false)}><X size={16} /></button></div>
            <div className="jk-controls-col">
              <div className="jk-control-group"><label>Title</label><input className="jk-input" value={metaTitle} onChange={(e) => setMetaTitle(e.target.value)} /></div>
              <div className="jk-control-group"><label>Author</label><input className="jk-input" value={metaAuthor} onChange={(e) => setMetaAuthor(e.target.value)} /></div>
              <div className="jk-control-group"><label>Subject</label><input className="jk-input" value={metaSubject} onChange={(e) => setMetaSubject(e.target.value)} /></div>
              <div className="jk-control-group"><label>Keywords (comma separated)</label><input className="jk-input" value={metaKeywords} onChange={(e) => setMetaKeywords(e.target.value)} /></div>
              <label className="jk-check-row"><input type="checkbox" checked={stripMeta} onChange={(e) => setStripMeta(e.target.checked)} /> Strip all metadata on export</label>
            </div>
            <div className="jk-modal-actions"><button className="jk-btn-primary" onClick={() => setMetaModal(false)}>Done</button></div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {exportModal && (
        <div className="jk-modal-backdrop" onClick={() => setExportModal(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head"><h3>Export PDF</h3><button className="jk-icon-btn" onClick={() => setExportModal(false)}><X size={16} /></button></div>
            <div className="jk-controls-col">
              <div className="jk-seg-row">
                <button className={exportRange === 'all' ? 'is-active' : ''} onClick={() => setExportRange('all')}>Whole document</button>
                <button className={exportRange === 'range' ? 'is-active' : ''} onClick={() => setExportRange('range')}>Some pages</button>
                <button className={exportRange === 'split' ? 'is-active' : ''} onClick={() => setExportRange('split')}>Split (ZIP)</button>
              </div>
              {exportRange === 'range' && (
                <input className="jk-input" value={pageRangeStr} onChange={(e) => setPageRangeStr(e.target.value)} placeholder="e.g. 1-2, 4" />
              )}
              <label className="jk-check-row"><input type="checkbox" checked={stripMeta} onChange={(e) => setStripMeta(e.target.checked)} /> Remove metadata on export</label>
            </div>
            <div className="jk-modal-actions">
              <button className="jk-btn-secondary" onClick={() => setExportModal(false)}>Cancel</button>
              <button className="jk-btn-primary" onClick={exportPdf}><Download size={14} /> Download PDF</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
