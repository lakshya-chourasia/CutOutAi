import React from 'react';
import CategoryIcon from './CategoryIcon';

// Studio-grade bespoke mini visual previews for Featured & Flagship cards
export default function ToolVisualPreview({ tool }) {
  const id = tool?.id || '';
  const engine = tool?.engine || '';
  const cat = tool?.category || 'design';

  // 1. Color Picker / Palette / Harmonies
  if (id === 'color-tools' || id === 'palette-generator' || engine === 'design-color') {
    return (
      <div className="jk-vis-color">
        <div className="jk-vis-swatch" style={{ background: 'var(--cat, #d8a3bb)' }} />
        <div className="jk-vis-code">
          <div>#FF8FC7</div>
          <div>rgb(255 143 199)</div>
          <div>oklch(79% .14 350)</div>
        </div>
      </div>
    );
  }

  // 2. Gradient Generator
  if (id === 'gradient-generator' || id === 'mesh-gradient-gen' || engine === 'design-gradient') {
    return (
      <div
        className="jk-vis-gradient"
        style={{ background: 'linear-gradient(125deg, #fadd7c 0%, #e7a5b7 52%, #8ea2ff 100%)' }}
      />
    );
  }

  // 3. SVG Viewer / Optimizer / Vector
  if (id.startsWith('svg-') || engine === 'design-svg') {
    return (
      <svg viewBox="0 0 180 96" className="jk-vis-svg" aria-hidden="true">
        <line x1="42" y1="72" x2="66" y2="24" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" />
        <line x1="138" y1="72" x2="114" y2="24" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.5" />
        <path d="M 42 72 C 66 20, 114 20, 138 72" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="66" cy="24" r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
        <circle cx="114" cy="24" r="5" fill="var(--surface)" stroke="currentColor" strokeWidth="2" />
        <rect x="37" y="67" width="10" height="10" rx="1.5" fill="var(--cat)" stroke="currentColor" strokeWidth="1.5" />
        <rect x="133" y="67" width="10" height="10" rx="1.5" fill="var(--cat)" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }

  // 4. Signature Pad / Sign PDF
  if (id === 'signature-maker' || id === 'sign-pdf' || engine === 'design-signature' || engine === 'pdf-sign') {
    return (
      <svg viewBox="0 0 190 92" className="jk-vis-svg" aria-hidden="true">
        <line x1="22" y1="70" x2="168" y2="70" stroke="currentColor" strokeOpacity="0.22" strokeDasharray="4 4" strokeWidth="1.5" />
        <path
          d="M 28 60 C 44 18, 62 20, 56 58 C 52 72, 74 34, 88 42 C 98 48, 92 62, 110 46 C 124 34, 136 58, 162 48"
          fill="none"
          stroke="var(--cat)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // 5. CSS Flexbox & Grid / CSS Studio
  if (id === 'css-flexbox-grid' || engine === 'design-css') {
    return (
      <div className="jk-vis-grid-demo">
        <span style={{ gridColumn: 'span 2', background: 'var(--cat)', opacity: 0.9 }} />
        <span />
        <span />
        <span style={{ gridColumn: 'span 2' }} />
      </div>
    );
  }

  // 6. Background Remover Studio
  if (id === 'ai-bg-remover' || engine === 'cutout-bg') {
    return (
      <div className="jk-vis-split-card">
        <div className="jk-vis-split-left" />
        <div className="jk-vis-split-right" />
        <div className="jk-vis-split-subject" />
        <div className="jk-vis-split-line" />
      </div>
    );
  }

  // 7. Screenshot Studio / Mockups
  if (id === 'screenshot-studio' || engine === 'image-mockup') {
    return (
      <div className="jk-vis-window">
        <div className="jk-vis-window-bar">
          <i style={{ background: '#ff5f56' }} />
          <i style={{ background: '#ffbd2e' }} />
          <i style={{ background: '#27c93f' }} />
        </div>
        <div className="jk-vis-window-body" />
      </div>
    );
  }

  // 8. Photo Editor / Image Tools
  if (id === 'photo-editor' || engine === 'image-editor' || engine === 'image-batch') {
    return (
      <div className="jk-vis-sliders">
        <div className="jk-vis-slider-row"><span>EXP</span><i><b style={{ width: '72%' }} /></i></div>
        <div className="jk-vis-slider-row"><span>CON</span><i><b style={{ width: '54%' }} /></i></div>
        <div className="jk-vis-slider-row"><span>SAT</span><i><b style={{ width: '84%' }} /></i></div>
      </div>
    );
  }

  // 9. PDF Crop / Redact / Bates / Grayscale / Editor / Merge
  if (cat === 'pdf' || engine.startsWith('pdf-') || engine === 'cutout-pdf') {
    const isRedact = engine === 'pdf-redact' || id.includes('redact');
    const isCrop = engine === 'pdf-crop' || id.includes('crop');
    const isBates = engine === 'pdf-bates' || id.includes('bates');
    return (
      <div className="jk-vis-doc">
        <div className="jk-vis-doc-sheet">
          <div className="jk-vis-doc-line w-60" />
          {isRedact ? <div className="jk-vis-doc-redact" /> : <div className="jk-vis-doc-line w-85" />}
          <div className="jk-vis-doc-line w-70" />
          {isBates && <span className="jk-vis-bates-tag">DOC-0001</span>}
          {isCrop && <div className="jk-vis-crop-box" />}
        </div>
      </div>
    );
  }

  // 10. CSV / JSON / Data Studio
  if (cat === 'data' || engine === 'csv-studio' || engine === 'json-studio') {
    return (
      <div className="jk-vis-table">
        <div className="jk-vis-tr head"><span /><span /><span /></div>
        <div className="jk-vis-tr"><span /><span /><span /></div>
        <div className="jk-vis-tr"><span /><span /><span /></div>
      </div>
    );
  }

  // 11. Developer / Code / Regex / JWT
  if (cat === 'developer' || engine.startsWith('dev-')) {
    return (
      <div className="jk-vis-code-box">
        <div><span style={{ color: 'var(--cat)' }}>const</span> ok = <span style={{ opacity: 0.7 }}>true</span>;</div>
        <div><span style={{ color: 'var(--cat)' }}>return</span> {'{ local: 1 }'};</div>
      </div>
    );
  }

  // 12. Media / Audio / Video
  if (cat === 'media' || engine.startsWith('media-')) {
    return (
      <div className="jk-vis-wave">
        {[26, 52, 74, 40, 86, 62, 34, 70, 48, 28].map((h, i) => (
          <span key={i} style={{ height: `${h}%` }} />
        ))}
      </div>
    );
  }

  // 13. Security / Encryption / Password
  if (cat === 'security' || engine.startsWith('sec-')) {
    return (
      <div className="jk-vis-cipher">
        <span>AES-256-GCM</span>
        <strong>•••• •••• ••••</strong>
      </div>
    );
  }

  // 14. Invoice / Business
  if (cat === 'business' || engine.startsWith('biz-')) {
    return (
      <div className="jk-vis-doc">
        <div className="jk-vis-doc-sheet">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="jk-vis-bates-tag" style={{ position: 'static' }}>INV #042</span>
            <span style={{ fontSize: 10, fontFamily: 'var(--font-mono)', opacity: 0.7 }}>$2,400</span>
          </div>
          <div className="jk-vis-doc-line w-85" />
          <div className="jk-vis-doc-line w-60" />
        </div>
      </div>
    );
  }

  // 15. QR Code Generator
  if (id === 'qr-generator' || engine === 'util-qr') {
    return (
      <svg viewBox="0 0 84 84" className="jk-vis-svg" style={{ width: 84, height: 84 }} aria-hidden="true">
        <rect x="6" y="6" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
        <rect x="13" y="13" width="10" height="10" rx="1.5" fill="var(--cat)" />
        <rect x="54" y="6" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
        <rect x="61" y="13" width="10" height="10" rx="1.5" fill="var(--cat)" />
        <rect x="6" y="54" width="24" height="24" rx="3" fill="none" stroke="currentColor" strokeWidth="4" />
        <rect x="13" y="61" width="10" height="10" rx="1.5" fill="var(--cat)" />
        <rect x="38" y="38" width="10" height="10" rx="2" fill="currentColor" />
        <rect x="54" y="38" width="10" height="10" rx="2" fill="var(--cat)" />
        <rect x="68" y="54" width="10" height="24" rx="2" fill="currentColor" />
        <rect x="38" y="68" width="24" height="10" rx="2" fill="currentColor" />
      </svg>
    );
  }

  // 16. DXF CAD Blueprint
  if (id === 'dxf-viewer' || engine === 'files-dxf') {
    return (
      <svg viewBox="0 0 180 96" className="jk-vis-svg" aria-hidden="true">
        <rect x="26" y="18" width="128" height="60" fill="none" stroke="var(--cat)" strokeWidth="2" />
        <line x1="26" y1="48" x2="154" y2="48" stroke="currentColor" strokeOpacity="0.45" strokeDasharray="4 4" strokeWidth="1.5" />
        <circle cx="90" cy="48" r="20" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <line x1="90" y1="12" x2="90" y2="84" stroke="currentColor" strokeOpacity="0.35" strokeDasharray="3 3" strokeWidth="1.2" />
      </svg>
    );
  }

  // 17. Text & Markdown
  if (cat === 'text' || engine.startsWith('text-')) {
    return (
      <div className="jk-vis-code-box">
        <div style={{ fontWeight: 700, color: 'var(--cat)' }}># Heading</div>
        <div>Clean, count &amp; format</div>
        <div style={{ opacity: 0.65 }}>142 words · 1 min read</div>
      </div>
    );
  }

  // 18. Social Graphics
  if (cat === 'social' || engine === 'social-maker') {
    return (
      <div className="jk-vis-window">
        <div className="jk-vis-window-bar">
          <i style={{ background: 'var(--cat)' }} />
          <span style={{ fontSize: 9.5, fontFamily: 'var(--font-mono)', marginLeft: 4, opacity: 0.7 }}>1200×630 OG</span>
        </div>
        <div className="jk-vis-window-body" />
      </div>
    );
  }

  // 19. Utilities / Unit Converter
  if (cat === 'utilities' || engine.startsWith('util-')) {
    return (
      <div className="jk-vis-cipher">
        <span>100 CM ⇄ 39.37 IN</span>
        <strong>1.00 M · 3.28 FT</strong>
      </div>
    );
  }

  // Default: Crisp Category Badge Studio Emblem
  return (
    <div className="jk-vis-emblem">
      <div className="jk-vis-emblem-tile">
        <CategoryIcon categoryId={cat} size={26} />
      </div>
    </div>
  );
}
