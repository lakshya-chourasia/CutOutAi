import React, { useState, useRef, useEffect } from 'react';
import { Download, Copy } from 'lucide-react';
import { downloadBlob, copyText } from '../utils/storage';

const SOCIAL_PRESETS = [
  { id: 'ig-post', name: 'Instagram Post (1080×1080)', w: 1080, h: 1080 },
  { id: 'ig-story', name: 'Instagram Story (1080×1920)', w: 1080, h: 1920 },
  { id: 'x-post', name: 'X / Twitter Post (1600×900)', w: 1600, h: 900 },
  { id: 'x-header', name: 'X / Twitter Header (1500×500)', w: 1500, h: 500 },
  { id: 'li-post', name: 'LinkedIn Post (1200×627)', w: 1200, h: 627 },
  { id: 'li-banner', name: 'LinkedIn Banner (1584×396)', w: 1584, h: 396 },
  { id: 'yt-thumb', name: 'YouTube Thumbnail (1280×720)', w: 1280, h: 720 },
  { id: 'og', name: 'Open Graph Image (1200×630)', w: 1200, h: 630 },
  { id: 'avatar', name: 'Profile Picture (800×800)', w: 800, h: 800, round: true },
];

export function SocialMakerTool({ preset: initialPreset }) {
  const [presetId, setPresetId] = useState(
    SOCIAL_PRESETS.some((p) => p.id === initialPreset) ? initialPreset : 'og'
  );
  const [headline, setHeadline] = useState('CutOutAI Studio');
  const [subtitle, setSubtitle] = useState('500+ tools running privately in your browser.');
  const [c1, setC1] = useState('#4c1d95');
  const [c2, setC2] = useState('#059669');
  const [textSize, setTextSize] = useState(64);
  const canvasRef = useRef(null);

  const preset = SOCIAL_PRESETS.find((p) => p.id === presetId) || SOCIAL_PRESETS[0];

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    c.width = preset.w;
    c.height = preset.h;
    ctx.clearRect(0, 0, c.width, c.height);

    ctx.save();
    if (preset.round) {
      ctx.beginPath();
      ctx.arc(c.width / 2, c.height / 2, c.width / 2, 0, Math.PI * 2);
      ctx.clip();
    }
    const grad = ctx.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `700 ${textSize}px Space Grotesk, sans-serif`;
    ctx.fillText(headline, c.width / 2, c.height / 2 - 12);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = `400 ${Math.round(textSize * 0.45)}px Plus Jakarta Sans, sans-serif`;
    ctx.fillText(subtitle, c.width / 2, c.height / 2 + textSize * 0.65);
    ctx.restore();
  }, [preset, headline, subtitle, c1, c2, textSize]);

  return (
    <div className="jk-split-workspace">
      <div className="jk-preview-box jk-checkerboard">
        <canvas ref={canvasRef} className="jk-canvas-preview" />
      </div>
      <div className="jk-controls-col">
        <div className="jk-control-group">
          <label>Format Preset</label>
          <select className="jk-select" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
            {SOCIAL_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="jk-control-group"><label>Headline</label><input className="jk-input" value={headline} onChange={(e) => setHeadline(e.target.value)} /></div>
        <div className="jk-control-group"><label>Subtitle</label><input className="jk-input" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} /></div>
        <div className="jk-control-group"><label>Text Size: {textSize}px</label><input type="range" min={24} max={140} value={textSize} onChange={(e) => setTextSize(Number(e.target.value))} /></div>
        <div className="jk-row-actions">
          <input type="color" value={c1} onChange={(e) => setC1(e.target.value)} />
          <input type="color" value={c2} onChange={(e) => setC2(e.target.value)} />
        </div>
        <button className="jk-btn-primary" onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, `${preset.id}.png`), 'image/png')}>
          <Download size={15} /> Export PNG ({preset.w}×{preset.h})
        </button>
      </div>
    </div>
  );
}

export function SocialTextTool({ initialText }) {
  const [text, setText] = useState(initialText || 'Launching CutOutAI v2! Everything runs locally in your browser with zero uploads. #ai #privacy #webdev');

  const limits = [
    ['X / Twitter', 280],
    ['YouTube Title', 100],
    ['Instagram Caption', 2200],
    ['LinkedIn Post', 3000],
  ];

  const thread = [];
  const words = text.split(' ');
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 265) {
      thread.push(cur.trim());
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) thread.push(cur);

  return (
    <div className="jk-panel-stack">
      <textarea className="jk-textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="jk-kv-grid">
        {limits.map(([name, max]) => (
          <div key={name} className="jk-kv-card">
            <span>{name}</span>
            <strong style={{ color: text.length > max ? 'var(--red)' : 'inherit' }}>{text.length} / {max}</strong>
          </div>
        ))}
      </div>
      <div className="jk-row-actions">
        <strong>Thread Splitter ({thread.length} post{thread.length === 1 ? '' : 's'})</strong>
        <button className="jk-btn-secondary" onClick={() => copyText(thread.map((t, i) => `${i + 1}/${thread.length} ${t}`).join('\n\n'))}><Copy size={14} /> Copy Thread</button>
      </div>
    </div>
  );
}
