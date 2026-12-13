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
} from 'lucide-react';
import {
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
    if (route.page === 'home') return <span>Dashboard</span>;
    if (route.page === 'all-tools') return <span>All tools</span>;
    if (route.page === 'recent') return <span>Recent</span>;
    if (route.page === 'favorites') return <span>Favorites</span>;
    if (route.page === 'privacy') return <span>Privacy Center</span>;
    if (route.page === 'settings') return <span>Settings</span>;
    if (route.page === 'about') return <span>About</span>;
    if (route.page === 'blog') return <span>Blog</span>;
    if (route.page === 'contact') return <span>Contact</span>;
    if (route.page === 'category') {
      const cat = CATEGORY_MAP[route.categoryId];
      return (
        <span className="jk-crumbs">
          <button onClick={() => navigate({ page: 'all-tools' })}>Tools</button>
          <span>/</span>
          <strong>{cat?.name || route.categoryId}</strong>
        </span>
      );
    }
    if (route.page === 'tool') {
      const tool = TOOL_MAP[route.toolId];
      const cat = CATEGORY_MAP[tool?.category || route.categoryId];
      return (
        <span className="jk-crumbs">
          <button onClick={() => navigate({ page: 'category', categoryId: cat?.id })}>
            {cat?.name || 'Tools'}
          </button>
          <span>/</span>
          <strong>{tool?.name || route.toolId}</strong>
        </span>
      );
    }
    return <span>Dashboard</span>;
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
            className="jk-local-pill"
            onClick={() => setLocalModalOpen(true)}
            title="Local processing details"
          >
            <span className="jk-local-ring" />
            <span>{t(lang, 'localBadge')}</span>
          </button>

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
              This operation runs inside your browser. Your file is not uploaded. No account. Recent files and saved projects stay in this browser’s storage until you clear them.
            </p>
            <p className="jk-modal-body" style={{ marginTop: 8 }}>
              <strong>Cloud Exceptions:</strong> CutOutAI’s <em>AI Background Remover</em>, <em>Cloud PDF Converter</em>, and <em>HTTP Client</em> send requests only when you explicitly submit them.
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
