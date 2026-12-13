import React, { useState, useRef, useEffect } from 'react';
import { Upload, Wand2, Download, RotateCcw, Sparkles, FileText } from 'lucide-react';
import { downloadBlob } from '../utils/storage';
import { generateSamplePhotoFile } from '../utils/sampleGenerators';

const PDF_CONVERSION_OPTIONS = [
  { id: 'jpg-to-pdf', name: 'JPG to PDF', accept: 'image/jpeg,image/png', outputExt: '.pdf' },
  { id: 'word-to-pdf', name: 'Word to PDF', accept: '.docx,.doc', outputExt: '.pdf' },
  { id: 'ppt-to-pdf', name: 'PowerPoint to PDF', accept: '.pptx,.ppt', outputExt: '.pdf' },
  { id: 'excel-to-pdf', name: 'Excel to PDF', accept: '.xlsx,.xls', outputExt: '.pdf' },
  { id: 'html-to-pdf', name: 'HTML to PDF', accept: '.html,.htm', outputExt: '.pdf' },
  { id: 'pdf-to-jpg', name: 'PDF to JPG', accept: '.pdf', outputExt: '.zip' },
  { id: 'pdf-to-word', name: 'PDF to Word', accept: '.pdf', outputExt: '.docx' },
  { id: 'pdf-to-ppt', name: 'PDF to PowerPoint', accept: '.pdf', outputExt: '.pptx' },
  { id: 'pdf-to-excel', name: 'PDF to Excel', accept: '.pdf', outputExt: '.xlsx' },
  { id: 'pdf-to-pdfa', name: 'PDF to PDF/A', accept: '.pdf', outputExt: '.pdf' },
];

