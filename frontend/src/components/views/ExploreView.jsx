import React, { useState, useEffect, useRef } from 'react';
import {
  Search, Compass, Download, AlertCircle,
  ExternalLink, Film, Music, X, Check, ShieldCheck, ArrowRight,
  Zap,
} from 'lucide-react';
import {
  fmtViews, fmtDuration,
  isLikelyUrl, normalizeUrl,
} from '../../lib/formatters';
import { api } from '../../lib/api';

// FORMAT_PRESETS — 'auto' now uses Zap instead of Sparkles (spec: remove AI icons)
const FORMAT_PRESETS = [
  { id: 'video-best', type: 'video', format: 'best',  quality: 'best', label: 'Best video',    sub: 'Highest resolution available (MP4)', icon: Film },
  { id: 'video-1080', type: 'video', format: '1080p', quality: '1080', label: '1080p HD',       sub: 'Standard full HD (MP4)',              icon: Film },
  { id: 'audio-mp3',  type: 'audio', format: 'mp3',   quality: 'best', label: 'MP3 audio',      sub: '320 kbps high quality',               icon: Music },
  { id: 'audio-m4a',  type: 'audio', format: 'm4a',   quality: 'best', label: 'M4A audio',      sub: 'Apple AAC audio stream',              icon: Music },
  { id: 'audio-flac', type: 'audio', format: 'flac',  quality: 'best', label: 'Lossless FLAC',  sub: 'Studio quality lossless',             icon: Music },
  { id: 'auto',       type: 'auto',  format: 'auto',  quality: 'best', label: 'Auto (best)',    sub: 'Default extractor resolution',        icon: Zap },
];

