import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Upload,
  Clipboard,
  Star,
  ArrowRight,
  Trash2,
  ShieldCheck,
  Wand2,
  Search,
  LayoutGrid,
  Plus,
  Bug,
  Lightbulb,
  MessageSquare,
  RotateCcw,
  Clock,
  Settings,
  BookOpen,
  Mail,
  Info,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  TOOLS,
  TOOL_MAP,
  CATEGORY_MAP,
  FLAGSHIP_SHOWCASE,
  QUICK_ACTIONS,
  COMMON_TASKS,
  TOP_20_TOOLS,
  COMPARISON_ROWS,
  FAQ_ITEMS,
  BLOG_ARTICLES,
  t,
  getToolsForKind,
} from '../data/toolsCatalog';
import {
  detectFileKind,
  detectTextKind,
  formatBytes,
  formatRelativeTime,
  getBrowserCapabilities,
  storage,
} from '../utils/storage';
import { getVaultUsageBytes } from '../utils/fileVault';
import CategoryIcon from './CategoryIcon';
import ToolVisualPreview from './ToolVisualPreview';

// ─── Reusable Studio Page Hero Banner (exact jellykit.site header system) ─────
function PageHeroBanner({
  cat = 'design',
  num = '01',
  eyebrow = 'Category',
  title,
  desc,
  statLabel,
  localNote = 'Everything runs locally',
  watermark,
  actions,
}) {
  return (
    <section className="jk-cat-hero" data-cat={cat}>
      {watermark && (
        <div className="jk-hero-watermark" aria-hidden="true">
          {watermark}
        </div>
      )}
      <div className="jk-tool-hero-top">
        <div className="jk-hero-eyebrow">
          <span className="jk-eyebrow-num">{num}</span>
          <span className="jk-hero-eyebrow-label">{eyebrow}</span>
        </div>
        {actions && <div className="jk-tool-header-actions">{actions}</div>}
      </div>
      <h1 className="jk-cat-hero-h1">{title}</h1>
      {desc && <p className="jk-cat-hero-desc">{desc}</p>}
      <div className="jk-hero-meta-row">
        {statLabel && (
          <>
            <span className="jk-hero-stat-pill">{statLabel}</span>
            <span className="jk-meta-sep" aria-hidden="true">·</span>
          </>
        )}
        <span className="jk-hero-local-note">{localNote}</span>
      </div>
    </section>
  );
}

// ─── Reusable Featured Visual Card (3-column studio showcase) ─────────────────
function FeaturedToolCard({ tool, onOpen, badge = 'Featured' }) {
  const cat = CATEGORY_MAP[tool.category];
  return (
    <div
      className="jk-featured-card"
      data-cat={tool.category}
      onClick={() => onOpen(tool)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(tool)}
    >
      <div className="jk-featured-top">
        <span>{cat?.name || tool.category}</span>
        <span>{badge}</span>
      </div>
      <div className="jk-featured-stage">
        <ToolVisualPreview tool={tool} />
      </div>
      <div className="jk-featured-body">
        <div className="jk-featured-title-row">
          <span className="jk-cat-tile jk-cat-tile-card">
            <CategoryIcon categoryId={tool.category} size={15} />
          </span>
          <h3>{tool.name}</h3>
        </div>
        <p>{tool.desc}</p>
        <span className="jk-card-open">
          Open <ArrowRight size={13} />
        </span>
      </div>
    </div>
  );
}

