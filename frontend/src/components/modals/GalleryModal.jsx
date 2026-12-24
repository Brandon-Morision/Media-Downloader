import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X, ChevronLeft, ChevronRight, Image as ImageIcon, ImageOff, Folder,
  Heart, Info, MoreHorizontal, ZoomIn, ZoomOut, RotateCw, RotateCcw, Expand, Shrink,
  Scan, Database, Calendar, MapPin, User, Send, Check, Copy, ExternalLink, Film, Play,
} from 'lucide-react';
import { api } from '../../lib/api';
import { fmtBytes, fmtDate } from '../../lib/formatters';

/* ────────────────────────────────────────────────────────────────────────────
   DESIGN TOKENS
   Surfaces (darkest → lightest):  var(--bg-titlebar) · var(--bg-sidebar) · var(--bg) · var(--surface) · var(--raised)
   Accent: var(--accent).  Radius: rounded-[12px] for panels, rounded-[6px] for controls.
   Controls: 36px hit area (w-9 h-9), 18px icons.
──────────────────────────────────────────────────────────────────────────── */

const VIDEO_EXTS = ['mp4', 'webm', 'mov', 'mkv', 'm4v', 'avi', 'flv', 'wmv', 'ts'];
export const isVideoFile = (name = '') => {
  const ext = (name.split('.').pop() || '').toLowerCase();
  return VIDEO_EXTS.includes(ext);
};

const TRANSPARENT_EXTS = ['png', 'webp', 'gif', 'svg', 'avif'];
const CHECKER_STYLE = {
  backgroundColor: '#151412',
  backgroundImage:
    'linear-gradient(45deg,#1C1B19 25%,transparent 25%),linear-gradient(-45deg,#1C1B19 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#1C1B19 75%),linear-gradient(-45deg,transparent 75%,#1C1B19 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
};

const MIN_SCALE = 0.1;
const MAX_SCALE = 8;
const ZOOM_STEP = 1.25;
const STAGE_MARGIN = 48; // breathing room around a fitted image
const MAX_FIT_UPSCALE = 3; // small images are enlarged to fill the stage, but not beyond 300%

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/* ── Small reusable controls ─────────────────────────────────────────────── */

function IconButton({ title, onClick, active = false, className = '', children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active || undefined}
      onClick={onClick}
      className={`w-9 h-9 rounded-[6px] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        active
          ? 'bg-[var(--raised)] text-[var(--accent)]'
          : 'text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] active:bg-[var(--raised)]'
      } ${className}`}
    >
      {children}
    </button>
  );
}

