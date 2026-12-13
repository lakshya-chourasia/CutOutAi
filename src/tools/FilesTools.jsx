import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import { Upload, Download, Copy } from 'lucide-react';
import { downloadBlob, copyText, formatBytes } from '../utils/storage';

const MAGIC_SIGS = [
  ['89504E47', 'PNG Image (image/png)'],
  ['FFD8FFE0', 'JPEG Image (image/jpeg)'],
  ['FFD8FFE1', 'JPEG EXIF Image (image/jpeg)'],
  ['47494638', 'GIF Image (image/gif)'],
  ['25504446', 'PDF Document (application/pdf)'],
  ['504B0304', 'ZIP / DOCX / XLSX / PPTX Archive'],
  ['52494646', 'RIFF (WebP / WAV / AVI)'],
  ['494433', 'MP3 Audio (ID3)'],
];

async function inspectFileData(file) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  const head = [...bytes.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
  const sigMatch = MAGIC_SIGS.find(([sig]) => head.startsWith(sig));
  const hashBuf = await crypto.subtle.digest('SHA-256', buf);
  const sha256 = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');

  const slice = bytes.slice(0, 256);
  const hexLines = [];
  for (let i = 0; i < slice.length; i += 16) {
    const chunk = slice.slice(i, i + 16);
    const hex = [...chunk].map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(48, ' ');
    const ascii = [...chunk].map((b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.')).join('');
    hexLines.push(`${i.toString(16).padStart(4, '0')}  ${hex}  ${ascii}`);
  }

  return {
    name: file.name,
    size: formatBytes(file.size),
    mime: file.type || 'unknown',
    detected: sigMatch ? sigMatch[1] : 'Plain text / Unknown binary',
    sha256,
    hexDump: hexLines.join('\n'),
  };
}

async function readZipEntries(f) {
  const zip = await JSZip.loadAsync(await f.arrayBuffer());
  const list = [];
  zip.forEach((relPath, entry) => {
    if (!entry.dir) list.push({ name: relPath, entry });
  });
  return list;
}

export function FilesInspectorTool({ initialFile, onFileRecord }) {
  const [info, setInfo] = useState(null);
  const inputRef = useRef(null);

  const inspect = async (file) => {
    if (!file) return;
    onFileRecord?.(file);
    setInfo(await inspectFileData(file));
  };

  useEffect(() => {
    if (!initialFile) return;
    let cancelled = false;
    onFileRecord?.(initialFile);
    inspectFileData(initialFile).then((data) => {
      if (!cancelled) setInfo(data);
    });
    return () => { cancelled = true; };
  }, [initialFile, onFileRecord]);

  return (
    <div className="jk-panel-stack">
      <input ref={inputRef} type="file" hidden onChange={(e) => inspect(e.target.files[0])} />
      <button className="jk-btn-primary" style={{ width: 'fit-content' }} onClick={() => inputRef.current?.click()}><Upload size={14} /> Inspect Any File</button>
      {info && (
        <>
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>File</span><strong>{info.name}</strong></div>
            <div className="jk-kv-card"><span>Size</span><strong>{info.size}</strong></div>
            <div className="jk-kv-card"><span>Browser MIME</span><strong>{info.mime}</strong></div>
            <div className="jk-kv-card"><span>Magic Bytes</span><strong>{info.detected}</strong></div>
          </div>
          <div className="jk-result-row">
            <div><strong>SHA-256:</strong> <code className="jk-wrap-code">{info.sha256}</code></div>
            <button className="jk-icon-btn" onClick={() => copyText(info.sha256)}><Copy size={14} /></button>
          </div>
          <pre className="jk-ascii-box">{info.hexDump}</pre>
        </>
      )}
    </div>
  );
}

export function FilesZipTool({ initialFile }) {
  const [filesToZip, setFilesToZip] = useState([]);
  const [zipEntries, setZipEntries] = useState([]);
  const createRef = useRef(null);
  const extractRef = useRef(null);

  const openZip = async (f) => {
    if (!f) return;
    setZipEntries(await readZipEntries(f));
  };

  useEffect(() => {
    if (!initialFile?.name?.toLowerCase().endsWith('.zip')) return;
    let cancelled = false;
    readZipEntries(initialFile).then((list) => {
      if (!cancelled) setZipEntries(list);
    });
    return () => { cancelled = true; };
  }, [initialFile]);

  const buildZip = async () => {
    const zip = new JSZip();
    for (const f of filesToZip) zip.file(f.name, await f.arrayBuffer());
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'archive.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-split-2">
        <div className="jk-card-box">
          <h3>Create ZIP Archive</h3>
          <input ref={createRef} type="file" multiple hidden onChange={(e) => setFilesToZip(Array.from(e.target.files || []))} />
          <div className="jk-row-actions" style={{ marginTop: 10 }}>
            <button className="jk-btn-secondary" onClick={() => createRef.current?.click()}><Upload size={14} /> Add Files ({filesToZip.length})</button>
            <button className="jk-btn-primary" disabled={!filesToZip.length} onClick={buildZip}><Download size={14} /> Download ZIP</button>
          </div>
        </div>
        <div className="jk-card-box">
          <h3>Extract ZIP Archive</h3>
          <input ref={extractRef} type="file" accept=".zip" hidden onChange={(e) => openZip(e.target.files[0])} />
          <button className="jk-btn-secondary" style={{ marginTop: 10 }} onClick={() => extractRef.current?.click()}><Upload size={14} /> Open .zip File</button>
        </div>
      </div>

      {zipEntries.length > 0 && (
        <div className="jk-result-list">
          {zipEntries.map((item) => (
            <div key={item.name} className="jk-result-row">
              <span>{item.name}</span>
              <button className="jk-btn-secondary" onClick={async () => downloadBlob(await item.entry.async('blob'), item.name.split('/').pop())}>
                <Download size={13} /> Extract
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FilesBatchTool() {
  const [items, setItems] = useState([]);
  const [prefix, setPrefix] = useState('renamed_');
  const inputRef = useRef(null);

  const scan = async (fileList) => {
    const out = [];
    const seen = {};
    for (const f of fileList) {
      const hashBuf = await crypto.subtle.digest('SHA-256', await f.arrayBuffer());
      const hash = [...new Uint8Array(hashBuf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
      seen[hash] = (seen[hash] || 0) + 1;
      out.push({ file: f, name: f.name, size: f.size, hash, dup: seen[hash] > 1 });
    }
    setItems(out);
  };

  const downloadRenamedZip = async () => {
    const zip = new JSZip();
    for (const it of items) zip.file(`${prefix}${it.name}`, await it.file.arrayBuffer());
    downloadBlob(await zip.generateAsync({ type: 'blob' }), 'batch-renamed.zip');
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-row-actions">
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => scan(Array.from(e.target.files || []))} />
        <button className="jk-btn-primary" onClick={() => inputRef.current?.click()}><Upload size={14} /> Select Multiple Files</button>
        <input className="jk-input" style={{ width: 180 }} value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Rename prefix..." />
        <button className="jk-btn-secondary" disabled={!items.length} onClick={downloadRenamedZip}><Download size={14} /> Export Renamed ZIP</button>
      </div>
      <div className="jk-result-list">
        {items.map((it, i) => (
          <div key={i} className="jk-result-row">
            <span><strong>{it.name}</strong> · {formatBytes(it.size)} · <code>{it.hash}</code></span>
            {it.dup && <span className="jk-badge-warn">Duplicate</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