// ─── Reusable Tool Card ───────────────────────────────────────────────────────
function ToolCard({ tool, isFav, onToggleFav, onOpen }) {
  const cat = CATEGORY_MAP[tool.category];
  return (
    <div
      className="jk-tool-card"
      data-cat={tool.category}
      onClick={() => onOpen(tool)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(tool)}
    >
      <div className="jk-tool-card-top">
        <span className="jk-cat-tile">
          <CategoryIcon categoryId={tool.category} size={14} />
        </span>
        <span className="jk-tool-card-cat">{cat?.name}</span>
        <button
          className={`jk-card-star ${isFav ? 'is-fav' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleFav(tool.id);
          }}
          title={isFav ? 'Remove favorite' : 'Add to favorites'}
        >
          <Star size={14} fill={isFav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <h3>{tool.name}</h3>
      <p>{tool.desc}</p>
      <span className="jk-card-open">
        Open <ArrowRight size={13} />
      </span>
    </div>
  );
}

const HOME_FEATURED_IDS = [
  'ai-bg-remover',
  'pdf-editor',
  'color-tools',
  'gradient-generator',
  'svg-viewer',
  'screenshot-studio',
];

// ─── 1. Home Dashboard ────────────────────────────────────────────────────────
export function HomeView({
  navigate,
  lang,
  favorites,
  recentTools,
  recentFiles,
  onUniversalDrop,
  onReopenFile,
}) {
  const [dragging, setDragging] = useState(false);
  const [detected, setDetected] = useState(null);
  const [pasteBoxOpen, setPasteBoxOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const [homeQuery, setHomeQuery] = useState('');
  const inputRef = useRef(null);

  const homeFeaturedTools = useMemo(
    () => HOME_FEATURED_IDS.map((id) => TOOL_MAP[id]).filter(Boolean),
    []
  );

  const searchHits = useMemo(() => {
    const q = homeQuery.trim().toLowerCase();
    if (!q) return [];
    return TOOLS.filter(
      (tl) =>
        tl.name.toLowerCase().includes(q) ||
        tl.desc.toLowerCase().includes(q) ||
        tl.category.toLowerCase().includes(q) ||
        tl.tags?.some((tg) => tg.toLowerCase().includes(q))
    ).slice(0, 8);
  }, [homeQuery]);

  const handleFile = (file) => {
    if (!file) return;
    const kind = detectFileKind(file);
    const matched = getToolsForKind(kind);
    setDetected({ label: `${file.name} (${formatBytes(file.size)})`, kind, file, tools: matched });
  };

  const applyPastedText = (txt) => {
    const clean = (txt || '').trim();
    if (!clean) return;
    const kind = detectTextKind(clean);
    setDetected({
      label: `Pasted ${kind.toUpperCase()} (${clean.length} chars)`,
      kind,
      text: clean,
      tools: getToolsForKind(kind),
    });
    setPasteBoxOpen(false);
    setPasteDraft('');
  };

  const handlePaste = async () => {
    try {
      const items = await navigator.clipboard.read?.();
      if (items) {
        for (const item of items) {
          const imgType = item.types.find((tp) => tp.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const f = new File([blob], `pasted-image.${imgType.split('/')[1] || 'png'}`, { type: imgType });
            handleFile(f);
            return;
          }
        }
      }
      const txt = await navigator.clipboard.readText();
      if (txt) {
        applyPastedText(txt);
        return;
      }
    } catch {
      // Clipboard API blocked in iframe/context: open inline paste box
    }
    setPasteBoxOpen(true);
  };

  return (
    <div className="jk-home">
      {/* 1. 2-Column Hero + Flagship Bento Panel */}
      <section className="jk-hero-grid">
        <div className="jk-hero-left">
          <div className="jk-hero-meta">
            <span className="jk-inline-status">Runs inside your browser</span>
            <span className="jk-meta-sep">·</span>
            <span className="jk-muted">{TOOLS.length} free tools across 12 categories</span>
          </div>

          <h1 className="jk-hero-h1">
            <span className="jk-hero-brand-line">
              CutOutAI. <span className="jk-yellow-pill">The studio</span>
            </span>
            <span>Everything you need.</span>
            <span>
              Right in your <mark className="jk-mark">browser.</mark>
            </span>
          </h1>

          <p className="jk-hero-lead">
            <strong>Images. PDFs. CAD. Data. Code. Media.</strong> Processed directly inside your browser — drop any file anywhere on the page and go.
          </p>
          <p className="jk-hero-sub">
            {TOOLS.length} tools to remove backgrounds, compress photos to exact KB, edit &amp; redact PDFs, generate UPI QR &amp; CSS/SVG, and clean CSV/JSON directly in your browser. No sign-up, no watermarks.
          </p>

          {/* Prominent Homepage Search ("What are you looking for?") */}
          <div className="jk-home-search-wrap">
            <div className="jk-home-search-bar">
              <Search size={16} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
              <input
                className="jk-home-search-input"
                placeholder={`What are you looking for? Search ${TOOLS.length} tools...`}
                value={homeQuery}
                onChange={(e) => setHomeQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchHits[0]) {
                    const hit = searchHits[0];
                    setHomeQuery('');
                    navigate({ page: 'tool', toolId: hit.id, categoryId: hit.category });
                  }
                }}
              />
              {homeQuery ? (
                <button className="jk-icon-btn" onClick={() => setHomeQuery('')} title="Clear search">
                  <X size={14} />
                </button>
              ) : (
                <span className="jk-row-actions" style={{ gap: 4 }}>
                  <kbd className="jk-kbd">⌘</kbd>
                  <kbd className="jk-kbd">K</kbd>
                </span>
              )}
            </div>
            {searchHits.length > 0 && (
              <div className="jk-home-search-results">
                {searchHits.map((tl) => (
                  <button
                    key={tl.id}
                    className="jk-home-search-hit"
                    data-cat={tl.category}
                    onClick={() => {
                      setHomeQuery('');
                      navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category });
                    }}
                  >
                    <span className="jk-cat-tile">
                      <CategoryIcon categoryId={tl.category} size={13} />
                    </span>
                    <span className="jk-home-search-hit-body">
                      <strong>{tl.name}</strong>
                      <span>{tl.desc}</span>
                    </span>
                    <ArrowRight size={13} style={{ color: 'var(--ink-3)', flexShrink: 0 }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="jk-hero-ctas">
            <button
              className="jk-yellow-btn"
              onClick={() => navigate({ page: 'tool', toolId: 'ai-bg-remover', categoryId: 'images' })}
            >
              <Wand2 size={15} /> Background Remover
            </button>
            <button className="jk-btn-secondary" onClick={() => navigate({ page: 'all-tools' })}>
              <LayoutGrid size={15} /> All {TOOLS.length} tools
            </button>
          </div>

          {/* Universal Dropzone */}
          <div
            className={`jk-universal-drop ${dragging ? 'is-dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files[0]); }}
          >
            <input ref={inputRef} type="file" hidden onChange={(e) => handleFile(e.target.files[0])} />
            <div className="jk-udrop-badge-row">
              <span className="jk-plus-tile"><Plus size={20} /></span>
              <span className="jk-udrop-label">Universal drop · Images, PDF, DXF, CSV, JSON, Audio, Video</span>
            </div>
            <h2>{t(lang, 'dropTitle')}</h2>
            <p>{t(lang, 'dropSub')}</p>
            <div className="jk-row-actions" style={{ marginTop: 14 }}>
              <button className="jk-btn-ink" onClick={() => inputRef.current?.click()}>
                <Upload size={14} /> {t(lang, 'chooseFile')}
              </button>
              <button className="jk-btn-secondary" onClick={handlePaste}>
                <Clipboard size={14} /> {t(lang, 'pasteBtn')}
              </button>
              <span className="jk-muted">Or press ⌘V / drop anywhere</span>
            </div>

            {pasteBoxOpen && (
              <div className="jk-detected-box">
                <div className="jk-detected-head">
                  <strong>Paste JSON, CSV, SVG, JWT, URL, or Text</strong>
                  <button className="jk-link-btn" onClick={() => setPasteBoxOpen(false)}>Cancel</button>
                </div>
                <textarea
                  className="jk-textarea jk-mono"
                  rows={3}
                  autoFocus
                  placeholder="Paste content here..."
                  value={pasteDraft}
                  onChange={(e) => setPasteDraft(e.target.value)}
                />
                <div className="jk-row-actions">
                  <button className="jk-btn-primary" onClick={() => applyPastedText(pasteDraft)}>Detect &amp; Match Tools</button>
                </div>
              </div>
            )}

            {detected && (
              <div className="jk-detected-box">
                <div className="jk-detected-head">
                  <strong>Detected: {detected.label}</strong>
                  <button className="jk-link-btn" onClick={() => setDetected(null)}>Clear</button>
                </div>
                <div className="jk-chip-grid">
                  {detected.tools.slice(0, 8).map((tool) => (
                    <button
                      key={tool.id}
                      className="jk-btn-secondary"
                      onClick={() => onUniversalDrop(tool, detected.file, detected.text)}
                    >
                      Open in {tool.name} →
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Flagship Suite Bento Grid */}
        <div className="jk-card jk-showcase-panel">
          <button
            className="jk-showcase-top"
            onClick={() => navigate({ page: 'tool', toolId: 'ai-bg-remover', categoryId: 'images' })}
          >
            <span className="jk-showcase-logo">✦</span>
            <span className="jk-showcase-top-text">
              <strong>CutOutAI Studio</strong> · 100% In-Memory Smart Cutout, Brush Refine &amp; Bokeh
            </span>
            <ArrowRight size={15} />
          </button>

          <div className="jk-showcase-divider">Flagship tools</div>

          <div className="jk-showcase-grid">
            {FLAGSHIP_SHOWCASE.map((item) => (
              <button
                key={item.id}
                className="jk-showcase-cell"
                data-cat={item.cat}
                onClick={() => navigate({ page: 'tool', toolId: item.id, categoryId: item.cat })}
              >
                <span className="jk-cat-tile-lg">
                  <CategoryIcon categoryId={item.cat} size={16} />
                </span>
                <div className="jk-showcase-cell-body">
                  <div className="jk-showcase-cell-title">
                    <strong>{item.name}</strong>
                    {item.badge && <span className="jk-lime-badge">{item.badge}</span>}
                  </div>
                  <span>{item.desc}</span>
                </div>
                <ArrowRight size={14} className="jk-cell-arrow" />
              </button>
            ))}
          </div>

          <div className="jk-showcase-footer">
            <span>Browser-native engines · zero watermarks</span>
            <button className="jk-link-btn" onClick={() => navigate({ page: 'privacy' })}>
              Privacy Center →
            </button>
          </div>
        </div>
      </section>

      {/* 2. Featured Studio Visual Cards */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Featured</h2>
          <span className="jk-rule-line" />
          <button className="jk-link-btn" onClick={() => navigate({ page: 'all-tools' })}>
            All {TOOLS.length} tools →
          </button>
        </div>
        <div className="jk-featured-grid">
          {homeFeaturedTools.map((tool) => (
            <FeaturedToolCard
              key={tool.id}
              tool={tool}
              onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
            />
          ))}
        </div>
      </section>

      {/* 3. Quick Actions */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Quick actions</h2>
          <span className="jk-rule-line" />
          <button className="jk-link-btn" onClick={() => navigate({ page: 'all-tools' })}>All {TOOLS.length} tools →</button>
        </div>
        <div className="jk-quick-grid">
          {QUICK_ACTIONS.map((id) => {
            const tool = TOOL_MAP[id];
            if (!tool) return null;
            return (
              <button
                key={id}
                className="jk-quick-card"
                data-cat={tool.category}
                onClick={() => navigate({ page: 'tool', toolId: tool.id, categoryId: tool.category })}
              >
                <span className="jk-quick-icon-box">
                  <CategoryIcon categoryId={tool.category} size={18} />
                </span>
                <span>{tool.name}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Your Workspace */}
      <section className="jk-section">
        <div className="jk-workspace-grid">
          <div className="jk-card-box">
            <div className="jk-section-head">
              <h3>Recent tools &amp; files</h3>
              <button className="jk-link-btn" onClick={() => navigate({ page: 'recent' })}>All →</button>
            </div>
            {recentTools.length === 0 && recentFiles.length === 0 ? (
              <div className="jk-stripes-empty">
                <p>No recent activity yet. Open any tool or drop a file above to see it here.</p>
              </div>
            ) : (
              <div className="jk-mini-list">
                {recentFiles.filter((f) => f.cached).slice(0, 2).map((f) => (
                  <button key={f.name} className="jk-mini-row" onClick={() => onReopenFile?.(f)}>
                    <span><RotateCcw size={12} style={{ marginRight: 6 }} />{f.name}</span>
                    <span className="jk-muted">Reopen ({formatBytes(f.size)})</span>
                  </button>
                ))}
                {recentTools.slice(0, 5).map((r) => {
                  const tool = TOOL_MAP[r.id];
                  if (!tool) return null;
                  return (
                    <button key={r.id} className="jk-mini-row" onClick={() => navigate({ page: 'tool', toolId: tool.id, categoryId: tool.category })}>
                      <span>{tool.name}</span>
                      <span className="jk-muted">{formatRelativeTime(r.ts)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="jk-card-box">
            <div className="jk-section-head">
              <h3>Your tools</h3>
              <button className="jk-link-btn" onClick={() => navigate({ page: 'favorites' })}>All →</button>
            </div>
            {favorites.length === 0 ? (
              <div className="jk-stripes-empty">
                <p>Pin your favorites by clicking the star icon on any tool.</p>
              </div>
            ) : (
              <div className="jk-mini-list">
                {favorites.slice(0, 5).map((id) => {
                  const tool = TOOL_MAP[id];
                  if (!tool) return null;
                  return (
                    <button key={id} className="jk-mini-row" onClick={() => navigate({ page: 'tool', toolId: tool.id, categoryId: tool.category })}>
                      <span>{tool.name}</span>
                      <ArrowRight size={13} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 5. Top 20 Most Used */}
      <section className="jk-section jk-top20-section">
        <div className="jk-top20-intro">
          <span className="jk-eyebrow">Top {TOP_20_TOOLS.length}</span>
          <h2 className="jk-top20-heading">Most used</h2>
          <p className="jk-muted">
            The flagship tools visitors reach for every day — from background removal to exact-KB compression, PDF editing, CAD viewing, data cleanup, and vector PDF invoicing.
          </p>
        </div>

        <div className="jk-card jk-top20-card">
          <div className="jk-top20-grid">
            {TOP_20_TOOLS.map((tool, idx) => (
              <button
                key={tool.id}
                className="jk-top20-row"
                data-cat={tool.category}
                onClick={() => navigate({ page: 'tool', toolId: tool.id, categoryId: tool.category })}
              >
                <span className="jk-rank-num">{String(idx + 1).padStart(2, '0')}</span>
                <span className="jk-cat-tile-md">
                  <CategoryIcon categoryId={tool.category} size={15} />
                </span>
                <span className="jk-top20-name">{tool.name}</span>
                <span className="jk-top20-cat">{CATEGORY_MAP[tool.category]?.name}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Common Tasks */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Common tasks</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-chip-grid">
          {COMMON_TASKS.map((task) => {
            const tool = TOOL_MAP[task.toolId];
            if (!tool) return null;
            return (
              <button
                key={task.label}
                className="jk-task-chip"
                data-cat={tool.category}
                onClick={() => navigate({ page: 'tool', toolId: tool.id, categoryId: tool.category })}
              >
                <span className="jk-cat-tile">
                  <CategoryIcon categoryId={tool.category} size={13} />
                </span>
                <span>{task.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 7. Browse Tools (12 Categories) */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Browse {TOOLS.length} tools</h2>
          <span className="jk-rule-line" />
          <button className="jk-link-btn" onClick={() => navigate({ page: 'all-tools' })}>All {TOOLS.length} tools →</button>
        </div>
        <div className="jk-browse-grid">
          {CATEGORIES.map((cat) => {
            const count = TOOLS.filter((tl) => tl.category === cat.id).length;
            return (
              <button
                key={cat.id}
                className="jk-browse-tile"
                data-cat={cat.id}
                onClick={() => navigate({ page: 'category', categoryId: cat.id })}
              >
                <div className="jk-browse-top">
                  <span className="jk-cat-tile-md">
                    <CategoryIcon categoryId={cat.id} size={16} />
                  </span>
                  <span className="jk-rank-num">{count}</span>
                </div>
                <strong>{cat.name}</strong>
              </button>
            );
          })}
        </div>
      </section>

      {/* 8. Featured Category Previews (01–12) */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Category highlights</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-cat-preview-list">
          {CATEGORIES.map((cat, idx) => {
            const catTools = TOOLS.filter((tl) => tl.category === cat.id);
            return (
              <div key={cat.id} className="jk-cat-preview-band" data-cat={cat.id}>
                <div className="jk-cat-preview-head">
                  <div className="jk-row-actions">
                    <span className="jk-rank-num">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="jk-cat-tile-md"><CategoryIcon categoryId={cat.id} size={15} /></span>
                    <h3>{cat.name}</h3>
                    <span className="jk-muted jk-tabular">{catTools.length} tools</span>
                  </div>
                  <button className="jk-link-btn" onClick={() => navigate({ page: 'category', categoryId: cat.id })}>
                    All {cat.name} →
                  </button>
                </div>
                <div className="jk-cat-preview-cards">
                  {catTools.slice(0, 4).map((tl) => (
                    <button
                      key={tl.id}
                      className="jk-preview-tool-pill"
                      onClick={() => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
                    >
                      <strong>{tl.name}</strong>
                      <span>{tl.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 9. Frequently Asked Questions */}
      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Frequently asked questions</h2>
          <span className="jk-rule-line" />
        </div>
        <dl className="jk-faq-list">
          {FAQ_ITEMS.map(([q, a]) => (
            <div key={q} className="jk-faq-item">
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 10. Footer */}
      <footer className="jk-site-footer">
        <div className="jk-footer-top">
          <div>
            <strong>CutOutAI.</strong> <span className="jk-muted">Nothing leaves your device.</span>
          </div>
          <div className="jk-footer-links">
            <button onClick={() => navigate({ page: 'blog' })}>Blog</button>
            <button onClick={() => navigate({ page: 'contact' })}>Contact</button>
            <button onClick={() => navigate({ page: 'privacy' })}>Privacy</button>
            <button onClick={() => navigate({ page: 'settings' })}>Settings</button>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ─── 2. All Tools & Category View (Strictly Separated Sections) ───────────────
export function ToolsDirectoryView({ categoryId, navigate, favorites, onToggleFavorite }) {
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [fileFilter, setFileFilter] = useState('all');
  const [sectionFilter, setSectionFilter] = useState('all');

  const activeCat = categoryId ? CATEGORY_MAP[categoryId] : null;
  const activeCatIndex = activeCat ? CATEGORIES.findIndex((c) => c.id === activeCat.id) : -1;
  const activeCatNum = activeCatIndex >= 0 ? String(activeCatIndex + 1).padStart(2, '0') : 'ALL';

  // Strict category ownership — never pull tools from other categories
  const allInScope = useMemo(
    () =>
      activeCat
        ? TOOLS.filter((tl) => tl.category === activeCat.id)
        : sectionFilter !== 'all'
          ? TOOLS.filter((tl) => tl.category === sectionFilter)
          : TOOLS,
    [activeCat, sectionFilter]
  );

  // Pick top 3 Featured cards exclusively from this category
  const featuredCards = useMemo(() => {
    if (!activeCat) return [];
    const primary = allInScope.filter((tl) => tl.featured);
    const rest = allInScope.filter((tl) => !primary.includes(tl));
    return [...primary, ...rest].slice(0, 3);
  }, [activeCat, allInScope]);

  // Pick next Popular tools in this category (strictly excluding Featured)
  const popularCards = useMemo(() => {
    if (!activeCat) return [];
    const featIds = new Set(featuredCards.map((x) => x.id));
    return allInScope
      .filter((tl) => !featIds.has(tl.id))
      .sort((a, b) => (a.popular || 999) - (b.popular || 999))
      .slice(0, 6);
  }, [activeCat, allInScope, featuredCards]);

  const list = useMemo(() => {
    let base = allInScope;
    if (fileFilter !== 'all') {
      base = base.filter((tl) => tl.accepts.includes(fileFilter));
    }
    if (filterText.trim()) {
      const q = filterText.toLowerCase();
      base = base.filter(
        (tl) =>
          tl.name.toLowerCase().includes(q) ||
          tl.desc.toLowerCase().includes(q) ||
          tl.tags?.some((tg) => tg.toLowerCase().includes(q))
      );
    }
    if (sortBy === 'az') base = [...base].sort((a, b) => a.name.localeCompare(b.name));
    else if (sortBy === 'popular') base = [...base].sort((a, b) => (a.popular || 999) - (b.popular || 999));
    return base;
  }, [allInScope, filterText, sortBy, fileFilter]);

  const isFiltered = Boolean(filterText.trim() || fileFilter !== 'all' || sortBy !== 'recommended');

  // Inside a single category view, exclude already-shown Featured & Popular tools when unfiltered so sections never repeat
  const categoryRemainderList = useMemo(() => {
    if (!activeCat || isFiltered) return list;
    const shownIds = new Set([...featuredCards.map((x) => x.id), ...popularCards.map((x) => x.id)]);
    return list.filter((tl) => !shownIds.has(tl.id));
  }, [activeCat, isFiltered, list, featuredCards, popularCards]);

  // In All Tools directory, strictly group tools into separated category sections (never mixed together)
  const groupedSections = useMemo(() => {
    if (activeCat) return [];
    return CATEGORIES.map((cat, idx) => ({
      cat,
      num: String(idx + 1).padStart(2, '0'),
      tools: list.filter((tl) => tl.category === cat.id),
    })).filter((grp) => grp.tools.length > 0);
  }, [activeCat, list]);

  return (
    <div className="jk-home">
      {activeCat ? (
        <PageHeroBanner
          cat={activeCat.id}
          num={activeCatNum}
          eyebrow="Category"
          title={`${activeCat.name} tools`}
          desc={activeCat.desc}
          statLabel={`${allInScope.length} exclusive tools`}
          localNote="Everything runs locally"
          watermark={<CategoryIcon categoryId={activeCat.id} size={240} />}
        />
      ) : (
        <PageHeroBanner
          cat="images"
          num="ALL"
          eyebrow="Directory"
          title={`All ${TOOLS.length} tools`}
          desc="Organized into 12 strictly separated sections — zero cross-category clutter, 100% in browser memory."
          statLabel={`${TOOLS.length} tools · 12 sections`}
          localNote="Everything runs locally"
          watermark={<LayoutGrid size={230} />}
        />
      )}

      {activeCat && !isFiltered && featuredCards.length > 0 && (
        <section className="jk-section">
          <div className="jk-section-rule">
            <h2>Featured {activeCat.name}</h2>
            <span className="jk-rule-line" />
            <span className="jk-muted jk-tabular">{featuredCards.length} featured</span>
          </div>
          <div className="jk-featured-grid">
            {featuredCards.map((tool) => (
              <FeaturedToolCard
                key={tool.id}
                tool={tool}
                onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
              />
            ))}
          </div>
        </section>
      )}

      {activeCat && !isFiltered && popularCards.length > 0 && (
        <section className="jk-section">
          <div className="jk-section-rule">
            <h2>Popular in {activeCat.name}</h2>
            <span className="jk-rule-line" />
            <span className="jk-muted jk-tabular">{popularCards.length} popular</span>
          </div>
          <div className="jk-tools-grid">
            {popularCards.map((tool) => (
              <ToolCard
                key={tool.id}
                tool={tool}
                isFav={favorites.includes(tool.id)}
                onToggleFav={onToggleFavorite}
                onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
              />
            ))}
          </div>
        </section>
      )}

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>
            {activeCat
              ? isFiltered
                ? `Matching ${activeCat.name} tools`
                : `More ${activeCat.name} tools`
              : sectionFilter === 'all'
                ? 'Directory by section'
                : `${CATEGORY_MAP[sectionFilter]?.name} section`}
          </h2>
          <span className="jk-rule-line" />
          <span className="jk-muted jk-tabular">
            {activeCat ? categoryRemainderList.length : list.length} shown
          </span>
        </div>

        {!activeCat && (
          <div className="jk-chip-grid">
            <button
              className={`jk-chip-btn ${sectionFilter === 'all' ? 'is-active' : ''}`}
              onClick={() => setSectionFilter('all')}
            >
              All 12 sections ({TOOLS.length})
            </button>
            {CATEGORIES.map((c) => {
              const cnt = TOOLS.filter((tl) => tl.category === c.id).length;
              return (
                <button
                  key={c.id}
                  className={`jk-chip-btn ${sectionFilter === c.id ? 'is-active' : ''}`}
                  data-cat={c.id}
                  onClick={() => setSectionFilter(sectionFilter === c.id ? 'all' : c.id)}
                >
                  {c.name} ({cnt})
                </button>
              );
            })}
          </div>
        )}

        <div className="jk-row-actions">
          <div className="jk-filter-input-wrap">
            <Search size={14} />
            <input
              className="jk-input"
              placeholder={`Filter ${allInScope.length} tools...`}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <select className="jk-select" style={{ width: 160 }} value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
            <option value="recommended">Recommended</option>
            <option value="popular">Popular</option>
            <option value="az">A–Z</option>
          </select>
          <div className="jk-chip-grid">
            {['all', 'image', 'pdf', 'dxf', 'csv', 'json', 'text', 'audio', 'video'].map((f) => (
              <button
                key={f}
                className={`jk-chip-btn ${fileFilter === f ? 'is-active' : ''}`}
                onClick={() => setFileFilter(f)}
              >
                {f === 'all' ? 'All types' : f.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {activeCat ? (
          categoryRemainderList.length === 0 ? (
            <div className="jk-stripes-empty">
              {isFiltered
                ? `No ${activeCat.name} tools match your current filter.`
                : `All ${activeCat.name} tools are shown in Featured and Popular above.`}
            </div>
          ) : (
            <div className="jk-tools-grid">
              {categoryRemainderList.map((tool) => (
                <ToolCard
                  key={tool.id}
                  tool={tool}
                  isFav={favorites.includes(tool.id)}
                  onToggleFav={onToggleFavorite}
                  onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
                />
              ))}
            </div>
          )
        ) : groupedSections.length === 0 ? (
          <div className="jk-stripes-empty">No tools match your current search or filter.</div>
        ) : (
          <div className="jk-dir-cat-list">
            {groupedSections.map(({ cat, num, tools }) => (
              <div key={cat.id} className="jk-dir-cat-section" data-cat={cat.id}>
                <div className="jk-dir-cat-head">
                  <div className="jk-dir-cat-meta">
                    <span className="jk-rank-num">{num}</span>
                    <span className="jk-cat-tile-md">
                      <CategoryIcon categoryId={cat.id} size={15} />
                    </span>
                    <div className="jk-dir-cat-title">
                      <h3>{cat.name}</h3>
                      <span className="jk-muted">{cat.desc}</span>
                    </div>
                  </div>
                  <div className="jk-row-actions">
                    <span className="jk-muted jk-tabular">{tools.length} tools</span>
                    <button
                      className="jk-link-btn"
                      onClick={() => navigate({ page: 'category', categoryId: cat.id })}
                    >
                      Open {cat.name} →
                    </button>
                  </div>
                </div>
                <div className="jk-tools-grid">
                  {tools.map((tool) => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      isFav={favorites.includes(tool.id)}
                      onToggleFav={onToggleFavorite}
                      onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {!activeCat && (
        <>
          <section className="jk-section">
            <div className="jk-section-rule">
              <h2>Categories at a glance</h2>
              <span className="jk-rule-line" />
            </div>
            <div className="jk-table-wrap">
              <table className="jk-table">
                <thead><tr><th>Category</th><th>Exclusive Tools</th><th>Coverage</th></tr></thead>
                <tbody>
                  {CATEGORIES.map((c) => {
                    const cnt = TOOLS.filter((tl) => tl.category === c.id).length;
                    return (
                      <tr key={c.id} onClick={() => navigate({ page: 'category', categoryId: c.id })} style={{ cursor: 'pointer' }}>
                        <td><strong>{c.name}</strong></td>
                        <td className="jk-tabular">{cnt}</td>
                        <td>{c.desc}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="jk-section">
            <div className="jk-section-rule">
              <h2>CutOutAI vs upload-based tool sites</h2>
              <span className="jk-rule-line" />
            </div>
            <div className="jk-table-wrap">
              <table className="jk-table">
                <thead>
                  <tr><th>Feature</th><th>CutOutAI</th><th>iLovePDF</th><th>Smallpdf</th><th>TinyPNG</th><th>CloudConvert</th></tr>
                </thead>
                <tbody>
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell, i) => <td key={i}>{i === 0 || i === 1 ? <strong>{cell}</strong> : cell}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ─── 3. Recent & Favorites ────────────────────────────────────────────────────
export function RecentView({ recentTools, recentFiles, navigate, onReopenFile, onClearTools, onClearFiles }) {
  const usageCounts = storage.getUsageCounts();
  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="utilities"
        num="REC"
        eyebrow="History"
        title="Recent activity"
        desc="Your recently launched tools and locally cached files — stored strictly in this browser."
        statLabel={`${recentTools.length + recentFiles.length} items`}
        localNote="Stored only in this browser"
        watermark={<Clock size={220} />}
        actions={
          <>
            {recentTools.length > 0 && (
              <button className="jk-fav-btn" onClick={onClearTools}>
                <Trash2 size={13} /> Clear Tools
              </button>
            )}
            {recentFiles.length > 0 && (
              <button className="jk-fav-btn" onClick={onClearFiles}>
                <Trash2 size={13} /> Clear Files
              </button>
            )}
          </>
        }
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Recently used tools</h2>
          <span className="jk-rule-line" />
        </div>
        {recentTools.length === 0 ? (
          <div className="jk-stripes-empty">No tools used yet. Open any tool to build your local history.</div>
        ) : (
          <div className="jk-result-list">
            {recentTools.map((r) => {
              const tl = TOOL_MAP[r.id];
              if (!tl) return null;
              const opens = usageCounts[r.id] || 1;
              return (
                <div key={r.id} className="jk-result-row" data-cat={tl.category}>
                  <div className="jk-row-actions">
                    <span className="jk-cat-tile"><CategoryIcon categoryId={tl.category} size={13} /></span>
                    <button className="jk-link-btn" onClick={() => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}>
                      {tl.name}
                    </button>
                    <span className="jk-meta-tag">{opens}×</span>
                  </div>
                  <span className="jk-muted">{formatRelativeTime(r.ts)}</span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Recent files</h2>
          <span className="jk-rule-line" />
        </div>
        {recentFiles.length === 0 ? (
          <div className="jk-stripes-empty">No recent files recorded yet.</div>
        ) : (
          <div className="jk-result-list">
            {recentFiles.map((f, i) => (
              <div key={`${f.name}-${i}`} className="jk-result-row">
                <span><strong>{f.name}</strong> <span className="jk-muted">({formatBytes(f.size)})</span></span>
                <div className="jk-row-actions">
                  {f.cached && (
                    <button className="jk-btn-secondary" onClick={() => onReopenFile?.(f)}>
                      <RotateCcw size={13} /> Reopen
                    </button>
                  )}
                  <span className="jk-muted">{formatRelativeTime(f.ts)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function FavoritesView({ favorites, onToggleFavorite, navigate }) {
  const favTools = favorites.map((id) => TOOL_MAP[id]).filter(Boolean);
  const groupedFavs = CATEGORIES.map((cat, idx) => ({
    cat,
    num: String(idx + 1).padStart(2, '0'),
    tools: favTools.filter((tl) => tl.category === cat.id),
  })).filter((grp) => grp.tools.length > 0);

  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="text"
        num="FAV"
        eyebrow="Pinned"
        title="Your favorites"
        desc="One-click access to your pinned tools, organized cleanly by category."
        statLabel={`${favTools.length} pinned`}
        localNote="Saved in local browser storage"
        watermark={<Star size={220} />}
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Pinned tools by section</h2>
          <span className="jk-rule-line" />
          <span className="jk-muted jk-tabular">{groupedFavs.length} section{groupedFavs.length === 1 ? '' : 's'}</span>
        </div>
        {favTools.length === 0 ? (
          <div className="jk-stripes-empty">No favorites yet. Click the star icon on any tool to pin it here.</div>
        ) : (
          <div className="jk-dir-cat-list">
            {groupedFavs.map(({ cat, num, tools }) => (
              <div key={cat.id} className="jk-dir-cat-section" data-cat={cat.id}>
                <div className="jk-dir-cat-head">
                  <div className="jk-dir-cat-meta">
                    <span className="jk-rank-num">{num}</span>
                    <span className="jk-cat-tile-md">
                      <CategoryIcon categoryId={cat.id} size={15} />
                    </span>
                    <div className="jk-dir-cat-title">
                      <h3>{cat.name}</h3>
                    </div>
                  </div>
                  <button
                    className="jk-link-btn"
                    onClick={() => navigate({ page: 'category', categoryId: cat.id })}
                  >
                    All {cat.name} →
                  </button>
                </div>
                <div className="jk-tools-grid">
                  {tools.map((tl) => (
                    <ToolCard
                      key={tl.id}
                      tool={tl}
                      isFav
                      onToggleFav={onToggleFavorite}
                      onOpen={(item) => navigate({ page: 'tool', toolId: item.id, categoryId: item.category })}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

// ─── 4. Privacy Center (with Live LocalStorage Transparency Inspector) ─────────
export function PrivacyView({ onEraseAll }) {
  const [caps, setCaps] = useState(null);
  const [vaultBytes, setVaultBytes] = useState(0);
  const storageRows = storage.getStorageInspector();

  useEffect(() => {
    getBrowserCapabilities().then(setCaps);
    getVaultUsageBytes().then(setVaultBytes);
  }, []);

  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="files"
        num="SEC"
        eyebrow="Architecture"
        title="Privacy Center"
        desc="Every tool runs 100% in browser memory using HTML5 Canvas, Web Audio, Web Crypto, IndexedDB, pdf-lib, pdf.js, and JSZip — zero external APIs, zero server uploads, zero telemetry."
        statLabel="Zero uploads"
        localNote="Verified client-side execution"
        watermark={<ShieldCheck size={230} />}
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Live browser capabilities</h2>
          <span className="jk-rule-line" />
        </div>
        {caps && (
          <div className="jk-kv-grid">
            <div className="jk-kv-card"><span>Web Workers</span><strong>{caps.webWorkers ? 'Supported ✓' : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>OffscreenCanvas</span><strong>{caps.offscreenCanvas ? 'Supported ✓' : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>Web Crypto (AES/SHA)</span><strong>{caps.webCrypto ? 'Supported ✓' : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>IndexedDB Vault</span><strong>{caps.indexedDB ? `Ready (${formatBytes(vaultBytes)})` : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>WebP Encoding</span><strong>{caps.webpEncoding ? 'Supported ✓' : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>AVIF Encoding</span><strong>{caps.avifEncoding ? 'Supported ✓' : 'Unavailable'}</strong></div>
            <div className="jk-kv-card"><span>Barcode Detector</span><strong>{caps.barcodeDetector ? 'Native ✓' : 'Fallback'}</strong></div>
            <div className="jk-kv-card"><span>Web Audio &amp; Recorder</span><strong>{caps.webAudio && caps.mediaRecorder ? 'Supported ✓' : 'Partial'}</strong></div>
            <div className="jk-kv-card">
              <span>Storage Quota</span>
              <strong>{caps.storageEstimate ? `${formatBytes(caps.storageEstimate.usage)} / ${formatBytes(caps.storageEstimate.quota)}` : 'N/A'}</strong>
            </div>
          </div>
        )}
      </section>

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>What this browser stores locally</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-table-wrap">
          <table className="jk-table">
            <thead>
              <tr><th>Storage Key</th><th>Purpose</th><th>Status</th><th>Size</th></tr>
            </thead>
            <tbody>
              {storageRows.map((row) => (
                <tr key={row.key}>
                  <td><code className="jk-mono">{row.key}</code></td>
                  <td>{row.purpose}</td>
                  <td>{row.present ? 'Active' : 'Empty'}</td>
                  <td className="jk-tabular">{formatBytes(row.bytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Local data control</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-card-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <strong>Erase local storage &amp; file cache</strong>
            <p className="jk-muted">Immediately wipes saved favorites, recent history, settings, and cached IndexedDB files.</p>
          </div>
          <button className="jk-btn-secondary" onClick={onEraseAll}>
            <Trash2 size={14} /> Erase All Local Data
          </button>
        </div>
      </section>
    </div>
  );
}

// ─── 5. Settings ──────────────────────────────────────────────────────────────
export function SettingsView({
  theme,
  setTheme,
  saveRecent,
  setSaveRecent,
  keepCopies,
  setKeepCopies,
  sidebarCollapsed,
  setSidebarCollapsed,
  onClearRecentTools,
  onClearRecentFiles,
  onEraseAll,
  navigate,
}) {
  const usedBytes = storage.getStorageUsageBytes();
  const [vaultBytes, setVaultBytes] = useState(0);

  useEffect(() => {
    getVaultUsageBytes().then(setVaultBytes);
  }, [keepCopies]);

  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="developer"
        num="CFG"
        eyebrow="Preferences"
        title="Settings"
        desc="Customize theme, sidebar layout, and local browser file caching. Everything stays strictly on this device."
        statLabel={`${formatBytes(usedBytes + vaultBytes)} used`}
        localNote="Stored in this browser only"
        watermark={<Settings size={220} />}
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Appearance &amp; workspace</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-card-box">
          <div className="jk-setting-row">
            <div>
              <strong>Theme</strong>
              <p className="jk-muted">Obsidian Studio (dark), Alabaster Studio (light), or System preference.</p>
            </div>
            <div className="jk-seg-row">
              {['dark', 'light', 'system'].map((m) => (
                <button key={m} className={theme === m ? 'is-active' : ''} onClick={() => setTheme(m)}>{m}</button>
              ))}
            </div>
          </div>

          <div className="jk-setting-row">
            <div>
              <strong>Recent files</strong>
              <p className="jk-muted">Keep a local list of file names and sizes you worked on.</p>
            </div>
            <div className="jk-row-actions">
              <button className={`jk-chip-btn ${saveRecent ? 'is-active' : ''}`} onClick={() => setSaveRecent(!saveRecent)}>
                {saveRecent ? 'On' : 'Off'}
              </button>
              <button className="jk-btn-secondary" onClick={onClearRecentFiles}>Clear</button>
            </div>
          </div>

          <div className="jk-setting-row">
            <div>
              <strong>Keep copies of recent files (IndexedDB)</strong>
              <p className="jk-muted">Cache up to 25 MB per file locally so you can reopen recent files in one click ({formatBytes(vaultBytes)} cached).</p>
            </div>
            <button className={`jk-chip-btn ${keepCopies ? 'is-active' : ''}`} onClick={() => setKeepCopies(!keepCopies)}>
              {keepCopies ? 'On' : 'Off'}
            </button>
          </div>

          <div className="jk-setting-row">
            <div>
              <strong>Sidebar</strong>
              <p className="jk-muted">Expanded shows category labels and tool counts; Collapsed shows the sleek icon rail (⌘B).</p>
            </div>
            <button className="jk-chip-btn" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
              {sidebarCollapsed ? 'Collapsed' : 'Expanded'}
            </button>
          </div>

          <div className="jk-setting-row">
            <div>
              <strong>Recently used tools</strong>
              <p className="jk-muted">Clear your local tool launch history and usage counts.</p>
            </div>
            <button className="jk-btn-secondary" onClick={onClearRecentTools}>Clear tool history</button>
          </div>

          <div className="jk-setting-row">
            <div>
              <strong>Local data</strong>
              <p className="jk-muted">{formatBytes(usedBytes + vaultBytes)} stored across localStorage &amp; IndexedDB.</p>
            </div>
            <div className="jk-row-actions">
              <button className="jk-link-btn" onClick={() => navigate({ page: 'privacy' })}>How your data is handled →</button>
              <button className="jk-btn-secondary" onClick={onEraseAll}>Erase all local data</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

// ─── 6. Blog, Contact & About ─────────────────────────────────────────────────
export function BlogView() {
  const [activeArticle, setActiveArticle] = useState(null);

  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="business"
        num="DOC"
        eyebrow="Guides"
        title="Blog & guides"
        desc="Browser-native workflows, privacy deep dives, and step-by-step studio guides."
        statLabel={`${BLOG_ARTICLES.length} articles`}
        localNote="Readable offline anytime"
        watermark={<BookOpen size={220} />}
      />

      {activeArticle ? (
        <div className="jk-card-box">
          <button className="jk-link-btn" onClick={() => setActiveArticle(null)}>← Back to all articles</button>
          <p className="jk-muted" style={{ marginTop: 12 }}>{activeArticle.date}</p>
          <h2 style={{ marginTop: 4 }}>{activeArticle.title}</h2>
          <p style={{ marginTop: 12, lineHeight: 1.7 }}>{activeArticle.body}</p>
        </div>
      ) : (
        <section className="jk-section">
          <div className="jk-section-rule">
            <h2>Latest guides</h2>
            <span className="jk-rule-line" />
          </div>
          <div className="jk-tools-grid">
            {BLOG_ARTICLES.map((art) => (
              <div
                key={art.id}
                className="jk-tool-card"
                onClick={() => setActiveArticle(art)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && setActiveArticle(art)}
              >
                <span className="jk-muted">{art.date}</span>
                <h3>{art.title}</h3>
                <p>{art.summary}</p>
                <span className="jk-card-open">Read <ArrowRight size={13} /></span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function ContactView({ navigate }) {
  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="social"
        num="MSG"
        eyebrow="Feedback"
        title="Contact"
        desc="Reach out for bug reports, tool requests, or local workflow ideas."
        statLabel="Direct channel"
        localNote="Zero tracking forms"
        watermark={<Mail size={220} />}
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Get in touch</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-tools-grid">
          <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card" data-cat="pdf">
            <span className="jk-cat-tile"><Bug size={14} /></span>
            <h3>Report a bug</h3>
            <p>Found something unexpected in a tool? Message with steps to reproduce.</p>
            <span className="jk-card-open">Open <ArrowRight size={13} /></span>
          </a>
          <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card" data-cat="text">
            <span className="jk-cat-tile"><Lightbulb size={14} /></span>
            <h3>Request a tool</h3>
            <p>Need another browser-native converter, editor, or calculator added to the suite?</p>
            <span className="jk-card-open">Open <ArrowRight size={13} /></span>
          </a>
          <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card" data-cat="images">
            <span className="jk-cat-tile"><MessageSquare size={14} /></span>
            <h3>Say hi</h3>
            <p>Connect directly at linkedin.com/in/laakshyaa/</p>
            <span className="jk-card-open">Open <ArrowRight size={13} /></span>
          </a>
        </div>

        <div className="jk-row-actions">
          <button className="jk-btn-secondary" onClick={() => navigate({ page: 'privacy' })}>Privacy Center →</button>
          <button className="jk-btn-secondary" onClick={() => navigate({ page: 'settings' })}>Settings →</button>
        </div>
      </section>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="jk-home">
      <PageHeroBanner
        cat="security"
        num="INF"
        eyebrow="Overview"
        title="About CutOutAI"
        desc="100% in-memory studio combining smart background removal and edge brush refinement with 12 complete tool categories — zero external APIs, zero sign-up, zero watermarks."
        statLabel={`${TOOLS.length} tools`}
        localNote="Everything runs locally"
        watermark={<Info size={220} />}
      />

      <section className="jk-section">
        <div className="jk-section-rule">
          <h2>Suite specifications</h2>
          <span className="jk-rule-line" />
        </div>
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Categories</span><strong>12</strong></div>
          <div className="jk-kv-card"><span>Tools</span><strong>{TOOLS.length}</strong></div>
          <div className="jk-kv-card"><span>Processing</span><strong>100% In-Memory</strong></div>
          <div className="jk-kv-card"><span>Watermarks</span><strong>None</strong></div>
          <div className="jk-kv-card"><span>Sign-up</span><strong>Not required</strong></div>
        </div>
      </section>
    </div>
  );
}
