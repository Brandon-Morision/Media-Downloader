import React, { useRef, useEffect } from 'react';
import { Play, Pause, SkipBack, SkipForward, Maximize2, X, Music, Repeat, Repeat1 } from 'lucide-react';

/**
 * Floating mini-player widget shown when the full player is minimized.
 *
 * For audio:  spinning vinyl disc with a live SVG progress ring around it.
 * For video:  a compact PiP-style video preview that continues to show the
 *             live video frame, with play/pause + prev/next controls.
 */
export default function MiniPlayer({
  isOpen,
  isPlaying,
  currentFile,
  coverArtUrl,
  title,
  currentIndex,
  totalFiles,
  isAudio,
  currentTime,
  duration,
  mediaRef,        // shared ref to the <audio> / <video> element
  repeatMode = 'off',
  onToggleRepeat,
  onTogglePlay,
  onPrev,
  onNext,
  onExpand,
  onClose,
}) {
  // Mirror the live video into a tiny <video> element inside the mini player
  // by sharing the same src URL from the original element.
  const miniVideoRef = useRef(null);

  useEffect(() => {
    if (isAudio || !isOpen) return;
    const src = mediaRef?.current;
    const mini = miniVideoRef.current;
    if (!src || !mini) return;

    // Re-use the same src URL — browser shares the decode pipeline
    if (src.src && mini.src !== src.src) {
      mini.src = src.src;
      mini.currentTime = src.currentTime;
      mini.muted = true; // audio comes from the main element
      if (!src.paused) mini.play().catch(() => {});
    }
  }, [isOpen, isAudio, mediaRef]);

  // Keep mini video time in sync with main element
  useEffect(() => {
    if (isAudio || !isOpen) return;
    const src = mediaRef?.current;
    const mini = miniVideoRef.current;
    if (!src || !mini) return;

    const onTime = () => {
      if (Math.abs(mini.currentTime - src.currentTime) > 0.5) {
        mini.currentTime = src.currentTime;
      }
    };
    const onPlay = () => mini.play().catch(() => {});
    const onPause = () => mini.pause();
    const onSrcChange = () => {
      mini.src = src.src;
      mini.currentTime = 0;
      if (!src.paused) mini.play().catch(() => {});
    };

    src.addEventListener('timeupdate', onTime);
    src.addEventListener('play', onPlay);
    src.addEventListener('pause', onPause);
    src.addEventListener('emptied', onSrcChange);
    return () => {
      src.removeEventListener('timeupdate', onTime);
      src.removeEventListener('play', onPlay);
      src.removeEventListener('pause', onPause);
      src.removeEventListener('emptied', onSrcChange);
    };
  }, [isOpen, isAudio, mediaRef]);

  if (!isOpen) return null;

  // Progress ring math (audio vinyl ring)
  const RING_R = 24;
  const RING_CIRC = 2 * Math.PI * RING_R;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const dashOffset = RING_CIRC * (1 - progress);

  if (isAudio) {
    /* ── AUDIO MINI PLAYER ─────────────────────────────────────────────────── */
    return (
      <div
        onClick={onExpand}
        className="fixed bottom-5 right-6 z-50 flex items-center gap-3 p-2 pr-3.5 bg-[var(--surface)]/95 backdrop-blur-xl border border-[var(--border-strong)] rounded-[12px] cursor-pointer hover:border-[var(--accent)] transition-colors duration-150 select-none group max-w-sm"
        title="Click to reopen full player"
      >
        {/* Vinyl Disc + Progress Ring */}
        <div className="relative shrink-0 flex items-center justify-center" style={{ width: 44, height: 44 }}>
          {/* SVG progress ring */}
          <svg
            className="absolute inset-0 pointer-events-none"
            style={{ width: 44, height: 44, transform: 'rotate(-90deg)' }}
            viewBox="0 0 56 56"
          >
            {/* Track ring */}
            <circle
              cx="28" cy="28" r={RING_R}
              fill="none"
              stroke="rgba(255,255,255,0.10)"
              strokeWidth="3"
            />
            {/* Progress arc */}
            <circle
              cx="28" cy="28" r={RING_R}
              fill="none"
              stroke="var(--acc, #00e599)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={RING_CIRC}
              strokeDashoffset={dashOffset}
              style={{ transition: 'stroke-dashoffset 0.4s linear' }}
            />
          </svg>

          {/* Vinyl disc */}
          <div className="relative w-8 h-8 rounded-full overflow-hidden vinyl-disc flex items-center justify-center border border-white/20 ">
            <div
              className={`w-full h-full rounded-full flex items-center justify-center animate-vinyl-spin ${
                !isPlaying ? 'paused' : ''
              }`}
            >
              {coverArtUrl ? (
                <img
                  src={coverArtUrl}
                  alt="Cover Art"
                  className="w-full h-full object-cover rounded-full"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-brand-acc to-pink-500 flex items-center justify-center text-white">
                  <Music className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
            {/* Spindle hole */}
            <div className="absolute w-1.5 h-1.5 rounded-full bg-surface-1 border border-white/30" />
          </div>
        </div>

        {/* Track info & mini EQ */}
        <div className="flex flex-col min-w-0 max-w-[130px] sm:max-w-[160px]">
          <span className="text-[length:var(--fs-sm)] font-semibold text-[var(--text)] truncate tracking-tight group-hover:text-brand-acc transition-colors">
            {currentFile?.name || title || 'Now playing'}
          </span>
          <div className="flex items-center gap-1.5 mt-0.5">
            {isPlaying ? (
              <div className="flex items-end gap-0.5 h-3">
                <span className="w-0.5 bg-brand-acc rounded-full eq-bar-1" />
                <span className="w-0.5 bg-brand-acc rounded-full eq-bar-2" />
                <span className="w-0.5 bg-brand-acc rounded-full eq-bar-3" />
              </div>
            ) : (
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-3)]" />
            )}
            <span className="text-[length:var(--fs-xs)] text-[var(--text-3)] font-medium truncate">
              {isPlaying ? 'Playing' : 'Paused'}
              {totalFiles > 1 ? ` • ${currentIndex + 1}/${totalFiles}` : ''}
            </span>
          </div>
        </div>

        {/* Controls */}
        <div
          className="flex items-center gap-1 shrink-0 ml-1"
          onClick={(e) => e.stopPropagation()}
        >
          {totalFiles > 1 && (
            <button
              onClick={onPrev}
              disabled={currentIndex <= 0}
              className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Previous track"
              aria-label="Previous track"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onTogglePlay}
            className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center hover:opacity-90 transition-transform active:scale-[0.97]"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          {totalFiles > 1 && (
            <button
              onClick={onNext}
              disabled={currentIndex >= totalFiles - 1}
              className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Next track"
              aria-label="Next track"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleRepeat && (
            <button
              onClick={onToggleRepeat}
              className={`p-1 rounded-full transition-[opacity,transform,background-color,border-color,color] active:scale-95 ${
                repeatMode !== 'off'
                  ? 'text-brand-acc bg-brand-acc/15'
                  : 'text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)]'
              }`}
              title={
                repeatMode === 'one'
                  ? 'Repeat: one (Click to turn off)'
                  : repeatMode === 'all'
                  ? 'Repeat: all (Click to repeat current track)'
                  : 'Repeat: off (Click to repeat all)'
              }
              aria-label={`Repeat: ${repeatMode}`}
              aria-pressed={repeatMode !== 'off'}
            >
              {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
          )}

          <div className="w-[1px] h-4 bg-white/10 mx-0.5" />

          <button
            onClick={onExpand}
            className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] transition-colors"
            title="Reopen full player"
            aria-label="Reopen full player"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--danger)] hover:bg-[var(--raised)] transition-colors"
            title="Close player"
            aria-label="Close player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  /* ── VIDEO MINI PLAYER ───────────────────────────────────────────────────── */
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < totalFiles - 1;

  return (
    <div
      className="fixed bottom-5 right-6 z-50 flex flex-col rounded-[12px] overflow-hidden  border border-white/15 bg-surface-1/95 backdrop-blur-xl select-none"
      style={{ width: 260 }}
    >
      {/* Live Video Preview */}
      <div
        className="relative w-full bg-black cursor-pointer group"
        style={{ aspectRatio: '16/9' }}
        onClick={onExpand}
        title="Click to reopen full player"
      >
        <video
          ref={miniVideoRef}
          muted
          playsInline
          className="w-full h-full object-contain pointer-events-none"
        />

        {/* Overlay: play/pause indicator on hover or when paused */}
        <div
          className={`absolute inset-0 flex items-center justify-center transition-[opacity,transform,background-color,border-color,color] duration-150 ${
            isPlaying ? 'bg-black/0 group-hover:bg-black/30' : 'bg-black/35'
          }`}
        >
          <div
            className={`w-10 h-10 rounded-full bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center transition-[opacity,transform] duration-150 pointer-events-none ${
              isPlaying
                ? 'opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100'
                : 'opacity-90 scale-100'
            }`}
          >
            {isPlaying
              ? <Pause className="w-4 h-4 fill-current" />
              : <Play className="w-4 h-4 ml-0.5 fill-current" />
            }
          </div>
        </div>

        {/* Track counter badge */}
        {totalFiles > 1 && (
          <div className="absolute top-1.5 left-2 bg-black/60 backdrop-blur-sm text-white text-[10px] font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded-[4px] pointer-events-none">
            {currentIndex + 1} / {totalFiles}
          </div>
        )}

        {/* Expand hint */}
        <div className="absolute top-1.5 right-2 bg-black/60 backdrop-blur-sm text-white/70 px-1.5 py-0.5 rounded-[4px] flex items-center gap-0.5 pointer-events-none">
          <Maximize2 className="w-2.5 h-2.5" />
        </div>

        {/* Progress bar at bottom of video */}
        <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-white/10 pointer-events-none overflow-hidden">
          <div
            className="h-full w-full bg-[var(--accent)] origin-left transition-transform duration-150"
            style={{ transform: `scaleX(${duration > 0 ? Math.min(1, currentTime / duration) : 0})` }}
          />
        </div>
      </div>

      {/* Controls Bar */}
      <div
        className="flex items-center justify-between px-3 py-2 gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title */}
        <span className="text-[length:var(--fs-xs)] font-semibold text-[var(--text)] truncate flex-1">
          {currentFile?.name
            ? currentFile.name.replace(/\.[^/.]+$/, '')
            : title || 'Video'}
        </span>

        {/* Playback Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {totalFiles > 1 && (
            <button
              onClick={onPrev}
              disabled={!hasPrev}
              className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Previous video"
              aria-label="Previous video"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onTogglePlay}
            className="w-7 h-7 rounded-full bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center hover:opacity-90 transition-transform active:scale-[0.97]"
            title={isPlaying ? 'Pause' : 'Play'}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying
              ? <Pause className="w-3.5 h-3.5 fill-current" />
              : <Play className="w-3.5 h-3.5 ml-0.5 fill-current" />
            }
          </button>

          {totalFiles > 1 && (
            <button
              onClick={onNext}
              disabled={!hasNext}
              className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
              title="Next video"
              aria-label="Next video"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleRepeat && (
            <button
              onClick={onToggleRepeat}
              className={`p-1 rounded-full transition-[opacity,transform,background-color,border-color,color] active:scale-95 ${
                repeatMode !== 'off'
                  ? 'text-brand-acc bg-brand-acc/15'
                  : 'text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)]'
              }`}
              title={
                repeatMode === 'one'
                  ? 'Repeat: one (Click to turn off)'
                  : repeatMode === 'all'
                  ? 'Repeat: all (Click to repeat current video)'
                  : 'Repeat: off (Click to repeat all)'
              }
              aria-label={`Repeat: ${repeatMode}`}
              aria-pressed={repeatMode !== 'off'}
            >
              {repeatMode === 'one' ? <Repeat1 className="w-3.5 h-3.5" /> : <Repeat className="w-3.5 h-3.5" />}
            </button>
          )}

          <div className="w-[1px] h-4 bg-white/10 mx-0.5" />

          <button
            onClick={onExpand}
            className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] transition-colors"
            title="Reopen full player"
            aria-label="Reopen full player"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onClose}
            className="p-1 rounded-full text-[var(--text-3)] hover:text-[var(--danger)] hover:bg-[var(--raised)] transition-colors"
            title="Close player"
            aria-label="Close player"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
