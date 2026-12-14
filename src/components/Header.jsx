import React, { useState, useRef, useEffect } from 'react';
import {
  Menu,
  Globe,
  Sun,
  Moon,
  Monitor,
  Settings,
  ShieldCheck,
  X,
  ChevronDown,
  ArrowLeft,
} from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_MAP,
  TOOL_MAP,
  SUPPORTED_LANGUAGES,
  t,
} from '../data/toolsCatalog';

export default function Header({
  route,
  navigate,
  onOpenMobileMenu,
  onOpenSearch,
  lang,
  setLang,
  theme,
  setTheme,
}) {
  const [langOpen, setLangOpen] = useState(false);
  const [localModalOpen, setLocalModalOpen] = useState(false);
  const langRef = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) {
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const toggleTheme = () => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  };

  const renderBreadcrumb = () => {
    if (route.page === 'home') {
      return (
        <span className="jk-crumbs">
          <strong>CutOutAI</strong>
          <span className="jk-crumb-sep">|</span>
          <span className="jk-crumb-muted">In-Memory Utility Studio</span>
        </span>
      );
    }

    const homeBtn = (
      <button className="jk-back-home-btn" onClick={() => navigate({ page: 'home' })}>
        <ArrowLeft size={13} />
        <span>Home</span>
      </button>
    );

    if (route.page === 'category') {
      const cat = CATEGORY_MAP[route.categoryId];
      const idx = CATEGORIES.findIndex((c) => c.id === route.categoryId);
      const num = idx >= 0 ? `${String(idx + 1).padStart(2, '0')} / ${CATEGORIES.length}` : 'Category';
      return (
        <span className="jk-crumbs">
          {homeBtn}
          <span className="jk-crumb-sep">|</span>
          <span className="jk-crumb-muted jk-tabular">{num} ·</span>
          <strong>{cat?.name || route.categoryId}</strong>
        </span>
      );
    }

    if (route.page === 'tool') {
      const tool = TOOL_MAP[route.toolId];
      const cat = CATEGORY_MAP[tool?.category || route.categoryId];
      return (
        <span className="jk-crumbs">
          <button
            className="jk-back-home-btn"
            onClick={() => navigate({ page: 'category', categoryId: cat?.id || 'images' })}
          >
            <ArrowLeft size={13} />
            <span>{cat?.name || 'Tools'}</span>
          </button>
          <span className="jk-crumb-sep">|</span>
          <strong>{tool?.name || route.toolId}</strong>
        </span>
      );
    }

    const pageLabels = {
      'all-tools': 'All tools',
      recent: 'Recent',
      favorites: 'Favorites',
      privacy: 'Privacy Center',
      settings: 'Settings',
      about: 'About',
      blog: 'Blog & Guides',
      contact: 'Contact',
    };

    return (
      <span className="jk-crumbs">
        {homeBtn}
        <span className="jk-crumb-sep">|</span>
        <strong>{pageLabels[route.page] || 'Studio'}</strong>
      </span>
    );
  };

  return (
    <>
      <header className="jk-header">
        <div className="jk-header-left">
          <button
            className="jk-icon-btn mobile-only"
            onClick={onOpenMobileMenu}
            aria-label="Open menu"
          >
            <Menu size={18} />
          </button>
          <div className="jk-breadcrumb">{renderBreadcrumb()}</div>
          <span className="jk-header-sep desktop-only" />
          <button className="jk-header-search-inline desktop-only" onClick={onOpenSearch}>
            <kbd className="jk-kbd">⌘</kbd>
            <kbd className="jk-kbd">K</kbd>
            <span>search</span>
          </button>
        </div>

        <div className="jk-header-right">
          <div className="jk-lang-wrap" ref={langRef}>
            <button
              className="jk-pill-btn"
              onClick={() => setLangOpen(!langOpen)}
              title="Language"
            >
              <Globe size={14} />
              <span>{lang.toUpperCase()}</span>
              <ChevronDown size={12} />
            </button>
            {langOpen && (
              <div className="jk-dropdown jk-lang-menu">
                {SUPPORTED_LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    className={`jk-dropdown-item ${lang === l.code ? 'is-active' : ''}`}
                    onClick={() => {
                      setLang(l.code);
                      setLangOpen(false);
                    }}
                  >
                    <span>{l.label}</span>
                    <span className="jk-muted-code">{l.code.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            className="jk-icon-btn jk-btn-box"
            onClick={toggleTheme}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Moon size={15} /> : theme === 'light' ? <Sun size={15} /> : <Monitor size={15} />}
          </button>

          <button
            className="jk-icon-btn jk-btn-box"
            onClick={() => navigate({ page: 'settings' })}
            title="Settings"
          >
            <Settings size={15} />
          </button>

          <button
            className="jk-local-pill"
            onClick={() => setLocalModalOpen(true)}
            title="100% In-Memory Local Processing"
          >
            <ShieldCheck size={14} className="jk-green-icon" />
            <span>{t(lang, 'localBadge')}</span>
          </button>
        </div>
      </header>

      {localModalOpen && (
        <div className="jk-modal-backdrop" onClick={() => setLocalModalOpen(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <div className="jk-modal-title">
                <ShieldCheck size={18} className="jk-green-icon" />
                <h3>Processing locally</h3>
              </div>
              <button className="jk-icon-btn" onClick={() => setLocalModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <p className="jk-modal-body">
              Every tool runs 100% in browser memory using HTML5 Canvas, Web Crypto, Web Audio, pdf-lib, pdf.js, and JSZip. Your files never leave your device, and no external APIs or uploads are used.
            </p>
            <p className="jk-modal-body" style={{ marginTop: 8 }}>
              Recent files, favorites, and saved drafts stay strictly inside your browser storage until you clear them in Settings.
            </p>
            <div className="jk-modal-actions">
              <button
                className="jk-btn-secondary"
                onClick={() => {
                  setLocalModalOpen(false);
                  navigate({ page: 'privacy' });
                }}
              >
                How it works →
              </button>
              <button className="jk-btn-primary" onClick={() => setLocalModalOpen(false)}>
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