export default function ExploreView({
  searchResults = [],
  isSearching = false,
  searchError = '',
  onSearch,
  onClearSearch,
  initialSearchQuery = '',
  onClearInitialSearchQuery,
  initialAnalyzeUrl = '',
  onClearInitialAnalyzeUrl,
  onAddDownload,
  onOpenPlayer: _onOpenPlayer,
  onSwitchToDownloader,
  onShowToast,
  outputDir: _outputDir = '',
  onInspectLink,
}) {
  const [query, setQuery]                         = useState(initialSearchQuery || initialAnalyzeUrl || '');
  const [activeSearchQuery, setActiveSearchQuery] = useState(initialSearchQuery || '');
  const [limit, setLimit]                         = useState(12);
  const [recentSearches, setRecentSearches]       = useState([]);

  // Result card state
  const [queuedIds, setQueuedIds]                 = useState(new Set());

  // Format picker dialog (for search result cards)
  const [selectedItem, setSelectedItem]           = useState(null);
  const [chosenPreset, setChosenPreset]           = useState('video-best');
  const [sponsorblock, setSponsorblock]           = useState(false);

  const inputRef = useRef(null);
  const inspectorTriggerRef = useRef(null);

  const loadRecentSearches = async () => {
    try {
      const res = await api.listSearches();
      if (res?.ok && res.queries) setRecentSearches(res.queries.slice(0, 8));
    } catch {}
  };

  const handleAnalyze = (targetUrl) => {
    const link = (targetUrl || query).trim();
    if (!link) return;
    if (onClearSearch) onClearSearch();
    setActiveSearchQuery('');
    if (onInspectLink) {
      onInspectLink(link, inputRef);
    }
  };

  const executeSearch = (targetQuery) => {
    const q = (targetQuery || query).trim();
    if (!q) return;
    if (isLikelyUrl(q)) { handleAnalyze(normalizeUrl(q)); return; }
    setActiveSearchQuery(q);
    if (onSearch) onSearch(q, limit);
    api.saveSearch(q).then(loadRecentSearches).catch(() => {});
  };

  useEffect(() => { loadRecentSearches(); }, []);

  useEffect(() => {
    if (initialSearchQuery) {
      setQuery(initialSearchQuery);
      setActiveSearchQuery(initialSearchQuery);
      if (onClearInitialSearchQuery) onClearInitialSearchQuery();
    }
  }, [initialSearchQuery, onClearInitialSearchQuery]);

  useEffect(() => {
    if (initialAnalyzeUrl) {
      const text = initialAnalyzeUrl.trim();
      if (text) {
        setQuery(text);
        if (isLikelyUrl(text)) {
          handleAnalyze(normalizeUrl(text));
        } else {
          executeSearch(text);
        }
      }
      if (onClearInitialAnalyzeUrl) onClearInitialAnalyzeUrl();
    }
  }, [initialAnalyzeUrl, onClearInitialAnalyzeUrl]);

  const handleSubmit = (e) => { e.preventDefault(); executeSearch(query); };
  const handleChipClick = (q) => { setQuery(q); executeSearch(q); };
  const handleClearSearches = async () => { await api.clearSearches(); setRecentSearches([]); };
  const handleClearResults = () => {
    if (onClearSearch) onClearSearch();
    setActiveSearchQuery('');
    setQuery('');
  };

  const handleOpenFormatModal = (item, triggerEl) => {
    inspectorTriggerRef.current = triggerEl;
    setSelectedItem(item);
    setChosenPreset('video-best');
  };

  const handleConfirmDownloadModal = (andSwitch = false) => {
    if (!selectedItem) return;
    const preset = FORMAT_PRESETS.find((p) => p.id === chosenPreset) || FORMAT_PRESETS[0];
    onAddDownload(selectedItem.url, {
      tool: 'yt-dlp',
      format: preset.format,
      quality: preset.quality,
      sponsorblock,
      title: selectedItem.title,
    });
    setQueuedIds((prev) => new Set([...prev, selectedItem.id]));
    if (onShowToast) onShowToast(`Queued "${selectedItem.title.slice(0, 32)}…" as ${preset.label}`);
    setSelectedItem(null);
    if (andSwitch && onSwitchToDownloader) onSwitchToDownloader();
  };

  /* ── Render ─────────────────────────────────────────────────────────── */
  return (
    <div className="flex-1 flex flex-col min-h-0 select-none">

      {/* ── STICKY SEARCH BAR ── */}
      <div
        className="sticky top-0 z-20 shrink-0 flex flex-col gap-3"
        style={{
          padding: '24px 24px 8px',
          background: 'var(--bg)',
        }}
      >
        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-[6px] border transition-colors duration-150 focus-within:border-[var(--accent)]"
          style={{
            height: '40px',
            paddingLeft: '12px',
            paddingRight: '6px',
            background: 'var(--surface)',
            border: '1px solid var(--border-strong)',
          }}
        >
          <Search
            className="w-4 h-4 shrink-0 pointer-events-none"
            style={{ color: 'var(--text-3)' }}
            strokeWidth={1.5}
          />

          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search videos, or paste a link"
            aria-label="Search videos, or paste a link"
            className="flex-1 bg-transparent focus:outline-none select-text"
            style={{ fontSize: '13px', color: 'var(--text)' }}
          />

          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="rounded-[4px] flex items-center justify-center transition-colors duration-150"
              style={{ width: '24px', height: '24px', color: 'var(--text-3)' }}
              title="Clear"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}

          <button
            type="button"
            onClick={handlePaste}
            className="rounded-[4px] transition-colors duration-150 active:scale-[0.97]"
            style={{
              height: '28px', padding: '0 10px',
              fontSize: '12px',
              color: 'var(--text-2)',
              background: 'var(--raised)',
              border: '1px solid var(--border)',
            }}
          >
            Paste
          </button>

          {/* Result count selector */}
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="rounded-[4px] border focus:outline-none cursor-pointer transition-colors duration-150 hidden sm:block"
            style={{
              height: '28px', padding: '0 8px',
              fontSize: '12px',
              color: 'var(--text-2)',
              background: 'var(--raised)',
              border: '1px solid var(--border)',
              fontFamily: '"Geist Mono", monospace',
            }}
            title="Max results"
          >
            <option value={12}>12 results</option>
            <option value={20}>20 results</option>
            <option value={30}>30 results</option>
          </select>

          <button
            type="submit"
            disabled={!query.trim() || isSearching}
            className="rounded-[6px] font-semibold flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            style={{
              height: '28px', padding: '0 14px',
              fontSize: '13px',
              background: 'var(--accent)',
              color: 'var(--on-accent)',
            }}
          >
            {isSearching ? (
              <>
                <div
                  className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent animate-spin"
                  style={{ borderColor: 'var(--on-accent) transparent transparent transparent' }}
                />
                <span>Searching…</span>
              </>
            ) : (
              <>
                <Search className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Search</span>
              </>
            )}
          </button>
        </form>

        {/* Hint line */}
        <p style={{ fontSize: '11px', color: 'var(--text-3)' }}>
          Type to search. Paste a link and the download options open instead.
        </p>

        {/* Recent searches */}
        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>Recent:</span>
            {recentSearches.map((item, idx) => {
              const qText = typeof item === 'string' ? item : item.query || '';
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleChipClick(qText)}
                  className="rounded-[6px] transition-colors duration-150 active:scale-[0.97]"
                  style={{
                    height: '24px', padding: '0 8px',
                    fontSize: '11px',
                    color: 'var(--text-2)',
                    background: 'var(--raised)',
                    border: '1px solid var(--border)',
                  }}
                >
                  {qText}
                </button>
              );
            })}
            <button
              type="button"
              onClick={handleClearSearches}
              className="transition-colors duration-150"
              style={{ fontSize: '11px', color: 'var(--text-3)' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-3)'; }}
            >
              Clear
            </button>
          </div>
        )}
      </div>

      {/* ── SCROLLABLE RESULTS AREA ── */}
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ padding: '8px 24px 24px' }}>

        {/* Search results */}
        {(isSearching || (searchResults?.length > 0) || searchError) && (
          <div className="flex flex-col gap-4">
            {/* Header row */}
            <div className="flex items-center justify-between gap-3 mt-2">
              <span style={{ fontSize: '13px', color: 'var(--text-2)', fontWeight: 500 }}>
                {activeSearchQuery ? `Results for "${activeSearchQuery}"` : 'Results'}
                {searchResults?.length > 0 && (
                  <span
                    className="ml-2 font-['Geist_Mono'] tabular-nums"
                    style={{ fontSize: '11px', color: 'var(--text-3)' }}
                  >
                    {searchResults.length} videos
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleClearResults}
                className="flex items-center gap-1 transition-colors duration-150"
                style={{ fontSize: '12px', color: 'var(--text-3)' }}
                title="Clear results"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>

            {/* Loading skeletons */}
            {isSearching && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {[...Array(limit || 8)].map((_, i) => (
                  <div
                    key={i}
                    className="rounded-[6px] flex flex-col gap-2 p-3 animate-pulse"
                    style={{ background: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    <div className="aspect-video rounded-[4px]" style={{ background: 'var(--raised)' }} />
                    <div className="h-4 rounded-[3px] w-5/6" style={{ background: 'var(--raised)' }} />
                    <div className="h-3 rounded-[3px] w-2/5" style={{ background: 'var(--raised)' }} />
                    <div className="h-7 rounded-[4px] mt-1" style={{ background: 'var(--raised)' }} />
                  </div>
                ))}
              </div>
            )}

            {/* Error */}
            {!isSearching && searchError && (
              <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
                <AlertCircle className="w-7 h-7" style={{ color: 'var(--text-3)' }} strokeWidth={1.5} />
                <p style={{ fontSize: '13px', color: 'var(--text-2)' }}>{searchError}</p>
                <p style={{ fontSize: '12px', color: 'var(--text-3)' }}>Try a different search term</p>
              </div>
            )}

            {/* 4-column result grid */}
            {!isSearching && searchResults?.length > 0 && (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {searchResults.map((r, idx) => {
                  const isAdded = queuedIds.has(r.id);
                  return (
                    <div
                      key={r.id || idx}
                      className="animate-card-enter flex flex-col rounded-[6px] overflow-hidden group motion-reduce:!animate-none"
                      style={{
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        animationDelay: `${Math.min(idx, 7) * 40}ms`,
                      }}
                    >
                      {/* 16:9 thumb with duration badge */}
                      <div className="relative aspect-video overflow-hidden" style={{ background: 'var(--raised)' }}>
                        <img
                          src={r.thumbnail}
                          alt={r.title}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          loading="lazy"
                          onError={(e) => {
                            if (r.id && !e.currentTarget.dataset.retried) {
                              e.currentTarget.dataset.retried = 'true';
                              e.currentTarget.src = `https://i.ytimg.com/vi/${r.id}/hqdefault.jpg`;
                            } else {
                              e.currentTarget.style.display = 'none';
                            }
                          }}
                        />
                        {r.duration && (
                          <span
                            className="absolute bottom-1.5 right-1.5 font-['Geist_Mono'] tabular-nums"
                            style={{
                              fontSize: '10px',
                              padding: '1px 5px',
                              borderRadius: '3px',
                              background: 'rgba(0,0,0,0.80)',
                              color: '#fff',
                            }}
                          >
                            {fmtDuration(r.duration)}
                          </span>
                        )}
                      </div>

                      {/* Metadata */}
                      <div className="flex flex-col flex-1 p-3 gap-2">
                        <h3
                          className="text-[12px] font-medium line-clamp-2 leading-snug cursor-pointer transition-colors duration-100"
                          style={{ color: 'var(--text)' }}
                          title={r.title}
                          onClick={(e) => handleOpenFormatModal(r, e.currentTarget)}
                        >
                          {r.title}
                        </h3>
                        <p style={{ fontSize: '11px', color: 'var(--text-3)', fontFamily: '"Geist Mono", monospace' }}>
                          {r.channel || 'YouTube'}
                          {r.views && ` · ${fmtViews(r.views)}`}
                        </p>

                        {/* One "Download" button per result */}
                        <div className="mt-auto flex items-center gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              if (isAdded) return;
                              handleOpenFormatModal(r, e.currentTarget);
                            }}
                            disabled={isAdded}
                            className="flex-1 rounded-[6px] flex items-center justify-center gap-1.5 font-medium transition-colors duration-150 active:scale-[0.97] disabled:opacity-60 disabled:cursor-default"
                            style={{
                              height: '30px',
                              fontSize: '12px',
                              background: isAdded ? 'var(--raised)' : 'var(--accent)',
                              color: isAdded ? 'var(--text-2)' : 'var(--on-accent)',
                              border: isAdded ? '1px solid var(--border)' : 'none',
                            }}
                          >
                            {isAdded ? (
                              <><Check className="w-3.5 h-3.5" strokeWidth={1.5} /><span>Added</span></>
                            ) : (
                              <><Download className="w-3.5 h-3.5" strokeWidth={1.5} /><span>Download</span></>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => api.openUrlExternal(r.url)}
                            className="rounded-[6px] flex items-center justify-center transition-colors duration-150 active:scale-[0.97]"
                            style={{
                              width: '30px', height: '30px',
                              color: 'var(--text-3)',
                              background: 'var(--raised)',
                              border: '1px solid var(--border)',
                            }}
                            title="Open on YouTube"
                          >
                            <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Empty / discovery hero */}
        {!(isSearching || searchResults?.length > 0 || searchError) && (
          <div className="flex flex-col items-center justify-center py-24 text-center gap-3">
            <div
              className="w-12 h-12 rounded-[12px] flex items-center justify-center"
              style={{ background: 'var(--raised)', border: '1px solid var(--border)' }}
            >
              <Compass className="w-6 h-6" style={{ color: 'var(--text-3)' }} strokeWidth={1.5} />
            </div>
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text)' }}>
                Discover &amp; download
              </h3>
              <p className="mt-1" style={{ fontSize: '12px', color: 'var(--text-3)', maxWidth: '320px' }}>
                Search any YouTube video, track, podcast or creator, or paste any media link to inspect and choose formats.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ── Format picker dialog (for search result card "Download" button) ── */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(10,10,9,0.62)' }}
          onClick={(e) => { if (e.target === e.currentTarget) setSelectedItem(null); }}
          role="dialog"
          aria-modal="true"
          aria-label="Choose download format"
        >
          <div
            className="w-full flex flex-col overflow-hidden animate-[scaleIn_0.18s_cubic-bezier(0.16,1,0.3,1)_both]"
            style={{
              maxWidth: '440px',
              maxHeight: '80vh',
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
              borderRadius: '12px',
              boxShadow: '0 24px 64px -12px rgba(0,0,0,0.6)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between shrink-0"
              style={{ padding: '16px 20px 14px', borderBottom: '1px solid var(--border)' }}
            >
              <div className="min-w-0">
                <h3 style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text)' }}>Download</h3>
                <p className="truncate mt-0.5" style={{ fontSize: '11px', color: 'var(--text-3)', maxWidth: '340px' }}>
                  {selectedItem.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-[6px] flex items-center justify-center transition-colors duration-150"
                style={{ width: '28px', height: '28px', color: 'var(--text-3)' }}
              >
                <X className="w-4 h-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Video strip */}
            <div
              className="flex items-center gap-3 shrink-0"
              style={{ padding: '12px 20px', borderBottom: '1px solid var(--border)' }}
            >
              <img
                src={selectedItem.thumbnail}
                alt=""
                className="w-20 aspect-video rounded-[4px] object-cover shrink-0"
                style={{ border: '1px solid var(--border)' }}
              />
              <div className="flex flex-col min-w-0">
                <span className="text-[12px] font-medium line-clamp-1" style={{ color: 'var(--text)' }}>
                  {selectedItem.title}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-3)' }}>{selectedItem.channel}</span>
              </div>
            </div>

            {/* Presets list */}
            <div
              className="flex flex-col gap-1.5 overflow-y-auto"
              style={{ padding: '12px 20px', maxHeight: '300px' }}
            >
              {FORMAT_PRESETS.map((p) => {
                const IconComponent = p.icon;
                const isSelected = chosenPreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setChosenPreset(p.id)}
                    className="flex items-center justify-between rounded-[6px] text-left transition-colors duration-100 active:scale-[0.97]"
                    style={{
                      padding: '10px 12px',
                      border: `1px solid ${isSelected ? 'var(--accent)' : 'var(--border)'}`,
                      background: isSelected ? 'var(--raised)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-7 h-7 rounded-[4px] flex items-center justify-center shrink-0"
                        style={{
                          background: isSelected ? 'var(--accent)' : 'var(--raised)',
                          color: isSelected ? 'var(--on-accent)' : 'var(--text-3)',
                        }}
                      >
                        <IconComponent className="w-4 h-4" strokeWidth={1.5} />
                      </span>
                      <div>
                        <span style={{ fontSize: '13px', fontWeight: isSelected ? 600 : 400, color: 'var(--text)' }}>
                          {p.label}
                        </span>
                        <span
                          className="block"
                          style={{ fontSize: '11px', color: 'var(--text-3)' }}
                        >
                          {p.sub}
                        </span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} strokeWidth={1.5} />}
                  </button>
                );
              })}

              {/* SponsorBlock toggle */}
              <label
                className="flex items-center gap-2 rounded-[6px] cursor-pointer transition-colors duration-100"
                style={{
                  padding: '10px 12px',
                  border: '1px solid var(--border)',
                  marginTop: '4px',
                  fontSize: '12px',
                  color: 'var(--text-2)',
                }}
              >
                <input
                  type="checkbox"
                  checked={sponsorblock}
                  onChange={(e) => setSponsorblock(e.target.checked)}
                  className="rounded cursor-pointer"
                  style={{ accentColor: 'var(--accent)' }}
                />
                <ShieldCheck className="w-4 h-4" style={{ color: sponsorblock ? 'var(--accent)' : 'var(--text-3)' }} strokeWidth={1.5} />
                Remove sponsor segments &amp; intros (SponsorBlock)
              </label>
            </div>

            {/* Footer actions */}
            <div
              className="flex items-center justify-end gap-2 shrink-0"
              style={{ padding: '12px 20px', borderTop: '1px solid var(--border)' }}
            >
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="rounded-[6px] transition-colors duration-150"
                style={{
                  height: '36px', padding: '0 14px',
                  fontSize: '13px',
                  color: 'var(--text-2)',
                  border: '1px solid var(--border)',
                  background: 'transparent',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDownloadModal(false)}
                className="rounded-[6px] transition-colors duration-150"
                style={{
                  height: '36px', padding: '0 14px',
                  fontSize: '13px',
                  color: 'var(--text-2)',
                  background: 'var(--raised)',
                  border: '1px solid var(--border)',
                }}
              >
                Add to queue
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDownloadModal(true)}
                className="rounded-[6px] font-semibold flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97]"
                style={{
                  height: '36px', padding: '0 16px',
                  fontSize: '13px',
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                }}
              >
                <span>Download &amp; view</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
