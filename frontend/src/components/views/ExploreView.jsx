import React, { useState, useEffect, useRef } from 'react';
import {
  Search, Compass, Download, AlertCircle,
  ExternalLink, X, Check,
} from 'lucide-react';
import {
  fmtViews, fmtDuration,
  isLikelyUrl, normalizeUrl,
} from '../../lib/formatters';
import { api } from '../../lib/api';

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
  onAddDownload: _onAddDownload,
  onOpenPlayer: _onOpenPlayer,
  onSwitchToDownloader: _onSwitchToDownloader,
  onShowToast: _onShowToast,
  outputDir: _outputDir = '',
  onInspectLink,
}) {
  const [query, setQuery]                         = useState(initialSearchQuery || initialAnalyzeUrl || '');
  const [activeSearchQuery, setActiveSearchQuery] = useState(initialSearchQuery || '');
  const [limit, setLimit]                         = useState(12);
  const [recentSearches, setRecentSearches]       = useState([]);

  // Track queued result IDs for immediate feedback
  const [queuedIds] = useState(new Set());

  const inputRef = useRef(null);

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

  const handlePaste = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    if (!text?.trim()) {
      try {
        const clipRes = await api.readClipboard();
        if (clipRes?.ok && clipRes.text) text = clipRes.text;
      } catch {}
    }
    if (text?.trim()) {
      const trimmed = text.trim();
      setQuery(trimmed);
      if (isLikelyUrl(trimmed)) handleAnalyze(normalizeUrl(trimmed));
    }
  };

  const handleSubmit = (e) => { e.preventDefault(); executeSearch(query); };
  const handleChipClick = (q) => { setQuery(q); executeSearch(q); };
  const handleClearSearches = async () => { await api.clearSearches(); setRecentSearches([]); };
  const handleClearResults = () => {
    if (onClearSearch) onClearSearch();
    setActiveSearchQuery('');
    setQuery('');
  };

  const handleDownloadClick = (item, triggerEl) => {
    if (onInspectLink) {
      onInspectLink(item.url, { current: triggerEl });
    }
  };

  /* ── Render ─────────────────────────────────────────────────────────── */
  return (
    <div className="flex-1 flex flex-col min-h-0 select-none">
      {/* ── STICKY SEARCH BAR (Hybrid input) ── */}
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
            style={{ fontSize: 'var(--fs-base)', color: 'var(--text)' }}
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
              fontSize: 'var(--fs-base)',
              color: 'var(--text-2)',
              background: 'var(--raised)',
              border: '1px solid var(--border)',
            }}
          >
            Paste
          </button>

          {/* Result count selector (quiet bordered 6px control) */}
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            className="rounded-[6px] border focus:outline-none cursor-pointer transition-colors duration-150 hidden sm:block"
            style={{
              height: '28px', padding: '0 8px',
              fontSize: 'var(--fs-base)',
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

          {/* Primary Search button uses accent token */}
          <button
            type="submit"
            disabled={!query.trim() || isSearching}
            className="rounded-[6px] font-semibold flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
            style={{
              height: '28px', padding: '0 14px',
              fontSize: 'var(--fs-base)',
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
        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}>
          Type to search. Paste a link and the download options open instead.
        </p>

        {/* Recent searches row */}
        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}>Recent:</span>
            {recentSearches.map((item, idx) => {
              const qText = typeof item === 'string' ? item : item.query || '';
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleChipClick(qText)}
                  className="rounded-[6px] transition-colors duration-150 active:scale-[0.97]"
                  style={{
                    height: '26px', padding: '0 8px',
                    fontSize: 'var(--fs-sm)',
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
              className="transition-colors duration-150 text-[length:var(--fs-base)]"
              style={{ color: 'var(--text-3)' }}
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
              <span style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)', fontWeight: 500 }}>
                {activeSearchQuery ? `Results for "${activeSearchQuery}"` : 'Results'}
                {searchResults?.length > 0 && (
                  <span
                    className="ml-2 font-['Geist_Mono'] tabular-nums"
                    style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}
                  >
                    {searchResults.length} videos
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={handleClearResults}
                className="flex items-center gap-1 transition-colors duration-150"
                style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}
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
                <p style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)' }}>{searchError}</p>
                <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}>Try a different search term</p>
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
                      className="flex flex-col rounded-[6px] overflow-hidden group"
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
                              fontSize: 'var(--fs-xs)',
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
                          className="text-[length:var(--fs-md)] font-medium line-clamp-2 leading-snug cursor-pointer transition-colors duration-100"
                          style={{ color: 'var(--text)' }}
                          title={r.title}
                          onClick={(e) => handleDownloadClick(r, e.currentTarget)}
                        >
                          {r.title}
                        </h3>
                        <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', fontFamily: '"Geist Mono", monospace' }}>
                          {r.channel || 'YouTube'}
                          {r.views && ` · ${fmtViews(r.views)}`}
                        </p>

                        {/* One small "Download" button per result (opens the inspector) */}
                        <div className="mt-auto flex items-center gap-2 pt-2" style={{ borderTop: '1px solid var(--border)' }}>
                          <button
                            type="button"
                            onClick={(e) => {
                              if (isAdded) return;
                              handleDownloadClick(r, e.currentTarget);
                            }}
                            disabled={isAdded}
                            className="flex-1 rounded-[6px] flex items-center justify-center gap-1.5 font-medium transition-colors duration-150 active:scale-[0.97] disabled:opacity-60 disabled:cursor-default"
                            style={{
                              height: '32px',
                              fontSize: 'var(--fs-base)',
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
              <h3 style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: 'var(--text)' }}>
                Discover &amp; download
              </h3>
              <p className="mt-1" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', maxWidth: '320px' }}>
                Search any YouTube video, track, podcast or creator, or paste any media link to inspect and choose formats.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