export function CutOutBgRemover({ initialFile, onFileRecord, onStatus }) {
  const hasInitImg = Boolean(initialFile && initialFile.type?.startsWith('image/'));
  const [imageFile, setImageFile] = useState(() => (hasInitImg ? initialFile : null));
  const [imagePreview, setImagePreview] = useState(() => (hasInitImg ? URL.createObjectURL(initialFile) : null));
  const [resultImage, setResultImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState(null);
  const [mode, setMode] = useState('transparent');
  const [blurAmount, setBlurAmount] = useState(8);
  const [progress, setProgress] = useState(0);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const loadFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setResultImage(null);
    setError(null);
    onFileRecord?.(file);
    onStatus?.(`Loaded ${file.name} (${(file.size / 1024).toFixed(1)} KB)`);
  };

  useEffect(() => {
    if (hasInitImg) {
      onFileRecord?.(initialFile);
      onStatus?.(`Loaded ${initialFile.name} (${(initialFile.size / 1024).toFixed(1)} KB)`);
    }
  }, [hasInitImg, initialFile, onFileRecord, onStatus]);

  const removeBackground = async () => {
    if (!imageFile) return;
    setIsProcessing(true);
    setError(null);
    setProgress(0);
    onStatus?.('Sending image to CutOutAI background removal endpoint...');

    const iv = setInterval(() => {
      setProgress((p) => (p < 85 ? p + Math.random() * 8 : p));
    }, 400);

    try {
      const apiUrl = import.meta.env.VITE_API_URL;
      if (!apiUrl) {
        throw new Error('VITE_API_URL is not configured in .env. Use "Remove Solid / White Background" for 100% local chroma/white keying.');
      }
      const formData = new FormData();
      formData.append('file', imageFile);
      const response = await fetch(apiUrl, { method: 'POST', body: formData });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API Error (${response.status}): ${errText}`);
      }
      const contentType = response.headers.get('content-type');
      if (contentType?.includes('application/json')) {
        const data = await response.json();
        const url = data.url || data.image || data.result;
        if (!url) throw new Error('Invalid response from API');
        setResultImage(url);
      } else {
        const blob = await response.blob();
        setResultImage(URL.createObjectURL(blob));
      }
      setProgress(100);
      onStatus?.('Background removed successfully');
    } catch (err) {
      setError(err.message || 'Failed to remove background.');
      onStatus?.('Background removal failed');
    } finally {
      clearInterval(iv);
      setIsProcessing(false);
    }
  };

  const handleDownload = async () => {
    if (!resultImage) return;
    try {
      if (mode === 'transparent') {
        let downloadUrl = resultImage;
        if (resultImage.startsWith('http')) {
          const resp = await fetch(resultImage);
          const blob = await resp.blob();
          downloadUrl = URL.createObjectURL(blob);
        }
        const a = document.createElement('a');
        a.href = downloadUrl;
        a.download = `cutout_${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return;
      }

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const loadImg = (src) =>
        new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = reject;
          img.src = src;
        });

      const [origImg, resImg] = await Promise.all([loadImg(imagePreview), loadImg(resultImage)]);
      canvas.width = origImg.width;
      canvas.height = origImg.height;
      ctx.filter = `blur(${blurAmount * 2}px) saturate(1.1)`;
      ctx.drawImage(origImg, 0, 0, canvas.width, canvas.height);
      ctx.filter = 'none';
      ctx.fillStyle = 'rgba(0,0,0,0.1)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(resImg, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => blob && downloadBlob(blob, `cutout_portrait_${Date.now()}.png`), 'image/png', 1.0);
    } catch {
      setError('Failed to render download.');
    }
  };

  const reset = () => {
    setImageFile(null);
    setImagePreview(null);
    setResultImage(null);
    setError(null);
    setProgress(0);
    onStatus?.('Ready');
  };

  return (
    <div className="jk-panel-stack">
      {!imagePreview ? (
        <div
          className={`jk-dropzone ${dragging ? 'is-dragging' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); loadFile(e.dataTransfer.files[0]); }}
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => loadFile(e.target.files[0])}
          />
          <Upload size={32} className="jk-drop-icon" />
          <h3>Drop an image to remove its background</h3>
          <p>Supports PNG, JPG, WebP — transparent PNG or portrait bokeh blur</p>
          <div className="jk-row-actions">
            <button type="button" className="jk-btn-primary">Choose Image</button>
            <button type="button" className="jk-btn-secondary" onClick={async (e) => {
              e.stopPropagation();
              loadFile(await generateSamplePhotoFile('portrait-sample.png'));
            }}>Try Sample Image</button>
          </div>
        </div>
      ) : (
        <div className="jk-split-workspace">
          <div className="jk-preview-box">
            <div className="jk-preview-grid">
              <div className="jk-preview-card">
                <span className="jk-mini-label">Original</span>
                <img src={imagePreview} alt="Original" />
              </div>
              <div className="jk-preview-card jk-checkerboard">
                <span className="jk-mini-label">Result</span>
                {resultImage ? (
                  <div className="jk-result-composite">
                    {mode === 'blur' && (
                      <img
                        src={imagePreview}
                        alt="Blurred BG"
                        className="jk-blur-bg"
                        style={{ filter: `blur(${blurAmount}px) saturate(1.1)` }}
                      />
                    )}
                    <img src={resultImage} alt="Cutout" className="jk-cutout-fg" />
                  </div>
                ) : (
                  <div className="jk-empty-result">
                    {isProcessing ? `Processing... ${Math.round(progress)}%` : 'Click "Remove Background"'}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="jk-controls-col">
            <div className="jk-control-group">
              <label>Output Mode</label>
              <div className="jk-seg-row">
                <button
                  className={mode === 'transparent' ? 'is-active' : ''}
                  onClick={() => setMode('transparent')}
                >
                  Transparent
                </button>
                <button
                  className={mode === 'blur' ? 'is-active' : ''}
                  onClick={() => setMode('blur')}
                >
                  Portrait Blur
                </button>
              </div>
            </div>

            {mode === 'blur' && (
              <div className="jk-control-group">
                <label>Blur Intensity: {blurAmount}px</label>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={blurAmount}
                  onChange={(e) => setBlurAmount(Number(e.target.value))}
                />
              </div>
            )}

            {error && <div className="jk-alert-error">{error}</div>}

            <div className="jk-btn-stack">
              <button
                className="jk-btn-primary"
                onClick={removeBackground}
                disabled={isProcessing}
              >
                <Wand2 size={16} />
                <span>{isProcessing ? `Processing ${Math.round(progress)}%` : 'Remove Background'}</span>
              </button>
              {resultImage && (
                <button className="jk-btn-success" onClick={handleDownload}>
                  <Download size={16} />
                  <span>Download HD PNG</span>
                </button>
              )}
              <button className="jk-btn-secondary" onClick={reset}>
                <RotateCcw size={15} />
                <span>New Image</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CutOutPdfConverter({ initialFile, preset, onFileRecord, onStatus }) {
  const [pdfFile, setPdfFile] = useState(() => initialFile || null);
  const [conversionType, setConversionType] = useState(
    PDF_CONVERSION_OPTIONS.some((o) => o.id === preset) ? preset : 'jpg-to-pdf'
  );
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [resultBlob, setResultBlob] = useState(null);
  const [resultName, setResultName] = useState('');
  const [error, setError] = useState(null);
  const inputRef = useRef(null);

  const currentOpt = PDF_CONVERSION_OPTIONS.find((o) => o.id === conversionType) || PDF_CONVERSION_OPTIONS[0];

  useEffect(() => {
    if (initialFile) {
      onFileRecord?.(initialFile);
    }
  }, [initialFile, onFileRecord]);

  const convert = async () => {
    if (!pdfFile) return;
    setIsProcessing(true);
    setError(null);
    setProgress(10);
    onStatus?.(`Converting ${pdfFile.name} (${currentOpt.name})...`);
    const iv = setInterval(() => setProgress((p) => (p < 90 ? p + 8 : p)), 450);
    try {
      const baseUrl = import.meta.env.VITE_PDF_API_URL || 'https://laakshaa-pdftools.hf.space';
      const formData = new FormData();
      formData.append('file', pdfFile);
      const res = await fetch(`${baseUrl}/${conversionType}`, { method: 'POST', body: formData });
      if (!res.ok) throw new Error(`API Error (${res.status}): ${await res.text()}`);
      const blob = await res.blob();
      const base = pdfFile.name.includes('.') ? pdfFile.name.slice(0, pdfFile.name.lastIndexOf('.')) : pdfFile.name;
      setResultBlob(blob);
      setResultName(`${base}${currentOpt.outputExt}`);
      setProgress(100);
      onStatus?.(`Converted to ${base}${currentOpt.outputExt}`);
    } catch (err) {
      setError(err.message || 'Conversion failed.');
      onStatus?.('Conversion failed');
    } finally {
      clearInterval(iv);
      setIsProcessing(false);
    }
  };

  return (
    <div className="jk-panel-stack">
      <div className="jk-chip-grid">
        {PDF_CONVERSION_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            className={`jk-chip-btn ${conversionType === opt.id ? 'is-active' : ''}`}
            onClick={() => {
              setConversionType(opt.id);
              setResultBlob(null);
              setError(null);
            }}
          >
            {opt.name}
          </button>
        ))}
      </div>

      <div className="jk-dropzone" onClick={() => inputRef.current?.click()}>
        <input
          ref={inputRef}
          type="file"
          accept={currentOpt.accept}
          hidden
          onChange={(e) => {
            const f = e.target.files[0];
            if (f) {
              setPdfFile(f);
              setResultBlob(null);
              setError(null);
              onFileRecord?.(f);
            }
          }}
        />
        <FileText size={28} className="jk-drop-icon" />
        <h3>{pdfFile ? pdfFile.name : `Select file for ${currentOpt.name}`}</h3>
        <p>{pdfFile ? `${(pdfFile.size / 1024).toFixed(1)} KB` : `Accepted: ${currentOpt.accept}`}</p>
        <button type="button" className="jk-btn-secondary">
          {pdfFile ? 'Change File' : 'Choose File'}
        </button>
      </div>

      {error && <div className="jk-alert-error">{error}</div>}

      <div className="jk-row-actions">
        <button
          className="jk-btn-primary"
          onClick={convert}
          disabled={!pdfFile || isProcessing}
        >
          <Sparkles size={15} />
          <span>{isProcessing ? `Converting... ${Math.round(progress)}%` : `Convert (${currentOpt.name})`}</span>
        </button>
        {resultBlob && (
          <button
            className="jk-btn-success"
            onClick={() => downloadBlob(resultBlob, resultName)}
          >
            <Download size={15} />
            <span>Download {resultName}</span>
          </button>
        )}
      </div>
    </div>
  );
}
