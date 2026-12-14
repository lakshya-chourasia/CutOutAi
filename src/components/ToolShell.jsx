import ToolRenderer from '../tools/ToolRenderer';
import { companions } from '../data/companions';
import { TOOL_MAP } from '../data/toolsCatalog';
import React, { useState, useRef, useEffect } from 'react';
import { Star, Layers, ArrowRight, Link2 } from 'lucide-react';
import { CATEGORIES, CATEGORY_MAP, TOOLS, t } from '../data/toolsCatalog';
import { copyText } from '../utils/storage';
import CategoryIcon from './CategoryIcon';

export default function ToolShell({
  tool,
  isFavorite,
  onToggleFavorite,
  navigate,
  lang,
  statusText,
  children,
}) {
  const [paired, setPaired] = useState(false);
  const [secondaryStatus, setSecondaryStatus] = useState('');
  const [relatedOpen, setRelatedOpen] = useState(false);
  const relRef = useRef(null);
  const cat = CATEGORY_MAP[tool.category];
  const catIdx = CATEGORIES.findIndex((c) => c.id === tool.category);
  const catNum = catIdx >= 0 ? String(catIdx + 1).padStart(2, '0') : '00';

  useEffect(() => {
    const onDown = (e) => {
      if (relRef.current && !relRef.current.contains(e.target)) setRelatedOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const companion = TOOL_MAP[companions[tool.id]];
  const related = TOOLS.filter(
    (item) => item.id !== tool.id && item.category === tool.category
  ).slice(0, 6);

  const copyShareUrl = () => {
    const url = `${window.location.origin}${window.location.pathname}#tool/${tool.id}`;
    copyText(url);
  };

  return (
    <div className="jk-tool-page">
      <div className="jk-tool-hero" data-cat={tool.category}>
        <div className="jk-hero-watermark" aria-hidden="true">
          <CategoryIcon categoryId={tool.category} size={190} />
        </div>

        <div className="jk-tool-hero-top">
          <div className="jk-hero-eyebrow">
            <span className="jk-eyebrow-num">{catNum}</span>
            <button
              className="jk-hero-cat-link"
              onClick={() => navigate({ page: 'category', categoryId: tool.category })}
            >
              {cat?.name}
            </button>
          </div>

          <div className="jk-tool-header-actions">
            <button
              className={`jk-fav-btn ${isFavorite ? 'is-fav' : ''}`}
              onClick={() => onToggleFavorite(tool.id)}
              title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Star size={14} fill={isFavorite ? 'currentColor' : 'none'} />
              <span>{isFavorite ? 'Saved' : 'Favorite'}</span>
            </button>
            <button className="jk-fav-btn" onClick={copyShareUrl} title="Copy direct link to this tool">
              <Link2 size={14} />
              <span>Link</span>
            </button>
            <div className="jk-related-wrap" ref={relRef}>
              <button
                className="jk-fav-btn"
                onClick={() => setRelatedOpen(!relatedOpen)}
              >
                <Layers size={14} />
                <span>Related</span>
              </button>
              {relatedOpen && (
                <div className="jk-dropdown jk-related-menu">
                  <div className="jk-dropdown-head">More in {cat?.name}</div>
                  {related.map((r) => (
                    <button
                      key={r.id}
                      className="jk-dropdown-item"
                      onClick={() => {
                        setRelatedOpen(false);
                        navigate({ page: 'tool', toolId: r.id, categoryId: r.category });
                      }}
                    >
                      <span>{r.name}</span>
                      <ArrowRight size={13} />
                    </button>
                  ))}
                  <button
                    className="jk-dropdown-item jk-dropdown-all"
                    onClick={() => {
                      setRelatedOpen(false);
                      navigate({ page: 'category', categoryId: tool.category });
                    }}
                  >
                    <span>Browse all {cat?.name} →</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <h1 className="jk-tool-h1">{tool.name}</h1>
        <p className="jk-tool-desc">{tool.desc}</p>

        <div className="jk-hero-meta-row">
          <span className="jk-hero-stat-pill">
            <CategoryIcon categoryId={tool.category} size={13} />
            <span>{cat?.name}</span>
          </span>
          <span className="jk-meta-sep" aria-hidden="true">·</span>
          {companion && (
            <button type="button" className="jk-chip-btn" aria-expanded={paired}
              title={companion.desc} onClick={() => {
                setPaired(!paired);
                setSecondaryStatus('');
              }}>
              {paired ? 'Close' : 'Work alongside'} {companion.name}
            </button>
          )}
        </div>
      </div>

      <div className={paired ? 'paired-workspace' : undefined}>
        <div className="jk-tool-workspace">{children}</div>
        {paired && companion && (
          <section className="jk-tool-workspace" aria-label={companion.name} data-cat={companion.category}>
            <header className="jk-row-actions">
              <h2>{companion.name}</h2>
              <a className="jk-chip-btn" href={`#tool/${companion.id}`} target="_blank" rel="noopener noreferrer">
                Open separately
              </a>
            </header>
            <p className="jk-muted" style={{ marginBlock: 12 }}>{companion.desc}</p>
            <ToolRenderer tool={companion} onStatus={setSecondaryStatus} />
            <small role="status">{secondaryStatus}</small>
          </section>
        )}
      </div>

      <div className="jk-tool-statusbar">
        <span>{statusText || 'Ready'}</span>
        <span>{t(lang, 'runsLocally')}</span>
      </div>

      <div className="jk-card-box" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ maxWidth: 680 }}>
          <strong style={{ fontSize: 13 }}>About {tool.name}</strong>
          <p className="jk-muted" style={{ marginTop: 2 }}>
            Runs 100% in your browser memory using JavaScript, HTML5 Canvas, Web Crypto, Web Audio, pdf-lib, pdf.js, and JSZip. Zero external APIs, zero uploads, no account, and zero watermarks.
          </p>
        </div>
        <div className="jk-chip-grid">
          {tool.accepts?.map((acc) => (
            <span key={acc} className="jk-meta-tag">{acc.toUpperCase()}</span>
          ))}
        </div>
      </div>

      <section className="jk-related-section">
        <div className="jk-section-rule">
          <h2>Related in {cat?.name}</h2>
          <span className="jk-rule-line" />
          <button
            className="jk-link-btn"
            onClick={() => navigate({ page: 'category', categoryId: tool.category })}
          >
            View all →
          </button>
        </div>
        <div className="jk-tools-grid">
          {related.map((r) => (
            <button
              key={r.id}
              className="jk-tool-card"
              data-cat={r.category}
              onClick={() => navigate({ page: 'tool', toolId: r.id, categoryId: r.category })}
            >
              <div className="jk-tool-card-top">
                <span className="jk-cat-tile">
                  <CategoryIcon categoryId={r.category} size={14} />
                </span>
                <span className="jk-tool-card-cat">{cat?.name}</span>
              </div>
              <h3>{r.name}</h3>
              <p>{r.desc}</p>
              <span className="jk-card-open">Open <ArrowRight size={13} /></span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
