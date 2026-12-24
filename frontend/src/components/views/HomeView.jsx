import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  Link as LinkIcon, ArrowRight, Layers, ListVideo, ListMusic, Inbox, Play, Pause,
} from 'lucide-react';
import {
  fmtBytes,
  playableFilesFor,
  isLikelyUrl,
  getBundleInfo,
} from '../../lib/formatters';
import MediaThumbnail from '../common/MediaThumbnail';

/* ─────────────────────────────────────────────────────────────────────────────
   Stage 3 redesign — spec layout:
   (1) Large link box with Ctrl V kbd chip, Paste inline button, Download button
   (2) Hint line + "Paste several links" text button
   (3) In progress section (only when active items exist)
   (4) Recent downloads grid (existing fill-window logic, 6px radius tiles)

   Removed: gradient "Download Anything" headline, tagline, four tinted category
   cards (they navigated to Downloader — interactive — reported at Checkpoint 3).
───────────────────────────────────────────────────────────────────────────── */

let savedScrollTop = 0;

const SHOW_SAMPLE_ITEMS_WHEN_EMPTY = false;
const CARD_MIN_WIDTH = 200;
const CARD_GAP = 20;
const CARD_ROW_HEIGHT = 220;
const MIN_ITEMS = 4;
const MAX_ITEMS = 24;

const BUNDLE_BADGES = [
  { key: 'isImageBundle', icon: Layers,    label: 'Photos', cls: 'text-[var(--accent)]' },
  { key: 'isVideoBundle', icon: ListVideo, label: 'Videos', cls: 'text-[var(--text)]' },
  { key: 'isAudioBundle', icon: ListMusic, label: 'Tracks', cls: 'text-[var(--text)]' },
  { key: 'isMixedBundle', icon: Layers,    label: 'Items',  cls: 'text-[var(--text)]' },
];

const SAMPLE_ITEMS = [
  { id: 'demo-1', filename: 'Beautiful Mountains.mp4',  sizeBytes: 25800000,  duration: '12:43', res: '1080p',   timeAgo: '2h ago',  type: 'video', thumbnail: null },
  { id: 'demo-2', filename: 'Chill Vibes.mp3',          sizeBytes: 8800000,   duration: '3:45',  res: '320 kbps',timeAgo: '3h ago',  type: 'audio', thumbnail: null },
  { id: 'demo-3', filename: 'Lake View.jpg',             sizeBytes: 2200000,   duration: null,    res: '1920×1080',timeAgo: '5h ago', type: 'image', thumbnail: null },
  { id: 'demo-4', filename: 'Concert Night.mp4',         sizeBytes: 19600000,  duration: '14:32', res: '720p',    timeAgo: '6h ago',  type: 'video', thumbnail: null },
];

/* ── Recent card ───────────────────────────────────────────────────────────── */

