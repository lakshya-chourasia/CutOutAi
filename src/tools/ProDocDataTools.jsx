import React, { useState, useRef, useMemo, useCallback, useEffect } from 'react';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import {
  Upload,
  Download,
  Copy,
  Plus,
  Trash2,
  FileSpreadsheet,
  Sparkles,
} from 'lucide-react';
import { downloadBlob, downloadText, copyText, formatBytes } from '../utils/storage';
import { generateSamplePdfFile } from '../utils/sampleGenerators';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

// ─── 1. PDF Form Filler (AcroForm) ────────────────────────────────────────────
async function generateSampleAcroFormPdf() {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const form = doc.getForm();

  page.drawText('CutOutAI — Interactive AcroForm Application', { x: 50, y: 780, size: 18, font: bold, color: rgb(0.12, 0.16, 0.28) });
  page.drawText('Fill these real PDF form fields directly inside your browser.', { x: 50, y: 756, size: 11, font, color: rgb(0.35, 0.4, 0.5) });

  const labels = [
    ['full_name', 'Full Name', 700, 'Aarav Sharma'],
    ['email', 'Email Address', 645, 'aarav@studio.example'],
    ['company', 'Organization / Company', 590, 'Studio Obsidian'],
    ['role', 'Role / Title', 535, 'Lead Designer'],
    ['notes', 'Additional Notes', 465, 'Approved for immediate processing.'],
  ];

  labels.forEach(([name, label, y, defaultVal]) => {
    page.drawText(label, { x: 50, y: y + 24, size: 10, font: bold, color: rgb(0.2, 0.25, 0.35) });
    const tf = form.createTextField(name);
    tf.setText(defaultVal);
    tf.addToPage(page, { x: 50, y: y - 4, width: 495, height: name === 'notes' ? 42 : 24 });
  });

  page.drawText('Department', { x: 50, y: 422, size: 10, font: bold, color: rgb(0.2, 0.25, 0.35) });
  const dd = form.createDropdown('department');
  dd.addOptions(['Engineering', 'Design', 'Operations', 'Finance', 'Legal']);
  dd.select('Design');
  dd.addToPage(page, { x: 50, y: 392, width: 220, height: 24 });

  page.drawText('I confirm the information above is accurate', { x: 76, y: 350, size: 11, font, color: rgb(0.15, 0.2, 0.3) });
  const cb = form.createCheckBox('confirmed');
  cb.check();
  cb.addToPage(page, { x: 50, y: 345, width: 18, height: 18 });

  const bytes = await doc.save();
  return new File([bytes], 'sample-interactive-form.pdf', { type: 'application/pdf' });
}

