import React, { useEffect, useRef } from 'react';
import { X, Download, Film, Music, AlertCircle, Image } from 'lucide-react';
import { fmtBytes } from '../../lib/formatters';
import { api } from '../../lib/api';

/**
 * DownloadInspectorDialog
 *
 * Centered modal dialog (600px wide) for inspecting and downloading a single
 * URL. Opened from HomeView, ExploreView (pasted URL or result card).
 *
 * Props:
 *   isOpen            boolean
 *   onClose           () => void
 *   isAnalyzing       boolean
 *   analyzedData      object | null  — API response from api.previewLink
 *   analyzeError      string
 *   selectedFormatType 'video' | 'audio'
 *   setSelectedFormatType (type) => void
 *   selectedQualityId  string
 *   setSelectedQualityId (id) => void
 *   qualityOptions     array
 *   galleryLimit       number
 *   setGalleryLimit    (n) => void
 *   outputDir          string
 *   onConfirmDownload  () => void   — start download with current selection
 *   query              string        — raw query / URL for display
 *   triggerRef         ref           — element to return focus to on close
 */
export default function DownloadInspectorDialog({
  isOpen,
  onClose,
  isAnalyzing,
  analyzedData,
  analyzeError,
  selectedFormatType,
  setSelectedFormatType,
  selectedQualityId,
  setSelectedQualityId,
  qualityOptions = [],
  galleryLimit,
  setGalleryLimit,
  outputDir = '',
  onConfirmDownload,
  onAddToQueue,
  query: _query = '',
  triggerRef,
}) {
  const dialogRef  = useRef(null);
  const closeRef   = useRef(null);

  /* ── Focus trap ─────────────────────────────────────────────────────── */
  useEffect(() => {
    if (!isOpen) return;
    // Move focus into dialog
    requestAnimationFrame(() => { closeRef.current?.focus(); });

    const FOCUSABLE =
      'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

    const trap = (e) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.key !== 'Tab') return;
      const els = Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE) ?? []);
      if (!els.length) return;
      const first = els[0];
      const last  = els[els.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', trap);
    return () => document.removeEventListener('keydown', trap);
  }, [isOpen, onClose]);

  /* ── Return focus on close ──────────────────────────────────────────── */
  useEffect(() => {
    if (!isOpen && triggerRef?.current) {
      triggerRef.current.focus();
    }
  }, [isOpen, triggerRef]);

  if (!isOpen) return null;

  const isGallery = analyzedData?.tool === 'gallery-dl' || analyzedData?.type === 'gallery';

  /* ── Build primary button label ──────────────────────────────────────── */
  const getButtonLabel = () => {
    if (!analyzedData) return 'Download';
    if (isGallery) return 'Download collection';
    if (selectedFormatType === 'audio') {
      const qId = (selectedQualityId || 'mp3').toUpperCase();
      return `Download ${qId}`;
    }
    return `Download ${selectedQualityId || 'video'}`;
  };

  /* ── Truncate save location ─────────────────────────────────────────── */
  const truncPath = (p, maxLen = 44) => {
    if (!p || p.length <= maxLen) return p;
    const half = Math.floor(maxLen / 2);
    return `${p.slice(0, half)}…${p.slice(-half)}`;
  };

  return (
    /* Backdrop */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(10, 10, 9, 0.62)' }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      aria-modal="true"
      role="dialog"
      aria-label="Download"
    >
      {/* Dialog panel */}
      <div
        ref={dialogRef}
        className="w-full flex flex-col overflow-hidden animate-[scaleIn_0.18s_cubic-bezier(0.16,1,0.3,1)_both]"
        style={{
          maxWidth: '600px',
          maxHeight: '90vh',
          background: 'var(--surface)',
          border: '1px solid var(--border-strong)',
          borderRadius: '12px',
          boxShadow: 'none',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between shrink-0"
          style={{
            padding: '16px 20px 14px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <h2 style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: 'var(--text)' }}>
            Download
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-[6px] flex items-center justify-center transition-colors duration-150 active:scale-[0.97]"
            style={{
              width: '28px', height: '28px',
              color: 'var(--text-3)',
              background: 'transparent',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--raised)'; e.currentTarget.style.color = 'var(--text-2)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--text-3)'; }}
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto" style={{ padding: '20px' }}>
          {/* ── Loading state ── */}
          {isAnalyzing && (
            <div className="flex flex-col items-center justify-center gap-3 py-16"
                 style={{ color: 'var(--text-3)' }}>
              <div
                className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
                style={{ borderColor: `var(--accent) transparent transparent transparent` }}
              />
              <p style={{ fontSize: 'var(--fs-sm)', fontFamily: '"Geist Mono", monospace' }}>
                Fetching metadata…
              </p>
            </div>
          )}

          {/* ── Error state ── */}
          {!isAnalyzing && analyzeError && (
            <div
              className="flex items-start gap-3 rounded-[6px] p-4"
              style={{ background: 'rgba(240,138,126,0.08)', border: '1px solid rgba(240,138,126,0.25)' }}
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} strokeWidth={1.5} />
              <p style={{ fontSize: 'var(--fs-base)', color: 'var(--danger)' }}>{analyzeError}</p>
            </div>
          )}

          {/* ── Gallery inspector ── */}
          {!isAnalyzing && analyzedData && isGallery && (
            <div className="flex flex-col gap-4">
              {/* Thumbnail 192×108 */}
              <div className="flex gap-4 items-start">
                <div
                  className="shrink-0 rounded-[6px] overflow-hidden flex items-center justify-center"
                  style={{ width: '192px', height: '108px', background: 'var(--raised)', border: '1px solid var(--border)' }}
                >
                  {analyzedData.thumbnail
                    ? <img src={analyzedData.thumbnail} alt="" className="w-full h-full object-cover" />
                    : <Image className="w-8 h-8" style={{ color: 'var(--text-3)' }} strokeWidth={1.5} />
                  }
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                  <h3
                    className="line-clamp-2 leading-snug"
                    style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: 'var(--text)' }}
                  >
                    {analyzedData.title || 'Media collection'}
                  </h3>
                  <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)' }}>
                    {analyzedData.count ? `${analyzedData.count} items detected` : 'Batch download'}
                    {' · '}Images, GIFs &amp; videos
                  </p>
                  <p className="line-clamp-2 mt-1" style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', lineHeight: 1.5 }}>
                    All original full-resolution items will be downloaded to your folder.
                  </p>
                </div>
              </div>

              {/* Download limit */}
              <div className="flex items-center gap-3">
                <label style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)', whiteSpace: 'nowrap' }}>
                  Download limit
                </label>
                <select
                  value={galleryLimit}
                  onChange={(e) => setGalleryLimit(Number(e.target.value))}
                  className="rounded-[6px] border transition-colors duration-150 focus:outline-none cursor-pointer"
                  style={{
                    background: 'var(--raised)',
                    border: '1px solid var(--border-strong)',
                    color: 'var(--text)',
                    fontSize: 'var(--fs-sm)',
                    fontFamily: '"Geist Mono", monospace',
                    padding: '5px 8px',
                  }}
                >
                  <option value={0}>All items</option>
                  <option value={10}>First 10</option>
                  <option value={25}>First 25</option>
                  <option value={50}>First 50</option>
                  <option value={100}>First 100</option>
                </select>
              </div>
            </div>
          )}

          {/* ── Video/YT-DLP inspector ── */}
          {!isAnalyzing && analyzedData && !isGallery && (
            <div className="flex flex-col gap-5">
              {/* Thumbnail + meta */}
              <div className="flex gap-4 items-start">
                {/* 192×108 — NO play overlay */}
                <div
                  className="shrink-0 rounded-[6px] overflow-hidden flex items-center justify-center"
                  style={{ width: '192px', height: '108px', background: 'var(--raised)', border: '1px solid var(--border)' }}
                >
                  {analyzedData.thumbnail
                    ? <img src={analyzedData.thumbnail} alt="" className="w-full h-full object-cover" />
                    : <Film className="w-8 h-8" style={{ color: 'var(--text-3)' }} strokeWidth={1.5} />
                  }
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <h3
                    className="line-clamp-2 leading-snug"
                    style={{ fontSize: 'var(--fs-md)', fontWeight: 600, color: 'var(--text)' }}
                  >
                    {analyzedData.title || 'Untitled'}
                  </h3>
                  {/* Meta line */}
                  <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', fontFamily: '"Geist Mono", monospace' }}>
                    {[
                      analyzedData.channel,
                      analyzedData.duration && `${Math.floor(analyzedData.duration / 60)}:${String(analyzedData.duration % 60).padStart(2, '0')}`,
                      analyzedData.views && (analyzedData.views > 1_000_000
                        ? `${(analyzedData.views / 1_000_000).toFixed(1)}M views`
                        : `${analyzedData.views} views`),
                    ].filter(Boolean).join(' · ')}
                  </p>
                  {/* Description clamped to 2 lines */}
                  {analyzedData.description && (
                    <p
                      className="line-clamp-2 mt-1"
                      style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-3)', lineHeight: 1.5, overflowWrap: 'break-word', wordBreak: 'break-word' }}
                    >
                      {analyzedData.description}
                    </p>
                  )}
                </div>
              </div>

              {/* Video / Audio segmented control */}
              <div
                className="flex rounded-[6px] p-0.5"
                style={{ background: 'var(--raised)', border: '1px solid var(--border)', width: 'fit-content' }}
                role="group"
                aria-label="Download type"
              >
                {[
                  { id: 'video', label: 'Video', Icon: Film },
                  { id: 'audio', label: 'Audio', Icon: Music },
                ].map(({ id, label, Icon }) => {
                  const isActive = selectedFormatType === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setSelectedFormatType(id);
                        if (id === 'audio' && (selectedQualityId === '1080p' || selectedQualityId === '720p' || selectedQualityId === '480p' || selectedQualityId === '360p')) {
                          setSelectedQualityId('mp3');
                        } else if (id === 'video' && (selectedQualityId === 'mp3' || selectedQualityId === 'm4a')) {
                          setSelectedQualityId('1080p');
                        }
                      }}
                      className="flex items-center gap-1.5 rounded-[4px] transition-colors duration-150 active:scale-[0.97]"
                      style={{
                        height: '32px',
                        padding: '0 14px',
                        fontSize: 'var(--fs-base)',
                        fontWeight: isActive ? 600 : 400,
                        background: isActive ? 'var(--surface)' : 'transparent',
                        color: isActive ? 'var(--text)' : 'var(--text-3)',
                        border: isActive ? '1px solid var(--border-strong)' : '1px solid transparent',
                      }}
                    >
                      <Icon className="w-3.5 h-3.5" strokeWidth={1.5} />
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Quality option list — compact radio rows */}
              <div
                className="flex flex-col rounded-[6px] overflow-hidden"
                style={{ border: '1px solid var(--border)', background: 'var(--surface)' }}
                role="radiogroup"
                aria-label={selectedFormatType === 'audio' ? 'Audio format' : 'Video quality'}
              >
                {qualityOptions.map((opt, idx) => {
                  const isSelected = selectedQualityId === opt.id;
                  // Build right-side meta: ext + size (avoid repeating format name)
                  const extLabel = opt.ext && opt.ext.toUpperCase() !== opt.label?.toUpperCase().split(' ')[0]
                    ? opt.ext
                    : null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setSelectedQualityId(opt.id)}
                      className="flex items-center justify-between gap-3 w-full text-left transition-colors duration-100"
                      style={{
                        height: '44px',
                        padding: '0 14px',
                        borderTop: idx > 0 ? '1px solid var(--border)' : undefined,
                        background: isSelected ? 'var(--raised)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      {/* Radio dot + label */}
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="shrink-0 w-4 h-4 rounded-full flex items-center justify-center border transition-colors"
                          style={{
                            border: isSelected ? '5px solid var(--accent)' : '1px solid var(--border-strong)',
                          }}
                        />
                        <span
                          style={{
                            fontSize: 'var(--fs-base)',
                            fontWeight: isSelected ? 500 : 400,
                            color: isSelected ? 'var(--text)' : 'var(--text-2)',
                          }}
                        >
                          {opt.label || opt.id}
                        </span>
                      </div>

                      {/* Right: ext · size */}
                      <div
                        className="shrink-0 font-['Geist_Mono'] tabular-nums"
                        style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-3)' }}
                      >
                        {[extLabel, opt.size_bytes ? fmtBytes(opt.size_bytes) : null].filter(Boolean).join(' · ')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="shrink-0 flex items-center justify-between gap-3"
          style={{
            padding: '14px 20px',
            borderTop: '1px solid var(--border)',
            background: 'var(--surface)',
          }}
        >
          {/* Save location */}
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
            <span
              className="font-['Geist_Mono'] truncate tabular-nums shrink"
              style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-3)', maxWidth: '200px' }}
              title={outputDir}
            >
              {truncPath(outputDir)}
            </span>
            {outputDir && (
              <button
                type="button"
                onClick={() => api.openOutputFolder(outputDir).catch(() => {})}
                className="transition-colors duration-150 shrink-0 whitespace-nowrap"
                style={{ fontSize: 'var(--fs-xs)', color: 'var(--accent)' }}
              >
                Change
              </button>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[6px] transition-colors duration-150 active:scale-[0.97]"
              style={{
                height: '36px', padding: '0 14px',
                fontSize: 'var(--fs-base)',
                color: 'var(--text-2)',
                background: 'transparent',
                border: '1px solid var(--border)',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--raised)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
            >
              Cancel
            </button>
            {onAddToQueue && (
              <button
                type="button"
                onClick={onAddToQueue}
                disabled={isAnalyzing || (!analyzedData && !analyzeError)}
                className="rounded-[6px] transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                style={{
                  height: '36px', padding: '0 14px',
                  fontSize: 'var(--fs-base)',
                  color: 'var(--text-2)',
                  background: 'var(--raised)',
                  border: '1px solid var(--border)',
                }}
              >
                Add to queue
              </button>
            )}
            <button
              type="button"
              onClick={onConfirmDownload}
              disabled={isAnalyzing || (!analyzedData && !analyzeError)}
              className="rounded-[6px] font-semibold flex items-center gap-2 transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                height: '36px', padding: '0 16px',
                fontSize: 'var(--fs-base)',
                background: 'var(--accent)',
                color: 'var(--on-accent)',
              }}
            >
              <Download className="w-4 h-4" strokeWidth={1.5} />
              {getButtonLabel()}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
