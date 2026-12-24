import React, { useState, useEffect } from 'react';
import { Home, Download, Library, Compass, Settings, Moon, Menu } from 'lucide-react';
import novadropIcon from '../assets/novadrop-icon.png';
import { api } from '../lib/api';

export default function NavigationRail({ currentView, setView, activeCount, libraryCount, nightOwlEnabled, hasUpdate }) {
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1200
  );
  const [manualCollapsed, setManualCollapsed] = useState(null); // null = follow auto, boolean = user override
  const [appVersion, setAppVersion] = useState(null);

  useEffect(() => {
    let mounted = true;
    api.getAppInfo().then((info) => {
      if (mounted && info?.version) {
        setAppVersion(info.version);
      }
    }).catch(() => {
      if (mounted) setAppVersion(null);
    });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auto-collapse below 860px (matches existing breakpoint)
  const isAutoCollapsed = windowWidth < 860;
  const isCollapsed = manualCollapsed !== null ? manualCollapsed : isAutoCollapsed;

  const toggleCollapsed = () => {
    setManualCollapsed((prev) => (prev !== null ? !prev : !isAutoCollapsed));
  };

  const mainNavItems = [
    { id: 'home',       label: 'Home',      icon: Home },
    { id: 'explore',    label: 'Explore',   icon: Compass },
    { id: 'downloader', label: 'Downloads', icon: Download, badge: activeCount },
    { id: 'library',    label: 'Library',   icon: Library,  badge: libraryCount },
  ];

  const settingsItem = { id: 'settings', label: 'Settings', icon: Settings, hasDot: hasUpdate };

  const handleNavClick = (id) => {
    setView(id);
  };

  const renderNavItem = (item) => {
    const Icon = item.icon;
    const isActive = currentView === item.id;
    const isSettings = item.id === 'settings';

    // Icon colour: accent when active, text-3 at rest, text-2 on hover
    const iconColour = isActive
      ? 'text-[var(--accent)]'
      : 'text-[var(--text-3)] group-hover:text-[var(--text-2)]';

    // Label colour
    const labelColour = isActive
      ? 'text-[var(--text)]'
      : 'text-[var(--text-2)] group-hover:text-[var(--text)]';

    // Row background: surface-hover when active, transparent at rest
    const rowBg = isActive
      ? 'bg-[var(--surface-hover)]'
      : 'hover:bg-[var(--surface-hover)]';

    if (isCollapsed) {
      return (
        <button
          key={item.id}
          onClick={() => handleNavClick(item.id)}
          title={item.label}
          aria-label={item.label}
          className={`relative w-9 h-9 mx-auto rounded-[6px] flex items-center justify-center group
            transition-colors duration-150 active:scale-[0.97] border border-transparent
            ${rowBg} ${iconColour}`}
        >
          {/* 2px left-edge active bar */}
          {isActive && (
            <span
              aria-hidden="true"
              className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-r-[2px] bg-[var(--accent)]"
            />
          )}

          <span className={`w-4 h-4 flex items-center justify-center shrink-0 ${
            isSettings ? 'nav-gear-icon' : ''
          } ${iconColour}`}>
            <Icon className="w-3.5 h-3.5 block shrink-0" strokeWidth={1.5} />
          </span>

          {/* Badge or update dot */}
          {Boolean(item.badge) && item.badge > 0 ? (
            <span
              className={`absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1
                text-[length:var(--fs-2xs)] font-['Geist_Mono'] font-medium tabular-nums rounded-[4px]
                flex items-center justify-center border
                ${isActive
                  ? 'bg-[var(--accent)] text-[var(--on-accent)] border-transparent'
                  : 'bg-[var(--raised)] text-[var(--text-2)] border-[var(--border-strong)]'
                }`}
            >
              {item.badge > 99 ? '99+' : item.badge}
            </span>
          ) : item.hasDot ? (
            <span
              aria-label="Update available"
              className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400"
            />
          ) : null}
        </button>
      );
    }

    // Expanded mode
    return (
      <button
        key={item.id}
        onClick={() => handleNavClick(item.id)}
        title={item.label}
        aria-label={item.label}
        className={`relative w-full h-10 pl-3 pr-2.5 rounded-[6px] flex items-center justify-between
          group transition-colors duration-150 active:scale-[0.97] border border-transparent
          ${rowBg}`}
      >
        {/* 2px left-edge active bar */}
        {isActive && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-5 rounded-r-[2px] bg-[var(--accent)]"
          />
        )}

        <div className="flex items-center gap-3 min-w-0">
          <span className={`w-5 h-5 flex items-center justify-center shrink-0 ${
            isSettings ? 'nav-gear-icon' : ''
          } ${iconColour}`}>
            <Icon className="w-4 h-4 block shrink-0" strokeWidth={1.5} />
          </span>
          <span className={`text-[length:var(--fs-base)] font-medium select-none truncate transition-colors duration-150 ${labelColour}`}>
            {item.label}
          </span>
        </div>

        {/* Badge or update dot */}
        {Boolean(item.badge) && item.badge > 0 ? (
          <span
            className={`min-w-[18px] h-[18px] px-1.5
              text-[length:var(--fs-2xs)] font-['Geist_Mono'] font-medium tabular-nums rounded-[4px]
              flex items-center justify-center shrink-0 border
              ${isActive
                ? 'bg-[var(--accent)] text-[var(--on-accent)] border-transparent'
                : 'bg-[var(--raised)] text-[var(--text-2)] border-[var(--border-strong)]'
              }`}
          >
            {item.badge > 99 ? '99+' : item.badge}
          </span>
        ) : item.hasDot ? (
          <span
            aria-label="Update available"
            className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
          />
        ) : null}
      </button>
    );
  };

  return (
    <>
      {/* Gear hover rotation — CSS transition approach (spec: 90deg, 300ms, ease-out) */}
      <style>{`
        .nav-gear-icon {
          transition: transform 300ms cubic-bezier(0.23, 1, 0.32, 1);
        }
        button:hover .nav-gear-icon,
        button:focus-visible .nav-gear-icon {
          transform: rotate(90deg);
        }
        @media (prefers-reduced-motion: reduce) {
          .nav-gear-icon {
            transition: none;
          }
          button:hover .nav-gear-icon,
          button:focus-visible .nav-gear-icon {
            transform: none;
          }
        }
      `}</style>

      <aside
        style={{
          width: isCollapsed ? '56px' : '208px',
          backgroundColor: 'var(--bg-sidebar)',
          transition: 'width 300ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
        className="border-r border-[var(--border)] flex flex-col py-3 select-none shrink-0 z-20 overflow-hidden"
      >
        {/* Header: brand logo (expanded) or hamburger only (collapsed) */}
        {isCollapsed ? (
          <div className="flex flex-col items-center mb-3 px-2">
            <button
              onClick={toggleCollapsed}
              className="w-9 h-9 rounded-[6px] flex items-center justify-center
                text-[var(--text-3)] hover:text-[var(--text-2)] hover:bg-[var(--surface-hover)]
                transition-colors duration-150 active:scale-[0.97] cursor-pointer"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <Menu className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-3 mb-4">
            <button
              className="flex items-center gap-2 cursor-pointer group min-w-0 bg-transparent border-0 p-0"
              onClick={() => handleNavClick('home')}
              title="NovaDrop home"
              aria-label="NovaDrop home"
            >
              <div className="w-7 h-7 rounded-[6px] overflow-hidden flex items-center justify-center shrink-0
                transition-transform duration-200 ease-out group-hover:scale-105">
                <img
                  src={novadropIcon}
                  alt="NovaDrop"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex flex-col min-w-0">
                <span className="text-[length:var(--fs-base)] font-semibold leading-none text-[var(--text)] tracking-tight">
                  Nova<span className="text-[var(--accent)]">Drop</span>
                </span>
                <span className="text-[length:var(--fs-2xs)] text-[var(--text-3)] font-normal leading-none mt-0.5 truncate">
                  Media downloader
                </span>
              </div>
            </button>

            <button
              onClick={toggleCollapsed}
              className="w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0
                text-[var(--text-3)] hover:text-[var(--text-2)] hover:bg-[var(--surface-hover)]
                transition-colors duration-150 active:scale-[0.97] cursor-pointer"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <Menu className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}

        {/* Primary nav */}
        <nav
          aria-label="Main navigation"
          className={`flex-1 flex flex-col gap-0.5 w-full ${isCollapsed ? 'px-2' : 'px-2'}`}
        >
          {mainNavItems.map((item) => renderNavItem(item))}
        </nav>

        {/* Footer: Settings + status */}
        <div className={`mt-auto flex flex-col gap-0.5 w-full pt-2 border-t border-[var(--border)] ${isCollapsed ? 'px-2' : 'px-2'}`}>
          {renderNavItem(settingsItem)}

          {/* Version + night-owl indicator */}
          {!isCollapsed && (appVersion || nightOwlEnabled) && (
            <div className="flex items-center gap-2 px-1 pt-2 pb-0.5">
              {nightOwlEnabled && (
                <div
                  title="Night-owl scheduler active"
                  className="flex items-center gap-1 text-[var(--text-3)]"
                >
                  <Moon className="w-3 h-3 shrink-0" strokeWidth={1.5} />
                </div>
              )}
              {appVersion && (
                <span className="text-[length:var(--fs-2xs)] font-['Geist_Mono'] text-[var(--text-3)] tabular-nums">
                  v{appVersion}
                </span>
              )}
            </div>
          )}

          {/* Collapsed: night-owl only (no version — no space) */}
          {isCollapsed && nightOwlEnabled && (
            <div
              title="Night-owl scheduler active"
              className="w-9 h-7 mx-auto flex items-center justify-center text-[var(--text-3)] mt-1"
            >
              <Moon className="w-3 h-3" strokeWidth={1.5} />
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
