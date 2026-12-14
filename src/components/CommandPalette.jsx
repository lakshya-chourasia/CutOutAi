import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, ArrowRight, Clock, Star, Settings, Shield, Sun, Moon, Keyboard, FileText } from 'lucide-react';
import { CATEGORIES, TOOLS, TOOL_MAP, CATEGORY_MAP, t } from '../data/toolsCatalog';
import CategoryIcon from './CategoryIcon';

function scoreMatch(text, q) {
  const s = (text || '').toLowerCase();
  if (s === q) return 100;
  if (s.startsWith(q)) return 80;
  if (s.includes(` ${q}`)) return 60;
  if (s.includes(q)) return 40;
  return 0;
}

export default function CommandPalette({
  open,
  onClose,
  navigate,
  lang,
  recentFiles = [],
  recentTools = [],
  favorites = [],
  theme,
  onToggleTheme,
  onOpenShortcuts,
  onReopenFile,
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = [];

    if (!q) {
      // Quick actions first
      items.push(
        { type: 'action', id: 'toggle-theme', title: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, subtitle: 'Toggle Alabaster Studio / Obsidian Studio mode' },
        { type: 'action', id: 'shortcuts', title: 'Keyboard Shortcuts', subtitle: 'View ⌘K, /, ⌘B, ⌘V & global drag-drop shortcuts' }
      );

      // Pinned favorites
      favorites.slice(0, 4).forEach((fid) => {
        const tool = TOOL_MAP[fid];
        if (tool) {
          items.push({ type: 'tool', id: tool.id, title: tool.name, subtitle: tool.desc, catId: tool.category, badge: 'Favorite' });
        }
      });

      // Recent tools
      recentTools.slice(0, 4).forEach((r) => {
        if (favorites.slice(0, 4).includes(r.id)) return;
        const tool = TOOL_MAP[r.id];
        if (tool) {
          items.push({ type: 'tool', id: tool.id, title: tool.name, subtitle: tool.desc, catId: tool.category, badge: 'Recent' });
        }
      });

      // Cached recent files
      recentFiles.filter((f) => f.cached).slice(0, 3).forEach((f) => {
        items.push({ type: 'file', id: f.name, title: f.name, subtitle: 'Reopen cached file copy directly', fileMeta: f, badge: 'Cached' });
      });

      CATEGORIES.forEach((c) => {
        items.push({ type: 'category', id: c.id, title: c.name, subtitle: c.desc, catId: c.id });
      });
      items.push(
        { type: 'page', id: 'recent', title: 'Recent Files & Tools', subtitle: 'Workspace history' },
        { type: 'page', id: 'favorites', title: 'Favorites', subtitle: 'Pinned tools' },
        { type: 'page', id: 'privacy', title: 'Privacy Center', subtitle: 'Browser capabilities & storage' },
        { type: 'page', id: 'settings', title: 'Settings', subtitle: 'Theme, language & local data' }
      );
      return items;
    }

    // Scored search
    const scored = [];

    if ('theme dark light mode'.includes(q)) {
      scored.push({ score: 75, item: { type: 'action', id: 'toggle-theme', title: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`, subtitle: 'Toggle appearance' } });
    }

    CATEGORIES.forEach((c) => {
      const sc = Math.max(scoreMatch(c.name, q), scoreMatch(c.desc, q) * 0.6);
      if (sc > 0) {
        scored.push({
          score: sc + 10,
          item: { type: 'category', id: c.id, title: `${c.name} Category`, subtitle: c.desc, catId: c.id },
        });
      }
    });

    TOOLS.forEach((tool) => {
      const nameSc = scoreMatch(tool.name, q);
      const idSc = scoreMatch(tool.id.replace(/-/g, ' '), q) * 0.9;
      const descSc = scoreMatch(tool.desc, q) * 0.55;
      const tagSc = tool.tags?.some((tg) => tg.toLowerCase().includes(q)) ? 50 : 0;
      const sc = Math.max(nameSc, idSc, descSc, tagSc);
      if (sc > 0) {
        const popBonus = tool.popular ? Math.max(0, 12 - tool.popular * 0.5) : 0;
        scored.push({
          score: sc + popBonus,
          item: { type: 'tool', id: tool.id, title: tool.name, subtitle: tool.desc, catId: tool.category },
        });
      }
    });

    recentFiles.forEach((f) => {
      const sc = scoreMatch(f.name, q);
      if (sc > 0) {
        scored.push({
          score: sc + 5,
          item: {
            type: 'file',
            id: f.name,
            title: f.name,
            subtitle: f.cached ? 'Cached local copy — click to reopen' : `Recent file (${f.kind || 'file'})`,
            fileMeta: f,
            badge: f.cached ? 'Cached' : 'File',
          },
        });
      }
    });

    return scored
      .sort((a, b) => b.score - a.score)
      .slice(0, 32)
      .map((s) => s.item);
  }, [query, recentFiles, recentTools, favorites, theme]);

  const selectItem = (item) => {
    if (!item) return;
    if (item.type === 'tool') {
      navigate({ page: 'tool', toolId: item.id, categoryId: item.catId });
      onClose();
    } else if (item.type === 'category') {
      navigate({ page: 'category', categoryId: item.id });
      onClose();
    } else if (item.type === 'page') {
      navigate({ page: item.id });
      onClose();
    } else if (item.type === 'action') {
      if (item.id === 'toggle-theme') {
        onToggleTheme?.();
        onClose();
      } else if (item.id === 'shortcuts') {
        onOpenShortcuts?.();
      }
    } else if (item.type === 'file') {
      if (item.fileMeta?.cached && onReopenFile) {
        onReopenFile(item.fileMeta);
      } else {
        navigate({ page: 'recent' });
      }
      onClose();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') onClose();
    else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && results[activeIdx]) {
      e.preventDefault();
      selectItem(results[activeIdx]);
    }
  };

  if (!open) return null;

  return (
    <div className="jk-modal-backdrop jk-cmd-backdrop" onClick={onClose}>
      <div className="jk-cmd-modal" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="jk-cmd-input-row">
          <Search size={17} className="jk-cmd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            className="jk-cmd-input"
            placeholder={t(lang, 'searchPlaceholder')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIdx(0);
            }}
          />
          <button className="jk-icon-btn" onClick={onClose} aria-label="Close search">
            <X size={16} />
          </button>
        </div>

        <div className="jk-cmd-results">
          {results.length === 0 ? (
            <div className="jk-cmd-empty">No matching tools or categories found for “{query}”.</div>
          ) : (
            results.map((item, idx) => {
              const cat = item.catId ? CATEGORY_MAP[item.catId] : null;
              return (
                <button
                  key={`${item.type}-${item.id}-${idx}`}
                  className={`jk-cmd-item ${idx === activeIdx ? 'is-active' : ''}`}
                  onClick={() => selectItem(item)}
                  onMouseEnter={() => setActiveIdx(idx)}
                >
                  <div
                    className={`jk-cmd-item-icon ${cat ? 'jk-cat-tile-md' : ''}`}
                    data-cat={cat?.id}
                  >
                    {cat ? (
                      <CategoryIcon categoryId={cat.id} size={15} />
                    ) : item.id === 'toggle-theme' ? (
                      theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />
                    ) : item.id === 'shortcuts' ? (
                      <Keyboard size={15} />
                    ) : item.type === 'file' ? (
                      <FileText size={15} />
                    ) : item.id === 'recent' ? (
                      <Clock size={15} />
                    ) : item.id === 'favorites' ? (
                      <Star size={15} />
                    ) : item.id === 'privacy' ? (
                      <Shield size={15} />
                    ) : (
                      <Settings size={15} />
                    )}
                  </div>
                  <div className="jk-cmd-item-text">
                    <div className="jk-cmd-item-title">
                      <span>{item.title}</span>
                      <span className="jk-cmd-badge">{item.badge || item.type}</span>
                    </div>
                    <div className="jk-cmd-item-sub">{item.subtitle}</div>
                  </div>
                  <ArrowRight size={14} className="jk-cmd-arrow" />
                </button>
              );
            })
          )}
        </div>

        <div className="jk-cmd-footer">
          <span>
            <kbd>↑↓</kbd> navigate <kbd>↵</kbd> open <kbd>Esc</kbd> close
          </span>
          <span>{TOOLS.length} tools · runs locally</span>
        </div>
      </div>
    </div>
  );
}
