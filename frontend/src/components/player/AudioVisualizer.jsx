import React, { useEffect, useRef, useState } from 'react';
import { Music, BarChart2, EyeOff } from 'lucide-react';

export default function AudioVisualizer({
  mediaRef,
  isPlaying,
  coverArtUrl,
  title,
  palette,
  bgMode = 'blurred', // 'blurred' | 'fullbleed' | 'gradient' | 'solid'
  artDisplay = 'card', // 'card' | 'fullbleed'
}) {
  const canvasRef = useRef(null);
  const [mode, setMode] = useState(() => localStorage.getItem('md_visualizer_mode') || 'bars');
  const [artResolution, setArtResolution] = useState({ width: 0, height: 0 });

  // Probe natural resolution of artwork to prevent pixelated full-bleed scaling
  useEffect(() => {
    if (!coverArtUrl) {
      setArtResolution({ width: 0, height: 0 });
      return;
    }
    const img = new window.Image();
    img.src = coverArtUrl;
    img.onload = () => {
      setArtResolution({ width: img.naturalWidth, height: img.naturalHeight });
    };
  }, [coverArtUrl]);

  // Low-resolution artwork (e.g. 320x240 from yt-dlp thumbnails) pixelates severely
  // when stretched full-bleed on 1080p+ screens; automatically fall back to blurred mode
  // for aesthetic clarity and contrast preservation.
  const isLowRes = artResolution.width > 0 && (artResolution.width < 1280 || artResolution.height < 720);
  const effectiveBgMode = (bgMode === 'fullbleed' && isLowRes) ? 'blurred' : bgMode;
  const showCenterCard = artDisplay === 'card' || effectiveBgMode !== 'fullbleed' || isLowRes;

  const handleModeChange = (newMode) => {
    setMode(newMode);
    localStorage.setItem('md_visualizer_mode', newMode);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId;
    const bufferLength = 48;
    const dataArray = new Uint8Array(bufferLength);
    let phase = 0;

    const render = () => {
      animId = requestAnimationFrame(render);

      const w = canvas.clientWidth || 600;
      const h = canvas.clientHeight || 280;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);
      if (mode === 'off') return;

      const mediaEl = mediaRef?.current;
      const active = mediaEl && !mediaEl.paused && !mediaEl.ended;

      if (active) {
        // Dynamic harmonic audio visualizer
        phase += 0.06;
        for (let i = 0; i < bufferLength; i++) {
          const v = Math.sin(phase + i * 0.25) * 0.45 + Math.cos(phase * 1.4 + i * 0.12) * 0.35 + 0.2;
          dataArray[i] = Math.max(15, Math.min(255, Math.floor(v * 210)));
        }
      } else {
        // Decay to zero when paused
        for (let i = 0; i < bufferLength; i++) {
          dataArray[i] = Math.max(0, dataArray[i] * 0.88);
        }
      }

      // Theme accent color extraction (with album art palette priority)
      const computed = getComputedStyle(document.documentElement);
      const acc = palette?.accent || computed.getPropertyValue('--acc').trim() || '#00e599';

      // ── MODE: BARS ──────────────────────────────────────────────
      if (mode === 'bars') {
        const barCount = 48;
        const barSpacing = 4;
        const totalSpacing = barSpacing * (barCount - 1);
        const barWidth = Math.max(3, (w - 40 - totalSpacing) / barCount);
        const startX = (w - (barCount * barWidth + totalSpacing)) / 2;

        for (let i = 0; i < barCount; i++) {
          const dataIdx = Math.floor((i / barCount) * bufferLength * 0.85);
          const val = dataArray[dataIdx] || 0;
          const barHeight = Math.max(4, (val / 255) * (h * 0.55));
          const bx = startX + i * (barWidth + barSpacing);
          const by = h - barHeight - 12;

          const grad = ctx.createLinearGradient(0, by, 0, by + barHeight);
          grad.addColorStop(0, acc);
          grad.addColorStop(0.6, 'rgba(0, 229, 153, 0.6)');
          grad.addColorStop(1, 'rgba(0, 229, 153, 0.1)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          const radius = Math.min(barWidth / 2, 4);
          if (ctx.roundRect) {
            ctx.roundRect(bx, by, barWidth, barHeight, [radius, radius, 1, 1]);
          } else {
            ctx.rect(bx, by, barWidth, barHeight);
          }
          ctx.fill();

          // Glowing peak dot
          if (val > 100) {
            ctx.fillStyle = '#ffffff';
            ctx.shadowBlur = 8;
            ctx.shadowColor = acc;
            ctx.beginPath();
            ctx.arc(bx + barWidth / 2, by + 1.5, radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowBlur = 0;
          }
        }
      }

      // ── MODE: WAVE ──────────────────────────────────────────────
      else if (mode === 'wave') {
        ctx.beginPath();
        const sliceWidth = w / bufferLength;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
          const v = dataArray[i] / 255.0;
          const y = h / 2 + (v - 0.5) * (h * 0.7);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }

        ctx.lineWidth = 3;
        ctx.strokeStyle = acc;
        ctx.shadowBlur = 18;
        ctx.shadowColor = acc;
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        const fillGrad = ctx.createLinearGradient(0, h / 2, 0, h);
        fillGrad.addColorStop(0, 'rgba(0, 229, 153, 0.18)');
        fillGrad.addColorStop(1, 'rgba(0, 229, 153, 0.0)');
        ctx.fillStyle = fillGrad;
        ctx.fill();
      }

      // ── MODE: HALO (RADIAL CIRCLE) ──────────────────────────────
      else if (mode === 'halo') {
        const cx = w / 2;
        const cy = h / 2;
        const baseRadius = 88;
        const rayCount = 48;

        for (let i = 0; i < rayCount; i++) {
          const angle = (i / rayCount) * Math.PI * 2;
          const dataIdx = Math.floor((i / rayCount) * bufferLength * 0.75);
          const val = dataArray[dataIdx] || 0;
          const rayLength = Math.max(4, (val / 255) * 55);

          const x1 = cx + Math.cos(angle) * (baseRadius + 6);
          const y1 = cy + Math.sin(angle) * (baseRadius + 6);
          const x2 = cx + Math.cos(angle) * (baseRadius + 6 + rayLength);
          const y2 = cy + Math.sin(angle) * (baseRadius + 6 + rayLength);

          ctx.strokeStyle = acc;
          ctx.lineWidth = 2.5;
          ctx.shadowBlur = val > 120 ? 12 : 4;
          ctx.shadowColor = acc;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
      }
    };

    render();
    return () => cancelAnimationFrame(animId);
  }, [isPlaying, mode, mediaRef, palette?.accent]);

  return (
    <div
      className="relative w-full h-full min-h-[300px] flex items-center justify-center overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--player-bg, #090a0f)',
      }}
    >
      {/* ── BACKGROUND LAYER (4 MODES) ── */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
        {effectiveBgMode === 'blurred' && (
          <>
            {coverArtUrl ? (
              <div className="absolute -inset-10 overflow-hidden">
                <img
                  key={coverArtUrl}
                  src={coverArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover filter blur-[56px] scale-110 opacity-65 transition-opacity duration-500"
                />
              </div>
            ) : (
              <div
                className="absolute inset-0 transition-opacity duration-500"
                style={{
                  background: 'radial-gradient(circle at 50% 35%, var(--player-secondary, #818cf8) 0%, var(--player-bg, #090a0f) 75%)',
                  opacity: 0.7,
                }}
              />
            )}
            {/* Darkening scrim for blurred art */}
            <div className="absolute inset-0 bg-black/60 backdrop-brightness-75" />
          </>
        )}

        {effectiveBgMode === 'fullbleed' && (
          <>
            {coverArtUrl ? (
              <div className="absolute inset-0 overflow-hidden">
                <img
                  key={coverArtUrl}
                  src={coverArtUrl}
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover transition-opacity duration-500"
                />
              </div>
            ) : (
              <div
                className="absolute inset-0 transition-opacity duration-500"
                style={{
                  background: 'radial-gradient(circle at 50% 35%, var(--player-secondary, #818cf8) 0%, var(--player-bg, #090a0f) 75%)',
                }}
              />
            )}
            {/* Darkening scrim for full-bleed art to ensure legibility */}
            <div className="absolute inset-0 bg-black/65" />
          </>
        )}

        {effectiveBgMode === 'gradient' && (
          <div
            className="absolute inset-0 transition-opacity duration-500"
            style={{
              background: 'radial-gradient(circle at 50% 30%, var(--player-secondary, #818cf8) 0%, var(--player-dominant, #1e293b) 50%, var(--player-bg, #090a0f) 90%)',
            }}
          />
        )}

        {effectiveBgMode === 'solid' && (
          <div
            className="absolute inset-0 transition-colors duration-500"
            style={{
              backgroundColor: 'var(--player-bg, #090a0f)',
            }}
          />
        )}

        {/* Global legibility gradient & soft vignette */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/70 pointer-events-none" />
      </div>

      {/* Background Canvas Visualizer */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full z-10 pointer-events-none"
      />

      {/* Visualizer Quick Toggle Toolbar (Top Right) */}
      <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5 bg-black/40 backdrop-blur-md border border-white/10 rounded-xl p-1 shadow-lg">
        <button
          type="button"
          onClick={() => handleModeChange(mode === 'off' ? 'bars' : 'off')}
          className={`p-1.5 rounded-lg transition-colors ${
            mode !== 'off'
              ? 'bg-brand-acc text-slate-950 font-bold'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
          }`}
          title={mode !== 'off' ? 'Turn visualizer off' : 'Turn visualizer on'}
          aria-label={mode !== 'off' ? 'Turn visualizer off' : 'Turn visualizer on'}
        >
          {mode !== 'off' ? <BarChart2 className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      </div>

      {/* ── CENTER VISUAL: SHARP ALBUM CARD ── */}
      {showCenterCard && (
        <div className="relative z-20 flex flex-col items-center gap-4">
          <div className="relative group">
            {/* Ambient Card Shadow Glow */}
            <div
              className={`absolute -inset-3 rounded-3xl transition-all duration-700 blur-2xl ${
                isPlaying ? 'opacity-60 scale-105' : 'opacity-20 scale-95'
              }`}
              style={{
                background: 'radial-gradient(circle, var(--player-accent, var(--acc)), transparent 70%)',
              }}
            />

            {/* Sharp Centered Album Card */}
            <div className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-2xl overflow-hidden shadow-2xl border border-white/15 bg-surface-3 flex items-center justify-center ring-1 ring-white/10">
              {coverArtUrl ? (
                <img
                  key={coverArtUrl}
                  src={coverArtUrl}
                  alt={title || 'Cover Art'}
                  className="w-full h-full object-cover transition-opacity duration-300"
                />
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center text-white"
                  style={{
                    background: 'linear-gradient(135deg, var(--player-dominant, #1e293b), var(--player-secondary, #4338ca))',
                  }}
                >
                  <Music className="w-16 h-16 opacity-85" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
