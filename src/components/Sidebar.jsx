import React, { useState } from 'react';
import {
  Home,
  LayoutGrid,
  Clock,
  Star,
  Search,
  ChevronRight,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  Info,
  Wand2,
  Mail,
  Shield,
  Settings,
  X,
} from 'lucide-react';
import { CATEGORIES, TOOLS, t } from '../data/toolsCatalog';
import CategoryIcon from './CategoryIcon';

export default function Sidebar({
  route,
  navigate,
  collapsed,
  setCollapsed,
  mobileOpen,
  setMobileOpen,
  onOpenSearch,
  lang,
  favoritesCount,
  recentCount,
}) {
  const [expandedCat, setExpandedCat] = useState(null);

  const go = (nextRoute) => {
    navigate(nextRoute);
    setMobileOpen(false);
  };

  const toggleCat = (catId, e) => {
    e.stopPropagation();
    setExpandedCat((prev) => (prev === catId ? null : catId));
  };

  const getCategoryTools = (catId) =>
    TOOLS.filter((tool) => tool.category === catId);

  return (
    <>
      {mobileOpen && (
        <div className="sidebar-backdrop" onClick={() => setMobileOpen(false)} />
      )}
      <aside
        className={`jk-sidebar ${collapsed ? 'is-collapsed' : ''} ${mobileOpen ? 'is-mobile-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="jk-sidebar-top">
          <button
            className="jk-brand"
            onClick={() => go({ page: 'home' })}
            title="CutOutAI Home"
          >
            <span className="jk-mosaic-logo" aria-hidden="true">
              <i style={{ background: '#9eb0f0' }} />
              <i style={{ background: '#e8a298' }} />
              <i style={{ background: '#ecd179' }} />
              <i style={{ background: '#9fd8b9' }} />
            </span>
            {!collapsed && <span className="jk-brand-text">CUTOUT AI</span>}
          </button>
          <div className="jk-sidebar-top-actions">
            {!collapsed && (
              <button
                className="jk-icon-btn desktop-only"
                onClick={() => setCollapsed(true)}
                title="Collapse sidebar (⌘B)"
              >
                <PanelLeftClose size={16} />
              </button>
            )}
            <button
              className="jk-icon-btn mobile-only"
              onClick={() => setMobileOpen(false)}
              title="Close menu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="jk-sidebar-search-wrap">
          {collapsed && (
            <button
              className="jk-rail-toggle-btn desktop-only"
              onClick={() => setCollapsed(false)}
              title="Expand sidebar (⌘B)"
            >
              <PanelLeftOpen size={16} />
            </button>
          )}
          <button className="jk-search-trigger" onClick={onOpenSearch} title="Search everything (⌘K)">
            <Search size={15} />
            {!collapsed && (
              <>
                <span className="jk-search-label">Search everything</span>
                <kbd className="jk-kbd">⌘</kbd>
                <kbd className="jk-kbd">K</kbd>
              </>
            )}
          </button>
        </div>

        <div className="jk-sidebar-scroll">
          {!collapsed && (
            <>
              <nav className="jk-nav-group">
                <button
                  className={`jk-nav-item ${route.page === 'home' ? 'is-active' : ''}`}
                  onClick={() => go({ page: 'home' })}
                  title={t(lang, 'home')}
                >
                  <Home size={16} />
                  <span>{t(lang, 'home')}</span>
                </button>
                <button
                  className={`jk-nav-item ${route.page === 'all-tools' ? 'is-active' : ''}`}
                  onClick={() => go({ page: 'all-tools' })}
                  title={t(lang, 'allTools')}
                >
                  <LayoutGrid size={16} />
                  <span>{t(lang, 'allTools')}</span>
                  <span className="jk-count-pill">{TOOLS.length}</span>
                </button>
                <button
                  className={`jk-nav-item ${route.page === 'about' ? 'is-active' : ''}`}
                  onClick={() => go({ page: 'about' })}
                  title={t(lang, 'about')}
                >
                  <Info size={16} />
                  <span>{t(lang, 'about')}</span>
                </button>
                <button
                  className={`jk-nav-item ${route.page === 'recent' ? 'is-active' : ''}`}
                  onClick={() => go({ page: 'recent' })}
                  title={t(lang, 'recent')}
                >
                  <Clock size={16} />
                  <span>{t(lang, 'recent')}</span>
                  {recentCount > 0 && <span className="jk-count-pill">{recentCount}</span>}
                </button>
                <button
                  className={`jk-nav-item ${route.page === 'favorites' ? 'is-active' : ''}`}
                  onClick={() => go({ page: 'favorites' })}
                  title={t(lang, 'favorites')}
                >
                  <Star size={16} />
                  <span>{t(lang, 'favorites')}</span>
                  {favoritesCount > 0 && <span className="jk-count-pill">{favoritesCount}</span>}
                </button>
              </nav>

              <div className="jk-nav-section-label">Tools</div>
            </>
          )}

          <nav className="jk-nav-group jk-cat-nav-group">
            {CATEGORIES.map((cat) => {
              const catTools = getCategoryTools(cat.id);
              const isActive =
                (route.page === 'category' && route.categoryId === cat.id) ||
                (route.page === 'tool' && route.categoryId === cat.id);
              const isOpen = expandedCat === cat.id;

              return (
                <div key={cat.id} className="jk-cat-block" data-cat={cat.id}>
                  <div
                    className={`jk-nav-item jk-cat-item ${isActive ? 'is-active' : ''}`}
                    onClick={() => go({ page: 'category', categoryId: cat.id })}
                    role="button"
                    tabIndex={0}
                    title={`${cat.name} (${catTools.length} tools)`}
                    onKeyDown={(e) => e.key === 'Enter' && go({ page: 'category', categoryId: cat.id })}
                  >
                    <span className="jk-cat-tile">
                      <CategoryIcon categoryId={cat.id} size={collapsed ? 16 : 13} />
                    </span>
                    {!collapsed && (
                      <>
                        <span className="jk-cat-name">{cat.name}</span>
                        <span className="jk-cat-count">{catTools.length}</span>
                        <button
                          className="jk-chevron-btn"
                          onClick={(e) => toggleCat(cat.id, e)}
                          aria-label={`Expand ${cat.name}`}
                        >
                          {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                        </button>
                      </>
                    )}
                  </div>
                  {!collapsed && isOpen && (
                    <div className="jk-cat-submenu">
                      {catTools.slice(0, 4).map((tool) => (
                        <button
                          key={tool.id}
                          className={`jk-sub-item ${route.toolId === tool.id ? 'is-active' : ''}`}
                          onClick={() => go({ page: 'tool', toolId: tool.id, categoryId: tool.category })}
                        >
                          {tool.name}
                        </button>
                      ))}
                      <button
                        className="jk-sub-item jk-sub-all"
                        onClick={() => go({ page: 'category', categoryId: cat.id })}
                      >
                        All {catTools.length} →
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div className="jk-sidebar-footer">
          <button
            className="jk-yellow-cta"
            onClick={() => go({ page: 'tool', toolId: 'ai-bg-remover', categoryId: 'images' })}
            title="Background Remover Studio"
          >
            <Wand2 size={16} />
            {!collapsed && <span>Bg Remover Studio</span>}
          </button>
          {collapsed ? (
            <div className="jk-rail-footer-icons">
              <button
                className={`jk-icon-btn ${route.page === 'contact' ? 'is-active' : ''}`}
                onClick={() => go({ page: 'contact' })}
                title={t(lang, 'contact')}
              >
                <Mail size={16} />
              </button>
              <button
                className={`jk-icon-btn ${route.page === 'privacy' ? 'is-active' : ''}`}
                onClick={() => go({ page: 'privacy' })}
                title={t(lang, 'privacy')}
              >
                <Shield size={16} />
              </button>
              <button
                className={`jk-icon-btn ${route.page === 'settings' ? 'is-active' : ''}`}
                onClick={() => go({ page: 'settings' })}
                title={t(lang, 'settings')}
              >
                <Settings size={16} />
              </button>
            </div>
          ) : (
            <div className="jk-footer-links-mini">
              <button onClick={() => go({ page: 'blog' })}>{t(lang, 'blog')}</button>
              <button onClick={() => go({ page: 'contact' })}>{t(lang, 'contact')}</button>
              <button onClick={() => go({ page: 'privacy' })}>{t(lang, 'privacy')}</button>
              <button onClick={() => go({ page: 'settings' })}>{t(lang, 'settings')}</button>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
