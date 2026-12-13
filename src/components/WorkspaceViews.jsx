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
  Mail,
  Plus,
  Bug,
  Lightbulb,
  MessageSquare,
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
import CategoryIcon from './CategoryIcon';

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
    </div>
  );
}

// ─── 1. Home Dashboard (Exact Jellykit Section Flow) ──────────────────────────
export function HomeView({
  navigate,
  lang,
  favorites,
  recentTools,
  recentFiles,
  onUniversalDrop,
}) {
  const [dragging, setDragging] = useState(false);
  const [detected, setDetected] = useState(null);
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;
    const kind = detectFileKind(file);
    const matched = getToolsForKind(kind);
    setDetected({ label: `${file.name} (${formatBytes(file.size)})`, kind, file, tools: matched });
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
        const kind = detectTextKind(txt);
        setDetected({ label: `Pasted ${kind.toUpperCase()} (${txt.length} chars)`, kind, text: txt, tools: getToolsForKind(kind) });
      }
    } catch {
      const txt = window.prompt('Paste text or URL here:');
      if (txt) {
        const kind = detectTextKind(txt);
        setDetected({ label: `Pasted ${kind.toUpperCase()}`, kind, text: txt, tools: getToolsForKind(kind) });
      }
    }
  };

  return (
    <div className="jk-home">
      {/* 1. 2-Column Hero + Flagship Bento Panel */}
      <section className="jk-hero-grid">
        <div className="jk-hero-left">
          <div className="jk-hero-pills">
            <span className="jk-inline-status">
              <span className="jk-green-dot" /> Runs in your browser
            </span>
            <span className="jk-pill-outline">✦ {TOOLS.length} free tools · 12 categories</span>
          </div>

          <div className="jk-shield-note">
            <ShieldCheck size={15} />
            <span>
              <strong>CutOutAI</strong> local workspace — images, PDFs, data, code, and media processed directly in your browser.
            </span>
          </div>

          <h1 className="jk-hero-h1">
            <span className="jk-hero-brand-line">
              CutOutAI. <span className="jk-yellow-pill">The original</span>
            </span>
            <span>Everything you need.</span>
            <span>
              Right in your <mark className="jk-mark">browser.</mark>
            </span>
          </h1>

          <p className="jk-hero-lead">
            <strong>Images. PDFs. Data. Code. Files.</strong> All processed directly inside your browser, your files never leave this device.
          </p>
          <p className="jk-hero-sub">
            {TOOLS.length} free tools to remove AI backgrounds, edit photos, compress images, merge and sign PDFs, clean up CSV/JSON data, format code and convert files. No sign-up, no install.
          </p>

          <div className="jk-hero-ctas">
            <button
              className="jk-yellow-btn"
              onClick={() => navigate({ page: 'tool', toolId: 'ai-bg-remover', categoryId: 'images' })}
            >
              <Wand2 size={15} /> AI Background Remover
            </button>
            <button className="jk-btn-secondary" onClick={() => navigate({ page: 'all-tools' })}>
              <LayoutGrid size={15} /> All {TOOLS.length} tools
            </button>
            <button className="jk-btn-secondary" onClick={() => navigate({ page: 'contact' })}>
              <Mail size={15} /> Contact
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
              <span className="jk-udrop-pill">Universal drop</span>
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
              <span className="jk-muted">Nothing leaves this device</span>
            </div>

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
              <strong>Powered by CutOutAI</strong> · Neural Background Remover &amp; Portrait Blur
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
            <span>100% browser-native except AI &amp; Office APIs</span>
            <button className="jk-link-btn" onClick={() => navigate({ page: 'privacy' })}>
              Privacy Center →
            </button>
          </div>
        </div>
      </section>

      {/* 2. Quick Actions */}
      <section className="jk-section">
        <div className="jk-section-bar">
          <h2>Quick actions</h2>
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

      {/* 3. Your Workspace */}
      <section className="jk-section">
        <div className="jk-workspace-grid">
          <div className="jk-card-box">
            <div className="jk-section-head">
              <h3>Recent files &amp; tools</h3>
              <button className="jk-link-btn" onClick={() => navigate({ page: 'recent' })}>All →</button>
            </div>
            {recentTools.length === 0 && recentFiles.length === 0 ? (
              <div className="jk-stripes-empty">
                <p>No recent activity yet. Open any tool or drop a file above to see it here.</p>
              </div>
            ) : (
              <div className="jk-mini-list">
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

      {/* 4. Top 20 Most Used */}
      <section className="jk-section jk-top20-section">
        <div className="jk-top20-intro">
          <span className="jk-eyebrow">Top {TOP_20_TOOLS.length}</span>
          <h2 className="jk-top20-heading">Most used</h2>
          <p className="jk-muted">
            The flagship tools visitors reach for every day — from AI background removal to PDF editing, data cleanup, and invoicing.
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

      {/* 5. Common Tasks */}
      <section className="jk-section">
        <div className="jk-section-bar"><h2>Common tasks</h2></div>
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

      {/* 6. Browse Tools (12 Categories) */}
      <section className="jk-section">
        <div className="jk-section-bar">
          <h2>Browse {TOOLS.length} tools</h2>
          <button className="jk-link-btn" onClick={() => navigate({ page: 'all-tools' })}>All {TOOLS.length} tools →</button>
        </div>
        <div className="jk-browse-grid">
          {CATEGORIES.map((cat) => {
            const count = TOOLS.filter((tl) => tl.category === cat.id || tl.categories?.includes(cat.id)).length;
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

      {/* 7. Featured Category Previews (01–12) */}
      <section className="jk-section">
        <div className="jk-section-bar"><h2>Category highlights</h2></div>
        <div className="jk-cat-preview-list">
          {CATEGORIES.map((cat, idx) => {
            const catTools = TOOLS.filter((tl) => tl.category === cat.id || tl.categories?.includes(cat.id));
            return (
              <div key={cat.id} className="jk-cat-preview-band" data-cat={cat.id}>
                <div className="jk-cat-preview-head">
                  <div className="jk-row-actions">
                    <span className="jk-rank-num">{String(idx + 1).padStart(2, '0')}</span>
                    <span className="jk-cat-tile-md"><CategoryIcon categoryId={cat.id} size={15} /></span>
                    <h3>{cat.name}</h3>
                    <span className="jk-count-pill">{catTools.length}</span>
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

      {/* 8. Frequently Asked Questions */}
      <section className="jk-section">
        <div className="jk-section-bar"><h2>Frequently asked questions</h2></div>
        <dl className="jk-faq-list">
          {FAQ_ITEMS.map(([q, a]) => (
            <div key={q} className="jk-faq-item">
              <dt>{q}</dt>
              <dd>{a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 9. Footer */}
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
            <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer">LinkedIn</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

// ─── 2. All Tools & Category View (with Comparison & Glance Table) ────────────
export function ToolsDirectoryView({ categoryId, navigate, favorites, onToggleFavorite }) {
  const [filterText, setFilterText] = useState('');
  const [sortBy, setSortBy] = useState('recommended');
  const [fileFilter, setFileFilter] = useState('all');

  const activeCat = categoryId ? CATEGORY_MAP[categoryId] : null;

  const list = useMemo(() => {
    let base = activeCat
      ? TOOLS.filter((tl) => tl.category === activeCat.id || tl.categories?.includes(activeCat.id))
      : TOOLS;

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
  }, [activeCat, filterText, sortBy, fileFilter]);

  return (
    <div className="jk-home">
      <div className="jk-dir-header">
        <h1>{activeCat ? `${activeCat.name} Tools` : `All ${TOOLS.length} Tools`}</h1>
        <p className="jk-muted">{activeCat ? activeCat.desc : 'Every tool across all 12 categories — client-side, instant, zero sign-up.'}</p>
      </div>

      {!activeCat && (
        <div className="jk-chip-grid">
          {CATEGORIES.map((c) => (
            <button key={c.id} className="jk-task-chip" data-cat={c.id} onClick={() => navigate({ page: 'category', categoryId: c.id })}>
              <span className="jk-cat-tile"><CategoryIcon categoryId={c.id} size={12} /></span>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="jk-row-actions">
        <div className="jk-filter-input-wrap">
          <Search size={14} />
          <input
            className="jk-input"
            placeholder={`Filter ${list.length} tools...`}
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
          {['all', 'image', 'pdf', 'csv', 'json', 'text', 'audio', 'video'].map((f) => (
            <button key={f} className={`jk-chip-btn ${fileFilter === f ? 'is-active' : ''}`} onClick={() => setFileFilter(f)}>
              {f === 'all' ? 'All types' : f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="jk-tools-grid">
        {list.map((tool) => (
          <ToolCard
            key={tool.id}
            tool={tool}
            isFav={favorites.includes(tool.id)}
            onToggleFav={onToggleFavorite}
            onOpen={(tl) => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}
          />
        ))}
      </div>

      {!activeCat && (
        <>
          <section className="jk-section">
            <h2>Categories at a glance</h2>
            <div className="jk-table-wrap">
              <table className="jk-table">
                <thead><tr><th>Category</th><th>Tools</th><th>Coverage</th></tr></thead>
                <tbody>
                  {CATEGORIES.map((c) => {
                    const cnt = TOOLS.filter((tl) => tl.category === c.id || tl.categories?.includes(c.id)).length;
                    return (
                      <tr key={c.id} onClick={() => navigate({ page: 'category', categoryId: c.id })} style={{ cursor: 'pointer' }}>
                        <td><strong>{c.name}</strong></td>
                        <td>{cnt}</td>
                        <td>{c.desc}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="jk-section">
            <h2>CutOutAI vs upload-based tool sites</h2>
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
export function RecentView({ recentTools, recentFiles, navigate, onClearTools, onClearFiles }) {
  return (
    <div className="jk-home">
      <div className="jk-section-head">
        <h1>Recent Activity</h1>
        <div className="jk-row-actions">
          {recentTools.length > 0 && <button className="jk-btn-secondary" onClick={onClearTools}><Trash2 size={14} /> Clear Tools</button>}
          {recentFiles.length > 0 && <button className="jk-btn-secondary" onClick={onClearFiles}><Trash2 size={14} /> Clear Files</button>}
        </div>
      </div>
      <h3>Recently Used Tools</h3>
      {recentTools.length === 0 ? <p className="jk-muted">No tools used yet.</p> : (
        <div className="jk-result-list">
          {recentTools.map((r) => {
            const tl = TOOL_MAP[r.id];
            if (!tl) return null;
            return (
              <div key={r.id} className="jk-result-row">
                <button className="jk-link-btn" onClick={() => navigate({ page: 'tool', toolId: tl.id, categoryId: tl.category })}>{tl.name}</button>
                <span className="jk-muted">{formatRelativeTime(r.ts)}</span>
              </div>
            );
          })}
        </div>
      )}
      <h3 style={{ marginTop: 12 }}>Recent Files</h3>
      {recentFiles.length === 0 ? <p className="jk-muted">No recent files recorded.</p> : (
        <div className="jk-result-list">
          {recentFiles.map((f, i) => (
            <div key={i} className="jk-result-row">
              <span><strong>{f.name}</strong> ({formatBytes(f.size)})</span>
              <span className="jk-muted">{formatRelativeTime(f.ts)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FavoritesView({ favorites, onToggleFavorite, navigate }) {
  const favTools = favorites.map((id) => TOOL_MAP[id]).filter(Boolean);
  return (
    <div className="jk-home">
      <h1>Your Favorites</h1>
      {favTools.length === 0 ? (
        <p className="jk-muted">No favorites yet. Click the star icon on any tool to pin it here.</p>
      ) : (
        <div className="jk-tools-grid">
          {favTools.map((tl) => (
            <ToolCard
              key={tl.id}
              tool={tl}
              isFav
              onToggleFav={onToggleFavorite}
              onOpen={(item) => navigate({ page: 'tool', toolId: item.id, categoryId: item.category })}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── 4. Privacy Center ────────────────────────────────────────────────────────
export function PrivacyView({ onEraseAll }) {
  const [caps, setCaps] = useState(null);

  useEffect(() => {
    getBrowserCapabilities().then(setCaps);
  }, []);

  return (
    <div className="jk-home">
      <div className="jk-section-head">
        <h1>Privacy Center</h1>
        <span className="jk-local-pill"><span className="jk-local-ring" /> Local-first Architecture</span>
      </div>
      <p className="jk-muted">
        Client-side tools process files in memory using Canvas, Web Audio, Web Crypto, pdf-lib, pdf.js, and JSZip. CutOutAI’s AI Background Remover, Cloud PDF Converter, and HTTP Client only send network requests when you explicitly trigger them.
      </p>

      <h2>Live Browser Capabilities</h2>
      {caps && (
        <div className="jk-kv-grid">
          <div className="jk-kv-card"><span>Web Workers</span><strong>{caps.webWorkers ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>OffscreenCanvas</span><strong>{caps.offscreenCanvas ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>Web Crypto (AES/SHA)</span><strong>{caps.webCrypto ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>WebP Encoding</span><strong>{caps.webpEncoding ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>AVIF Encoding</span><strong>{caps.avifEncoding ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>Web Audio API</span><strong>{caps.webAudio ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card"><span>MediaRecorder</span><strong>{caps.mediaRecorder ? 'Supported ✓' : 'Unavailable'}</strong></div>
          <div className="jk-kv-card">
            <span>Storage Quota</span>
            <strong>{caps.storageEstimate ? `${formatBytes(caps.storageEstimate.usage)} / ${formatBytes(caps.storageEstimate.quota)}` : 'N/A'}</strong>
          </div>
        </div>
      )}

      <div>
        <button className="jk-btn-secondary" onClick={onEraseAll}><Trash2 size={14} /> Erase All Local Data</button>
      </div>
    </div>
  );
}

// ─── 5. Settings (7 Blocks Matching Jellykit) ─────────────────────────────────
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

  return (
    <div className="jk-home">
      <div>
        <h1>Settings</h1>
        <p className="jk-muted">Everything here is stored in this browser only.</p>
      </div>
      <div className="jk-card-box">
        <div className="jk-setting-row">
          <div>
            <strong>Theme</strong>
            <p className="jk-muted">Light (editorial paper), Dark (charcoal), or System preference.</p>
          </div>
          <div className="jk-seg-row">
            {['light', 'dark', 'system'].map((m) => (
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
            <strong>Keep copies of recent files</strong>
            <p className="jk-muted">Off by default — optionally cache copies up to 25 MB per file.</p>
          </div>
          <button className={`jk-chip-btn ${keepCopies ? 'is-active' : ''}`} onClick={() => setKeepCopies(!keepCopies)}>
            {keepCopies ? 'On' : 'Off'}
          </button>
        </div>

        <div className="jk-setting-row">
          <div>
            <strong>Sidebar</strong>
            <p className="jk-muted">Expanded shows category labels and tool counts; Collapsed shows icons.</p>
          </div>
          <button className="jk-chip-btn" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
            {sidebarCollapsed ? 'Collapsed' : 'Expanded'}
          </button>
        </div>

        <div className="jk-setting-row">
          <div>
            <strong>Recently used tools</strong>
            <p className="jk-muted">Clear your local tool launch history.</p>
          </div>
          <button className="jk-btn-secondary" onClick={onClearRecentTools}>Clear tool history</button>
        </div>

        <div className="jk-setting-row">
          <div>
            <strong>Local data</strong>
            <p className="jk-muted">{formatBytes(usedBytes)} stored in this browser.</p>
          </div>
          <div className="jk-row-actions">
            <button className="jk-link-btn" onClick={() => navigate({ page: 'privacy' })}>How your data is handled →</button>
            <button className="jk-btn-secondary" onClick={onEraseAll}>Erase all local data</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── 6. Blog, Contact & About ─────────────────────────────────────────────────
export function BlogView() {
  const [activeArticle, setActiveArticle] = useState(null);

  return (
    <div className="jk-home">
      <div>
        <h1>Blog &amp; Guides</h1>
        <p className="jk-muted">Browser-native workflows, privacy deep dives, and step-by-step guides.</p>
      </div>

      {activeArticle ? (
        <div className="jk-card-box">
          <button className="jk-link-btn" onClick={() => setActiveArticle(null)}>← Back to all articles</button>
          <p className="jk-muted" style={{ marginTop: 12 }}>{activeArticle.date}</p>
          <h2 style={{ marginTop: 4 }}>{activeArticle.title}</h2>
          <p style={{ marginTop: 12, lineHeight: 1.7 }}>{activeArticle.body}</p>
        </div>
      ) : (
        <div className="jk-tools-grid">
          {BLOG_ARTICLES.map((art) => (
            <div key={art.id} className="jk-tool-card" onClick={() => setActiveArticle(art)} role="button" tabIndex={0}>
              <span className="jk-muted">{art.date}</span>
              <h3>{art.title}</h3>
              <p>{art.summary}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ContactView({ navigate }) {
  return (
    <div className="jk-home">
      <div>
        <h1>Contact</h1>
        <p className="jk-muted">Built by Lakshya Chourasia — reach out on LinkedIn or send feedback.</p>
      </div>

      <div className="jk-tools-grid">
        <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card">
          <Bug size={18} />
          <h3>Report a bug</h3>
          <p>Found something unexpected in a tool? Message on LinkedIn with steps to reproduce.</p>
        </a>
        <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card">
          <Lightbulb size={18} />
          <h3>Request a tool</h3>
          <p>Need another browser-native converter, editor, or calculator added to the suite?</p>
        </a>
        <a href="https://www.linkedin.com/in/laakshyaa/" target="_blank" rel="noreferrer" className="jk-tool-card">
          <MessageSquare size={18} />
          <h3>Say hi on LinkedIn</h3>
          <p>Connect directly at linkedin.com/in/laakshyaa/</p>
        </a>
      </div>

      <div className="jk-row-actions">
        <button className="jk-btn-secondary" onClick={() => navigate({ page: 'privacy' })}>Privacy Center →</button>
        <button className="jk-btn-secondary" onClick={() => navigate({ page: 'settings' })}>Settings →</button>
      </div>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="jk-home">
      <h1>About CutOutAI Suite</h1>
      <p className="jk-muted" style={{ maxWidth: 680 }}>
        CutOutAI combines AI-powered background removal and portrait bokeh blur with a full 12-category browser-native utility suite covering Images, PDF, Data, Developer, Text, Design, Files, Utilities, Business, Social, Security, and Media.
      </p>
      <div className="jk-kv-grid">
        <div className="jk-kv-card"><span>Categories</span><strong>12</strong></div>
        <div className="jk-kv-card"><span>Tools</span><strong>{TOOLS.length}</strong></div>
        <div className="jk-kv-card"><span>Watermarks</span><strong>None</strong></div>
        <div className="jk-kv-card"><span>Sign-up</span><strong>Not required</strong></div>
      </div>
    </div>
  );
}