export function PdfFormFillerTool({ initialFile, onFileRecord, onStatus }) {
  const [pdfFile, setPdfFile] = useState(null);
  const [fields, setFields] = useState([]);
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadPdf = useCallback(async (file) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return;
    setBusy(true);
    try {
      const bytes = await file.arrayBuffer();
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const form = doc.getForm();
      const rawFields = form.getFields();
      const extracted = rawFields.map((f) => {
        const name = f.getName();
        if (typeof f.isChecked === 'function') {
          return { name, kind: 'checkbox', value: f.isChecked() };
        }
        if (typeof f.getOptions === 'function') {
          const opts = f.getOptions();
          const sel = typeof f.getSelected === 'function' ? f.getSelected() : [];
          return { name, kind: 'dropdown', value: Array.isArray(sel) ? sel[0] || opts[0] || '' : sel || '', options: opts };
        }
        return { name, kind: 'text', value: typeof f.getText === 'function' ? f.getText() || '' : '' };
      });
      setPdfFile(file);
      setFields(extracted);
      onFileRecord?.(file);
      onStatus?.(`Loaded ${file.name} (${extracted.length} interactive form fields detected)`);
    } catch (e) {
      onStatus?.(`Could not read PDF form: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (initialFile?.name?.toLowerCase().endsWith('.pdf')) {
      let active = true;
      Promise.resolve().then(() => { if (active) loadPdf(initialFile); });
      return () => { active = false; };
    }
    return undefined;
  }, [initialFile, loadPdf]);

  const exportFilled = async () => {
    if (!pdfFile) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(await pdfFile.arrayBuffer(), { ignoreEncryption: true });
      const form = doc.getForm();
      fields.forEach((item) => {
        try {
          if (item.kind === 'checkbox') {
            const cb = form.getCheckBox(item.name);
            if (item.value) cb.check(); else cb.uncheck();
          } else if (item.kind === 'dropdown') {
            const dd = form.getDropdown(item.name);
            if (item.value) dd.select(item.value);
          } else {
            const tf = form.getTextField(item.name);
            tf.setText(String(item.value ?? ''));
          }
        } catch {
          // skip read-only/unsupported field
        }
      });
      if (flatten) form.flatten();
      const out = await doc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), `filled-${pdfFile.name}`);
      onStatus?.(`Exported filled PDF${flatten ? ' (flattened)' : ''}`);
    } catch (e) {
      onStatus?.(`Export failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  if (!pdfFile) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadPdf(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => loadPdf(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop an interactive PDF form to fill locally</h3>
        <p>Detects text inputs, checkboxes, and dropdown fields in AcroForm PDFs — optionally flatten on export</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose PDF Form</button>
          <button
            type="button"
            className="jk-btn-secondary"
            disabled={busy}
            onClick={async (e) => {
              e.stopPropagation();
              loadPdf(await generateSampleAcroFormPdf());
            }}
          >
            Load Sample Form PDF
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div>
          <strong>{pdfFile.name}</strong> <span className="jk-muted">({fields.length} interactive fields)</span>
        </div>
        <div className="jk-row-actions">
          <label className="jk-check-row">
            <input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />
            Flatten fields (read-only)
          </label>
          <button className="jk-btn-primary" disabled={busy} onClick={exportFilled}>
            <Download size={14} /> {busy ? 'Saving...' : 'Download Filled PDF'}
          </button>
          <button className="jk-btn-secondary" onClick={() => setPdfFile(null)}>Change PDF</button>
        </div>
      </div>

      {fields.length === 0 ? (
        <div className="jk-stripes-empty">
          No interactive AcroForm fields were found in this PDF. Tip: try "Load Sample Form PDF" or open this file in PDF Editor to stamp text manually.
        </div>
      ) : (
        <div className="jk-card-box jk-panel-stack">
          {fields.map((f, idx) => (
            <div key={`${f.name}-${idx}`} className="jk-control-group">
              <label>{f.name}</label>
              {f.kind === 'checkbox' ? (
                <label className="jk-check-row">
                  <input
                    type="checkbox"
                    checked={Boolean(f.value)}
                    onChange={(e) => setFields((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.checked } : x)))}
                  />
                  Checked
                </label>
              ) : f.kind === 'dropdown' ? (
                <select
                  className="jk-select"
                  value={f.value}
                  onChange={(e) => setFields((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                >
                  {(f.options || []).map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              ) : (
                <input
                  className="jk-input"
                  value={f.value}
                  onChange={(e) => setFields((prev) => prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))}
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 2. PDF to Long Scrolling Image ───────────────────────────────────────────
export function PdfLongImageTool({ initialFile, onFileRecord, onStatus }) {
  const [pdfFile, setPdfFile] = useState(null);
  const [scale, setScale] = useState(1.5);
  const [gap, setGap] = useState(16);
  const [bgColor, setBgColor] = useState('#e2e8f0');
  const [format, setFormat] = useState('image/png');
  const [previewUrl, setPreviewUrl] = useState(null);
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const resultBlobRef = useRef(null);
  const inputRef = useRef(null);

  const stitchPdf = useCallback(async (file, renderScale = scale, pageGap = gap, bg = bgColor, mime = format) => {
    if (!file) return;
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
      const pageCanvases = [];
      let maxW = 0;
      let totalH = 0;

      for (let i = 1; i <= Math.min(pdf.numPages, 25); i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: renderScale });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        pageCanvases.push(c);
        maxW = Math.max(maxW, c.width);
        totalH += c.height + (i < Math.min(pdf.numPages, 25) ? pageGap : 0);
      }

      const out = document.createElement('canvas');
      out.width = maxW + pageGap * 2;
      out.height = totalH + pageGap * 2;
      const ctx = out.getContext('2d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, out.width, out.height);

      let y = pageGap;
      pageCanvases.forEach((pc) => {
        const x = Math.round((out.width - pc.width) / 2);
        ctx.drawImage(pc, x, y);
        y += pc.height + pageGap;
      });

      const blob = await new Promise((res) => out.toBlob(res, mime, 0.92));
      resultBlobRef.current = blob;
      setPreviewUrl(URL.createObjectURL(blob));
      setStats({ pages: pageCanvases.length, width: out.width, height: out.height, bytes: blob.size });
      onStatus?.(`Stitched ${pageCanvases.length} pages into ${out.width}×${out.height}px image`);
    } catch (e) {
      onStatus?.(`Stitch failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  }, [scale, gap, bgColor, format, onStatus]);

  const handleFile = useCallback((file) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return;
    setPdfFile(file);
    onFileRecord?.(file);
    stitchPdf(file);
  }, [onFileRecord, stitchPdf]);

  useEffect(() => {
    if (initialFile?.name?.toLowerCase().endsWith('.pdf')) {
      let active = true;
      Promise.resolve().then(() => { if (active) handleFile(initialFile); });
      return () => { active = false; };
    }
    return undefined;
  }, [initialFile, handleFile]);

  if (!pdfFile) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop a PDF to stitch into one long scrolling image</h3>
        <p>Renders every page locally and stacks them vertically into a single PNG or JPG</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose PDF</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              handleFile(await generateSamplePdfFile('multi-page-sample.pdf'));
            }}
          >
            Load Sample PDF
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-workspace">
      <div className="jk-panel-stack">
        <div className="jk-preview-box" style={{ maxHeight: 520, overflowY: 'auto', alignItems: 'flex-start' }}>
          {busy ? (
            <p className="jk-muted">Rendering &amp; stitching PDF pages...</p>
          ) : previewUrl ? (
            <img src={previewUrl} alt="Stitched PDF" style={{ width: '100%', maxWidth: 520, borderRadius: 8 }} />
          ) : null}
        </div>
        {stats && (
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Pages Stitched</span><strong>{stats.pages}</strong></div>
            <div className="jk-kv-card"><span>Output Size</span><strong>{stats.width} × {stats.height} px</strong></div>
            <div className="jk-kv-card"><span>File Size</span><strong>{formatBytes(stats.bytes)}</strong></div>
          </div>
        )}
      </div>

      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Render Quality: {scale}×</label>
          <input type="range" min={0.75} max={2.5} step={0.25} value={scale} onChange={(e) => setScale(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Page Gap: {gap}px</label>
          <input type="range" min={0} max={40} value={gap} onChange={(e) => setGap(Number(e.target.value))} />
        </div>
        <div className="jk-control-group">
          <label>Background Color</label>
          <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} />
        </div>
        <div className="jk-control-group">
          <label>Format</label>
          <div className="jk-seg-row">
            <button className={format === 'image/png' ? 'is-active' : ''} onClick={() => setFormat('image/png')}>PNG</button>
            <button className={format === 'image/jpeg' ? 'is-active' : ''} onClick={() => setFormat('image/jpeg')}>JPG</button>
          </div>
        </div>
        <div className="jk-btn-stack" style={{ marginTop: 8 }}>
          <button className="jk-btn-secondary" disabled={busy} onClick={() => stitchPdf(pdfFile, scale, gap, bgColor, format)}>
            Re-render Preview
          </button>
          <button
            className="jk-btn-primary"
            disabled={!previewUrl || busy}
            onClick={() => resultBlobRef.current && downloadBlob(resultBlobRef.current, `${pdfFile.name.replace(/\.pdf$/i, '')}-long.${format === 'image/jpeg' ? 'jpg' : 'png'}`)}
          >
            <Download size={14} /> Download Long Image
          </button>
          <button className="jk-btn-secondary" onClick={() => { setPdfFile(null); setPreviewUrl(null); }}>Change PDF</button>
        </div>
      </div>
    </div>
  );
}

// ─── 3. Split PDF by File Size ────────────────────────────────────────────────
export function PdfSplitSizeTool({ initialFile, onFileRecord, onStatus }) {
  const [pdfFile, setPdfFile] = useState(() =>
    initialFile && initialFile.name.toLowerCase().endsWith('.pdf') ? initialFile : null
  );
  const [maxKb, setMaxKb] = useState(500);
  const [chunks, setChunks] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadFile = useCallback((file) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return;
    setPdfFile(file);
    setChunks([]);
    onFileRecord?.(file);
  }, [onFileRecord]);

  const runSplit = async () => {
    if (!pdfFile) return;
    setBusy(true);
    try {
      const src = await PDFDocument.load(await pdfFile.arrayBuffer(), { ignoreEncryption: true });
      const total = src.getPageCount();
      const targetBytes = maxKb * 1024;
      const results = [];
      let currentPages = [];

      const flushPages = async (indices) => {
        const part = await PDFDocument.create();
        const copied = await part.copyPages(src, indices);
        copied.forEach((p) => part.addPage(p));
        const bytes = await part.save();
        return {
          blob: new Blob([bytes], { type: 'application/pdf' }),
          size: bytes.byteLength,
          from: indices[0] + 1,
          to: indices[indices.length - 1] + 1,
          count: indices.length,
        };
      };

      for (let i = 0; i < total; i++) {
        const candidate = [...currentPages, i];
        const test = await flushPages(candidate);
        if (test.size > targetBytes && currentPages.length > 0) {
          results.push(await flushPages(currentPages));
          currentPages = [i];
        } else {
          currentPages = candidate;
        }
      }
      if (currentPages.length > 0) {
        results.push(await flushPages(currentPages));
      }
      setChunks(results);
      onStatus?.(`Split ${pdfFile.name} into ${results.length} part(s) targeting ≤ ${maxKb} KB`);
    } catch (e) {
      onStatus?.(`Split failed: ${e.message}`);
    } finally {
      setBusy(false);
    }
  };

  const downloadZip = async () => {
    const zip = new JSZip();
    const base = pdfFile.name.replace(/\.pdf$/i, '');
    chunks.forEach((ch, idx) => zip.file(`${base}-part-${idx + 1}-p${ch.from}-${ch.to}.pdf`, ch.blob));
    const blob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(blob, `${base}-split-parts.zip`);
  };

  if (!pdfFile) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => loadFile(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop a PDF to split by maximum file size</h3>
        <p>Ideal for government, visa, and email upload portals with strict 500 KB, 1 MB, or 2 MB limits</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose PDF</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePdfFile('report-to-split.pdf'));
            }}
          >
            Load Sample PDF
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-card-box jk-panel-stack">
        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <span><strong>{pdfFile.name}</strong> <span className="jk-muted">({formatBytes(pdfFile.size)})</span></span>
          <button className="jk-btn-secondary" onClick={() => setPdfFile(null)}>Change PDF</button>
        </div>
        <div className="jk-row-actions">
          {[200, 500, 1024, 2048, 5120].map((kb) => (
            <button key={kb} className={`jk-chip-btn ${maxKb === kb ? 'is-active' : ''}`} onClick={() => setMaxKb(kb)}>
              {kb >= 1024 ? `${kb / 1024} MB` : `${kb} KB`}
            </button>
          ))}
          <label className="jk-inline-label">
            Max KB:
            <input className="jk-input jk-mono" type="number" min={50} max={50000} value={maxKb} onChange={(e) => setMaxKb(Math.max(50, Number(e.target.value)))} style={{ width: 100 }} />
          </label>
          <button className="jk-btn-primary" disabled={busy} onClick={runSplit}>
            <Sparkles size={14} /> {busy ? 'Splitting...' : 'Split PDF'}
          </button>
        </div>
      </div>

      {chunks.length > 0 && (
        <div className="jk-panel-stack">
          <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
            <strong>Generated {chunks.length} PDF part(s)</strong>
            <button className="jk-btn-primary" onClick={downloadZip}><Download size={14} /> Download All as ZIP</button>
          </div>
          <div className="jk-result-list">
            {chunks.map((ch, i) => (
              <div key={i} className="jk-result-row">
                <span>
                  <strong>Part {i + 1}</strong> · Pages {ch.from}–{ch.to} ({ch.count} pg) · <span className="jk-mono">{formatBytes(ch.size)}</span>
                </span>
                <button
                  className="jk-btn-secondary"
                  onClick={() => downloadBlob(ch.blob, `part-${i + 1}-p${ch.from}-${ch.to}.pdf`)}
                >
                  <Download size={13} /> Download
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── 4. PDF Outline, Bookmarks & Metadata Builder ─────────────────────────────
export function PdfBookmarksTool({ initialFile, onFileRecord, onStatus }) {
  const [pdfFile, setPdfFile] = useState(null);
  const [pageCount, setPageCount] = useState(0);
  const [meta, setMeta] = useState({ title: '', author: '', subject: '', keywords: '' });
  const [toc, setToc] = useState([
    { id: 1, label: 'Executive Summary', page: 1 },
    { id: 2, label: 'Detailed Findings', page: 2 },
  ]);
  const [insertTocPage, setInsertTocPage] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadPdf = useCallback(async (file) => {
    if (!file || !file.name.toLowerCase().endsWith('.pdf')) return;
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
    setPdfFile(file);
    setPageCount(doc.getPageCount());
    setMeta({
      title: doc.getTitle() || file.name.replace(/\.pdf$/i, ''),
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || '',
    });
    onFileRecord?.(file);
    onStatus?.(`Loaded ${file.name} (${doc.getPageCount()} pages)`);
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (initialFile?.name?.toLowerCase().endsWith('.pdf')) {
      let active = true;
      Promise.resolve().then(() => { if (active) loadPdf(initialFile); });
      return () => { active = false; };
    }
    return undefined;
  }, [initialFile, loadPdf]);

  const exportPdf = async () => {
    if (!pdfFile) return;
    setBusy(true);
    try {
      const doc = await PDFDocument.load(await pdfFile.arrayBuffer(), { ignoreEncryption: true });
      doc.setTitle(meta.title);
      doc.setAuthor(meta.author);
      doc.setSubject(meta.subject);
      if (meta.keywords) doc.setKeywords(meta.keywords.split(',').map((k) => k.trim()).filter(Boolean));

      if (insertTocPage && toc.length > 0) {
        const page = doc.insertPage(0, [595, 842]);
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const bold = await doc.embedFont(StandardFonts.HelveticaBold);
        page.drawText(meta.title || 'Table of Contents', { x: 54, y: 770, size: 22, font: bold, color: rgb(0.1, 0.14, 0.24) });
        page.drawText('TABLE OF CONTENTS', { x: 54, y: 742, size: 10, font: bold, color: rgb(0.4, 0.45, 0.55) });
        let y = 702;
        toc.forEach((item, idx) => {
          if (y < 70) return;
          const displayPage = Number(item.page) + 1;
          page.drawText(`${String(idx + 1).padStart(2, '0')}.  ${item.label}`, { x: 54, y, size: 12, font, color: rgb(0.15, 0.18, 0.25) });
          page.drawText(`Page ${displayPage}`, { x: 495, y, size: 11, font: bold, color: rgb(0.25, 0.35, 0.72) });
          y -= 28;
        });
      }

      const out = await doc.save();
      downloadBlob(new Blob([out], { type: 'application/pdf' }), `outlined-${pdfFile.name}`);
      onStatus?.('Saved updated PDF with metadata and Table of Contents');
    } finally {
      setBusy(false);
    }
  };

  if (!pdfFile) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadPdf(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".pdf,application/pdf" hidden onChange={(e) => loadPdf(e.target.files?.[0])} />
        <Upload size={28} className="jk-drop-icon" />
        <h3>Drop a PDF to edit metadata &amp; build a Table of Contents</h3>
        <p>Update Title, Author, Keywords and generate a clean cover Table of Contents page locally</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose PDF</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadPdf(await generateSamplePdfFile('handbook-draft.pdf'));
            }}
          >
            Load Sample PDF
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-split-2">
      <div className="jk-card-box jk-panel-stack">
        <strong>Document Metadata ({pageCount} pages)</strong>
        <div className="jk-control-group"><label>Title</label><input className="jk-input" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} /></div>
        <div className="jk-control-group"><label>Author</label><input className="jk-input" value={meta.author} onChange={(e) => setMeta({ ...meta, author: e.target.value })} /></div>
        <div className="jk-control-group"><label>Subject</label><input className="jk-input" value={meta.subject} onChange={(e) => setMeta({ ...meta, subject: e.target.value })} /></div>
        <div className="jk-control-group"><label>Keywords (comma-separated)</label><input className="jk-input" value={meta.keywords} onChange={(e) => setMeta({ ...meta, keywords: e.target.value })} /></div>
      </div>

      <div className="jk-card-box jk-panel-stack">
        <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
          <strong>Outline / Table of Contents Entries</strong>
          <button className="jk-btn-secondary" onClick={() => setToc((p) => [...p, { id: Date.now(), label: `Section ${p.length + 1}`, page: Math.min(pageCount, p.length + 1) }])}>
            <Plus size={13} /> Add Entry
          </button>
        </div>
        <div className="jk-result-list">
          {toc.map((entry, idx) => (
            <div key={entry.id} className="jk-result-row" style={{ gap: 8 }}>
              <input
                className="jk-input"
                value={entry.label}
                onChange={(e) => setToc((p) => p.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))}
                style={{ flex: 1 }}
              />
              <input
                className="jk-input jk-mono"
                type="number"
                min={1}
                max={Math.max(1, pageCount)}
                value={entry.page}
                onChange={(e) => setToc((p) => p.map((x, i) => (i === idx ? { ...x, page: Number(e.target.value) } : x)))}
                style={{ width: 72 }}
              />
              <button className="jk-icon-btn" onClick={() => setToc((p) => p.filter((_, i) => i !== idx))} aria-label="Remove entry">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <label className="jk-check-row">
          <input type="checkbox" checked={insertTocPage} onChange={(e) => setInsertTocPage(e.target.checked)} />
          Prepend formatted Table of Contents cover page
        </label>
        <div className="jk-row-actions">
          <button className="jk-btn-primary" disabled={busy} onClick={exportPdf}><Download size={14} /> Save Updated PDF</button>
          <button className="jk-btn-secondary" onClick={() => setPdfFile(null)}>Change PDF</button>
        </div>
      </div>
    </div>
  );
}

// ─── 5. CSV / JSON Pivot Table & Group-By Aggregator ──────────────────────────
const SAMPLE_PIVOT_CSV = `Region,Category,Quarter,Revenue,Units
North America,Design Tools,Q1,42500,310
North America,PDF Suite,Q1,38900,280
Europe,Design Tools,Q1,31200,240
Europe,PDF Suite,Q1,29400,215
Asia Pacific,Design Tools,Q2,46800,390
Asia Pacific,Data Studio,Q2,35400,260
North America,Data Studio,Q2,51200,410
Europe,Data Studio,Q2,28700,195`;

function parseSimpleCsv(raw) {
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { headers: [], rows: [] };
  const splitLine = (l) => l.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));
  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).map((l) => {
    const cols = splitLine(l);
    const obj = {};
    headers.forEach((h, i) => { obj[h] = cols[i] ?? ''; });
    return obj;
  });
  return { headers, rows };
}

function parsePivotInput(raw) {
  const trimmed = raw.trim();
  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed);
      if (Array.isArray(arr) && arr.length > 0) {
        const headers = Array.from(new Set(arr.flatMap((o) => Object.keys(o || {}))));
        return { headers, rows: arr };
      }
    } catch {
      // fall through to CSV
    }
  }
  return parseSimpleCsv(raw);
}

export function CsvPivotTool({ initialText, onStatus }) {
  const [raw, setRaw] = useState(initialText || SAMPLE_PIVOT_CSV);
  const parsed = useMemo(() => parsePivotInput(raw), [raw]);

  const [groupCol, setGroupCol] = useState('Region');
  const [valCol, setValCol] = useState('Revenue');
  const [agg, setAgg] = useState('sum');

  const safeGroup = parsed.headers.includes(groupCol) ? groupCol : parsed.headers[0] || '';
  const safeVal = parsed.headers.includes(valCol) ? valCol : parsed.headers[parsed.headers.length - 1] || '';

  const summary = useMemo(() => {
    if (!safeGroup || !parsed.rows.length) return [];
    const buckets = new Map();
    parsed.rows.forEach((row) => {
      const key = String(row[safeGroup] ?? '(empty)');
      const num = parseFloat(String(row[safeVal] ?? '').replace(/[^0-9.-]/g, ''));
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(Number.isFinite(num) ? num : 0);
    });
    const out = Array.from(buckets.entries()).map(([key, vals]) => {
      const sum = vals.reduce((a, b) => a + b, 0);
      const count = vals.length;
      const avg = count ? sum / count : 0;
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const metric = agg === 'sum' ? sum : agg === 'avg' ? avg : agg === 'count' ? count : agg === 'min' ? min : max;
      return { key, count, sum, avg, min, max, metric };
    });
    return out.sort((a, b) => b.metric - a.metric);
  }, [parsed.rows, safeGroup, safeVal, agg]);

  const maxMetric = Math.max(1, ...summary.map((s) => Math.abs(s.metric)));

  const exportCsv = () => {
    const lines = [
      `${safeGroup},Count,Sum,Average,Min,Max`,
      ...summary.map((s) => `"${s.key}",${s.count},${s.sum.toFixed(2)},${s.avg.toFixed(2)},${s.min.toFixed(2)},${s.max.toFixed(2)}`),
    ].join('\n');
    downloadText(lines, `pivot-${safeGroup.toLowerCase()}.csv`, 'text/csv');
    onStatus?.(`Exported ${summary.length} grouped rows`);
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <label className="jk-inline-label">
          Group By:
          <select className="jk-select" value={safeGroup} onChange={(e) => setGroupCol(e.target.value)}>
            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <label className="jk-inline-label">
          Value Column:
          <select className="jk-select" value={safeVal} onChange={(e) => setValCol(e.target.value)}>
            {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
        <div className="jk-seg-row">
          {[['sum', 'Sum'], ['avg', 'Average'], ['count', 'Count'], ['min', 'Min'], ['max', 'Max']].map(([k, l]) => (
            <button key={k} className={agg === k ? 'is-active' : ''} onClick={() => setAgg(k)}>{l}</button>
          ))}
        </div>
        <button className="jk-btn-primary" onClick={exportCsv}><Download size={14} /> Export CSV</button>
        <button className="jk-btn-secondary" onClick={() => copyText(JSON.stringify(summary, null, 2))}><Copy size={14} /> Copy JSON</button>
      </div>

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Input CSV or JSON Array ({parsed.rows.length} rows)</label>
          <textarea className="jk-textarea jk-mono" rows={11} value={raw} onChange={(e) => setRaw(e.target.value)} />
        </div>

        <div className="jk-panel-stack">
          <label className="jk-mini-label">Grouped Results ({summary.length} groups)</label>
          <div className="jk-table-wrap">
            <table className="jk-table">
              <thead><tr><th>{safeGroup}</th><th>Rows</th><th>{agg.toUpperCase()} ({safeVal})</th><th>Share</th></tr></thead>
              <tbody>
                {summary.map((row) => (
                  <tr key={row.key}>
                    <td><strong>{row.key}</strong></td>
                    <td className="jk-tabular">{row.count}</td>
                    <td className="jk-mono jk-tabular">{Number.isInteger(row.metric) ? row.metric.toLocaleString() : row.metric.toFixed(2)}</td>
                    <td style={{ width: 140 }}>
                      <div style={{ height: 8, borderRadius: 99, background: 'var(--surface-2)', overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, (Math.abs(row.metric) / maxMetric) * 100)}%`, height: '100%', background: 'var(--accent)', borderRadius: 99 }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 6. Excel (.XLSX) Viewer & Converter (Pure JSZip XML Parser) ──────────────
async function buildSampleXlsxFile() {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="Q4 Sales" sheetId="1" r:id="rId1"/><sheet name="Team Roster" sheetId="2" r:id="rId2"/></sheets></workbook>');
  zip.file('xl/sharedStrings.xml', '<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Product</t></si><si><t>Region</t></si><si><t>Revenue</t></si><si><t>CutOutAI Pro</t></si><si><t>North America</t></si><si><t>PDF Studio</t></si><si><t>Europe</t></si><si><t>Name</t></si><si><t>Role</t></si><si><t>Aarav</t></si><si><t>Engineer</t></si><si><t>Maya</t></si><si><t>Designer</t></si></sst>');
  zip.file('xl/worksheets/sheet1.xml', '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row><row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2" t="s"><v>4</v></c><c r="C2"><v>48200</v></c></row><row r="3"><c r="A3" t="s"><v>5</v></c><c r="B3" t="s"><v>6</v></c><c r="C3"><v>36900</v></c></row></sheetData></worksheet>');
  zip.file('xl/worksheets/sheet2.xml', '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="s"><v>7</v></c><c r="B1" t="s"><v>8</v></c></row><row r="2"><c r="A2" t="s"><v>9</v></c><c r="B2" t="s"><v>10</v></c></row><row r="3"><c r="A3" t="s"><v>11</v></c><c r="B3" t="s"><v>12</v></c></row></sheetData></worksheet>');
  const blob = await zip.generateAsync({ type: 'blob' });
  return new File([blob], 'sample-workbook.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function colRefToIndex(ref) {
  const letters = (ref || '').replace(/[0-9]/g, '');
  let idx = 0;
  for (let i = 0; i < letters.length; i++) idx = idx * 26 + (letters.charCodeAt(i) - 64);
  return Math.max(0, idx - 1);
}

async function parseXlsxWorkbook(file) {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  // Shared strings table
  const sharedStrings = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssDoc = parser.parseFromString(await ssFile.async('string'), 'application/xml');
    Array.from(ssDoc.getElementsByTagName('si')).forEach((si) => {
      const txt = Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join('');
      sharedStrings.push(txt);
    });
  }

  // Sheet names
  const sheetNames = [];
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbDoc = parser.parseFromString(await wbFile.async('string'), 'application/xml');
    Array.from(wbDoc.getElementsByTagName('sheet')).forEach((s, i) => {
      sheetNames.push(s.getAttribute('name') || `Sheet ${i + 1}`);
    });
  }

  // Parse each sheet XML
  const sheetPaths = Object.keys(zip.files)
    .filter((p) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(p))
    .sort((a, b) => Number(a.match(/\d+/)?.[0] || 0) - Number(b.match(/\d+/)?.[0] || 0));

  const sheets = [];
  for (let sIdx = 0; sIdx < sheetPaths.length; sIdx++) {
    const xmlStr = await zip.file(sheetPaths[sIdx]).async('string');
    const doc = parser.parseFromString(xmlStr, 'application/xml');
    const rows = [];
    Array.from(doc.getElementsByTagName('row')).forEach((rowEl) => {
      const cells = [];
      Array.from(rowEl.getElementsByTagName('c')).forEach((cEl) => {
        const colIdx = colRefToIndex(cEl.getAttribute('r'));
        const type = cEl.getAttribute('t');
        const vEl = cEl.getElementsByTagName('v')[0];
        const isEl = cEl.getElementsByTagName('is')[0];
        let val = '';
        if (type === 's' && vEl) val = sharedStrings[Number(vEl.textContent)] ?? '';
        else if (type === 'inlineStr' && isEl) val = isEl.textContent || '';
        else if (vEl) val = vEl.textContent || '';
        cells[colIdx] = val;
      });
      if (cells.length > 0) rows.push(cells.map((c) => c ?? ''));
    });
    sheets.push({ name: sheetNames[sIdx] || `Sheet ${sIdx + 1}`, rows });
  }
  return sheets;
}

export function XlsxViewerTool({ initialFile, onFileRecord, onStatus }) {
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState([]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadWorkbook = useCallback(async (file) => {
    if (!file) return;
    try {
      const parsed = await parseXlsxWorkbook(file);
      setFileName(file.name);
      setSheets(parsed);
      setActiveSheet(0);
      onFileRecord?.(file);
      onStatus?.(`Loaded ${file.name} (${parsed.length} sheet(s))`);
    } catch (e) {
      onStatus?.(`Could not read XLSX: ${e.message}`);
    }
  }, [onFileRecord, onStatus]);

  useEffect(() => {
    if (initialFile?.name?.toLowerCase().endsWith('.xlsx')) {
      let active = true;
      Promise.resolve().then(() => { if (active) loadWorkbook(initialFile); });
      return () => { active = false; };
    }
    return undefined;
  }, [initialFile, loadWorkbook]);

  const current = sheets[activeSheet];
  const headers = current?.rows?.[0] || [];
  const bodyRows = useMemo(() => {
    const rows = current?.rows?.slice(1) || [];
    if (!query.trim()) return rows;
    const q = query.toLowerCase();
    return rows.filter((r) => r.some((cell) => String(cell).toLowerCase().includes(q)));
  }, [current, query]);

  const exportCsv = () => {
    if (!current) return;
    const csv = current.rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadText(csv, `${current.name.toLowerCase().replace(/\s+/g, '-')}.csv`, 'text/csv');
  };

  const exportJson = () => {
    if (!current || headers.length === 0) return;
    const arr = current.rows.slice(1).map((r) => {
      const obj = {};
      headers.forEach((h, i) => { obj[h || `col_${i + 1}`] = r[i] ?? ''; });
      return obj;
    });
    downloadText(JSON.stringify(arr, null, 2), `${current.name.toLowerCase().replace(/\s+/g, '-')}.json`, 'application/json');
  };

  if (sheets.length === 0) {
    return (
      <div
        className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadWorkbook(e.dataTransfer.files?.[0]); }}
      >
        <input ref={inputRef} type="file" accept=".xlsx" hidden onChange={(e) => loadWorkbook(e.target.files?.[0])} />
        <FileSpreadsheet size={28} className="jk-drop-icon" />
        <h3>Drop an Excel (.XLSX) workbook to inspect &amp; convert</h3>
        <p>Reads multi-sheet Excel workbooks 100% locally in memory and exports any sheet to CSV or JSON</p>
        <div className="jk-row-actions">
          <button type="button" className="jk-btn-primary">Choose .XLSX File</button>
          <button
            type="button"
            className="jk-btn-secondary"
            onClick={async (e) => {
              e.stopPropagation();
              loadWorkbook(await buildSampleXlsxFile());
            }}
          >
            Load Sample Workbook
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions" style={{ justifyContent: 'space-between' }}>
        <div className="jk-row-actions">
          <strong>{fileName}</strong>
          {sheets.map((s, idx) => (
            <button key={s.name} className={`jk-chip-btn ${activeSheet === idx ? 'is-active' : ''}`} onClick={() => setActiveSheet(idx)}>
              {s.name} ({Math.max(0, s.rows.length - 1)})
            </button>
          ))}
        </div>
        <div className="jk-row-actions">
          <input className="jk-input" placeholder="Search rows..." value={query} onChange={(e) => setQuery(e.target.value)} style={{ width: 180 }} />
          <button className="jk-btn-primary" onClick={exportCsv}><Download size={14} /> CSV</button>
          <button className="jk-btn-secondary" onClick={exportJson}><Download size={14} /> JSON</button>
          <button className="jk-btn-secondary" onClick={() => setSheets([])}>Close</button>
        </div>
      </div>

      <div className="jk-table-wrap">
        <table className="jk-table">
          <thead>
            <tr>{headers.map((h, i) => <th key={i}>{h || `Col ${i + 1}`}</th>)}</tr>
          </thead>
          <tbody>
            {bodyRows.slice(0, 200).map((row, rIdx) => (
              <tr key={rIdx}>
                {headers.map((_, cIdx) => <td key={cIdx}>{row[cIdx] ?? ''}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── 7. JSONPath & Query Tester ───────────────────────────────────────────────
const SAMPLE_JSONPATH_DOC = JSON.stringify(
  {
    store: {
      name: 'CutOutAI Digital Store',
      items: [
        { id: 1, title: 'Photo Editor', category: 'images', price: 0, popular: true },
        { id: 2, title: 'PDF Editor', category: 'pdf', price: 0, popular: true },
        { id: 3, title: 'Pro Font Pack', category: 'design', price: 29, popular: false },
        { id: 4, title: 'Vector Icons', category: 'design', price: 19, popular: true },
      ],
    },
  },
  null,
  2
);

function evalJsonPath(root, pathExpr) {
  const expr = (pathExpr || '$').trim();
  if (expr === '$') return [root];
  const normalized = expr.replace(/^\$/, '');
  const tokens = [];
  const regex = /\.\.([a-zA-Z0-9_-]+)|\.([a-zA-Z0-9_*?-]+)|\[([^\]]+)\]/g;
  let match;
  while ((match = regex.exec(normalized))) {
    if (match[1]) tokens.push({ type: 'deep', key: match[1] });
    else if (match[2]) tokens.push({ type: 'prop', key: match[2] });
    else if (match[3]) tokens.push({ type: 'bracket', raw: match[3].trim() });
  }

  let current = [root];
  const collectDeep = (node, key, acc) => {
    if (node && typeof node === 'object') {
      if (Array.isArray(node)) {
        node.forEach((child) => collectDeep(child, key, acc));
      } else {
        if (Object.prototype.hasOwnProperty.call(node, key)) acc.push(node[key]);
        Object.values(node).forEach((child) => collectDeep(child, key, acc));
      }
    }
  };

  for (const tok of tokens) {
    const next = [];
    for (const val of current) {
      if (val == null || typeof val !== 'object') continue;
      if (tok.type === 'deep') {
        collectDeep(val, tok.key, next);
      } else if (tok.type === 'prop') {
        if (tok.key === '*') {
          next.push(...(Array.isArray(val) ? val : Object.values(val)));
        } else if (Object.prototype.hasOwnProperty.call(val, tok.key)) {
          next.push(val[tok.key]);
        }
      } else if (tok.type === 'bracket') {
        if (tok.raw === '*') {
          next.push(...(Array.isArray(val) ? val : Object.values(val)));
        } else if (/^\d+$/.test(tok.raw) && Array.isArray(val)) {
          const item = val[Number(tok.raw)];
          if (item !== undefined) next.push(item);
        } else if (tok.raw.startsWith('?(') && tok.raw.endsWith(')') && Array.isArray(val)) {
          const cond = tok.raw.slice(2, -1).trim();
          const m = cond.match(/^@\.([a-zA-Z0-9_-]+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
          if (m) {
            const [, field, op, rawRight] = m;
            const right = rawRight === 'true' ? true : rawRight === 'false' ? false : /^['"].*['"]$/.test(rawRight) ? rawRight.slice(1, -1) : Number(rawRight);
            val.forEach((el) => {
              if (!el || typeof el !== 'object') return;
              const left = el[field];
              const ok =
                op === '==' ? left == right
                : op === '!=' ? left != right
                : op === '>' ? left > right
                : op === '<' ? left < right
                : op === '>=' ? left >= right
                : left <= right;
              if (ok) next.push(el);
            });
          }
        } else {
          const cleanKey = tok.raw.replace(/^['"]|['"]$/g, '');
          if (Object.prototype.hasOwnProperty.call(val, cleanKey)) next.push(val[cleanKey]);
        }
      }
    }
    current = next;
  }
  return current;
}

export function JsonPathTool({ initialText, onStatus }) {
  const [jsonStr, setJsonStr] = useState(initialText || SAMPLE_JSONPATH_DOC);
  const [query, setQuery] = useState('$.store.items[?(@.popular == true)].title');

  const result = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonStr);
      const matches = evalJsonPath(parsed, query);
      return { ok: true, matches, text: JSON.stringify(matches, null, 2) };
    } catch (e) {
      return { ok: false, error: e.message, matches: [], text: '' };
    }
  }, [jsonStr, query]);

  const presets = [
    '$.store.items[*].title',
    '$.store.items[?(@.price > 0)]',
    '$.store.items[?(@.popular == true)].title',
    '$..category',
    '$.store.items[0]',
  ];

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input
          className="jk-input jk-mono"
          style={{ flex: 1 }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="$.store.items[*].title"
        />
        <button className="jk-btn-primary" disabled={!result.ok} onClick={() => { copyText(result.text); onStatus?.(`Copied ${result.matches.length} JSONPath match(es)`); }}>
          <Copy size={14} /> Copy Matches ({result.matches.length})
        </button>
      </div>

      <div className="jk-row-actions">
        {presets.map((p) => (
          <button key={p} className={`jk-chip-btn jk-mono ${query === p ? 'is-active' : ''}`} onClick={() => setQuery(p)}>
            {p}
          </button>
        ))}
      </div>

      <div className="jk-split-2">
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Input JSON</label>
          <textarea className="jk-textarea jk-mono" rows={13} value={jsonStr} onChange={(e) => setJsonStr(e.target.value)} />
        </div>
        <div className="jk-panel-stack">
          <label className="jk-mini-label">Query Result ({result.ok ? `${result.matches.length} matches` : 'JSON Error'})</label>
          {result.ok ? (
            <pre className="jk-code-out jk-mono" style={{ minHeight: 280 }}>{result.text}</pre>
          ) : (
            <div className="jk-alert-error">{result.error}</div>
          )}
        </div>
      </div>
    </div>
  );
}
