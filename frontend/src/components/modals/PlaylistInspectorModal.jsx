import React, { useState, useEffect } from 'react';
import {
  ListMusic, X, CheckSquare, Square,
  Download, User, AlertCircle
} from 'lucide-react';
import { fmtDuration } from '../../lib/formatters';

export default function PlaylistInspectorModal({
  isOpen,
  onClose,
  playlistData,
  isLoading,
  error,
  onDownloadSelected,
}) {
  const entries = playlistData?.entries || [];
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [rangeInput, setRangeInput] = useState('');
  const [format, setFormat] = useState('auto');
  const [downloadMode, setDownloadMode] = useState('individual'); // individual | bundle

  // Select all tracks by default when playlist loads
  useEffect(() => {
    if (entries.length > 0) {
      setSelectedIndices(new Set(entries.map((_, i) => i)));
    }
  }, [playlistData]);

  const toggleTrack = (index) => {
    const next = new Set(selectedIndices);
    if (next.has(index)) {
      next.delete(index);
    } else {
      next.add(index);
    }
    setSelectedIndices(next);
  };

  const selectAll = () => setSelectedIndices(new Set(entries.map((_, i) => i)));
  const deselectAll = () => setSelectedIndices(new Set());
  const invertSelection = () => {
    const next = new Set();
    entries.forEach((_, i) => {
      if (!selectedIndices.has(i)) next.add(i);
    });
    setSelectedIndices(next);
  };

  const applyRange = () => {
    if (!rangeInput.trim()) return;
    const parts = rangeInput.split(',').map((p) => p.trim());
    const next = new Set();

    parts.forEach((part) => {
      if (part.includes('-')) {
        const [start, end] = part.split('-').map((n) => parseInt(n.trim(), 10));
        if (!isNaN(start) && !isNaN(end)) {
          for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
            if (i >= 1 && i <= entries.length) next.add(i - 1);
          }
        }
      } else {
        const num = parseInt(part, 10);
        if (!isNaN(num) && num >= 1 && num <= entries.length) {
          next.add(num - 1);
        }
      }
    });

    setSelectedIndices(next);
  };

  const handleDownload = () => {
    const chosenTracks = entries.filter((_, i) => selectedIndices.has(i));
    if (!chosenTracks.length) return;

    onDownloadSelected({
      tracks: chosenTracks,
      playlistUrl: playlistData?.url,
      mode: downloadMode,
      format,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center p-4 animate-fade-in motion-reduce:animate-none">
      <div className="w-full max-w-4xl h-[85vh] bg-[var(--surface)] rounded-[12px] border border-[var(--border-strong)] flex flex-col overflow-hidden relative animate-scale-in motion-reduce:animate-none">
        {/* Header */}
        <div className="p-4 bg-[var(--surface-hover)] border-b border-[var(--border)] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <ListMusic className="w-4 h-4 text-[var(--text-2)] shrink-0" strokeWidth={1.5} />
            <div className="flex flex-col min-w-0">
              <h3 className="text-[length:var(--fs-md)] font-semibold text-[var(--text)] truncate" title={playlistData?.title || 'Inspecting playlist'}>
                {playlistData?.title || 'Inspecting playlist…'}
              </h3>
              <div className="flex items-center gap-2 text-[length:var(--fs-sm)] text-[var(--text-3)] font-mono tabular-nums">
                {playlistData?.uploader && (
                  <span className="flex items-center gap-1 font-sans">
                    <User className="w-3 h-3" strokeWidth={1.5} />
                    <span>{playlistData.uploader}</span>
                  </span>
                )}
                {playlistData?.uploader && <span>·</span>}
                <span>{entries.length} items</span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Toolbar & Selectors */}
        <div className="p-3 bg-[var(--surface)] border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-[length:var(--fs-sm)] shrink-0">
          {/* Quick Selection Buttons */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={selectAll}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] transition-colors"
            >
              Select all
            </button>
            <button
              onClick={deselectAll}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] transition-colors"
            >
              Deselect all
            </button>
            <button
              onClick={invertSelection}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] transition-colors"
            >
              Invert
            </button>
          </div>

          {/* Range Specifier */}
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-3)] text-[length:var(--fs-xs)] hidden sm:inline">Range:</span>
            <input
              type="text"
              value={rangeInput}
              onChange={(e) => setRangeInput(e.target.value)}
              placeholder="e.g. 1-5, 8, 12"
              className="h-7 w-28 px-2 rounded-[6px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] focus:outline-none focus:border-[var(--accent)] font-mono"
            />
            <button
              onClick={applyRange}
              className="h-7 px-2.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] border border-[var(--border)] text-[length:var(--fs-sm)] transition-colors"
            >
              Apply
            </button>
          </div>

          {/* Selected count chip */}
          <div className="px-2 py-0.5 rounded-[4px] bg-[var(--raised)] text-[var(--text-2)] border border-[var(--border)] font-mono tabular-nums font-medium text-[length:var(--fs-xs)]">
            {selectedIndices.size} of {entries.length} selected
          </div>
        </div>

        {/* Track List View */}
        <div className="flex-1 overflow-y-auto p-4 min-h-0">
          {isLoading ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 text-[var(--text-3)] gap-3">
              <div
                className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
                style={{ borderColor: 'var(--accent) transparent transparent transparent' }}
              />
              <span className="text-[length:var(--fs-sm)] font-mono">Loading playlist entries…</span>
            </div>
          ) : error ? (
            <div className="flex-1 flex flex-col items-center justify-center py-20 text-[var(--danger)] gap-3">
              <AlertCircle className="w-8 h-8" strokeWidth={1.5} />
              <span className="text-[length:var(--fs-sm)]">{error}</span>
            </div>
          ) : (
            <div className="rounded-[12px] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden bg-[var(--bg)]">
              {entries.map((track, i) => {
                const isSelected = selectedIndices.has(i);
                return (
                  <div
                    key={track.index || i}
                    onClick={() => toggleTrack(i)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 cursor-pointer select-none transition-colors ${
                      isSelected
                        ? 'bg-[var(--surface-hover)]'
                        : 'opacity-65 hover:opacity-100 hover:bg-[var(--surface-hover)]/50'
                    }`}
                  >
                    {/* Checkbox */}
                    <button
                      type="button"
                      className={`shrink-0 ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'}`}
                    >
                      {isSelected ? <CheckSquare className="w-4 h-4" strokeWidth={1.5} /> : <Square className="w-4 h-4" strokeWidth={1.5} />}
                    </button>

                    <span className="text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text-3)] w-6 text-right shrink-0">
                      #{track.index || i + 1}
                    </span>

                    {/* Thumbnail */}
                    {track.thumbnail && (
                      <img
                        src={track.thumbnail}
                        alt=""
                        className="w-12 h-8 rounded-[4px] object-cover bg-black shrink-0"
                      />
                    )}

                    {/* Title and Channel */}
                    <div className="flex-1 min-w-0 flex flex-col">
                      <span className="text-[length:var(--fs-base)] font-medium text-[var(--text)] truncate">{track.title}</span>
                      {track.uploader && <span className="text-[length:var(--fs-xs)] text-[var(--text-3)] truncate">{track.uploader}</span>}
                    </div>

                    {/* Duration */}
                    {track.duration && (
                      <span className="text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text-3)] shrink-0">
                        {fmtDuration(track.duration)}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-[var(--surface-hover)] border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            {/* Format choice */}
            <div className="flex items-center gap-1.5 text-[length:var(--fs-sm)] text-[var(--text-2)]">
              <span>Format:</span>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value)}
                className="h-8 px-2.5 rounded-[6px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
              >
                <option value="auto">Auto video</option>
                <option value="mp3">Audio (MP3)</option>
                <option value="m4a">Audio (M4A)</option>
              </select>
            </div>

            {/* Mode choice */}
            <div className="flex items-center gap-1.5 text-[length:var(--fs-sm)] text-[var(--text-2)]">
              <span>Download as:</span>
              <select
                value={downloadMode}
                onChange={(e) => setDownloadMode(e.target.value)}
                className="h-8 px-2.5 rounded-[6px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
              >
                <option value="individual">Separate items ({selectedIndices.size})</option>
                <option value="bundle">Bundled playlist</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="h-8 px-3.5 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] text-[length:var(--fs-sm)] font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDownload}
              disabled={selectedIndices.size === 0}
              className="h-8 px-4 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] text-[length:var(--fs-sm)] font-semibold hover:opacity-90 disabled:opacity-40 flex items-center gap-1.5 transition-opacity"
            >
              <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Queue <span className="font-mono tabular-nums">{selectedIndices.size}</span> items</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
