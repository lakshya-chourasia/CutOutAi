import React, { useState, useEffect, useCallback, useRef } from 'react';
import { CheckCircle2, Upload, X, ArrowRight } from 'lucide-react';
import './App.css';
import { TOOL_MAP, getToolsForKind } from './data/toolsCatalog';
import { storage, detectFileKind, detectTextKind, formatBytes, emitToast } from './utils/storage';
import { saveFileCopy, getFileCopy, makeFileKey, clearFileVault } from './utils/fileVault';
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

function parseHashRoute() {
  const hash = (window.location.hash || '').replace(/^#\/?/, '');
  if (!hash || hash === 'home') return { page: 'home' };
  const [page, id] = hash.split('/');
  if (page === 'tool' && id && TOOL_MAP[id]) {
    return { page: 'tool', toolId: id, categoryId: TOOL_MAP[id].category };
  }
  if (page === 'category' && id) {
    return { page: 'category', categoryId: id };
  }
  if (['all-tools', 'recent', 'favorites', 'privacy', 'settings', 'blog', 'contact', 'about'].includes(page)) {
    return { page };
  }
  return { page: 'home' };
}

function routeToHash(r) {
  if (!r || r.page === 'home') return '#home';
  if (r.page === 'tool' && r.toolId) return `#tool/${r.toolId}`;
  if (r.page === 'category' && r.categoryId) return `#category/${r.categoryId}`;
  return `#${r.page}`;
}

export default function App() {
  const [route, setRoute] = useState(() => parseHashRoute());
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

  // Global window drag-and-drop overlay
  const [globalDrag, setGlobalDrag] = useState(false);
  const [droppedChoice, setDroppedChoice] = useState(null);
  const dragDepthRef = useRef(0);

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
    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    const onToast = (e) => {
      const id = Date.now() + Math.random();
      setToasts((prev) => [...prev.slice(-3), { id, ...e.detail }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 2600);
    };
    window.addEventListener('cutoutai:toast', onToast);
    return () => window.removeEventListener('cutoutai:toast', onToast);
  }, []);

  const setSidebarCollapsed = useCallback((val) => {
    setSidebarCollapsedState(val);
    storage.setSidebarCollapsed(val);
  }, []);

  const recordFile = useCallback(async (file) => {
    if (!file) return;
    const kind = detectFileKind(file);
    let cached = false;
    const vaultId = makeFileKey(file.name, file.size);
    if (storage.getKeepCopies()) {
      cached = await saveFileCopy(file);
    }
    storage.addRecentFile({ name: file.name, size: file.size, type: file.type, kind, cached, vaultId });
    setRecentFiles(storage.getRecentFiles());
  }, []);

  const navigate = useCallback((nextRoute) => {
    setRoute(nextRoute);
    const nextHash = routeToHash(nextRoute);
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    setPendingFile(null);
    setPendingText(null);
    setStatusText('Ready');
    if (nextRoute.page === 'tool' && nextRoute.toolId) {
      storage.addRecentTool(nextRoute.toolId);
      setRecentTools(storage.getRecentTools());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUniversalDrop = useCallback((tool, file, text) => {
    if (!tool) return;
    const nextRoute = { page: 'tool', toolId: tool.id, categoryId: tool.category };
    setRoute(nextRoute);
    const nextHash = routeToHash(nextRoute);
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, '', nextHash);
    }
    setPendingFile(file || null);
    setPendingText(text || null);
    setDroppedChoice(null);
    storage.addRecentTool(tool.id);
    setRecentTools(storage.getRecentTools());
    if (file) recordFile(file);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [recordFile]);

  const sendToTool = useCallback((toolId, file, text) => {
    const tool = TOOL_MAP[toolId];
    if (!tool) return;
    handleUniversalDrop(tool, file, text);
    emitToast(`Sent to ${tool.name}`, 'success');
  }, [handleUniversalDrop]);

  const reopenCachedFile = useCallback(async (fileMeta, preferredToolId) => {
    const key = fileMeta.vaultId || makeFileKey(fileMeta.name, fileMeta.size);
    const file = await getFileCopy(key);
    if (!file) {
      emitToast('Cached copy not found — enable "Keep copies" in Settings to reopen files.', 'info');
      return;
    }
    const kind = detectFileKind(file);
    const matched = getToolsForKind(kind);
    const target = (preferredToolId && TOOL_MAP[preferredToolId]) || matched[0];
    if (target) {
      handleUniversalDrop(target, file, null);
    }
  }, [handleUniversalDrop]);

  // Global keyboard shortcuts (⌘K, /, ⌘B, ?, Esc, global ⌘V on Home)
  useEffect(() => {
    const isTyping = () => {
      const el = document.activeElement;
      return el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
    };
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSidebarCollapsed(!sidebarCollapsed);
      } else if (e.key === '/' && !isTyping() && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === '?' && !isTyping()) {
        e.preventDefault();
        setShortcutsOpen((o) => !o);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setShortcutsOpen(false);
        setMobileMenuOpen(false);
        setDroppedChoice(null);
      }
    };
    const onPaste = (e) => {
      if (isTyping() || route.page !== 'home') return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of items) {
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
              const kind = detectFileKind(file);
              setDroppedChoice({ file, kind, label: `${file.name} (${formatBytes(file.size)})`, tools: getToolsForKind(kind) });
              return;
            }
          }
        }
      }
      const text = e.clipboardData?.getData('text');
      if (text && text.trim()) {
        const kind = detectTextKind(text);
        setDroppedChoice({ text, kind, label: `Pasted ${kind.toUpperCase()} (${text.length} chars)`, tools: getToolsForKind(kind) });
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, [sidebarCollapsed, setSidebarCollapsed, route.page]);

  // Global window drag-and-drop
  useEffect(() => {
    const hasFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onDragEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setGlobalDrag(true);
    };
    const onDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setGlobalDrag(false);
    };
    const onDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setGlobalDrag(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      const kind = detectFileKind(file);
      const currentTool = route.page === 'tool' ? TOOL_MAP[route.toolId] : null;
      if (currentTool && (currentTool.accepts.includes(kind) || currentTool.accepts.includes('any'))) {
        handleUniversalDrop(currentTool, file, null);
        return;
      }
      setDroppedChoice({
        file,
        kind,
        label: `${file.name} (${formatBytes(file.size)})`,
        tools: getToolsForKind(kind),
      });
    };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [route, handleUniversalDrop]);

  const toggleFavorite = (toolId) => {
    const next = favorites.includes(toolId)
      ? favorites.filter((id) => id !== toolId)
      : [toolId, ...favorites];
    setFavorites(next);
    storage.setFavorites(next);
  };

  const setLang = (code) => {
    setLangState(code);
    storage.setLang(code);
  };

  const setSaveRecent = (val) => {
    setSaveRecentState(val);
    storage.setSaveRecent(val);
  };

  const setKeepCopies = async (val) => {
    setKeepCopiesState(val);
    storage.setKeepCopies(val);
    if (!val) await clearFileVault();
  };

  const eraseAll = async () => {
    storage.eraseAllLocalData();
    await clearFileVault();
    setFavorites([]);
    setRecentTools([]);
    setRecentFiles([]);
    emitToast('All local browser data erased', 'success');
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
              onReopenFile={reopenCachedFile}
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
              onReopenFile={reopenCachedFile}
              onClearTools={() => { storage.clearRecentTools(); setRecentTools([]); }}
              onClearFiles={async () => { storage.clearRecentFiles(); await clearFileVault(); setRecentFiles([]); }}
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
              onClearRecentFiles={async () => { storage.clearRecentFiles(); await clearFileVault(); setRecentFiles([]); }}
              onEraseAll={eraseAll}
              navigate={navigate}
            />
          )}

          {route.page === 'blog' && <BlogView />}
          {route.page === 'contact' && <ContactView navigate={navigate} />}
          {route.page === 'about' && <AboutView />}

          {route.page === 'tool' && activeTool && (
            <ToolShell key={activeTool.id}
              tool={activeTool}
              isFavorite={favorites.includes(activeTool.id)}
              onToggleFavorite={toggleFavorite}
              navigate={navigate}
              lang={lang}
              statusText={statusText}
            >
              <ToolRenderer
                key={`${activeTool.id}-${pendingFile ? `${pendingFile.name}-${pendingFile.size}` : ''}-${pendingText ? pendingText.length : ''}`}
                tool={activeTool}
                initialFile={pendingFile}
                initialText={pendingText}
                onFileRecord={recordFile}
                onStatus={setStatusText}
                onSendToTool={sendToTool}
              />
            </ToolShell>
          )}
        </main>
      </div>

      {globalDrag && (
        <div className="jk-global-drop-overlay" aria-live="polite">
          <div className="jk-global-drop-box">
            <Upload size={34} />
            <h2>Drop file anywhere</h2>
            <p>We’ll detect the format and open matching local tools — nothing leaves your device.</p>
          </div>
        </div>
      )}

      {droppedChoice && (
        <div className="jk-modal-backdrop" onClick={() => setDroppedChoice(null)}>
          <div className="jk-modal-card" style={{ maxWidth: 540 }} onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <div>
                <h3>Open {droppedChoice.kind.toUpperCase()} with…</h3>
                <p className="jk-muted">{droppedChoice.label}</p>
              </div>
              <button className="jk-icon-btn" onClick={() => setDroppedChoice(null)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="jk-result-list" style={{ maxHeight: 320, overflowY: 'auto' }}>
              {droppedChoice.tools.slice(0, 12).map((tool) => (
                <button
                  key={tool.id}
                  className="jk-mini-row"
                  onClick={() => handleUniversalDrop(tool, droppedChoice.file, droppedChoice.text)}
                >
                  <span><strong>{tool.name}</strong> — <span className="jk-muted">{tool.desc}</span></span>
                  <ArrowRight size={14} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {searchOpen && (
        <CommandPalette
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          navigate={navigate}
          lang={lang}
          recentFiles={recentFiles}
          recentTools={recentTools}
          favorites={favorites}
          theme={theme}
          onToggleTheme={() => setThemeState(theme === 'dark' ? 'light' : 'dark')}
          onOpenShortcuts={() => { setSearchOpen(false); setShortcutsOpen(true); }}
          onReopenFile={reopenCachedFile}
        />
      )}

      {shortcutsOpen && (
        <div className="jk-modal-backdrop" onClick={() => setShortcutsOpen(false)}>
          <div className="jk-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="jk-modal-head">
              <h3>Keyboard Shortcuts</h3>
              <button className="jk-icon-btn" onClick={() => setShortcutsOpen(false)} aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="jk-result-list">
              <div className="jk-result-row"><span>Open Command Palette</span><kbd className="jk-kbd">⌘K / Ctrl+K / /</kbd></div>
              <div className="jk-result-row"><span>Toggle Sidebar</span><kbd className="jk-kbd">⌘B / Ctrl+B</kbd></div>
              <div className="jk-result-row"><span>Paste File / Text on Home</span><kbd className="jk-kbd">⌘V / Ctrl+V</kbd></div>
              <div className="jk-result-row"><span>Drop Any File Anywhere</span><kbd className="jk-kbd">Drag &amp; Drop</kbd></div>
              <div className="jk-result-row"><span>Show Shortcuts</span><kbd className="jk-kbd">?</kbd></div>
              <div className="jk-result-row"><span>Navigate Search Results</span><kbd className="jk-kbd">↑ ↓ ↵ Esc</kbd></div>
            </div>
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div className="jk-toast-stack">
          {toasts.map((toast) => (
            <div key={toast.id} className="jk-toast">
              <CheckCircle2 size={15} className="jk-toast-icon" />
              <span>{toast.message}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
