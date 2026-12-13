import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, ArrowRight, Clock, Star, Settings, Shield } from 'lucide-react';
import { CATEGORIES, TOOLS, CATEGORY_MAP, t } from '../data/toolsCatalog';
import CategoryIcon from './CategoryIcon';

export default function CommandPalette({ open, onClose, navigate, lang, recentFiles }) {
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
      CATEGORIES.forEach((c) => {
        items.push({
          type: 'category',
          id: c.id,
          title: c.name,
          subtitle: c.desc,
          catId: c.id,
        });
      });
      TOOLS.slice(0, 12).forEach((tool) => {
        items.push({
          type: 'tool',
          id: tool.id,
          title: tool.name,
          subtitle: tool.desc,
          catId: tool.category,
        });
      });
      items.push(
        { type: 'page', id: 'recent', title: 'Recent Files & Tools', subtitle: 'Workspace history' },
        { type: 'page', id: 'favorites', title: 'Favorites', subtitle: 'Pinned tools' },
        { type: 'page', id: 'privacy', title: 'Privacy Center', subtitle: 'Browser capabilities & storage' },
        { type: 'page', id: 'settings', title: 'Settings', subtitle: 'Theme, language & local data' }
      );
      return items;
    }

    CATEGORIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)
    ).forEach((c) => {
      items.push({
        type: 'category',
        id: c.id,
        title: `${c.name} Category`,
        subtitle: c.desc,
        catId: c.id,
      });
    });

    TOOLS.filter(
      (tool) =>
        tool.name.toLowerCase().includes(q) ||
        tool.desc.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        tool.tags?.some((tag) => tag.toLowerCase().includes(q))
    ).forEach((tool) => {
      items.push({
        type: 'tool',
        id: tool.id,
        title: tool.name,
        subtitle: tool.desc,
        catId: tool.category,
      });
    });

    recentFiles
      .filter((f) => f.name.toLowerCase().includes(q))
      .forEach((f) => {
        items.push({
          type: 'file',
          id: f.name,
          title: f.name,
          subtitle: `Recent file (${f.kind || 'file'})`,
        });
      });

    return items.slice(0, 30);
  }, [query, recentFiles]);

  const selectItem = (item) => {
    if (!item) return;
    if (item.type === 'tool') {
      navigate({ page: 'tool', toolId: item.id, categoryId: item.catId });
    } else if (item.type === 'category') {
      navigate({ page: 'category', categoryId: item.id });
    } else if (item.type === 'page') {
      navigate({ page: item.id });
    } else if (item.type === 'file') {
      navigate({ page: 'recent' });
    }
    onClose();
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
                  key={`${item.type}-${item.id}`}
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
                      <span className="jk-cmd-badge">{item.type}</span>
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
