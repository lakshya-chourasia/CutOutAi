import React, { useState, useRef, useEffect } from 'react';
import { PDFDocument, rgb, StandardFonts, degrees, PageSizes } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import { Upload, Download, ArrowUp, ArrowDown, Trash2, RotateCw, Copy } from 'lucide-react';
import { downloadBlob, copyText, formatBytes } from '../utils/storage';
import { generateSamplePdfFile } from '../utils/sampleGenerators';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// (3-Pane PDF Editor is implemented in PdfEditorPro.jsx)


// ─── 1. Merge PDF ─────────────────────────────────────────────────────────────
export function PdfMergeTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [files, setFiles] = useState(() => (hasInitPdf ? [initialFile] : []));
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  useEffect(() => {
    if (hasInitPdf) onFileRecord?.(initialFile);
  }, [hasInitPdf, initialFile, onFileRecord]);

  const appendPdfFiles = (incoming) => {
    const pdfs = Array.from(incoming || []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (!pdfs.length) return;
    setFiles((prev) => [...prev, ...pdfs]);
    pdfs.forEach((f) => onFileRecord?.(f));
    onStatus?.(`Added ${pdfs.length} PDF(s) to merge queue`);
  };

  const loadSamplePdfs = async (e) => {
    e.stopPropagation();
    setBusy(true);
    try {
      const f1 = await generateSamplePdfFile('cover-letter-sample.pdf');
      const f2 = await generateSamplePdfFile('appendix-report-sample.pdf');
      appendPdfFiles([f1, f2]);
    } finally {
      setBusy(false);
    }
  };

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
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          appendPdfFiles(e.dataTransfer.files);
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          hidden
          onChange={(e) => appendPdfFiles(e.target.files)}
        />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop or add PDF files to merge</h3>
        <p>Reorder them below and combine locally into one PDF</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Add PDFs</button>
          <button type="button" className="jk-btn-secondary" disabled={busy} onClick={loadSamplePdfs}>
            Load 2 Sample PDFs
          </button>
        </div>
      </div>

      {files.length > 0 && (
        <div className="jk-result-list">
          {files.map((f, i) => (
            <div key={`${f.name}-${i}`} className="jk-result-row">
              <span><strong>{i + 1}. {f.name}</strong> <span className="jk-muted">({formatBytes(f.size)})</span></span>
              <div className="jk-row-actions">
                <button className="jk-icon-btn" onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp size={14} /></button>
                <button className="jk-icon-btn" onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown size={14} /></button>
                <button className="jk-icon-btn" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="jk-row-actions">
        <button className="jk-btn-primary" style={{ width: 'fit-content' }} disabled={files.length < 2 || busy} onClick={merge}>
          <Download size={15} /> {busy ? 'Merging...' : `Merge ${files.length} PDF(s)`}
        </button>
        {files.length > 0 && (
          <button className="jk-btn-secondary" onClick={() => setFiles([])}>Clear All</button>
        )}
      </div>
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

// ─── 11. Local PDF Compressor (DPI + JPEG Quality + Live Byte Savings) ────────
export function PdfCompressTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [scale, setScale] = useState(1.2);
  const [quality, setQuality] = useState(0.68);
  const [stripMeta, setStripMeta] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { blob, bytes, pages }
  const inputRef = useRef(null);

  const compress = async () => {
    if (!file) return;
    setBusy(true);
    setResult(null);
    onStatus?.(`Compressing ${file.name}...`);
    try {
      const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
      const out = await PDFDocument.create();
      if (!stripMeta) out.setTitle(file.name.replace(/\.pdf$/i, ''));

      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale });
        const origVp = page.getViewport({ scale: 1 });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(vp.width));
        c.height = Math.max(1, Math.round(vp.height));
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const jpgBlob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
        const jpg = await out.embedJpg(await jpgBlob.arrayBuffer());
        const outPage = out.addPage([origVp.width, origVp.height]);
        outPage.drawImage(jpg, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }
      const bytes = await out.save({ useObjectStreams: true });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      setResult({ blob, bytes: blob.size, pages: pdf.numPages });
      const pct = Math.round((1 - blob.size / file.size) * 100);
      onStatus?.(`Compressed ${file.name}: ${formatBytes(file.size)} → ${formatBytes(blob.size)} (${pct >= 0 ? `${pct}% saved` : `+${Math.abs(pct)}%`})`);
    } catch (e) {
      onStatus?.(`Compression failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setFile(f); setResult(null); onFileRecord?.(f); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{file ? `${file.name} (${formatBytes(file.size)})` : 'Drop a PDF to compress locally'}</h3>
        <p>Re-encodes pages cleanly via Canvas JPEG + pdf-lib object streams with zero uploads</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">{file ? 'Change PDF' : 'Choose PDF'}</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePdfFile('sample-report.pdf');
            setFile(f); setResult(null);
          }}>Try Sample PDF</button>
        </div>
      </div>

      <div className="jk-controls-row">
        <div className="jk-control-group">
          <label>Preset</label>
          <div className="jk-seg-row">
            <button onClick={() => { setScale(0.85); setQuality(0.5); }}>Smallest</button>
            <button onClick={() => { setScale(1.2); setQuality(0.68); }}>Balanced</button>
            <button onClick={() => { setScale(1.6); setQuality(0.82); }}>High Quality</button>
          </div>
        </div>
        <div className="jk-control-group">
          <label>Render Scale: {Math.round(scale * 72)} DPI</label>
          <input type="range" min={0.7} max={2.0} step={0.1} value={scale} onChange={(e) => setScale(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>JPEG Quality: {Math.round(quality * 100)}%</label>
          <input type="range" min={0.35} max={0.92} step={0.03} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />
        </div>
      </div>

      <label className="jk-check-row">
        <input type="checkbox" checked={stripMeta} onChange={(e) => setStripMeta(e.target.checked)} /> Strip PDF author/creator metadata
      </label>

      <div className="jk-row-actions">
        <button className="jk-btn-primary" disabled={!file || busy} onClick={compress}>
          {busy ? 'Compressing pages...' : 'Compress PDF'}
        </button>
        {result && (
          <button className="jk-btn-success" onClick={() => downloadBlob(result.blob, `${file.name.replace(/\.pdf$/i, '')}-compressed.pdf`)}>
            <Download size={14} /> Download Compressed PDF ({formatBytes(result.bytes)})
          </button>
        )}
      </div>

      {result && file && (
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Original</span><strong>{formatBytes(file.size)}</strong></div>
          <div className="jk-kv-card"><span>Compressed</span><strong>{formatBytes(result.bytes)}</strong></div>
          <div className="jk-kv-card">
            <span>Reduction</span>
            <strong>{file.size > 0 ? `${Math.round((1 - result.bytes / file.size) * 100)}%` : '0%'}</strong>
          </div>
          <div className="jk-kv-card"><span>Pages</span><strong>{result.pages}</strong></div>
        </div>
      )}
    </div>
  );
}

// ─── 12. PDF Compare (Side-by-Side LCS Text Diff) ─────────────────────────────
function computeLcsLines(aLines, bLines) {
  const m = Math.min(aLines.length, 400);
  const n = Math.min(bLines.length, 400);
  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = aLines[i] === bLines[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out = [];
  let i = 0, j = 0;
  while (i < m && j < n) {
    if (aLines[i] === bLines[j]) {
      out.push({ type: 'same', text: aLines[i++] });
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: 'del', text: aLines[i++] });
    } else {
      out.push({ type: 'add', text: bLines[j++] });
    }
  }
  while (i < m) out.push({ type: 'del', text: aLines[i++] });
  while (j < n) out.push({ type: 'add', text: bLines[j++] });
  return out;
}

export function PdfCompareTool({ initialFile, onStatus }) {
  const [fileA, setFileA] = useState(() => (initialFile?.name?.toLowerCase().endsWith('.pdf') ? initialFile : null));
  const [fileB, setFileB] = useState(null);
  const [diff, setDiff] = useState(null);
  const [busy, setBusy] = useState(false);
  const refA = useRef(null);
  const refB = useRef(null);

  const runCompare = async () => {
    if (!fileA || !fileB) return;
    setBusy(true);
    try {
      const [resA, resB] = await Promise.all([extractPdfTextAsync(fileA), extractPdfTextAsync(fileB)]);
      const aLines = resA.full.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const bLines = resB.full.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const rows = computeLcsLines(aLines, bLines);
      setDiff({
        rows,
        added: rows.filter((r) => r.type === 'add').length,
        removed: rows.filter((r) => r.type === 'del').length,
        same: rows.filter((r) => r.type === 'same').length,
      });
      onStatus?.(`Compared ${fileA.name} vs ${fileB.name}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={refA} type="file" accept=".pdf" hidden onChange={(e) => e.target.files[0] && setFileA(e.target.files[0])} />
        <input ref={refB} type="file" accept=".pdf" hidden onChange={(e) => e.target.files[0] && setFileB(e.target.files[0])} />
        <button className="jk-btn-secondary" onClick={() => refA.current?.click()}><Upload size={14} /> {fileA ? fileA.name : 'Choose PDF A (Original)'}</button>
        <button className="jk-btn-secondary" onClick={() => refB.current?.click()}><Upload size={14} /> {fileB ? fileB.name : 'Choose PDF B (Revised)'}</button>
        <button className="jk-btn-primary" disabled={!fileA || !fileB || busy} onClick={runCompare}>{busy ? 'Comparing...' : 'Compare PDFs'}</button>
      </div>
      {diff && (
        <>
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Unchanged Lines</span><strong>{diff.same}</strong></div>
            <div className="jk-kv-card"><span>Added (+)</span><strong>{diff.added}</strong></div>
            <div className="jk-kv-card"><span>Removed (−)</span><strong>{diff.removed}</strong></div>
          </div>
          <div className="jk-diff-box">
            {diff.rows.map((r, idx) => (
              <div key={idx} className={`jk-diff-line is-${r.type}`}>
                {r.type === 'add' ? '+ ' : r.type === 'del' ? '- ' : '  '}{r.text}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ─── 13. PDF Crop Margins Tool (Visual CropBox Trimming) ──────────────────────
export function PdfCropTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [margins, setMargins] = useState({ top: 36, right: 36, bottom: 36, left: 36 });
  const [previewUrl, setPreviewUrl] = useState(null);
  const [pageMeta, setPageMeta] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const loadPdfPreview = async (f) => {
    setFile(f);
    onFileRecord?.(f);
    try {
      const buf = await f.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      const page = await pdf.getPage(1);
      const vp = page.getViewport({ scale: 1.0 });
      const c = document.createElement('canvas');
      c.width = vp.width;
      c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      setPreviewUrl(c.toDataURL('image/png'));
      setPageMeta({ w: Math.round(vp.width), h: Math.round(vp.height), pages: pdf.numPages });
      onStatus?.(`Loaded ${f.name} (${pdf.numPages} pages · ${Math.round(vp.width)}×${Math.round(vp.height)} pt)`);
    } catch {
      onStatus?.('Unable to preview PDF page');
    }
  };

  const applyCrop = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const pages = doc.getPages();
      for (const page of pages) {
        const { width, height } = page.getSize();
        const x = Math.min(margins.left, width - 40);
        const y = Math.min(margins.bottom, height - 40);
        const w = Math.max(40, width - margins.left - margins.right);
        const h = Math.max(40, height - margins.top - margins.bottom);
        page.setCropBox(x, y, w, h);
        page.setMediaBox(x, y, w, h);
      }
      const out = await doc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), `${file.name.replace(/\.pdf$/i, '')}-cropped.pdf`);
      onStatus?.(`Cropped ${pages.length} page(s) in browser memory`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => e.target.files[0] && loadPdfPreview(e.target.files[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{file ? file.name : 'Drop a PDF to crop page margins'}</h3>
        <p>Trim whitespace or scanner borders cleanly across every page using real PDF CropBox &amp; MediaBox geometry</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-secondary">Select PDF</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePdfFile('sample-crop.pdf');
            loadPdfPreview(f);
          }}>Try Sample PDF</button>
        </div>
      </div>

      {previewUrl && pageMeta && (
        <div className="jk-split-workspace">
          <div className="jk-preview-box" style={{ padding: 20 }}>
            <div style={{ position: 'relative', display: 'inline-block', maxWidth: 340 }}>
              <img src={previewUrl} alt="PDF Page 1" style={{ width: '100%', display: 'block', borderRadius: 6 }} />
              <div
                style={{
                  position: 'absolute',
                  top: `${Math.min(45, (margins.top / pageMeta.h) * 100)}%`,
                  bottom: `${Math.min(45, (margins.bottom / pageMeta.h) * 100)}%`,
                  left: `${Math.min(45, (margins.left / pageMeta.w) * 100)}%`,
                  right: `${Math.min(45, (margins.right / pageMeta.w) * 100)}%`,
                  border: '2px dashed var(--yellow)',
                  boxShadow: '0 0 0 999px rgba(0,0,0,0.42)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>
          <div className="jk-card-box jk-controls-col">
            <div className="jk-mini-label">Crop Margins (points · 72 pt = 1 in)</div>
            {['top', 'right', 'bottom', 'left'].map((side) => (
              <div key={side} className="jk-control-group">
                <label style={{ textTransform: 'capitalize' }}>{side}: {margins[side]} pt</label>
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={margins[side]}
                  onChange={(e) => setMargins((m) => ({ ...m, [side]: Number(e.target.value) }))}
                />
              </div>
            ))}
            <div className="jk-row-actions">
              <button type="button" className="jk-chip-btn" onClick={() => setMargins({ top: 36, right: 36, bottom: 36, left: 36 })}>0.5&quot; Trim</button>
              <button type="button" className="jk-chip-btn" onClick={() => setMargins({ top: 72, right: 72, bottom: 72, left: 72 })}>1.0&quot; Trim</button>
              <button type="button" className="jk-chip-btn" onClick={() => setMargins({ top: 0, right: 0, bottom: 0, left: 0 })}>Reset</button>
            </div>
            <button className="jk-btn-primary" disabled={busy} onClick={applyCrop}>
              <Download size={14} /> {busy ? 'Cropping...' : `Crop & Download (${pageMeta.pages} pages)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 14. PDF to Grayscale / High-Contrast Print B&W ───────────────────────────
export function PdfGrayscaleTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [mode, setMode] = useState('grayscale');
  const [contrast, setContrast] = useState(115);
  const [dpiScale, setDpiScale] = useState(1.5);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const convert = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const src = await pdfjsLib.getDocument({ data: buf }).promise;
      const outDoc = await PDFDocument.create();

      for (let i = 1; i <= src.numPages; i++) {
        const page = await src.getPage(i);
        const origVp = page.getViewport({ scale: 1.0 });
        const vp = page.getViewport({ scale: dpiScale });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        const factor = contrast / 100;
        for (let p = 0; p < d.length; p += 4) {
          let lum = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          lum = Math.max(0, Math.min(255, (lum - 128) * factor + 128));
          if (mode === 'bw') lum = lum > 155 ? 255 : 0;
          d[p] = d[p + 1] = d[p + 2] = lum;
        }
        ctx.putImageData(imgData, 0, 0);

        const jpgBlob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
        const jpgBytes = await jpgBlob.arrayBuffer();
        const embedded = await outDoc.embedJpg(jpgBytes);
        const newPage = outDoc.addPage([origVp.width, origVp.height]);
        newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }

      const bytes = await outDoc.save();
      downloadBlob(
        new Blob([bytes], { type: 'application/pdf' }),
        `${file.name.replace(/\.pdf$/i, '')}-${mode}.pdf`
      );
      onStatus?.(`Converted ${src.numPages} page(s) to ${mode === 'bw' ? 'B&W' : 'Grayscale'}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setFile(f); onFileRecord?.(f); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{file ? `${file.name} (${formatBytes(file.size)})` : 'Drop a PDF to convert to Grayscale / B&W'}</h3>
        <p>Save color ink for printing or enhance scanned documents with high-contrast monochrome — 100% locally</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-secondary">Select PDF</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePdfFile('sample-color.pdf');
            setFile(f);
            onFileRecord?.(f);
          }}>Try Sample PDF</button>
        </div>
      </div>

      <div className="jk-controls-row">
        <div className="jk-control-group">
          <label>Output Mode</label>
          <div className="jk-seg-row">
            <button type="button" className={mode === 'grayscale' ? 'is-active' : ''} onClick={() => setMode('grayscale')}>Grayscale</button>
            <button type="button" className={mode === 'bw' ? 'is-active' : ''} onClick={() => setMode('bw')}>1-Bit B&amp;W Scan</button>
          </div>
        </div>
        <div className="jk-control-group">
          <label>Contrast Boost: {contrast}%</label>
          <input type="range" min={75} max={180} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Print Quality: {Math.round(dpiScale * 72)} DPI</label>
          <input type="range" min={1.0} max={2.5} step={0.25} value={dpiScale} onChange={(e) => setDpiScale(Number(e.target.value))} />
        </div>
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-primary" disabled={!file || busy} onClick={convert}>
          <Download size={14} /> {busy ? 'Rendering pages...' : `Convert to ${mode === 'bw' ? 'Black & White' : 'Grayscale'} PDF`}
        </button>
      </div>
    </div>
  );
}

// ─── 15. Legal & Business Bates Numbering Tool ────────────────────────────────
export function PdfBatesTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [prefix, setPrefix] = useState('EXH-');
  const [suffix, setSuffix] = useState('');
  const [startNum, setStartNum] = useState(1);
  const [digits, setDigits] = useState(6);
  const [position, setPosition] = useState('bottom-right');
  const [fontSize, setFontSize] = useState(10);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);

  const sampleStamp = `${prefix}${String(startNum).padStart(digits, '0')}${suffix}`;

  const applyBates = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const font = await doc.embedFont(StandardFonts.CourierBold);
      const pages = doc.getPages();

      pages.forEach((page, idx) => {
        const { width, height } = page.getSize();
        const label = `${prefix}${String(startNum + idx).padStart(digits, '0')}${suffix}`;
        const textWidth = font.widthOfTextAtSize(label, fontSize);
        let x = width - textWidth - 28;
        let y = 22;
        if (position === 'bottom-left') { x = 28; y = 22; }
        else if (position === 'bottom-center') { x = (width - textWidth) / 2; y = 22; }
        else if (position === 'top-right') { x = width - textWidth - 28; y = height - 28; }
        else if (position === 'top-left') { x = 28; y = height - 28; }

        page.drawText(label, { x, y, size: fontSize, font, color: rgb(0.15, 0.15, 0.15) });
      });

      const out = await doc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), `${file.name.replace(/\.pdf$/i, '')}-bates.pdf`);
      onStatus?.(`Stamped Bates numbers ${sampleStamp}.. across ${pages.length} page(s)`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setFile(f); onFileRecord?.(f); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{file ? `${file.name} (${formatBytes(file.size)})` : 'Drop a PDF for Legal Bates Numbering'}</h3>
        <p>Stamp sequential zero-padded Bates identifiers across legal discovery, exhibits, and audit packets</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-secondary">Select PDF</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePdfFile('exhibit-packet.pdf');
            setFile(f);
            onFileRecord?.(f);
          }}>Try Sample PDF</button>
        </div>
      </div>

      <div className="jk-controls-row">
        <div className="jk-control-group"><label>Prefix</label><input className="jk-input jk-mono" value={prefix} onChange={(e) => setPrefix(e.target.value)} /></div>
        <div className="jk-control-group"><label>Start Number</label><input type="number" className="jk-input jk-mono" min={0} value={startNum} onChange={(e) => setStartNum(Math.max(0, Number(e.target.value) || 0))} /></div>
        <div className="jk-control-group"><label>Zero Padding ({digits} digits)</label><input type="range" min={3} max={9} value={digits} onChange={(e) => setDigits(Number(e.target.value))} /></div>
        <div className="jk-control-group"><label>Suffix</label><input className="jk-input jk-mono" value={suffix} onChange={(e) => setSuffix(e.target.value)} /></div>
      </div>

      <div className="jk-controls-row">
        <div className="jk-control-group">
          <label>Stamp Position</label>
          <select className="jk-select" value={position} onChange={(e) => setPosition(e.target.value)}>
            <option value="bottom-right">Bottom Right</option>
            <option value="bottom-center">Bottom Center</option>
            <option value="bottom-left">Bottom Left</option>
            <option value="top-right">Top Right</option>
            <option value="top-left">Top Left</option>
          </select>
        </div>
        <div className="jk-control-group">
          <label>Font Size: {fontSize} pt</label>
          <input type="range" min={8} max={18} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Live Preview (Page 1)</label>
          <div className="jk-card-box jk-mono" style={{ padding: '10px 14px', fontWeight: 700 }}>{sampleStamp}</div>
        </div>
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-primary" disabled={!file || busy} onClick={applyBates}>
          <Download size={14} /> {busy ? 'Stamping Bates numbers...' : 'Apply Bates Numbering & Download'}
        </button>
      </div>
    </div>
  );
}

// ─── 16. Secure Flattened PDF Redactor ────────────────────────────────────────
export function PdfRedactTool({ initialFile, onFileRecord, onStatus }) {
  const hasInitPdf = Boolean(initialFile?.name?.toLowerCase().endsWith('.pdf'));
  const [file, setFile] = useState(() => (hasInitPdf ? initialFile : null));
  const [pageIdx, setPageIdx] = useState(0);
  const [pageCount, setPageCount] = useState(0);
  const [pageImg, setPageImg] = useState(null);
  const [boxesByPage, setBoxesByPage] = useState({});
  const [dragBox, setDragBox] = useState(null);
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef(null);
  const inputRef = useRef(null);

  const renderPagePreview = async (f, idx) => {
    const buf = await f.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    setPageCount(pdf.numPages);
    const safeIdx = Math.max(0, Math.min(idx, pdf.numPages - 1));
    setPageIdx(safeIdx);
    const page = await pdf.getPage(safeIdx + 1);
    const vp = page.getViewport({ scale: 1.25 });
    const c = document.createElement('canvas');
    c.width = vp.width;
    c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    setPageImg({ src: c.toDataURL('image/png'), w: vp.width, h: vp.height });
  };

  useEffect(() => {
    if (!pageImg || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = pageImg.w;
    canvas.height = pageImg.h;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0);
      const boxes = boxesByPage[pageIdx] || [];
      ctx.fillStyle = '#000000';
      boxes.forEach((b) => ctx.fillRect(b.x, b.y, b.w, b.h));
      if (dragBox) {
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h);
        ctx.strokeStyle = '#e8cd72';
        ctx.lineWidth = 2;
        ctx.strokeRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h);
      }
    };
    img.src = pageImg.src;
  }, [pageImg, boxesByPage, pageIdx, dragBox]);

  const getCoords = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasRef.current.width,
      y: ((e.clientY - rect.top) / rect.height) * canvasRef.current.height,
    };
  };

  const exportRedactedPdf = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const src = await pdfjsLib.getDocument({ data: buf }).promise;
      const outDoc = await PDFDocument.create();
      for (let i = 1; i <= src.numPages; i++) {
        const page = await src.getPage(i);
        const origVp = page.getViewport({ scale: 1.0 });
        const vp = page.getViewport({ scale: 1.25 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        const ctx = c.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: vp }).promise;

        // Permanently burn black redactions into pixels
        ctx.fillStyle = '#000000';
        (boxesByPage[i - 1] || []).forEach((b) => ctx.fillRect(b.x, b.y, b.w, b.h));

        const pngBlob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
        const embedded = await outDoc.embedJpg(await pngBlob.arrayBuffer());
        const outPage = outDoc.addPage([origVp.width, origVp.height]);
        outPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }
      const outBytes = await outDoc.save();
      downloadBlob(new Blob([outBytes], { type: 'application/pdf' }), `${file.name.replace(/\.pdf$/i, '')}-redacted.pdf`);
      onStatus?.('Exported flattened redacted PDF (underlying text permanently stripped)');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input ref={inputRef} type="file" accept=".pdf" hidden onChange={(e) => {
          const f = e.target.files[0];
          if (f) { setFile(f); setBoxesByPage({}); onFileRecord?.(f); renderPagePreview(f, 0); }
        }} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>{file ? file.name : 'Drop a PDF to securely redact & flatten'}</h3>
        <p>Draw opaque black redaction boxes and raster-flatten every page so hidden text cannot be copied or recovered</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-secondary">Select PDF</button>
          <button type="button" className="jk-btn-secondary" onClick={async (e) => {
            e.stopPropagation();
            const f = await generateSamplePdfFile('confidential-doc.pdf');
            setFile(f); setBoxesByPage({}); onFileRecord?.(f); renderPagePreview(f, 0);
          }}>Try Sample PDF</button>
        </div>
      </div>

      {pageImg && (
        <>
          <div className="jk-row-actions">
            <button className="jk-btn-secondary" disabled={pageIdx <= 0} onClick={() => renderPagePreview(file, pageIdx - 1)}>Prev Page</button>
            <span className="jk-meta-tag">Page {pageIdx + 1} / {pageCount}</span>
            <button className="jk-btn-secondary" disabled={pageIdx >= pageCount - 1} onClick={() => renderPagePreview(file, pageIdx + 1)}>Next Page</button>
            <button className="jk-btn-secondary" onClick={() => setBoxesByPage((prev) => ({ ...prev, [pageIdx]: (prev[pageIdx] || []).slice(0, -1) }))}>Undo Box</button>
            <button className="jk-btn-secondary" onClick={() => setBoxesByPage((prev) => ({ ...prev, [pageIdx]: [] }))}>Clear Page</button>
            <button className="jk-btn-primary" disabled={busy} onClick={exportRedactedPdf}>
              <Download size={14} /> {busy ? 'Flattening...' : 'Export Flattened Redacted PDF'}
            </button>
          </div>
          <div className="jk-preview-box" style={{ overflow: 'auto', padding: 14 }}>
            <canvas
              ref={canvasRef}
              style={{ maxWidth: '100%', height: 'auto', cursor: 'crosshair', borderRadius: 6 }}
              onMouseDown={(e) => {
                const pt = getCoords(e);
                setDragBox({ startX: pt.x, startY: pt.y, x: pt.x, y: pt.y, w: 0, h: 0 });
              }}
              onMouseMove={(e) => {
                if (!dragBox) return;
                const pt = getCoords(e);
                setDragBox({
                  ...dragBox,
                  x: Math.min(dragBox.startX, pt.x),
                  y: Math.min(dragBox.startY, pt.y),
                  w: Math.abs(pt.x - dragBox.startX),
                  h: Math.abs(pt.y - dragBox.startY),
                });
              }}
              onMouseUp={() => {
                if (!dragBox) return;
                if (dragBox.w > 4 && dragBox.h > 4) {
                  setBoxesByPage((prev) => ({
                    ...prev,
                    [pageIdx]: [...(prev[pageIdx] || []), { x: dragBox.x, y: dragBox.y, w: dragBox.w, h: dragBox.h }],
                  }));
                }
                setDragBox(null);
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}


