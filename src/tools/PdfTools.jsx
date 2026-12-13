import React, { useState, useRef, useEffect } from 'react';
import { PDFDocument, rgb, StandardFonts, degrees, PageSizes } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import { Upload, Download, ArrowUp, ArrowDown, Trash2, RotateCw, Copy } from 'lucide-react';
import { downloadBlob, copyText, formatBytes } from '../utils/storage';
import { generateSamplePdfFile } from '../utils/sampleGenerators';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// ─── 0. 3-Pane PDF Editor & Studio ────────────────────────────────────────────
async function parseSimplePdfPages(fileList) {
  const arr = Array.from(fileList || []);
  const loaded = [];
  for (const f of arr) {
    const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
    for (let i = 1; i <= pdf.numPages; i++) {
      const p = await pdf.getPage(i);
      const vp = p.getViewport({ scale: 1.25 });
      const c = document.createElement('canvas');
      c.width = vp.width;
      c.height = vp.height;
      await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      loaded.push({
        id: crypto.randomUUID(),
        width: vp.width,
        height: vp.height,
        bgDataUrl: c.toDataURL('image/png'),
        ops: [],
      });
    }
  }
  return loaded;
}

export function PdfEditorTool({ initialFile, onFileRecord, onStatus }) {
  const [pages, setPages] = useState([]); // { id, width, height, bgDataUrl, ops: [] }
  const [activeIdx, setActiveIdx] = useState(0);
  const [toolMode, setToolMode] = useState('pen'); // pen | highlight | rect | redact | text
  const [textInput, setTextInput] = useState('Approved');
  const [color, setColor] = useState('#3554f5');
  const [drawing, setDrawing] = useState(false);
  const [curOp, setCurOp] = useState(null);
  const [titleMeta, setTitleMeta] = useState('Untitled Document');
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const startBlank = () => {
    setPages([{ id: crypto.randomUUID(), width: 595, height: 842, bgDataUrl: null, ops: [] }]);
    setActiveIdx(0);
    onStatus?.('Started blank A4 page');
  };

  const loadFiles = async (fileList) => {
    const arr = Array.from(fileList || []);
    if (!arr.length) return;
    arr.forEach((f) => onFileRecord?.(f));
    const loaded = await parseSimplePdfPages(arr);
    setPages((prev) => [...prev, ...loaded]);
    onStatus?.(`Loaded ${loaded.length} page(s) into PDF Editor`);
  };

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.pdf')) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    parseSimplePdfPages([initialFile]).then((loaded) => {
      if (cancelled) return;
      setPages((prev) => [...prev, ...loaded]);
      onStatus?.(`Loaded ${loaded.length} page(s) into PDF Editor`);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord, onStatus]);

  const activePage = pages[activeIdx] || null;

  useEffect(() => {
    if (!activePage || !canvasRef.current) return;
    const c = canvasRef.current;
    const ctx = c.getContext('2d');
    c.width = activePage.width;
    c.height = activePage.height;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);

    const drawOps = () => {
      const allOps = curOp ? [...activePage.ops, curOp] : activePage.ops;
      for (const op of allOps) {
        ctx.save();
        if (op.type === 'pen' || op.type === 'highlight') {
          ctx.strokeStyle = op.color;
          ctx.globalAlpha = op.type === 'highlight' ? 0.35 : 1;
          ctx.lineWidth = op.type === 'highlight' ? 16 : 2.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          op.pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.stroke();
        } else if (op.type === 'rect' || op.type === 'redact') {
          if (op.type === 'redact') {
            ctx.fillStyle = '#000000';
            ctx.fillRect(op.x, op.y, op.w, op.h);
          } else {
            ctx.strokeStyle = op.color;
            ctx.lineWidth = 2;
            ctx.strokeRect(op.x, op.y, op.w, op.h);
          }
        } else if (op.type === 'text') {
          ctx.fillStyle = op.color;
          ctx.font = '600 18px sans-serif';
          ctx.fillText(op.text, op.x, op.y);
        }
        ctx.restore();
      }
    };

    if (activePage.bgDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, c.width, c.height);
        drawOps();
      };
      img.src = activePage.bgDataUrl;
    } else {
      drawOps();
    }
  }, [activePage, curOp]);

  const getPt = (e) => {
    const r = canvasRef.current.getBoundingClientRect();
    return [((e.clientX - r.left) * canvasRef.current.width) / r.width, ((e.clientY - r.top) * canvasRef.current.height) / r.height];
  };

  const onDown = (e) => {
    if (!activePage) return;
    const [x, y] = getPt(e);
    if (toolMode === 'text') {
      const next = pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, { type: 'text', x, y, text: textInput || 'Text', color }] } : p));
      setPages(next);
      return;
    }
    setDrawing(true);
    if (toolMode === 'pen' || toolMode === 'highlight') {
      setCurOp({ type: toolMode, color: toolMode === 'highlight' ? '#f6dc84' : color, pts: [[x, y]] });
    } else {
      setCurOp({ type: toolMode, color, x, y, w: 0, h: 0 });
    }
  };

  const onMove = (e) => {
    if (!drawing || !curOp) return;
    const [x, y] = getPt(e);
    if (curOp.type === 'pen' || curOp.type === 'highlight') {
      setCurOp({ ...curOp, pts: [...curOp.pts, [x, y]] });
    } else {
      setCurOp({ ...curOp, w: x - curOp.x, h: y - curOp.y });
    }
  };

  const onUp = () => {
    if (!drawing || !curOp) return;
    setPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: [...p.ops, curOp] } : p)));
    setCurOp(null);
    setDrawing(false);
  };

  const undoOp = () => {
    if (!activePage || !activePage.ops.length) return;
    setPages(pages.map((p, i) => (i === activeIdx ? { ...p, ops: p.ops.slice(0, -1) } : p)));
  };

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    doc.setTitle(titleMeta);
    for (let idx = 0; idx < pages.length; idx++) {
      const pg = pages[idx];
      const off = document.createElement('canvas');
      off.width = pg.width;
      off.height = pg.height;
      const ctx = off.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, off.width, off.height);
      if (pg.bgDataUrl) {
        const im = await new Promise((res) => { const el = new Image(); el.onload = () => res(el); el.src = pg.bgDataUrl; });
        ctx.drawImage(im, 0, 0, off.width, off.height);
      }
      for (const op of pg.ops) {
        ctx.save();
        if (op.type === 'pen' || op.type === 'highlight') {
          ctx.strokeStyle = op.color;
          ctx.globalAlpha = op.type === 'highlight' ? 0.35 : 1;
          ctx.lineWidth = op.type === 'highlight' ? 16 : 2.5;
          ctx.beginPath();
          op.pts.forEach(([x, y], j) => (j === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
          ctx.stroke();
        } else if (op.type === 'redact') {
          ctx.fillStyle = '#000000';
          ctx.fillRect(op.x, op.y, op.w, op.h);
        } else if (op.type === 'rect') {
          ctx.strokeStyle = op.color;
          ctx.lineWidth = 2;
          ctx.strokeRect(op.x, op.y, op.w, op.h);
        } else if (op.type === 'text') {
          ctx.fillStyle = op.color;
          ctx.font = '600 18px sans-serif';
          ctx.fillText(op.text, op.x, op.y);
        }
        ctx.restore();
      }
      const pngBlob = await new Promise((res) => off.toBlob(res, 'image/png'));
      const png = await doc.embedPng(await pngBlob.arrayBuffer());
      const page = doc.addPage([pg.width, pg.height]);
      page.drawImage(png, { x: 0, y: 0, width: pg.width, height: pg.height });
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), `${titleMeta || 'edited'}.pdf`);
  };

  const rotateActivePage = () => {
    if (!activePage) return;
    setPages(pages.map((p, i) => (i === activeIdx ? { ...p, width: p.height, height: p.width } : p)));
  };

  if (!pages.length) {
    return (
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" multiple hidden onChange={(e) => loadFiles(e.target.files)} />
        <Upload size={30} className="jk-drop-icon" />
        <h3>Drop a PDF to edit</h3>
        <p>Draw, add text, highlight, redact securely, insert blank pages, reorder &amp; export</p>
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
      <div className="jk-row-actions">
        {['pen', 'highlight', 'rect', 'redact', 'text'].map((m) => (
          <button key={m} className={`jk-chip-btn ${toolMode === m ? 'is-active' : ''}`} onClick={() => setToolMode(m)}>
            {m.toUpperCase()}
          </button>
        ))}
        {toolMode === 'text' && (
          <input className="jk-input" style={{ width: 150 }} value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Click page to place" />
        )}
        <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <button className="jk-btn-secondary" onClick={undoOp}>Undo</button>
        <button className="jk-btn-secondary" onClick={() => setPages([...pages, { id: crypto.randomUUID(), width: 595, height: 842, bgDataUrl: null, ops: [] }])}>+ Blank Page</button>
        <button className="jk-btn-primary" onClick={exportPdf}><Download size={14} /> Export PDF</button>
      </div>

      <div className="jk-3pane">
        <div className="jk-card-box">
          <div className="jk-mini-label">Pages ({pages.length})</div>
          <div className="jk-mini-list">
            {pages.map((p, idx) => (
              <div key={p.id} className={`jk-mini-row ${idx === activeIdx ? 'is-active' : ''}`} onClick={() => setActiveIdx(idx)} style={{ cursor: 'pointer' }}>
                <span>Page {idx + 1}</span>
                {pages.length > 1 && (
                  <button className="jk-icon-btn" onClick={(e) => {
                    e.stopPropagation();
                    const next = pages.filter((_, j) => j !== idx);
                    setPages(next);
                    setActiveIdx(Math.max(0, Math.min(activeIdx, next.length - 1)));
                  }}><Trash2 size={12} /></button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="jk-preview-box" style={{ background: 'var(--surface-2)', overflow: 'auto' }}>
          <canvas
            ref={canvasRef}
            style={{ maxWidth: '100%', boxShadow: 'var(--sh)', cursor: 'crosshair', background: '#fff' }}
            onMouseDown={onDown}
            onMouseMove={onMove}
            onMouseUp={onUp}
            onMouseLeave={onUp}
          />
        </div>

        <div className="jk-card-box jk-controls-col">
          <div className="jk-mini-label">Page {activeIdx + 1} of {pages.length}</div>
          <div className="jk-control-group">
            <label>Document Title</label>
            <input className="jk-input" value={titleMeta} onChange={(e) => setTitleMeta(e.target.value)} />
          </div>
          <div className="jk-kv-card"><span>Size</span><strong>{Math.round(activePage.width)} × {Math.round(activePage.height)} pt</strong></div>
          <div className="jk-kv-card"><span>Annotations</span><strong>{activePage.ops.length}</strong></div>
          <button className="jk-btn-secondary" onClick={rotateActivePage}><RotateCw size={14} /> Swap Portrait/Landscape</button>
          <button className="jk-btn-secondary" onClick={() => setPages([])}>Close Document</button>
        </div>
      </div>
    </div>
  );
}

// ─── 1. Merge PDF ─────────────────────────────────────────────────────────────
export function PdfMergeTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [files, setFiles] = useState(() => (hasInitPdf ? [initialFile] : []));
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitPdf) onFileRecord?.(initialFile);
  }, [hasInitPdf, initialFile, onFileRecord]);

  const move = (idx, dir) => {
    const next = [...files];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setFiles(next);
  };

  const merge = async () => {
    if (files.length < 2) return;
    setBusy(true);
    try {
      const merged = await PDFDocument.create();
      for (const f of files) {
        const bytes = await f.arrayBuffer();
        const doc = await PDFDocument.load(bytes);
        const copied = await merged.copyPages(doc, doc.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const out = await merged.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), 'merged.pdf');
      onStatus?.(`Merged ${files.length} PDFs (${merged.getPageCount()} pages)`);
    } catch (e) {
      onStatus?.(`Merge failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" multiple hidden onChange={(e) => {
          const list = Array.from(e.target.files || []);
          setFiles((prev) => [...prev, ...list]);
          list.forEach((f) => onFileRecord?.(f));
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Add PDF files to merge</h3>
        <p>Reorder them below and combine locally into one PDF</p>
        <button type="button" className="jk-btn-secondary">Add PDFs</button>
      </div>

      {files.length > 0 && (
        <div className="jk-result-list">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="jk-result-row">
              <span><strong>{i + 1}. {f.name}</strong> <span className="jk-muted">({formatBytes(f.size)})</span></span>
              <div className="jk-row-actions">
                <button className="jk-icon-btn" onClick={() => move(i, -1)}><ArrowUp size={14} /></button>
                <button className="jk-icon-btn" onClick={() => move(i, 1)}><ArrowDown size={14} /></button>
                <button className="jk-icon-btn" onClick={() => setFiles(files.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button className="jk-btn-primary" style={{ width: 'fit-content' }} disabled={files.length < 2 || busy} onClick={merge}>
        <Download size={15} /> {busy ? 'Merging...' : `Merge ${files.length} PDF(s)`}
      </button>
    </div>
  );
}

// ─── 2. Split, Extract, Rotate & Reorder PDF ──────────────────────────────────
async function renderPdfThumbsAsync(f) {
  const buf = await f.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const list = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 0.35 });
    const c = document.createElement('canvas');
    c.width = vp.width;
    c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    list.push({ index: i - 1, rot: 0, selected: true, thumb: c.toDataURL() });
  }
  return { numPages: pdf.numPages, list };
}

export function PdfOrganizerTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [pages, setPages] = useState([]); // { index, rot, selected, thumb }
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const loadPdf = async (f) => {
    if (!f) return;
    setFile(f);
    onFileRecord?.(f);
    setBusy(true);
    try {
      const { numPages, list } = await renderPdfThumbsAsync(f);
      setPages(list);
      onStatus?.(`Loaded ${numPages} pages`);
    } catch (e) {
      onStatus?.(`Error loading PDF: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!hasInitPdf) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    renderPdfThumbsAsync(initialFile)
      .then(({ numPages, list }) => {
        if (cancelled) return;
        setPages(list);
        onStatus?.(`Loaded ${numPages} pages`);
      })
      .catch((e) => {
        if (!cancelled) onStatus?.(`Error loading PDF: ${e.message}`);
      });
    return () => { cancelled = true; };
  }, [hasInitPdf, initialFile, onFileRecord, onStatus]);

  const exportSelected = async () => {
    if (!file) return;
    const chosen = pages.filter((p) => p.selected);
    if (!chosen.length) return;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, chosen.map((p) => p.index));
    copied.forEach((p, idx) => {
      if (chosen[idx].rot) p.setRotation(degrees((p.getRotation().angle + chosen[idx].rot) % 360));
      out.addPage(p);
    });
    const bytes = await out.save();
    downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${file.name.replace(/\.pdf$/i, '')}-organized.pdf`);
  };

  return (
    <div className="jk-panel-stack">
      {!file ? (
        <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
          <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => loadPdf(e.target.files[0])} />
          <Upload size={28} className="jk-drop-icon" />
          <h3>Drop a PDF to split, extract, rotate, or reorder pages</h3>
          <div className="jk-row-actions">
            <button type="button" className="jk-btn-primary">Choose PDF</button>
            <button type="button" className="jk-btn-secondary" onClick={async (e) => {
              e.stopPropagation();
              loadPdf(await generateSamplePdfFile());
            }}>Try Sample PDF (3 pages)</button>
          </div>
        </div>
      ) : (
        <>
          <div className="jk-row-actions">
            <button className="jk-chip-btn" onClick={() => setPages(pages.map((p) => ({ ...p, selected: true })))}>Select All</button>
            <button className="jk-chip-btn" onClick={() => setPages(pages.map((p, i) => ({ ...p, selected: i % 2 === 0 })))}>Odd Pages</button>
            <button className="jk-chip-btn" onClick={() => setPages(pages.map((p, i) => ({ ...p, selected: i % 2 === 1 })))}>Even Pages</button>
            <button className="jk-chip-btn" onClick={() => setPages([...pages].reverse())}>Reverse Order</button>
            <button className="jk-btn-primary" onClick={exportSelected} disabled={busy}>
              <Download size={14} /> Export Selected ({pages.filter((p) => p.selected).length})
            </button>
            <button className="jk-btn-secondary" onClick={() => { setFile(null); setPages([]); }}>New PDF</button>
          </div>
          {busy ? <p>Rendering pages...</p> : (
            <div className="jk-pdf-thumb-grid">
              {pages.map((p, idx) => (
                <div key={p.index} className={`jk-pdf-thumb-card ${p.selected ? 'is-selected' : ''}`}>
                  <img
                    src={p.thumb}
                    alt={`Page ${p.index + 1}`}
                    style={{ transform: `rotate(${p.rot}deg)` }}
                    onClick={() => setPages(pages.map((x, j) => (j === idx ? { ...x, selected: !x.selected } : x)))}
                  />
                  <div className="jk-pdf-thumb-bar">
                    <span>p.{p.index + 1}</span>
                    <button className="jk-icon-btn" onClick={() => setPages(pages.map((x, j) => (j === idx ? { ...x, rot: (x.rot + 90) % 360 } : x)))} title="Rotate 90°">
                      <RotateCw size={12} />
                    </button>
                    <button className="jk-icon-btn" onClick={() => setPages(pages.filter((_, j) => j !== idx))} title="Remove">
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── 3. PDF to Images ─────────────────────────────────────────────────────────
async function renderPdfToImagesAsync(file, format) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  const out = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const vp = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas');
    c.width = vp.width;
    c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    const blob = await new Promise((res) => c.toBlob(res, format, 0.92));
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    out.push({ name: `page-${i}.${ext}`, blob, url: URL.createObjectURL(blob) });
  }
  return out;
}

export function PdfToImagesTool({ initialFile, preset, onFileRecord, onStatus }) {
  const [images, setImages] = useState([]);
  const [format, setFormat] = useState(
    preset === 'jpeg' ? 'image/jpeg' : preset === 'webp' ? 'image/webp' : 'image/png'
  );
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const convert = async (file) => {
    if (!file) return;
    onFileRecord?.(file);
    setBusy(true);
    try {
      const out = await renderPdfToImagesAsync(file, format);
      setImages(out);
      onStatus?.(`Rendered ${out.length} pages`);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.pdf')) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    renderPdfToImagesAsync(initialFile, format).then((out) => {
      if (cancelled) return;
      setImages(out);
      onStatus?.(`Rendered ${out.length} pages`);
    });
    return () => { cancelled = true; };
  }, [initialFile, format, onFileRecord, onStatus]);

  const downloadZip = async () => {
    const zip = new JSZip();
    images.forEach((im) => zip.file(im.name, im.blob));
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'pdf-pages.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => convert(e.target.files[0])} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Upload size={14} /> {busy ? 'Rendering...' : 'Select PDF'}
        </button>
        <select className="jk-select" style={{ width: 150 }} value={format} onChange={(e) => setFormat(e.target.value)}>
          <option value="image/png">PNG</option>
          <option value="image/jpeg">JPEG</option>
          <option value="image/webp">WebP</option>
        </select>
        {images.length > 0 && (
          <button className="jk-btn-success" onClick={downloadZip}><Download size={14} /> Download ZIP ({images.length})</button>
        )}
      </div>
      <div className="jk-pdf-thumb-grid">
        {images.map((im) => (
          <div key={im.name} className="jk-pdf-thumb-card">
            <img src={im.url} alt={im.name} />
            <div className="jk-pdf-thumb-bar">
              <span>{im.name}</span>
              <button className="jk-icon-btn" onClick={() => downloadBlob(im.blob, im.name)}><Download size={12} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── 4. Images to PDF ─────────────────────────────────────────────────────────
export function ImagesToPdfTool({ initialFile }) {
  const [files, setFiles] = useState(() => (initialFile?.type?.startsWith('image/') ? [initialFile] : []));
  const [pageSize, setPageSize] = useState('A4');
  const inputRef = useRef(null);

  const buildPdf = async () => {
    if (!files.length) return;
    const doc = await PDFDocument.create();
    for (const f of files) {
      const bytes = await f.arrayBuffer();
      let img;
      if (f.type === 'image/png') img = await doc.embedPng(bytes);
      else if (f.type === 'image/jpeg' || f.type === 'image/jpg') img = await doc.embedJpg(bytes);
      else {
        // convert webp/gif via canvas to png
        const el = await new Promise((res) => {
          const im = new Image();
          im.onload = () => res(im);
          im.src = URL.createObjectURL(f);
        });
        const c = document.createElement('canvas');
        c.width = el.width; c.height = el.height;
        c.getContext('2d').drawImage(el, 0, 0);
        const pngBlob = await new Promise((res) => c.toBlob(res, 'image/png'));
        img = await doc.embedPng(await pngBlob.arrayBuffer());
      }
      const dims = pageSize === 'Fit' ? [img.width, img.height] : PageSizes[pageSize];
      const page = doc.addPage(dims);
      const scale = Math.min((dims[0] - 40) / img.width, (dims[1] - 40) / img.height, 1);
      const w = img.width * scale, h = img.height * scale;
      page.drawImage(img, { x: (dims[0] - w) / 2, y: (dims[1] - h) / 2, width: w, height: h });
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'images.pdf');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{files.length ? `${files.length} image(s) ready` : 'Drop JPG, PNG, or WebP images'}</h3>
        <button type="button" className="jk-btn-secondary">Select Images</button>
      </div>
      <div className="jk-row-actions">
        <select className="jk-select" style={{ width: 180 }} value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
          <option value="A4">A4 Page</option>
          <option value="Letter">US Letter</option>
          <option value="Fit">Fit to Image</option>
        </select>
        <button className="jk-btn-primary" disabled={!files.length} onClick={buildPdf}><Download size={15} /> Create PDF</button>
      </div>
    </div>
  );
}

// ─── 5. PDF to Text ───────────────────────────────────────────────────────────
async function extractPdfTextAsync(file) {
  const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  let full = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    full += `--- Page ${i} ---\n` + content.items.map((it) => it.str).join(' ') + '\n\n';
  }
  const words = full.trim().split(/\s+/).filter(Boolean).length;
  return { full, stats: { pages: pdf.numPages, words, chars: full.length } };
}

export function PdfToTextTool({ initialFile, onStatus }) {
  const [text, setText] = useState('');
  const [stats, setStats] = useState(null);
  const inputRef = useRef(null);

  const extract = async (file) => {
    if (!file) return;
    const { full, stats: st } = await extractPdfTextAsync(file);
    setText(full);
    setStats(st);
    onStatus?.(`Extracted ${st.words} words across ${st.pages} pages`);
  };

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.pdf')) return;
    let cancelled = false;
    extractPdfTextAsync(initialFile).then(({ full, stats: st }) => {
      if (cancelled) return;
      setText(full);
      setStats(st);
      onStatus?.(`Extracted ${st.words} words across ${st.pages} pages`);
    });
    return () => { cancelled = true; };
  }, [initialFile, onStatus]);

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => extract(e.target.files[0])} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Choose PDF</button>
        {text && <button className="jk-btn-secondary" onClick={() => copyText(text)}><Copy size={14} /> Copy Text</button>}
        {stats && <span className="jk-muted">{stats.pages} pages · {stats.words} words · {stats.chars} chars</span>}
      </div>
      {text && <textarea className="jk-textarea" rows={14} value={text} readOnly />}
    </div>
  );
}

// ─── 6. Add Watermark / Page Numbers / Bates ─────────────────────────────────
export function PdfStampTool({ initialFile }) {
  const [file, setFile] = useState(() => (initialFile?.name?.toLowerCase().endsWith('.pdf') ? initialFile : null));
  const [watermark, setWatermark] = useState('CONFIDENTIAL');
  const [addPageNums, setAddPageNums] = useState(true);
  const [opacity, setOpacity] = useState(0.25);
  const inputRef = useRef(null);

  const apply = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    pages.forEach((p, idx) => {
      const { width, height } = p.getSize();
      if (watermark.trim()) {
        p.drawText(watermark, {
          x: width * 0.2,
          y: height * 0.45,
          size: 46,
          font,
          color: rgb(0.55, 0.36, 0.96),
          opacity,
          rotate: degrees(35),
        });
      }
      if (addPageNums) {
        p.drawText(`Page ${idx + 1} of ${pages.length}`, {
          x: width / 2 - 35,
          y: 22,
          size: 10,
          font,
          color: rgb(0.35, 0.35, 0.4),
        });
      }
    });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'stamped.pdf');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => setFile(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> {file ? file.name : 'Choose PDF'}</button>
      </div>
      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Watermark Text</label><input className="jk-input" value={watermark} onChange={(e) => setWatermark(e.target.value)} /></div>
        <div className="jk-control-group"><label>Opacity: {Math.round(opacity * 100)}%</label><input type="range" min={0.05} max={0.8} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} /></div>
      </div>
      <label className="jk-check-row"><input type="checkbox" checked={addPageNums} onChange={(e) => setAddPageNums(e.target.checked)} /> Add footer page numbers</label>
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} disabled={!file} onClick={apply}><Download size={15} /> Export Stamped PDF</button>
    </div>
  );
}

// ─── 7. Sign & Redact PDF ─────────────────────────────────────────────────────
export function PdfSignTool({ initialFile }) {
  const [file, setFile] = useState(() => (initialFile?.name?.toLowerCase().endsWith('.pdf') ? initialFile : null));
  const [drawing, setDrawing] = useState(false);
  const sigRef = useRef(null);
  const inputRef = useRef(null);

  const startDraw = (e) => {
    const ctx = sigRef.current.getContext('2d');
    const rect = sigRef.current.getBoundingClientRect();
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#111827';
    setDrawing(true);
  };
  const moveDraw = (e) => {
    if (!drawing) return;
    const ctx = sigRef.current.getContext('2d');
    const rect = sigRef.current.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const applySignature = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    const sigBlob = await new Promise((res) => sigRef.current.toBlob(res, 'image/png'));
    const sigImg = await doc.embedPng(await sigBlob.arrayBuffer());
    const pages = doc.getPages();
    const last = pages[pages.length - 1];
    last.drawImage(sigImg, { x: last.getWidth() - 210, y: 40, width: 160, height: 64 });
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'signed.pdf');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => setFile(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> {file ? file.name : 'Choose PDF'}</button>
        <button className="jk-btn-secondary" onClick={() => sigRef.current?.getContext('2d').clearRect(0, 0, 360, 140)}>Clear Signature</button>
      </div>
      <div>
        <label className="jk-mini-label">Draw Signature (stamped on bottom-right of last page)</label>
        <canvas
          ref={sigRef}
          width={360}
          height={140}
          style={{ background: '#fff', borderRadius: 10, border: '1px solid var(--border-light)', cursor: 'crosshair', display: 'block', marginTop: 6 }}
          onMouseDown={startDraw}
          onMouseMove={moveDraw}
          onMouseUp={() => setDrawing(false)}
          onMouseLeave={() => setDrawing(false)}
        />
      </div>
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} disabled={!file} onClick={applySignature}><Download size={15} /> Sign & Download PDF</button>
    </div>
  );
}

// ─── 8. Resize PDF & N-up ─────────────────────────────────────────────────────
export function PdfLayoutTool({ initialFile, preset }) {
  const [file, setFile] = useState(() => (initialFile?.name?.toLowerCase().endsWith('.pdf') ? initialFile : null));
  const [size, setSize] = useState('A4');
  const [nup, setNup] = useState(preset === 'nup2' ? 2 : preset === 'nup4' ? 4 : 1);
  const inputRef = useRef(null);

  const applyLayout = async () => {
    if (!file) return;
    const src = await PDFDocument.load(await file.arrayBuffer());
    const out = await PDFDocument.create();
    const [tw, th] = PageSizes[size];
    const count = src.getPageCount();

    if (nup === 1) {
      for (let i = 0; i < count; i++) {
        const [embedded] = await out.embedPdf(src, [i]);
        const p = out.addPage([tw, th]);
        const scale = Math.min(tw / embedded.width, th / embedded.height);
        const w = embedded.width * scale, h = embedded.height * scale;
        p.drawPage(embedded, { x: (tw - w) / 2, y: (th - h) / 2, width: w, height: h });
      }
    } else {
      const cols = nup === 2 ? 1 : 2;
      const rows = 2;
      const cellW = tw / cols;
      const cellH = th / rows;
      for (let i = 0; i < count; i += nup) {
        const p = out.addPage([tw, th]);
        for (let slot = 0; slot < nup && i + slot < count; slot++) {
          const [embedded] = await out.embedPdf(src, [i + slot]);
          const col = slot % cols;
          const row = Math.floor(slot / cols);
          const scale = Math.min((cellW - 20) / embedded.width, (cellH - 20) / embedded.height);
          const w = embedded.width * scale, h = embedded.height * scale;
          const x = col * cellW + (cellW - w) / 2;
          const y = th - (row + 1) * cellH + (cellH - h) / 2;
          p.drawPage(embedded, { x, y, width: w, height: h });
        }
      }
    }
    downloadBlob(new Blob([await out.save()], { type: 'application/pdf' }), `layout-${size}-${nup}up.pdf`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => setFile(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => inputRef.current?.click()}><Upload size={14} /> {file ? file.name : 'Choose PDF'}</button>
        <select className="jk-select" style={{ width: 140 }} value={size} onChange={(e) => setSize(e.target.value)}>
          {['A4', 'Letter', 'A3', 'A5', 'Legal'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className="jk-select" style={{ width: 160 }} value={nup} onChange={(e) => setNup(Number(e.target.value))}>
          <option value={1}>1 page / sheet</option>
          <option value={2}>2-up (2 / sheet)</option>
          <option value={4}>4-up (4 / sheet)</option>
        </select>
        <button className="jk-btn-primary" disabled={!file} onClick={applyLayout}><Download size={14} /> Export PDF</button>
      </div>
    </div>
  );
}

// ─── 9. PDF Metadata & Structure Inspector ────────────────────────────────────
async function readPdfMetaAsync(f) {
  const doc = await PDFDocument.load(await f.arrayBuffer());
  const first = doc.getPage(0)?.getSize();
  return {
    pages: doc.getPageCount(),
    title: doc.getTitle() || '—',
    author: doc.getAuthor() || '—',
    subject: doc.getSubject() || '—',
    creator: doc.getCreator() || '—',
    producer: doc.getProducer() || '—',
    firstPage: first ? `${Math.round(first.width)} × ${Math.round(first.height)} pt` : '—',
    size: formatBytes(f.size),
  };
}

export function PdfInspectorTool({ initialFile }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [meta, setMeta] = useState(null);
  const inputRef = useRef(null);

  const inspect = async (f) => {
    if (!f) return;
    setFile(f);
    setMeta(await readPdfMetaAsync(f));
  };

  useEffect(() => {
    if (!hasInitPdf) return;
    let cancelled = false;
    readPdfMetaAsync(initialFile).then((m) => {
      if (!cancelled) setMeta(m);
    });
    return () => { cancelled = true; };
  }, [hasInitPdf, initialFile]);

  const stripMetadata = async () => {
    if (!file) return;
    const doc = await PDFDocument.load(await file.arrayBuffer());
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setCreator('');
    doc.setProducer('');
    doc.setKeywords([]);
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'clean-metadata.pdf');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => inspect(e.target.files[0])} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Inspect PDF</button>
        {meta && <button className="jk-btn-secondary" onClick={stripMetadata}><Download size={14} /> Strip All Metadata & Save</button>}
      </div>
      {meta && (
        <div className="jk-kv-grid">
          {Object.entries(meta).map(([k, v]) => (
            <div key={k} className="jk-kv-card"><span>{k}</span><strong>{v}</strong></div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 10. Text / Markdown to PDF ───────────────────────────────────────────────
export function TextToPdfTool({ initialText }) {
  const [text, setText] = useState(initialText || '# CutOutAI Document\n\nWrite or paste your text here and export it as a clean PDF locally.');

  const exportPdf = async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    let page = doc.addPage(PageSizes.A4);
    const { height } = page.getSize();
    let y = height - 50;
    const lines = text.split('\n');
    for (const line of lines) {
      if (y < 50) {
        page = doc.addPage(PageSizes.A4);
        y = height - 50;
      }
      page.drawText(line.slice(0, 95), { x: 48, y, size: 11, font, color: rgb(0.1, 0.1, 0.15) });
      y -= 16;
    }
    downloadBlob(new Blob([await doc.save()], { type: 'application/pdf' }), 'document.pdf');
  };

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea" rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={exportPdf}><Download size={15} /> Export PDF</button>
    </div>
  );
}