function ToolButton({ title, onClick, active = false, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`h-9 px-3 rounded-[6px] text-[length:var(--fs-sm)] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
        active
          ? 'bg-[var(--raised)] text-[var(--text)] border border-[var(--border-strong)] font-semibold'
          : 'text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] border border-transparent'
      }`}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="w-px h-5 bg-[var(--border)] mx-1.5 shrink-0" />;

/* ════════════════════════════════════════════════════════════════════════════
   GALLERY MODAL
════════════════════════════════════════════════════════════════════════════ */

let sessionPhotoMaximized = true;

export default function GalleryModal({ isOpen, onClose, downloadItem }) {
  const outDir = downloadItem?.outputDir ? downloadItem.outputDir.replace(/[/\\]+$/, '') : '';

  // Memoised so effects that depend on `files` don't re-run on every render.
  const files = useMemo(() => {
    const raw = downloadItem?.files || [];
    const resolve = (p) => {
      const isAbs = p.includes(':') || p.startsWith('/') || p.startsWith('\\') || p.startsWith('http');
      return !isAbs && outDir && p ? `${outDir}\\${p}` : p;
    };
    if (raw.length > 0) {
      return raw.map((f) => {
        if (typeof f === 'string') {
          return { name: f.split(/[/\\]/).pop() || f, path: resolve(f) };
        }
        const p = f?.path || '';
        return { ...f, name: f?.name || (p ? p.split(/[/\\]/).pop() : 'Photo'), path: resolve(p) };
      });
    }
    return downloadItem?.thumbnail
      ? [{ name: downloadItem.filename || 'Image', path: downloadItem.thumbnail }]
      : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [downloadItem?.id, downloadItem?.filename, downloadItem?.files, downloadItem?.outputDir, downloadItem?.thumbnail]);

  const totalCount = files.length || 1;
  const [currentIndex, setCurrentIndex] = useState(0);
  const [urls, setUrls] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Layout & panels
  const [showDetails, setShowDetails] = useState(false);
  const [activeTab, setActiveTab] = useState('details'); // 'details' | 'notes'
  const initialIsVideo = isVideoFile(files[0]?.name || downloadItem?.filename);
  const [isMaximized, setIsMaximized] = useState(!initialIsVideo ? sessionPhotoMaximized : false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [videoThumbs, setVideoThumbs] = useState({});
  const videoRef = useRef(null);
  const thumbRefs = useRef([]);
  const shellRef = useRef(null);
  const openerRef = useRef(null);

  // View state: mode 'fit' scales the image to the stage, 'custom' uses `scale`.
  const [view, setView] = useState({ mode: 'fit', scale: 1, pan: { x: 0, y: 0 }, rotation: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [naturalDims, setNaturalDims] = useState(null);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const stageRef = useRef(null);
  const dragRef = useRef(null);

  // Notes (persisted per item)
  const itemKey = `nd_comments_${downloadItem?.id || downloadItem?.historyId || downloadItem?.filename || 'default'}`;
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState('');

  /* ── Derived values ───────────────────────────────────────────────────── */

  const currentFile = files[currentIndex] || files[0];
  const isCurVideo = isVideoFile(currentFile?.name);
  const activeUrl = urls[currentFile?.path] || currentFile?.path || downloadItem?.thumbnail;

  const quarterTurn = Math.abs(Math.round(view.rotation / 90)) % 2 === 1;
  const baseW = naturalDims ? (quarterTurn ? naturalDims.height : naturalDims.width) : 0;
  const baseH = naturalDims ? (quarterTurn ? naturalDims.width : naturalDims.height) : 0;

  const fitScale =
    naturalDims && viewport.w > 0 && viewport.h > 0
      ? clamp(
          Math.min(
            (viewport.w - STAGE_MARGIN * 2) / baseW,
            (viewport.h - STAGE_MARGIN * 2) / baseH,
            MAX_FIT_UPSCALE
          ),
          0.02,
          MAX_FIT_UPSCALE
        )
      : 1;

  const isFit = view.mode === 'fit';
  const scale = isFit ? fitScale : view.scale;
  const canPan = !isFit && scale > fitScale * 1.001;
  const isActualSize = Math.abs(scale - 1) < 0.005;

  /* ── View actions ─────────────────────────────────────────────────────── */

  const clampPan = (p, s) => {
    const maxX = Math.max(0, (baseW * s + viewport.w) / 2 - 120);
    const maxY = Math.max(0, (baseH * s + viewport.h) / 2 - 120);
    return { x: clamp(p.x, -maxX, maxX), y: clamp(p.y, -maxY, maxY) };
  };

  // Zoom to `nextRaw`, keeping the point under `anchor` (relative to stage centre) fixed.
  const zoomTo = (nextRaw, anchor) => {
    setView((v) => {
      const s1 = v.mode === 'fit' ? fitScale : v.scale;
      const s2 = clamp(nextRaw, MIN_SCALE, MAX_SCALE);
      if (Math.abs(s2 - fitScale) / fitScale < 0.02) {
        return { ...v, mode: 'fit', pan: { x: 0, y: 0 } }; // snap back to fit
      }
      const a = anchor || { x: 0, y: 0 };
      const ratio = s2 / s1;
      const pan = clampPan(
        { x: a.x - (a.x - v.pan.x) * ratio, y: a.y - (a.y - v.pan.y) * ratio },
        s2
      );
      return { ...v, mode: 'custom', scale: s2, pan };
    });
  };

  const zoomIn = () => zoomTo(scale * ZOOM_STEP);
  const zoomOut = () => zoomTo(scale / ZOOM_STEP);
  const toFit = () => setView((v) => ({ ...v, mode: 'fit', pan: { x: 0, y: 0 } }));
  const toActualSize = () => zoomTo(1);
  const rotate = (dir = 1) =>
    setView((v) => ({ ...v, mode: 'fit', pan: { x: 0, y: 0 }, rotation: v.rotation + 90 * dir }));

  const anchorFromEvent = (e) => {
    const r = stageRef.current.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };

  const handleWheel = (e) => {
    if (isCurVideo || !naturalDims) return;
    e.preventDefault();
    zoomTo(scale * Math.exp(-e.deltaY * 0.0015), anchorFromEvent(e));
  };

  const handleDoubleClick = (e) => {
    if (isCurVideo || !naturalDims || e.target.closest('button')) return;
    if (isFit) zoomTo(Math.max(1, fitScale * 2), anchorFromEvent(e));
    else toFit();
  };

  const handlePointerDown = (e) => {
    if (!canPan || e.button !== 0 || e.target.closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, px: view.pan.x, py: view.pan.y };
    setIsDragging(true);
  };

  const handlePointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const next = { x: d.px + e.clientX - d.sx, y: d.py + e.clientY - d.sy };
    setView((v) => ({ ...v, pan: clampPan(next, scale) }));
  };

  const endDrag = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handlePrev = () => setCurrentIndex((i) => (i > 0 ? i - 1 : files.length - 1));
  const handleNext = () => setCurrentIndex((i) => (i < files.length - 1 ? i + 1 : 0));

  const toggleVideo = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  /* ── Favourites & notes ───────────────────────────────────────────────── */

  const favKey = `nd_fav_${downloadItem?.id || downloadItem?.filename || 'item'}`;

  const toggleFavorite = () => {
    try {
      const next = !isFavorite;
      setIsFavorite(next);
      localStorage.setItem(favKey, String(next));
    } catch {}
  };

  const handleAddComment = (e) => {
    e?.preventDefault();
    if (!newComment.trim()) return;
    const item = {
      id: Date.now(),
      text: newComment.trim(),
      date: new Date().toLocaleDateString(undefined, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
      }),
    };
    const updated = [item, ...comments];
    setComments(updated);
    try { localStorage.setItem(itemKey, JSON.stringify(updated)); } catch {}
    setNewComment('');
  };

  const copyPath = () => {
    const p = currentFile?.path || downloadItem?.outputDir || '';
    if (p && navigator.clipboard) {
      navigator.clipboard.writeText(p);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    }
    setShowMoreMenu(false);
  };

  const handleOpenFolder = () => {
    const target = outDir || downloadItem?.outputDir || currentFile?.path;
    if (target) api.openOutputFolder(target);
  };

  /* ── Effects ──────────────────────────────────────────────────────────── */

  // Details panel starts closed for each new item
  useEffect(() => {
    setShowDetails(false);
    setShowMoreMenu(false);
  }, [downloadItem?.id, downloadItem?.filename]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(itemKey);
      setComments(saved ? JSON.parse(saved) : []);
    } catch {
      setComments([]);
    }
  }, [itemKey]);

  useEffect(() => {
    try { setIsFavorite(localStorage.getItem(favKey) === 'true'); } catch { setIsFavorite(false); }
  }, [favKey]);

  // Reset the view whenever the displayed file changes
  useEffect(() => {
    setView({ mode: 'fit', scale: 1, pan: { x: 0, y: 0 }, rotation: 0 });
    setNaturalDims(null);
    setLoadError(false);
  }, [currentIndex, downloadItem?.id]);

  // Track stage size so "fit" always matches the real available space
  useEffect(() => {
    if (!isOpen) return undefined;
    const el = stageRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([entry]) => {
      setViewport({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, downloadItem?.id]);

  const toggleMaximize = () => {
    setIsMaximized((m) => {
      const next = !m;
      if (!isCurVideo) {
        sessionPhotoMaximized = next;
      }
      return next;
    });
  };

  const handleClose = () => {
    onClose();
    if (openerRef.current && typeof openerRef.current.focus === 'function') {
      openerRef.current.focus();
    }
  };

  useEffect(() => {
    if (isOpen) {
      openerRef.current = document.activeElement;
      requestAnimationFrame(() => {
        if (shellRef.current) {
          shellRef.current.focus();
        }
      });
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (openerRef.current && typeof openerRef.current.focus === 'function') {
        openerRef.current.focus();
      }
    };
  }, []);

  // Always read the latest handlers from here, so listeners below stay stable
  const actionsRef = useRef({});
  actionsRef.current = {
    onClose: handleClose, handleClose, handlePrev, handleNext, zoomIn, zoomOut, toFit, toActualSize, rotate,
    toggleVideo, handleWheel, isFit, isCurVideo, showMoreMenu,
    closeMenu: () => setShowMoreMenu(false),
    toggleDetails: () => setShowDetails((s) => !s),
    toggleMaximize,
  };

  // Wheel must be a non-passive native listener, otherwise preventDefault() is ignored
  useEffect(() => {
    if (!isOpen) return undefined;
    const el = stageRef.current;
    if (!el) return undefined;
    const onWheel = (e) => actionsRef.current.handleWheel(e);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [isOpen, downloadItem?.id]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      const t = e.target;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const a = actionsRef.current;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        e.preventDefault();
        if (a.showMoreMenu) a.closeMenu();
        else a.handleClose();
      } else if (e.code === 'Space') {
        if (a.isCurVideo) { e.preventDefault(); a.toggleVideo(); }
      } else if (e.key === 'ArrowLeft') { e.preventDefault(); a.handlePrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); a.handleNext(); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); a.zoomIn(); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); a.zoomOut(); }
      else if (e.key === '0') { e.preventDefault(); a.toFit(); }
      else if (e.key === '1') { e.preventDefault(); a.toActualSize(); }
      else if (key === 'r') { e.preventDefault(); a.rotate(e.shiftKey ? -1 : 1); }
      else if (key === 'i') { e.preventDefault(); a.toggleDetails(); }
      else if (key === 'f') { e.preventDefault(); a.toggleMaximize(); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Resolve media URLs through the pywebview bridge
  useEffect(() => {
    let active = true;
    async function loadUrls() {
      if (!files.length) { setIsLoading(false); return; }
      setIsLoading(true);

      const directMap = {};
      const localPaths = [];
      files.forEach((f) => {
        if (!f.path || f.path.startsWith('http://') || f.path.startsWith('https://')) {
          directMap[f.path] = f.path;
        } else {
          localPaths.push(f.path);
        }
      });

      if (localPaths.length === 0) {
        if (active) { setUrls(directMap); setIsLoading(false); }
        return;
      }

      try {
        const res = await api.getMediaUrls(localPaths);
        if (!active) return;
        const merged = { ...directMap, ...(res?.urls || {}) };
        localPaths.forEach((p) => {
          if (!merged[p] && downloadItem?.thumbnail) merged[p] = downloadItem.thumbnail;
        });
        setUrls(merged);
        setIsLoading(false);
      } catch {
        if (active) { setUrls(directMap); setIsLoading(false); }
      }
    }
    loadUrls();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files]);

  // Video poster frames for the filmstrip
  useEffect(() => {
    let active = true;
    async function loadVideoThumbs() {
      for (const f of files) {
        if (isVideoFile(f.name) && f.path && !f.path.startsWith('http')) {
          try {
            const res = await api.getVideoThumbnailUrl(f.path);
            if (active && res?.ok && res.url) {
              setVideoThumbs((prev) => ({ ...prev, [f.path]: res.url }));
            }
          } catch {}
        }
      }
    }
    loadVideoThumbs();
    return () => { active = false; };
  }, [files]);

  // Keep the active thumbnail visible in the filmstrip
  useEffect(() => {
    thumbRefs.current[currentIndex]?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [currentIndex]);

  if (!isOpen || !downloadItem) return null;

  /* ── Metadata ─────────────────────────────────────────────────────────── */

  const filename = currentFile?.name || downloadItem.filename || 'Untitled';
  const fileExt = filename.includes('.')
    ? filename.split('.').pop().toUpperCase()
    : (isCurVideo ? 'VIDEO' : 'IMAGE');

  const sizeBytes =
    currentFile?.sizeBytes ?? currentFile?.size ?? (totalCount === 1 ? downloadItem.sizeBytes : null);
  const formattedSize = sizeBytes ? fmtBytes(sizeBytes) : null;

  const dimensionsStr = naturalDims
    ? `${naturalDims.width} × ${naturalDims.height}`
    : (downloadItem.res || downloadItem.dimensions || null);

  const rawDate = downloadItem.finished_at || downloadItem.timestamp || downloadItem.date;
  const dateStr = rawDate ? fmtDate(rawDate) : null;

  const kindLabel = totalCount === 1 ? (isCurVideo ? 'Video' : 'Photo') : `${totalCount} items`;
  const subtitle = [kindLabel, formattedSize, fileExt].filter(Boolean).join(' · ');

  const detailRows = [
    { icon: Scan, label: 'Dimensions', value: dimensionsStr },
    { icon: Database, label: 'Size', value: formattedSize },
    { icon: isCurVideo ? Film : ImageIcon, label: 'Type', value: `${isCurVideo ? 'Video' : 'Photo'} · ${fileExt}` },
    { icon: Calendar, label: 'Date modified', value: dateStr },
    { icon: User, label: 'Source', value: downloadItem.uploader },
    { icon: MapPin, label: 'Location', value: downloadItem.location },
  ].filter((r) => r.value);

  const hasAlpha = !isCurVideo && TRANSPARENT_EXTS.includes(fileExt.toLowerCase());

  /* ── Render ───────────────────────────────────────────────────────────── */

  return (
    <div
      className={`fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center select-none animate-fade-in motion-reduce:!animate-none ${
        isMaximized ? 'p-0' : 'p-2 sm:p-6'
      }`}
      onMouseDown={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      {/* ── WINDOW SHELL ── */}
      <div
        ref={shellRef}
        tabIndex={-1}
        className={`bg-[var(--bg)] flex flex-col overflow-hidden animate-scale-in motion-reduce:!animate-none outline-none ${
          isMaximized ? 'w-full h-full rounded-none border-0' : 'w-full max-w-7xl h-[90vh] rounded-[12px] border border-[var(--border-strong)]'
        }`}
      >
        {/* ── HEADER ── */}
        <header className="h-14 px-4 sm:px-5 bg-[var(--bg-titlebar)] border-b border-[var(--border)] flex items-center justify-between shrink-0 relative z-30">
          <div className="flex items-center min-w-0">
            <div className="flex flex-col min-w-0">
              <span className="text-[14px] font-semibold text-[var(--text)] truncate tracking-tight">{filename}</span>
              <span className="text-[length:var(--fs-sm)] text-[var(--text-3)] font-mono truncate">{subtitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <IconButton
              title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              onClick={toggleFavorite}
              active={isFavorite}
              className={isFavorite ? '!bg-[rgba(240,138,126,0.12)] !text-[var(--danger)]' : ''}
            >
              <Heart className={`w-[18px] h-[18px] ${isFavorite ? 'fill-[var(--danger)]' : ''}`} strokeWidth={1.5} />
            </IconButton>

            <IconButton title="Details (I)" onClick={() => setShowDetails((s) => !s)} active={showDetails}>
              <Info className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </IconButton>

            <div className="relative">
              <IconButton title="More options" onClick={() => setShowMoreMenu((s) => !s)} active={showMoreMenu}>
                <MoreHorizontal className="w-[18px] h-[18px]" strokeWidth={1.5} />
              </IconButton>

              {showMoreMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowMoreMenu(false)} />
                  <div className="absolute right-0 top-11 w-52 bg-[var(--raised)] border border-[var(--border-strong)] rounded-[12px] p-1.5 z-50 text-[length:var(--fs-sm)] text-[var(--text)] animate-fadeIn origin-top-right">
                    <button
                      onClick={copyPath}
                      className="w-full px-3 py-2 rounded-[6px] text-left hover:bg-[var(--surface-hover)] flex items-center gap-2.5 transition-colors"
                    >
                      {copiedPath
                        ? <Check className="w-4 h-4 text-[var(--accent)]" strokeWidth={1.5} />
                        : <Copy className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />}
                      <span>{copiedPath ? 'Path copied' : 'Copy file path'}</span>
                    </button>
                    <button
                      onClick={() => { if (currentFile?.path) api.openFile(currentFile.path); setShowMoreMenu(false); }}
                      className="w-full px-3 py-2 rounded-[6px] text-left hover:bg-[var(--surface-hover)] flex items-center gap-2.5 transition-colors"
                    >
                      <ExternalLink className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />
                      <span>Open in default app</span>
                    </button>
                    <button
                      onClick={() => { handleOpenFolder(); setShowMoreMenu(false); }}
                      className="w-full px-3 py-2 rounded-[6px] text-left hover:bg-[var(--surface-hover)] flex items-center gap-2.5 transition-colors"
                    >
                      <Folder className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />
                      <span>Open containing folder</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            <Divider />

            <button
              type="button"
              onClick={handleClose}
              aria-label="Close gallery viewer"
              title="Close (Esc)"
              className="w-9 h-9 rounded-[6px] flex items-center justify-center text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] active:bg-[var(--raised)] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <X className="w-5 h-5" strokeWidth={1.5} />
            </button>
          </div>
        </header>

        {/* ── BODY ── */}
        <div className="flex-1 flex min-h-0 overflow-hidden">

          {/* FILMSTRIP: only when there is more than one item */}
          {totalCount > 1 && (
            <aside className="w-[88px] shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border)] flex flex-col">
              <div className="p-3 pb-2">
                <div className="w-full py-1.5 rounded-[6px] bg-[var(--surface)] border border-[var(--border)] text-[length:var(--fs-xs)] font-mono text-[var(--text-2)] text-center whitespace-nowrap tabular-nums">
                  {currentIndex + 1} / {totalCount}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto overflow-x-hidden px-3 pt-1 pb-4 flex flex-col items-center gap-2.5 [scrollbar-gutter:stable]">
                {files.map((file, i) => {
                  const isVid = isVideoFile(file.name);
                  const u = isVid ? (videoThumbs[file.path] || urls[file.path]) : (urls[file.path] || file.path);
                  const isActive = currentIndex === i;
                  return (
                    <button
                      key={`${file.path}-${i}`}
                      ref={(el) => { thumbRefs.current[i] = el; }}
                      onClick={() => setCurrentIndex(i)}
                      title={`${file.name || `Item ${i + 1}`} ${isVid ? '(Video)' : '(Photo)'}`}
                      className={`w-16 h-12 rounded-[6px] overflow-hidden shrink-0 relative group transition-opacity duration-150 focus:outline-none ${
                        isActive
                          ? 'ring-2 ring-[var(--accent)] opacity-100'
                          : 'ring-1 ring-[var(--border)] opacity-55 hover:opacity-100'
                      }`}
                    >
                      {u ? (
                        <img src={u} alt={file.name} className="w-full h-full object-cover" draggable={false} />
                      ) : (
                        <div className="w-full h-full bg-[var(--surface)] flex items-center justify-center text-[var(--text-3)]">
                          {isVid ? <Film className="w-4 h-4" strokeWidth={1.5} /> : <ImageIcon className="w-4 h-4" strokeWidth={1.5} />}
                        </div>
                      )}
                      {isVid && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/35 group-hover:bg-black/20 transition-colors">
                          <div className="w-5 h-5 rounded-full bg-black/70 flex items-center justify-center">
                            <Play className="w-2.5 h-2.5 text-white fill-white ml-0.5" />
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
                <div className="h-4 w-full shrink-0" aria-hidden="true" />
              </div>
            </aside>
          )}

          {/* CENTRE: canvas + docked toolbar */}
          <main className="flex-1 min-w-0 flex flex-col p-3 gap-3">
            <div
              ref={stageRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              onDoubleClick={handleDoubleClick}
              className={`group flex-1 min-h-0 relative rounded-[12px] border border-[var(--border)] overflow-hidden flex items-center justify-center touch-none bg-[var(--surface)] ${
                canPan ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
              }`}
            >
              {isLoading ? (
                <div className="flex flex-col items-center gap-3 text-[var(--text-3)] text-[length:var(--fs-sm)]">
                  <div
                    className="w-8 h-8 rounded-full border-2 border-t-transparent animate-spin"
                    style={{ borderColor: 'var(--accent) transparent transparent transparent' }}
                  />
                  <span>Loading {isCurVideo ? 'video' : 'photo'}…</span>
                </div>
              ) : loadError ? (
                <div className="flex flex-col items-center gap-3 text-center max-w-xs">
                  <div className="w-12 h-12 rounded-[12px] bg-[var(--surface-hover)] border border-[var(--border)] flex items-center justify-center">
                    <ImageOff className="w-5 h-5 text-[var(--text-3)]" strokeWidth={1.5} />
                  </div>
                  <div>
                    <p className="text-[13px] font-semibold text-[var(--text)]">Can't display this file</p>
                    <p className="text-[length:var(--fs-sm)] text-[var(--text-3)] mt-1">It may be missing, moved or corrupted.</p>
                  </div>
                  {currentFile?.path && (
                    <ToolButton title="Open in default app" onClick={() => api.openFile(currentFile.path)}>
                      <ExternalLink className="w-4 h-4" strokeWidth={1.5} /> Open in default app
                    </ToolButton>
                  )}
                </div>
              ) : isCurVideo ? (
                <div className="absolute inset-0 flex items-center justify-center p-6">
                  <video
                    key={currentFile?.path}
                    ref={videoRef}
                    src={activeUrl}
                    controls
                    autoPlay
                    onError={() => setLoadError(true)}
                    onLoadedMetadata={(e) =>
                      setNaturalDims({ width: e.target.videoWidth, height: e.target.videoHeight })
                    }
                    className="max-w-full max-h-full rounded-[12px] bg-black outline-none"
                  />
                </div>
              ) : (
                <img
                  key={currentFile?.path}
                  src={activeUrl}
                  alt={filename}
                  draggable={false}
                  onLoad={(e) =>
                    setNaturalDims({ width: e.target.naturalWidth, height: e.target.naturalHeight })
                  }
                  onError={() => setLoadError(true)}
                  className="shrink-0 select-none"
                  style={{
                    width: naturalDims?.width,
                    height: naturalDims?.height,
                    maxWidth: 'none',
                    opacity: naturalDims ? 1 : 0,
                    transform: `translate(${view.pan.x}px, ${view.pan.y}px) scale(${scale}) rotate(${view.rotation}deg)`,
                    transition: isDragging
                      ? 'none'
                      : 'transform 180ms cubic-bezier(0.23, 1, 0.32, 1), opacity 200ms ease-out',
                    imageRendering: scale > 2 ? 'pixelated' : 'auto',
                    ...(hasAlpha ? CHECKER_STYLE : null),
                  }}
                />
              )}

              {/* Prev / next: appear on hover or keyboard focus */}
              {totalCount > 1 && !isLoading && (
                <>
                  <button
                    onClick={handlePrev}
                    title="Previous (←)"
                    aria-label="Previous"
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-[6px] bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text)] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--raised)] active:scale-[0.97] transition-opacity duration-120 z-20"
                  >
                    <ChevronLeft className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                  <button
                    onClick={handleNext}
                    title="Next (→)"
                    aria-label="Next"
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-[6px] bg-[var(--surface)] border border-[var(--border-strong)] text-[var(--text)] flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-[var(--raised)] active:scale-[0.97] transition-opacity duration-120 z-20"
                  >
                    <ChevronRight className="w-5 h-5" strokeWidth={1.5} />
                  </button>
                </>
              )}
            </div>

            {/* ── TOOLBAR (docked below the canvas, never covers the image) ── */}
            <div className="flex justify-center shrink-0">
              <div className="flex items-center p-1 rounded-[12px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-2)]">
                {isCurVideo ? (
                  <>
                    <ToolButton
                      title="Open in default player"
                      onClick={() => currentFile?.path && api.openFile(currentFile.path)}
                    >
                      <ExternalLink className="w-4 h-4" strokeWidth={1.5} /> Open in player
                    </ToolButton>
                    <Divider />
                    <IconButton
                      title={isMaximized ? 'Restore window (F)' : 'Fill window (F)'}
                      onClick={toggleMaximize}
                    >
                      {isMaximized ? <Shrink className="w-[18px] h-[18px]" strokeWidth={1.5} /> : <Expand className="w-[18px] h-[18px]" strokeWidth={1.5} />}
                    </IconButton>
                  </>
                ) : (
                  <>
                    <IconButton title="Zoom out (−)" onClick={zoomOut}>
                      <ZoomOut className="w-[18px] h-[18px]" strokeWidth={1.5} />
                    </IconButton>
                    <span className="w-14 text-center text-[length:var(--fs-sm)] font-mono font-medium text-[var(--text)] tabular-nums">
                      {Math.round(scale * 100)}%
                    </span>
                    <IconButton title="Zoom in (+)" onClick={zoomIn}>
                      <ZoomIn className="w-[18px] h-[18px]" strokeWidth={1.5} />
                    </IconButton>

                    <Divider />

                    <ToolButton title="Fit to window (0)" onClick={toFit} active={isFit}>Fit</ToolButton>
                    <ToolButton title="Actual size (1)" onClick={toActualSize} active={!isFit && isActualSize}>100%</ToolButton>

                    <Divider />

                    <IconButton title="Rotate left (Shift+R)" onClick={() => rotate(-1)}>
                      <RotateCcw className="w-[18px] h-[18px]" strokeWidth={1.5} />
                    </IconButton>
                    <IconButton title="Rotate right (R)" onClick={() => rotate(1)}>
                      <RotateCw className="w-[18px] h-[18px]" strokeWidth={1.5} />
                    </IconButton>

                    <Divider />

                    <IconButton
                      title={isMaximized ? 'Restore window (F)' : 'Fill window (F)'}
                      onClick={toggleMaximize}
                    >
                      {isMaximized ? <Shrink className="w-[18px] h-[18px]" strokeWidth={1.5} /> : <Expand className="w-[18px] h-[18px]" strokeWidth={1.5} />}
                    </IconButton>
                  </>
                )}
              </div>
            </div>
          </main>

          {/* DETAILS PANEL */}
          <aside
            aria-hidden={!showDetails}
            className={`shrink-0 overflow-hidden bg-[var(--bg-sidebar)] transition-[width] duration-200 ease-out ${
              showDetails ? 'w-80 border-l border-[var(--border)]' : 'w-0'
            }`}
          >
            <div className="w-80 h-full flex flex-col p-4 gap-4 overflow-y-auto">
              {/* Segmented tabs */}
              <div className="grid grid-cols-2 p-1 rounded-[6px] bg-[var(--surface)] border border-[var(--border)] shrink-0">
                {[
                  { id: 'details', label: 'Details' },
                  { id: 'notes', label: comments.length ? `Notes (${comments.length})` : 'Notes' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`py-1 text-[length:var(--fs-sm)] font-medium rounded-[4px] transition-colors ${
                      activeTab === tab.id
                        ? 'bg-[var(--raised)] text-[var(--text)] font-semibold'
                        : 'text-[var(--text-3)] hover:text-[var(--text-2)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'details' ? (
                <div className="flex flex-col gap-3">
                  <dl className="rounded-[12px] bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)]">
                    {detailRows.map(({ icon: Icon, label, value }) => (
                      <div key={label} className="px-3.5 py-3 flex items-start gap-3">
                        <Icon className="w-4 h-4 text-[var(--text-3)] mt-0.5 shrink-0" strokeWidth={1.5} />
                        <div className="min-w-0">
                          <dt className="text-[length:var(--fs-xs)] text-[var(--text-3)] font-medium">{label}</dt>
                          <dd className="text-[length:var(--fs-sm)] font-medium text-[var(--text)] break-words font-mono tabular-nums">{value}</dd>
                        </div>
                      </div>
                    ))}
                  </dl>

                  {currentFile?.path && !currentFile.path.startsWith('http') && (
                    <div className="rounded-[12px] bg-[var(--surface)] border border-[var(--border)] p-3.5">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[length:var(--fs-xs)] text-[var(--text-3)] font-medium">Path</span>
                        <button
                          onClick={copyPath}
                          title="Copy path"
                          className="p-1 rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          {copiedPath ? <Check className="w-3.5 h-3.5 text-[var(--accent)]" strokeWidth={1.5} /> : <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />}
                        </button>
                      </div>
                      <p className="text-[length:var(--fs-xs)] font-mono text-[var(--text-2)] break-all leading-relaxed">{currentFile.path}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <form onSubmit={handleAddComment} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Add a note or tag…"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      className="flex-1 min-w-0 bg-[var(--surface)] border border-[var(--border)] rounded-[6px] px-3 py-2 text-[length:var(--fs-sm)] text-[var(--text)] placeholder-[var(--text-3)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      disabled={!newComment.trim()}
                      aria-label="Add note"
                      className="w-9 h-9 shrink-0 rounded-[6px] bg-[var(--accent)] hover:opacity-90 disabled:opacity-40 text-[var(--on-accent)] flex items-center justify-center transition-opacity"
                    >
                      <Send className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  </form>

                  <div className="flex flex-col gap-2">
                    {comments.length === 0 ? (
                      <div className="p-4 rounded-[12px] bg-[var(--surface)] border border-[var(--border)] text-center text-[var(--text-3)] text-[length:var(--fs-sm)]">
                        No notes yet for this item.
                      </div>
                    ) : (
                      comments.map((c) => (
                        <div key={c.id} className="p-3 rounded-[12px] bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-1">
                          <span className="text-[length:var(--fs-sm)] text-[var(--text)] break-words">{c.text}</span>
                          <span className="text-[10px] font-mono text-[var(--text-3)]">{c.date}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Pinned footer action */}
              <button
                onClick={handleOpenFolder}
                title="Open folder in File Explorer"
                className="mt-auto w-full bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border)] rounded-[6px] p-3 flex items-center justify-between text-[var(--text-2)] hover:text-[var(--text)] transition-colors group shrink-0"
              >
                <span className="flex items-center gap-2.5">
                  <Folder className="w-4 h-4 text-[var(--text-3)]" strokeWidth={1.5} />
                  <span className="text-[length:var(--fs-sm)] font-medium">Open folder</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--text-3)] group-hover:translate-x-0.5 transition-transform" strokeWidth={1.5} />
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