function RecentCard({ item, onOpenPlayer, onOpenGallery }) {
  const bundle = getBundleInfo(item);
  const badge  = BUNDLE_BADGES.find((b) => bundle[b.key]);

  const isImageCategory = bundle.isImageCat || bundle.isImageBundle;
  const playable = playableFilesFor(item);
  const canOpen  = isImageCategory ? Boolean(onOpenGallery) : playable.length > 0;

  const open = () => {
    if (isImageCategory && onOpenGallery) {
      onOpenGallery(item);
    } else if (playable.length > 0 && onOpenPlayer) {
      onOpenPlayer(playable, item.filename);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); open(); }
  };

  return (
    <div
      role="button"
      tabIndex={canOpen ? 0 : -1}
      aria-disabled={!canOpen}
      aria-label={canOpen ? `Open ${item.filename}` : undefined}
      onClick={open}
      onKeyDown={onKeyDown}
      className={`group relative flex flex-col overflow-hidden rounded-[6px]
        border border-[var(--border)] outline-none
        transition-colors duration-150 animate-card-fade-in motion-reduce:!animate-none
        ${canOpen
          ? 'cursor-pointer hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)]'
          : 'cursor-default'
        }`}
      style={{ background: 'var(--surface)' }}
    >
      {/* Thumbnail — 4:3 */}
      <div className="relative aspect-[4/3] w-full overflow-hidden flex items-center justify-center"
           style={{ background: 'var(--raised)' }}>
        <MediaThumbnail
          item={item}
          className={`w-full h-full object-cover transform-gpu transition-transform duration-300 ease-out
            ${canOpen ? 'group-hover:scale-[1.03]' : ''}`}
        />

        {/* Bundle badge */}
        {badge && (
          <div
            className={`absolute top-2 left-2 z-10 px-2 py-0.5 rounded-[4px]
              bg-black/70 border border-[var(--border-strong)]
              text-[length:var(--fs-2xs)] font-['Geist_Mono'] font-medium flex items-center gap-1 ${badge.cls}`}
          >
            <badge.icon className="w-3 h-3" />
            <span>{bundle.count} {badge.label}</span>
          </div>
        )}

        {/* Duration badge */}
        {!badge && item.duration && (
          <span className="absolute bottom-2 right-2 z-10 px-1.5 py-0.5 rounded-[4px]
            bg-black/75 border border-[var(--border)] text-[length:var(--fs-2xs)] font-['Geist_Mono'] font-medium text-white">
            {item.duration}
          </span>
        )}

        {/* Hover play overlay */}
        {canOpen && (
          <div className="absolute inset-0 z-10 flex items-center justify-center
            bg-black/35 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100
            transition-opacity duration-120">
            <div className="w-10 h-10 rounded-full flex items-center justify-center
              scale-90 group-hover:scale-100 transition-transform duration-150"
                 style={{ background: 'var(--accent)', color: 'var(--on-accent)' }}>
              <Play className="w-4 h-4 ml-0.5 fill-current" />
            </div>
          </div>
        )}
      </div>

      {/* Info row */}
      <div className="flex flex-col px-3 pt-2 pb-3 gap-0.5 min-w-0">
        <span
          className="text-[length:var(--fs-base)] font-medium truncate leading-tight text-[var(--text)]"
          title={item.filename}
        >
          {item.filename}
        </span>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[length:var(--fs-xs)] font-['Geist_Mono'] text-[var(--text-3)] truncate tabular-nums">
            {bundle.count > 1
              ? `${bundle.count} files · ${fmtBytes(item.sizeBytes)}`
              : (item.res || fmtBytes(item.sizeBytes))}
          </span>
          <span className="text-[length:var(--fs-2xs)] font-['Geist_Mono'] text-[var(--text-3)] shrink-0 tabular-nums">
            {item.timeAgo || 'Recent'}
          </span>
        </div>
      </div>
    </div>
  );
}

/* ── Home view ─────────────────────────────────────────────────────────────── */

