import React from 'react';
import { Folder } from 'lucide-react';
import { api } from '../lib/api';

import novadropIcon from '../assets/novadrop-icon.png';

const ACCENT_OPTIONS = [
  { id: 'violet', label: 'Violet Glow', color: '#8e80ff' },
  { id: 'emerald', label: 'Emerald Mint', color: '#00e599' },
  { id: 'ocean', label: 'Ocean Blue', color: '#38bdf8' },
  { id: 'amber', label: 'Solar Amber', color: '#f59e0b' },
  { id: 'rose', label: 'Crimson Rose', color: '#f43f5e' },
];

export default function HeaderBar({ currentView, themeAccent, setThemeAccent, outputDir, runningCount }) {
  const titles = {
    home: 'Home',
    explore: 'Explore',
    downloader: 'Downloads',
    library: 'Library',
    settings: 'Settings',
  };

  const handleOpenFolder = () => {
    if (outputDir) {
      api.openOutputFolder(outputDir);
    }
  };

  return (
    <header className="h-13 bg-[var(--bg-titlebar)] border-b border-[var(--border)] px-5 flex items-center justify-between shrink-0 select-none z-10">
      {/* View Title & Active Indicator */}
      <div className="flex items-center gap-3">
        <h1 className="text-[length:var(--fs-base)] font-semibold tracking-wide text-[var(--text)] flex items-center gap-2">
          <span>{titles[currentView] || 'NovaDrop'}</span>
        </h1>
        {runningCount > 0 && (
          <span className="px-2 py-0.5 text-[length:var(--fs-2xs)] font-semibold tracking-wide bg-[var(--acc-dim)] text-[var(--accent)] border border-[var(--border)] rounded-[6px]">
            {runningCount} downloading
          </span>
        )}
      </div>

      {/* Header Actions & Profile */}
      <div className="flex items-center gap-3">
        {/* Open Output Folder */}
        <button
          onClick={handleOpenFolder}
          className="h-7 px-2 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] text-[length:var(--fs-sm)] flex items-center gap-1.5 transition-colors active:scale-[0.97] duration-150"
          title={`Open output directory: ${outputDir || 'Downloads'}`}
        >
          <Folder className="w-3.5 h-3.5 text-[var(--text-3)]" strokeWidth={1.5} />
          <span className="hidden sm:inline">Folder</span>
        </button>

        {/* Quick Accent Selector */}
        <div className="flex items-center bg-surface-2 border border-border-subtle rounded-lg p-0.5 gap-0.5">
          {ACCENT_OPTIONS.map((theme) => (
            <button
              key={theme.id}
              onClick={() => setThemeAccent(theme.id)}
              className="w-6 h-6 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-full transition-transform active:scale-[0.97] duration-150 group"
              title={`Switch to ${theme.label} theme`}
              aria-label={`Switch to ${theme.label} theme`}
            >
              <span
                className={`w-3.5 h-3.5 rounded-full transition-transform ${
                  themeAccent === theme.id ? 'scale-125 ring-2 ring-white/70' : 'opacity-60 group-hover:opacity-100 group-hover:scale-110'
                }`}
                style={{ backgroundColor: theme.color }}
              />
            </button>
          ))}
        </div>

        {/* Brand Icon Circle */}
        <div
          className="w-7 h-7 rounded-full overflow-hidden border border-white/10 bg-surface-3 flex items-center justify-center cursor-default  select-none"
          title="NovaDrop"
        >
          <img src={novadropIcon} alt="NovaDrop" className="w-full h-full object-contain" />
        </div>
      </div>
    </header>
  );
}
