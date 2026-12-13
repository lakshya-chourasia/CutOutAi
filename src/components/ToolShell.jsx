import React, { useState } from 'react';
import { Star, Layers, ArrowRight, ShieldCheck, Cloud } from 'lucide-react';
import { CATEGORY_MAP, TOOLS, t } from '../data/toolsCatalog';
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
  const [relatedOpen, setRelatedOpen] = useState(false);
  const cat = CATEGORY_MAP[tool.category];
  const isCloudTool = tool.id === 'ai-bg-remover' || tool.id === 'cloud-pdf-converter';

  const related = TOOLS.filter(
    (item) => item.id !== tool.id && (item.category === tool.category || item.categories?.includes(tool.category))
  ).slice(0, 6);

  return (
    <div className="jk-tool-page">
      <div className="jk-tool-header">
        <div className="jk-tool-title-block">
          <div className="jk-tool-cat-row">
            <button
              className="jk-cat-chip"
              data-cat={tool.category}
              onClick={() => navigate({ page: 'category', categoryId: tool.category })}
            >
              <CategoryIcon categoryId={tool.category} size={13} />
              <span>{cat?.name}</span>
            </button>
            <button
              className={`jk-fav-btn ${isFavorite ? 'is-fav' : ''}`}
              onClick={() => onToggleFavorite(tool.id)}
              title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Star size={15} fill={isFavorite ? 'currentColor' : 'none'} />
              <span>{isFavorite ? 'Saved' : 'Favorite'}</span>
            </button>
          </div>
          <h1 className="jk-tool-h1">{tool.name}</h1>
          <p className="jk-tool-desc">{tool.desc}</p>
        </div>

        <div className="jk-tool-header-actions">
          <div className="jk-related-wrap">
            <button
              className="jk-btn-secondary"
              onClick={() => setRelatedOpen(!relatedOpen)}
            >
              <Layers size={14} />
              <span>Related tools</span>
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

          <span className={`jk-status-pill ${isCloudTool ? 'is-cloud' : 'is-local'}`}>
            {isCloudTool ? <Cloud size={13} /> : <ShieldCheck size={13} />}
            <span>{isCloudTool ? 'API Powered' : t(lang, 'localBadge')}</span>
          </span>
        </div>
      </div>

      <div className="jk-tool-workspace">{children}</div>

      <div className="jk-tool-statusbar">
        <span>{statusText || 'Ready'}</span>
        <span>
          {isCloudTool
            ? 'Processed via CutOutAI endpoint'
            : t(lang, 'runsLocally')}
        </span>
      </div>

      <div className="jk-card-box" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ maxWidth: 680 }}>
          <strong style={{ fontSize: 13 }}>About {tool.name}</strong>
          <p className="jk-muted" style={{ marginTop: 2 }}>
            {isCloudTool
              ? 'Uses the configured CutOutAI endpoint only when you submit a file. Everything else stays in browser memory.'
              : 'Runs locally inside your browser tab using JavaScript, Canvas, Web Crypto, Web Audio, or WebAssembly. No account, no daily cap, and zero watermarks.'}
          </p>
        </div>
        <div className="jk-chip-grid">
          {tool.accepts?.map((acc) => (
            <span key={acc} className="jk-pill-outline">{acc.toUpperCase()}</span>
          ))}
        </div>
      </div>

      <section className="jk-related-section">
        <div className="jk-section-head">
          <h2>Related Tools in {cat?.name}</h2>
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
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