export default function HomeView({
  onAnalyzeUrl,
  onInspectLink,
  onOpenPlayer,
  onOpenGallery,
  onSwitchToDownloader,
  onSwitchToLibrary: _ignored,
  downloads = [],
  recentClearedAt = 0,
  onClearRecent,
  onShowToast: _onShowToast,
  onOpenBatchModal,
  onPauseDownload,
  onResumeDownload,
}) {
  const [urlInput, setUrlInput]     = useState('');
  const [gridLimit, setGridLimit]   = useState(8);

  const scrollRef      = useRef(null);
  const inputRef       = useRef(null);
  const recentRef      = useRef(null);

  /* ── Restore scroll position ─────────────────────────────────────────── */
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedScrollTop;
  }, []);

  /* ── Responsive grid capacity ────────────────────────────────────────── */
  useEffect(() => {
    const el = recentRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    let timer = null;
    const calculateGrid = () => {
      const width = el.clientWidth;
      if (!width) return;
      const cols = Math.max(1, Math.floor((width + CARD_GAP) / (CARD_MIN_WIDTH + CARD_GAP)));
      const viewportHeight = scrollRef.current?.clientHeight || window.innerHeight || 800;
      const gridOffset = el.offsetTop || 300;
      const availableHeight = Math.max(CARD_ROW_HEIGHT, viewportHeight - gridOffset - 88);
      const rows = Math.max(1, Math.round(availableHeight / CARD_ROW_HEIGHT));
      const minRows = Math.max(1, Math.ceil(MIN_ITEMS / cols));
      const maxRows = Math.max(minRows, Math.floor(MAX_ITEMS / cols));
      setGridLimit(cols * Math.min(maxRows, Math.max(minRows, rows)));
    };
    calculateGrid();
    const ro = new ResizeObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(calculateGrid, 180);
    });
    ro.observe(el);
    return () => { if (timer) clearTimeout(timer); ro.disconnect(); };
  }, []);

  /* ── Global Ctrl+V on this page ──────────────────────────────────────── */
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        // Only handle when nothing else has focus (input focus handles its own paste)
        if (document.activeElement === document.body) {
          inputRef.current?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  /* ── Data ────────────────────────────────────────────────────────────── */
  const activeDownloads = downloads.filter((d) => ['running', 'pending', 'paused'].includes(d.state));

  const doneDownloads = downloads.filter((d) => {
    if (d.state !== 'done') return false;
    if (!recentClearedAt) return true;
    const itemMs    = (d.finishedAt || 0) > 1e11 ? (d.finishedAt || 0) : (d.finishedAt || 0) * 1000;
    const clearedMs = recentClearedAt > 1e11 ? recentClearedAt : recentClearedAt * 1000;
    return itemMs > clearedMs;
  });

  const recentItems = doneDownloads.slice(0, gridLimit);
  const displayItems = recentItems.length > 0
    ? recentItems
    : (SHOW_SAMPLE_ITEMS_WHEN_EMPTY ? SAMPLE_ITEMS.slice(0, gridLimit) : []);
  const totalDoneCount  = doneDownloads.length;
  const hasMoreThanGrid = totalDoneCount > displayItems.length;

  /* ── Handlers ────────────────────────────────────────────────────────── */
  const handlePasteClick = async () => {
    let text = '';
    try { text = await navigator.clipboard.readText(); } catch {}
    if (text && text.trim()) {
      setUrlInput(text.trim());
      inputRef.current?.focus();
    }
  };

  const handleInputSubmit = (e) => {
    e.preventDefault();
    const clean = urlInput.trim();
    if (!clean) return;
    if (onInspectLink && isLikelyUrl(clean)) {
      onInspectLink(clean, inputRef);
    } else if (onAnalyzeUrl) {
      onAnalyzeUrl(clean);
    }
    setUrlInput('');
  };

  const hasText      = urlInput.trim().length > 0;
  const looksLikeUrl = isLikelyUrl(urlInput);

  /* ── Render ──────────────────────────────────────────────────────────── */
  return (
    <div
      ref={scrollRef}
      onScroll={(e) => { savedScrollTop = e.currentTarget.scrollTop; }}
      className="flex-1 min-h-0 h-full w-full overflow-y-auto overscroll-contain select-none"
      style={{ padding: '40px 40px 48px' }}
    >
      {/* ── (1) LINK BOX ─────────────────────────────────────────────────── */}
      <div className="max-w-2xl">
        <form onSubmit={handleInputSubmit}>
          {/* Main input row — 60px height */}
          <div
            className="flex items-center gap-2 rounded-[12px] border transition-colors duration-150
              focus-within:border-[var(--accent)]"
            style={{
              height: '60px',
              paddingLeft: '16px',
              paddingRight: '8px',
              background: 'var(--surface)',
              border: '1px solid var(--border-strong)',
            }}
          >
            <LinkIcon
              className="w-4 h-4 shrink-0 pointer-events-none"
              style={{ color: 'var(--text-3)' }}
              strokeWidth={1.5}
            />

            <input
              ref={inputRef}
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste a link or type to search…"
              aria-label="Paste a link or type to search"
              autoComplete="off"
              spellCheck={false}
              className="flex-1 min-w-0 bg-transparent focus:outline-none select-text"
              style={{
                fontSize: 'var(--fs-lg)',
                color: 'var(--text)',
                fontFamily: 'Geist, sans-serif',
              }}
            />

            {/* Ctrl V kbd chip */}
            {!hasText && (
              <kbd
                aria-hidden="true"
                className="hidden sm:flex items-center gap-0.5 shrink-0 select-none"
                style={{
                  fontSize: 'var(--fs-xs)',
                  fontFamily: '"Geist Mono", monospace',
                  color: 'var(--text-3)',
                  background: 'var(--raised)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: '4px',
                  padding: '2px 6px',
                  lineHeight: 1.6,
                }}
              >
                Ctrl V
              </kbd>
            )}

            {/* Inline Paste button (shown when empty) */}
            {!hasText && (
              <button
                type="button"
                onClick={handlePasteClick}
                className="shrink-0 h-9 px-4 rounded-[6px] text-[length:var(--fs-base)] font-medium
                  transition-colors duration-150 active:scale-[0.97]"
                style={{
                  background: 'var(--raised)',
                  color: 'var(--text-2)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                Paste
              </button>
            )}

            {/* Primary Download button (shown when there's input) */}
            {hasText && (
              <button
                type="submit"
                className="shrink-0 h-9 px-5 rounded-[6px] text-[length:var(--fs-base)] font-semibold
                  transition-colors duration-150 active:scale-[0.97]"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--on-accent)',
                }}
              >
                {looksLikeUrl ? 'Download' : 'Search'}
              </button>
            )}
          </div>
        </form>

        {/* Hint + batch paste */}
        <div className="flex items-center justify-between gap-4 mt-3">
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}>
            Paste a link, drop one here, or press Ctrl V anywhere on this page.
          </p>
          {onOpenBatchModal && (
            <button
              type="button"
              onClick={onOpenBatchModal}
              className="shrink-0 transition-colors duration-150"
              style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-2)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-3)'; }}
            >
              Paste several links
            </button>
          )}
        </div>
      </div>

      {/* ── (2) IN PROGRESS (only when active items exist) ─────────────── */}
      {activeDownloads.length > 0 && (
        <section className="mt-10">
          <h2
            className="font-semibold mb-3"
            style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)' }}
          >
            In progress
          </h2>
          <div
            className="rounded-[12px] border overflow-hidden"
            style={{ border: '1px solid var(--border-strong)', background: 'var(--surface)' }}
          >
            {activeDownloads.map((item, idx) => {
              const pct = item.progressPercent ?? 0;
              return (
                <div
                  key={item.id}
                  className="relative"
                  style={{
                    borderTop: idx > 0 ? '1px solid var(--border)' : undefined,
                    height: '56px',
                  }}
                >
                  <div className="flex items-center gap-3 px-4 h-full">
                    {/* 34px thumb */}
                    <div
                      className="w-[34px] h-[34px] rounded-[4px] overflow-hidden shrink-0 flex items-center justify-center"
                      style={{ background: 'var(--raised)' }}
                    >
                      {item.thumbnail ? (
                        <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--text-3)' }}>—</span>
                      )}
                    </div>

                    {/* Title */}
                    <div className="flex-1 min-w-0">
                      <span
                        className="block truncate"
                        style={{ fontSize: 'var(--fs-base)', color: 'var(--text)', fontWeight: 500 }}
                        title={item.filename || item.url}
                      >
                        {item.filename || item.url || 'Downloading…'}
                      </span>
                      {(item.speedStr || item.etaStr) && (
                        <span
                          className="font-['Geist_Mono'] tabular-nums"
                          style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-3)' }}
                        >
                          {[item.speedStr, item.etaStr].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>

                    {/* Percent */}
                    <span
                      className="font-['Geist_Mono'] tabular-nums shrink-0"
                      style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-2)' }}
                    >
                      {Math.round(pct)}%
                    </span>

                    {/* Pause / Resume control */}
                    {(onPauseDownload || onResumeDownload) && item.jobId && (
                      <button
                        type="button"
                        onClick={() => {
                          if (item.state === 'paused') {
                            onResumeDownload?.(item.jobId);
                          } else {
                            onPauseDownload?.(item.jobId);
                          }
                        }}
                        className="w-7 h-7 rounded-[4px] flex items-center justify-center shrink-0 transition-colors duration-150 active:scale-[0.97]"
                        style={{
                          background: 'var(--raised)',
                          border: '1px solid var(--border)',
                          color: 'var(--text-2)',
                        }}
                        title={item.state === 'paused' ? 'Resume download' : 'Pause download'}
                        aria-label={item.state === 'paused' ? 'Resume download' : 'Pause download'}
                      >
                        {item.state === 'paused' ? (
                          <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                        ) : (
                          <Pause className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>

                  {/* 2px progress line on row bottom edge — transform-based (spec) */}
                  <div
                    className="absolute inset-x-0 bottom-0 h-[2px] origin-left transition-transform duration-300"
                    style={{
                      background: 'var(--accent)',
                      transform: `scaleX(${pct / 100})`,
                    }}
                    aria-hidden="true"
                  />
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ── (3) RECENT DOWNLOADS ─────────────────────────────────────────── */}
      <section ref={recentRef} className="mt-10">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2
            className="font-semibold flex items-center gap-2"
            style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)' }}
          >
            Recent
            {displayItems.length > 0 && (
              <span
                className="font-['Geist_Mono'] tabular-nums"
                style={{
                  fontSize: 'var(--fs-xs)',
                  color: 'var(--text-3)',
                  background: 'var(--raised)',
                  border: '1px solid var(--border)',
                  borderRadius: '4px',
                  padding: '0 5px',
                }}
              >
                {displayItems.length}
              </span>
            )}
          </h2>

          <div className="flex items-center gap-3">
            {displayItems.length > 0 && onClearRecent && (
              <button
                type="button"
                onClick={onClearRecent}
                className="transition-colors duration-150"
                style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-2)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-3)'; }}
                aria-label="Clear recent downloads from home"
              >
                Clear
              </button>
            )}
            {hasMoreThanGrid && (
              <button
                type="button"
                onClick={onSwitchToDownloader}
                className="flex items-center gap-1 transition-colors duration-150"
                style={{ fontSize: 'var(--fs-sm)', color: 'var(--accent)' }}
                aria-label={`View all ${totalDoneCount} downloads`}
              >
                <span>View all ({totalDoneCount})</span>
                <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {displayItems.length === 0 ? (
          <div
            className="rounded-[12px] border border-dashed flex flex-col items-center text-center gap-3 py-16"
            style={{ border: '1px dashed var(--border-strong)', background: 'transparent' }}
          >
            <div
              className="w-10 h-10 rounded-[6px] flex items-center justify-center"
              style={{ background: 'var(--raised)', border: '1px solid var(--border-strong)' }}
            >
              <Inbox className="w-5 h-5" style={{ color: 'var(--text-3)' }} strokeWidth={1.5} />
            </div>
            <div>
              <p className="font-medium" style={{ fontSize: 'var(--fs-base)', color: 'var(--text)' }}>
                Nothing downloaded yet
              </p>
              <p className="mt-1" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', maxWidth: '280px' }}>
                Paste a link above and your finished downloads will appear here.
              </p>
            </div>
          </div>
        ) : (
          <div
            className="grid gap-5"
            style={{ gridTemplateColumns: `repeat(auto-fill, minmax(${CARD_MIN_WIDTH}px, 1fr))` }}
          >
            {displayItems.map((item) => (
              <RecentCard
                key={item.id}
                item={item}
                onOpenPlayer={onOpenPlayer}
                onOpenGallery={onOpenGallery}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
