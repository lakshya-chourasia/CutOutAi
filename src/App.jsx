import React, { useState, useEffect, useCallback } from 'react';
import './App.css';
import { TOOL_MAP } from './data/toolsCatalog';
import { storage } from './utils/storage';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import CommandPalette from './components/CommandPalette';
import ToolShell from './components/ToolShell';
import ToolRenderer from './tools/ToolRenderer';
import {
  HomeView,
  ToolsDirectoryView,
  RecentView,
  FavoritesView,
  PrivacyView,
  SettingsView,
  BlogView,
  ContactView,
  AboutView,
} from './components/WorkspaceViews';

export default function App() {
  const [route, setRoute] = useState({ page: 'home' });
  const [theme, setThemeState] = useState(() => storage.getTheme());
  const [lang, setLangState] = useState(() => storage.getLang());
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => storage.getSidebarCollapsed());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toasts, setToasts] = useState([]);

  const [favorites, setFavorites] = useState(() => storage.getFavorites());
  const [recentTools, setRecentTools] = useState(() => storage.getRecentTools());
  const [recentFiles, setRecentFiles] = useState(() => storage.getRecentFiles());
  const [saveRecent, setSaveRecentState] = useState(() => storage.getSaveRecent());
  const [keepCopies, setKeepCopiesState] = useState(() => storage.getKeepCopies());

  const [pendingFile, setPendingFile] = useState(null);
  const [pendingText, setPendingText] = useState(null);
  const [statusText, setStatusText] = useState('Ready');

  useEffect(() => {
    const resolved =
      theme === 'system'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light'
        : theme;
    document.documentElement.setAttribute('data-theme', resolved);
    storage.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('dir', lang === 'ar' || lang === 'ur' ? 'rtl' : 'ltr');
  }, [lang]);

  useEffect(() => {
    const onToast = (e) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, ...e.detail }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 2600);
    };
    window.addEventListener('cutoutai:toast', onToast);
    return () => window.removeEventListener('cutoutai:toast', onToast);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (e.key === '?' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setShortcutsOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const navigate = (nextRoute) => {
    setRoute(nextRoute);
    setPendingFile(null);
    setPendingText(null);
    setStatusText('Ready');
    if (nextRoute.page === 'tool' && nextRoute.toolId) {
      storage.addRecentTool(nextRoute.toolId);
      setRecentTools(storage.getRecentTools());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUniversalDrop = (tool, file, text) => {
    setRoute({ page: 'tool', toolId: tool.id, categoryId: tool.category });
    setPendingFile(file || null);
    setPendingText(text || null);
    storage.addRecentTool(tool.id);
    setRecentTools(storage.getRecentTools());
    if (file) {
      storage.addRecentFile({ name: file.name, size: file.size, type: file.type });
      setRecentFiles(storage.getRecentFiles());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleFavorite = (toolId) => {
    const next = favorites.includes(toolId)
      ? favorites.filter((id) => id !== toolId)
      : [toolId, ...favorites];
    setFavorites(next);
    storage.setFavorites(next);
  };

  const recordFile = useCallback((file) => {
    if (!file) return;
    storage.addRecentFile({ name: file.name, size: file.size, type: file.type });
    setRecentFiles(storage.getRecentFiles());
  }, []);

  const setLang = (code) => {
    setLangState(code);
    storage.setLang(code);
  };

  const setSidebarCollapsed = (val) => {
    setSidebarCollapsedState(val);
    storage.setSidebarCollapsed(val);
  };

  const setSaveRecent = (val) => {
    setSaveRecentState(val);
    storage.setSaveRecent(val);
  };

  const setKeepCopies = (val) => {
    setKeepCopiesState(val);
    storage.setKeepCopies(val);
  };

  const eraseAll = () => {
    storage.eraseAllLocalData();
    setFavorites([]);
    setRecentTools([]);
    setRecentFiles([]);
  };

  const activeTool = route.page === 'tool' ? TOOL_MAP[route.toolId] : null;

  return (
    <div className="jk-shell">
      <Sidebar
        route={route}
        navigate={navigate}
        collapsed={sidebarCollapsed}
        setCollapsed={setSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        setMobileOpen={setMobileMenuOpen}
        onOpenSearch={() => setSearchOpen(true)}
        lang={lang}
        favoritesCount={favorites.length}
        recentCount={recentTools.length}
      />

      <div className="jk-main-col">
        <Header
          route={route}
          navigate={navigate}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          lang={lang}
          setLang={setLang}
          theme={theme}
          setTheme={setThemeState}
        />

        <main className="jk-workspace">
          {route.page === 'home' && (
            <HomeView
              navigate={navigate}
              lang={lang}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              recentTools={recentTools}
              recentFiles={recentFiles}
              onUniversalDrop={handleUniversalDrop}
            />
          )}

          {route.page === 'all-tools' && (
            <ToolsDirectoryView
              navigate={navigate}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
            />
          )}

          {route.page === 'category' && (
            <ToolsDirectoryView
              categoryId={route.categoryId}
              navigate={navigate}
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
            />
          )}

          {route.page === 'recent' && (
            <RecentView
              recentTools={recentTools}
              recentFiles={recentFiles}
              navigate={navigate}
              onClearTools={() => { storage.clearRecentTools(); setRecentTools([]); }}
              onClearFiles={() => { storage.clearRecentFiles(); setRecentFiles([]); }}
            />
          )}

          {route.page === 'favorites' && (
            <FavoritesView
              favorites={favorites}
              onToggleFavorite={toggleFavorite}
              navigate={navigate}
            />
          )}

          {route.page === 'privacy' && <PrivacyView onEraseAll={eraseAll} />}

          {route.page === 'settings' && (
            <SettingsView
              theme={theme}
              setTheme={setThemeState}
              saveRecent={saveRecent}
              setSaveRecent={setSaveRecent}
              keepCopies={keepCopies}
              setKeepCopies={setKeepCopies}
              sidebarCollapsed={sidebarCollapsed}
              setSidebarCollapsed={setSidebarCollapsed}
              onClearRecentTools={() => { storage.clearRecentTools(); setRecentTools([]); }}
              onClearRecentFiles={() => { storage.clearRecentFiles(); setRecentFiles([]); }}
              onEraseAll={eraseAll}
              navigate={navigate}
            />
          )}

          {route.page === 'blog' && <BlogView />}
          {route.page === 'contact' && <ContactView navigate={navigate} />}
          {route.page === 'about' && <AboutView />}

          {route.page === 'tool' && activeTool && (
            <ToolShell
              tool={activeTool}
              isFavorite={favorites.includes(activeTool.id)}
              onToggleFavorite={toggleFavorite}
              navigate={navigate}
              lang={lang}
              statusText={statusText}
            >
              <ToolRenderer
                key={`${activeTool.id}-${pendingFile ? `${pendingFile.name}-${pendingFile.size}` : ''}`}
                tool={activeTool}
                initialFile={pendingFile}
                initialText={pendingText}
                onFileRecord={recordFile}
                onStatus={setStatusText}
              />
            </ToolShell>
          )}
        </main>
      </div>

      {searchOpen && (
        <CommandPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          navigate={navigate}
          lang={lang}
          recentFiles={recentFiles}
        />
      )}

      {shortcutsOpen && (
        <div className="jk-modal-backdrop" onClick={() => setShortcutsOpen(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <h3>Keyboard Shortcuts</h3>
              <button className="jk-icon-btn" onClick={() => setShortcutsOpen(false)}>✕</button>
            </div>
            <div className="jk-result-list">
              <div className="jk-result-row"><span>Open Command Palette</span><kbd className="jk-kbd">⌘K / Ctrl+K</kbd></div>
              <div className="jk-result-row"><span>Show Shortcuts</span><kbd className="jk-kbd">?</kbd></div>
              <div className="jk-result-row"><span>Paste File / Text on Dropzone</span><kbd className="jk-kbd">⌘V / Ctrl+V</kbd></div>
              <div className="jk-result-row"><span>Navigate Search Results</span><kbd className="jk-kbd">↑ ↓ ↵ Esc</kbd></div>
            </div>
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="jk-toast-stack">
          {toasts.map((toast) => (
            <div key={toast.id} className="jk-toast">
              <span className="jk-green-dot" />
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
