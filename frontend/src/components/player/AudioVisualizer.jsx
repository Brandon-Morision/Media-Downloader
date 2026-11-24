import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Music, BarChart2, EyeOff } from 'lucide-react';

// Module-level WeakMap so createMediaElementSource is called strictly once per HTMLMediaElement
const _mediaElementSources = new WeakMap();

export default function AudioVisualizer({
  mediaRef,
  isPlaying,
  coverArtUrl,
  title,
  palette,
  bgMode = 'blurred', // 'blurred' | 'fullbleed' | 'gradient' | 'solid'
  artDisplay = 'card', // 'card' | 'fullbleed'
  visualizerStyle: propStyle = null, // 'bars' | 'waveform' | 'glow' | 'off'
  beatPulseEnabled = true,
  visualizerSensitivity = 1.0,
  visualizerSmoothing = 0.8,
  performanceFps = 60, // 30 | 60
}) {
  const canvasRef = useRef(null);
  const cardRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);

  // Style state: prop or localStorage fallback
  const [styleMode, setStyleMode] = useState(() => {
    return propStyle || localStorage.getItem('md_visualizer_style_mode') || 'bars';
  });

  useEffect(() => {
    if (propStyle) {
      setStyleMode(propStyle);
    }
  }, [propStyle]);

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

  const handleToggleVisualizer = useCallback(() => {
    setStyleMode((prev) => {
      const next = prev === 'off' ? 'bars' : 'off';
      try {
        localStorage.setItem('md_visualizer_style_mode', next);
      } catch {}
      return next;
    });
  }, []);

  // ── Web Audio Analyser Initialization ──
  useEffect(() => {
    const mediaEl = mediaRef?.current;
    if (!mediaEl) return;

    let ctx = window._novadropAudioCtx;
    if (!ctx || ctx.state === 'closed') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        ctx = new AudioCtx();
        window._novadropAudioCtx = ctx;
      }
    }
    audioContextRef.current = ctx;

    if (!ctx) return;

    // Connect source to analyser and destination
    try {
      let source = _mediaElementSources.get(mediaEl);
      if (!source) {
        source = ctx.createMediaElementSource(mediaEl);
        _mediaElementSources.set(mediaEl, source);
      }

      let analyser = analyserRef.current;
      if (!analyser) {
        analyser = ctx.createAnalyser();
        analyser.fftSize = 512; // 256 frequency bins
        analyserRef.current = analyser;
        source.connect(analyser);
        analyser.connect(ctx.destination);
      }
      analyser.smoothingTimeConstant = Math.max(0.1, Math.min(0.95, visualizerSmoothing));
    } catch (e) {
      console.debug('Web Audio routing note:', e);
    }

    if (ctx.state === 'suspended' && isPlaying) {
      ctx.resume().catch(() => {});
    }
  }, [mediaRef, isPlaying, visualizerSmoothing]);

  // ── Visualizer Canvas Render Loop ──
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId;
    let isMounted = true;
    let lastFrameTime = performance.now();
    const targetInterval = performanceFps === 30 ? 1000 / 30 : 1000 / 60;

    // Log-spaced frequency bands configuration (48 bands, 30 Hz to 16 kHz)
    const barCount = 48;
    const currentBars = new Float32Array(barCount);
    const peakCaps = new Float32Array(barCount);
    const peakVelocities = new Float32Array(barCount);

    // Beat detection state
    let rollingBassAvg = 20.0;
    let lastBeatTime = 0;
    let cardScale = 1.0;

    // Particles state for 'glow' mode
    const particleCount = 36;
    const particles = Array.from({ length: particleCount }, () => ({
      x: Math.random(),
      y: Math.random(),
      vx: (Math.random() - 0.5) * 0.001,
      vy: -0.0008 - Math.random() * 0.0015,
      radius: 1.5 + Math.random() * 2.5,
      alpha: 0.15 + Math.random() * 0.45,
    }));

    // Reduced motion preference check
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    // Visibility change handler to save battery / CPU when minimized
    let isHidden = typeof document !== 'undefined' ? document.hidden : false;
    const handleVisibilityChange = () => {
      isHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const render = (now) => {
      if (!isMounted) return;
      animId = requestAnimationFrame(render);

      if (isHidden) return;

      // Frame rate throttling for 30 FPS mode
      if (performanceFps === 30 && now - lastFrameTime < targetInterval - 2) {
        return;
      }
      lastFrameTime = now;

      // Handle DevicePixelRatio for sharp high-DPI rendering
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 800;
      const h = canvas.clientHeight || 180;
      const targetCanvasWidth = Math.floor(w * dpr);
      const targetCanvasHeight = Math.floor(h * dpr);

      if (canvas.width !== targetCanvasWidth || canvas.height !== targetCanvasHeight) {
        canvas.width = targetCanvasWidth;
        canvas.height = targetCanvasHeight;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (styleMode === 'off') {
        if (cardRef.current && beatPulseEnabled && !prefersReducedMotion) {
          cardRef.current.style.transform = 'scale(1.0)';
        }
        return;
      }

      const mediaEl = mediaRef?.current;
      const isMediaActive = mediaEl && !mediaEl.paused && !mediaEl.ended && mediaEl.readyState >= 2;
      const analyser = analyserRef.current;

      const binCount = analyser ? analyser.frequencyBinCount : 256;
      const freqData = new Uint8Array(binCount);
      const timeData = new Uint8Array(binCount * 2);

      if (analyser && isMediaActive) {
        analyser.getByteFrequencyData(freqData);
        analyser.getByteTimeDomainData(timeData);
      }

      // ── LOGARITHMIC FREQUENCY BAND AGGREGATION ──
      const sampleRate = audioContextRef.current?.sampleRate || 44100;
      const nyquist = sampleRate / 2;
      const minFreq = 32;
      const maxFreq = 16000;

      let bassBandSum = 0;
      let bassBandCount = 0;

      for (let i = 0; i < barCount; i++) {
        const fLow = minFreq * Math.pow(maxFreq / minFreq, i / barCount);
        const fHigh = minFreq * Math.pow(maxFreq / minFreq, (i + 1) / barCount);
        const binLow = Math.max(0, Math.min(binCount - 1, Math.floor((fLow / nyquist) * binCount)));
        const binHigh = Math.max(binLow + 1, Math.min(binCount, Math.ceil((fHigh / nyquist) * binCount)));

        let maxVal = 0;
        let sum = 0;
        let count = 0;
        for (let b = binLow; b < binHigh; b++) {
          const val = freqData[b] || 0;
          sum += val;
          if (val > maxVal) maxVal = val;
          count++;
        }
        const avg = count > 0 ? sum / count : 0;
        const targetVal = (avg * 0.6 + maxVal * 0.4) * visualizerSensitivity;

        if (isMediaActive) {
          currentBars[i] = currentBars[i] * 0.72 + targetVal * 0.28;
        } else {
          // Smooth decay to zero on pause/silence (decays to 0 within 0.8s)
          currentBars[i] = Math.max(0, currentBars[i] * 0.88);
        }

        // Peak caps physics
        if (currentBars[i] >= peakCaps[i]) {
          peakCaps[i] = currentBars[i];
          peakVelocities[i] = 0;
        } else {
          peakVelocities[i] += 0.45;
          peakCaps[i] = Math.max(0, peakCaps[i] - peakVelocities[i]);
        }

        // Bass band for beat detection (bars 2 to 7, ~50 Hz to 160 Hz)
        if (i >= 2 && i <= 7) {
          bassBandSum += currentBars[i];
          bassBandCount++;
        }
      }

      // ── BEAT DETECTION & ART CARD PULSE ──
      const bassEnergy = bassBandCount > 0 ? bassBandSum / bassBandCount : 0;
      rollingBassAvg = rollingBassAvg * 0.94 + bassEnergy * 0.06;
      const beatThreshold = Math.max(38, rollingBassAvg * 1.34 + 12);

      let isBeat = false;
      if (isMediaActive && bassEnergy > beatThreshold && now - lastBeatTime > 220) {
        lastBeatTime = now;
        isBeat = true;
        cardScale = 1.025; // Subtle, elegant pulse (scale 1.00 -> 1.025)
      } else {
        // Fast, smooth spring-like recovery back to 1.00
        cardScale = Math.max(1.0, cardScale - (cardScale - 1.0) * 0.18);
      }

      // Apply pulse to centered art card (disabled under reduced motion)
      if (cardRef.current && beatPulseEnabled) {
        if (prefersReducedMotion) {
          cardRef.current.style.transform = 'scale(1.0)';
        } else {
          cardRef.current.style.transform = `scale(${cardScale.toFixed(4)})`;
        }
      }

      // Palette colors
      const accent = palette?.accent || '#38bdf8';
      const secondary = palette?.secondary || '#818cf8';

      // ── STYLE 1: BARS (LOG-SPACED EQUALIZER WITH FALLING CAPS) ──
      if (styleMode === 'bars') {
        const barSpacing = Math.max(2, Math.floor(w / 180));
        const totalSpacing = barSpacing * (barCount - 1);
        const barWidth = Math.max(3, (w - totalSpacing - 24) / barCount);
        const startX = (w - (barCount * barWidth + totalSpacing)) / 2;

        for (let i = 0; i < barCount; i++) {
          const val = Math.min(255, currentBars[i]);
          const cap = Math.min(255, peakCaps[i]);

          const barHeight = Math.max(2, (val / 255) * (h * 0.88));
          const bx = startX + i * (barWidth + barSpacing);
          const by = h - barHeight - 4;

          // Gradient fill from accent to secondary
          const grad = ctx.createLinearGradient(0, by, 0, h);
          grad.addColorStop(0, accent);
          grad.addColorStop(0.65, secondary);
          grad.addColorStop(1, 'rgba(15, 23, 42, 0.2)');

          ctx.fillStyle = grad;
          ctx.beginPath();
          const radius = Math.min(barWidth / 2, 3);
          if (ctx.roundRect) {
            ctx.roundRect(bx, by, barWidth, barHeight, [radius, radius, 0, 0]);
          } else {
            ctx.rect(bx, by, barWidth, barHeight);
          }
          ctx.fill();

          // Peak cap indicator
          if (cap > 10) {
            const capY = Math.max(2, h - (cap / 255) * (h * 0.88) - 4);
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(bx, capY - 2, barWidth, 2, [1, 1, 1, 1]);
            } else {
              ctx.rect(bx, capY - 2, barWidth, 2);
            }
            ctx.fill();
          }
        }
      }

      // ── STYLE 2: WAVEFORM (OSCILLOSCOPE CENTER LINE) ──
      else if (styleMode === 'waveform') {
        ctx.beginPath();
        const sliceWidth = w / (timeData.length - 1);
        let x = 0;
        const cy = h * 0.55;

        for (let i = 0; i < timeData.length; i++) {
          const v = (timeData[i] || 128) / 128.0;
          const y = isMediaActive ? cy + (v - 1.0) * (h * 0.42) : cy;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          x += sliceWidth;
        }

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = accent;
        ctx.shadowBlur = isBeat ? 16 : 8;
        ctx.shadowColor = accent;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Soft bottom gradient fill under waveform
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        const fillGrad = ctx.createLinearGradient(0, cy, 0, h);
        fillGrad.addColorStop(0, `${accent}25`);
        fillGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fillGrad;
        ctx.fill();
      }

      // ── STYLE 3: GLOW / PARTICLES (REWORKED SPARKLE) ──
      else if (styleMode === 'glow' || styleMode === 'sparkle') {
        const energyNorm = Math.min(1.0, (bassEnergy / 180.0) * visualizerSensitivity);

        for (let p of particles) {
          p.x += p.vx;
          p.y += p.vy * (1.0 + energyNorm * 1.5);

          if (p.y < 0) {
            p.y = 1.0;
            p.x = Math.random();
          }
          if (p.x < 0) p.x = 1.0;
          if (p.x > 1.0) p.x = 0;

          const px = p.x * w;
          const py = p.y * h;
          const pr = p.radius * (1.0 + energyNorm * 0.8);
          const pa = Math.min(1.0, p.alpha * (0.6 + energyNorm * 0.8));

          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fillStyle = p.radius > 2.5 ? accent : secondary;
          ctx.globalAlpha = pa;
          ctx.shadowBlur = isBeat ? 12 : 4;
          ctx.shadowColor = accent;
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 1.0;
        }
      }
    };

    render(performance.now());

    return () => {
      isMounted = false;
      cancelAnimationFrame(animId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    isPlaying,
    styleMode,
    mediaRef,
    palette,
    beatPulseEnabled,
    visualizerSensitivity,
    performanceFps,
  ]);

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

      {/* ── DEDICATED VISUALIZER BOTTOM ZONE WITH SCRIM ── */}
      <div className="absolute bottom-24 left-0 right-0 h-44 z-10 pointer-events-none overflow-hidden">
        {/* Soft gradient scrim under visualizer */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none" />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />
      </div>

      {/* Visualizer Quick Toggle Toolbar (Top Right) */}
      <div className="absolute top-4 right-4 z-30 flex items-center gap-1.5 bg-black/40 backdrop-blur-md border border-white/10 rounded-xl p-1 shadow-lg">
        <button
          type="button"
          onClick={handleToggleVisualizer}
          className={`p-1.5 rounded-lg transition-colors ${
            styleMode !== 'off'
              ? 'bg-brand-acc text-slate-950 font-bold'
              : 'text-slate-400 hover:text-slate-200 hover:bg-white/10'
          }`}
          title={styleMode !== 'off' ? 'Turn visualizer off' : 'Turn visualizer on'}
          aria-label={styleMode !== 'off' ? 'Turn visualizer off' : 'Turn visualizer on'}
        >
          {styleMode !== 'off' ? <BarChart2 className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      </div>

      {/* ── CENTER VISUAL: SHARP ALBUM CARD WITH BEAT PULSE ── */}
      {showCenterCard && (
        <div className="relative z-20 flex flex-col items-center gap-4">
          <div
            ref={cardRef}
            className="relative group transition-transform duration-150 ease-out will-change-transform"
          >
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
