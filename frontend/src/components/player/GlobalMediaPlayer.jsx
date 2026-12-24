import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play, Pause, SkipBack, SkipForward,
  Volume2, VolumeX, Maximize2, Minimize2, X, Film,
  Repeat, Repeat1, Shuffle, ArrowLeft, Check, ListMusic,
  AlertCircle, ExternalLink
} from 'lucide-react';
import { AUDIO_EXT } from '../../lib/formatters';
import { api } from '../../lib/api';
import AudioVisualizer from './AudioVisualizer';
import MiniPlayer from './MiniPlayer';

function Equalizer({ playing }) {
  return (
    <span className="flex items-end gap-[2px] h-3">
      {[60, 100, 40].map((h, i) => (
        <span
          key={i}
          className={`w-[2px] bg-current rounded-full ${playing ? 'animate-pulse' : ''}`}
          style={{ height: `${h}%`, animationDelay: `${i * 150}ms` }}
        />
      ))}
    </span>
  );
}

// Format time: m:ss format, or h:mm:ss when track duration >= 1 hour
function fmtPlayerTime(seconds, referenceDuration = 0) {
  if (!seconds || isNaN(seconds) || seconds < 0) {
    return referenceDuration >= 3600 ? '0:00:00' : '0:00';
  }
  const totalSecs = Math.floor(seconds);
  const s = totalSecs % 60;
  const m = Math.floor((totalSecs / 60) % 60);
  const h = Math.floor(totalSecs / 3600);
  const sStr = String(s).padStart(2, '0');
  if (referenceDuration >= 3600 || h > 0) {
    const mStr = String(m).padStart(2, '0');
    return `${h}:${mStr}:${sStr}`;
  }
  return `${m}:${sStr}`;
}

// Windows 11 Media Player Rewind 10s Icon
function Rewind10Icon({ className = "w-4.5 h-4.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M4 11a8 8 0 1 1 2.3 5.7L4 19" />
      <polyline points="4 5 4 11 10 11" />
      <text x="12" y="14.8" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="currentColor" stroke="none" fontFamily="system-ui, -apple-system, sans-serif">10</text>
    </svg>
  );
}

// Windows 11 Media Player Forward 30s Icon
function Forward30Icon({ className = "w-4.5 h-4.5" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M20 11a8 8 0 1 0-2.3 5.7L20 19" />
      <polyline points="20 5 20 11 14 11" />
      <text x="12" y="14.8" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="currentColor" stroke="none" fontFamily="system-ui, -apple-system, sans-serif">30</text>
    </svg>
  );
}

// Windows 11 Media Player Mini Player (PIP) Icon
function MiniPlayerIcon({ className = "w-4 h-4" }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="3" y="4" width="18" height="15" rx="2" />
      <rect x="11" y="10" width="8" height="7" rx="1" fill="currentColor" fillOpacity="0.35" />
    </svg>
  );
}

// Crisp 512x512 SVG cover art fallback for Windows 11 SMTC / Quick Settings Flyout
const DEFAULT_MEDIA_ARTWORK = `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%23090a0f"/><stop offset="100%" stop-color="%231a1d2e"/></linearGradient><linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="%2338bdf8"/><stop offset="50%" stop-color="%23818cf8"/><stop offset="100%" stop-color="%23c084fc"/></linearGradient></defs><rect width="512" height="512" rx="48" fill="url(%23bg)"/><circle cx="256" cy="256" r="180" fill="%231e2238"/><path d="M256 120 C256 120 170 238 170 304 C170 351 208 390 256 390 C304 390 342 351 342 304 C342 238 256 120 256 120 Z" fill="url(%23grad)"/><circle cx="256" cy="304" r="36" fill="%23ffffff" opacity="0.9"/></svg>`;

export default function GlobalMediaPlayer({
  active,
  files = [],
  title = '',
  onClose,
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(() => {
    const saved = localStorage.getItem('md_player_volume');
    return saved !== null ? parseFloat(saved) : 1;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [repeatMode, setRepeatMode] = useState(() => {
    try {
      return localStorage.getItem('md_player_repeat') || 'off';
    } catch {
      return 'off';
    }
  }); // 'off' | 'all' | 'one'
  const [isShuffling, setIsShuffling] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isQueueOpen, setIsQueueOpen] = useState(false);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showExitConfirmDialog, setShowExitConfirmDialog] = useState(false);
  const [rememberChoice, setRememberChoice] = useState(false);

  const [mediaUrl, setMediaUrl] = useState('');
  const [playbackError, setPlaybackError] = useState('');
  const [coverArtUrl, setCoverArtUrl] = useState(null);
  const [, setIsLoading] = useState(true);
  const [trackPalette, setTrackPalette] = useState({
    dominant: '#1e293b',
    accent: '#38bdf8',
    secondary: '#818cf8',
    background: '#090a0f',
    text: '#ffffff',
  });
  const [playerSettings, setPlayerSettings] = useState({
    art_display: 'card',
    background_mode: 'blurred',
    visualizer_style: 'bars',
    use_art_colors: true,
    beat_pulse: true,
    beat_pulse_intensity: 'subtle',
    sensitivity: 1.0,
    smoothing: 0.8,
    performance_fps: 60,
  });

  useEffect(() => {
    let mounted = true;
    const fetchSettings = async () => {
      try {
        const res = await api.getMediaPlayerSettings();
        if (mounted && res?.ok && res.settings) {
          setPlayerSettings((prev) => ({ ...prev, ...res.settings }));
        }
      } catch (err) {
        console.warn('Failed to load player settings in GlobalMediaPlayer:', err);
      }
    };
    fetchSettings();
    const onSettingsChanged = () => fetchSettings();
    window.addEventListener('md-player-settings-changed', onSettingsChanged);
    window.addEventListener('storage', onSettingsChanged);
    return () => {
      mounted = false;
      window.removeEventListener('md-player-settings-changed', onSettingsChanged);
      window.removeEventListener('storage', onSettingsChanged);
    };
  }, []);

  const mediaRef = useRef(null);
  const modalContainerRef = useRef(null);
  const idleTimerRef = useRef(null);
  const queueItemRefs = useRef([]);

  // Normalize files or provide fallback
  const safeFiles = Array.isArray(files) && files.length > 0 ? files : [];
  const currentFile = safeFiles[currentIndex] || safeFiles[0] || { name: title || 'Media Track', path: '' };
  const ext = (currentFile?.name?.split('.').pop() || '').toLowerCase();
  const isAudio = AUDIO_EXT.includes(ext) || !ext;
  const trackDisplayName = currentFile?.name ? currentFile.name.replace(/\.[^/.]+$/, '') : (title || 'Media Track');

  // Reset index when fresh playlist provided
  useEffect(() => {
    if (active && safeFiles.length > 0) {
      setCurrentIndex(0);
      setIsMinimized(false);
    }
  }, [active, files]);

  // Load stream URL & cover art whenever current file changes
  useEffect(() => {
    if (!active || !currentFile?.path) return;
    let cancelled = false;

    async function loadTrack() {
      setIsLoading(true);
      setPlaybackError('');
      setCoverArtUrl(null);
      setBuffered(0);

      try {
        const streamRes = await api.getMediaUrl(currentFile.path);
        if (!cancelled) {
          if (streamRes?.ok && streamRes.url) {
            setMediaUrl(streamRes.url);
            setPlaybackError('');
          } else {
            setMediaUrl('');
            setPlaybackError(streamRes?.error || 'File not found on disk. The file may have been moved, renamed, or deleted.');
          }
          setIsLoading(false);
        }

        if (isAudio) {
          const artRes = await api.getCoverArtUrl(currentFile.path);
          if (!cancelled && artRes?.ok && artRes.url) {
            setCoverArtUrl(artRes.url);
          }
          const palRes = await api.getAlbumArtPalette(currentFile.path);
          if (!cancelled && palRes?.ok && palRes.palette) {
            setTrackPalette(palRes.palette);
          }
        } else {
          const thumbRes = await api.getVideoThumbnailUrl(currentFile.path);
          if (!cancelled && thumbRes?.ok && thumbRes.url) {
            setCoverArtUrl(thumbRes.url);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setMediaUrl('');
          setPlaybackError(err?.message || 'Failed to initialize media stream.');
          setIsLoading(false);
        }
      }
    }

    loadTrack();
    return () => {
      cancelled = true;
    };
  }, [active, currentFile?.path, isAudio]);

  // Autoplay on mediaUrl load
  useEffect(() => {
    if (!mediaUrl || !mediaRef.current) return;
    const el = mediaRef.current;
    el.volume = isMuted ? 0 : volume;
    el.playbackRate = playbackRate;
    const playPromise = el.play();
    if (playPromise !== undefined) {
      playPromise
        .then(() => setIsPlaying(true))
        .catch((err) => {
          console.warn('Playback waiting on user interaction:', err);
          setIsPlaying(false);
        });
    }
  }, [mediaUrl]);

  // Sync volume & rate to media element
  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.volume = isMuted ? 0 : volume;
      mediaRef.current.playbackRate = playbackRate;
    }
    localStorage.setItem('md_player_volume', String(volume));
  }, [volume, isMuted, playbackRate]);

  // Mouse idle auto-hide controls in video/fullscreen
  const handleUserActivity = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (isPlaying && !isAudio) {
      idleTimerRef.current = setTimeout(() => {
        setControlsVisible(false);
        setShowSpeedMenu(false);
      }, 3000);
    }
  }, [isPlaying, isAudio]);

  useEffect(() => {
    if (!isPlaying) {
      setControlsVisible(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    } else {
      handleUserActivity();
    }
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [isPlaying, handleUserActivity]);

  // Buffered segment calculation
  const updateBuffered = useCallback(() => {
    const m = mediaRef.current;
    if (!m || !Number.isFinite(m.duration) || m.duration <= 0) return;
    let end = 0;
    for (let i = 0; i < m.buffered.length; i += 1) {
      if (m.buffered.start(i) <= m.currentTime && m.buffered.end(i) >= m.currentTime) {
        end = m.buffered.end(i);
      }
    }
    setBuffered((end / m.duration) * 100);
  }, []);

  // Scroll active item into view when queue is opened or index changes
  useEffect(() => {
    if (isQueueOpen && queueItemRefs.current[currentIndex]) {
      queueItemRefs.current[currentIndex].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [currentIndex, isQueueOpen]);

  // Play / Pause toggle
  const togglePlay = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused || el.ended) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, []);

  const handlePrev = useCallback(() => {
    if (currentTime > 3) {
      if (mediaRef.current) mediaRef.current.currentTime = 0;
      return;
    }
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    } else if (safeFiles.length > 1) {
      setCurrentIndex(safeFiles.length - 1);
    }
  }, [currentIndex, currentTime, safeFiles.length]);

  const handleTrackEnded = useCallback(() => {
    if (repeatMode === 'one') {
      if (mediaRef.current) {
        mediaRef.current.currentTime = 0;
        mediaRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }
    if (isShuffling && safeFiles.length > 1) {
      let nextIdx = Math.floor(Math.random() * safeFiles.length);
      if (nextIdx === currentIndex) nextIdx = (currentIndex + 1) % safeFiles.length;
      setCurrentIndex(nextIdx);
    } else if (currentIndex < safeFiles.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else if (repeatMode === 'all') {
      if (safeFiles.length === 1) {
        if (mediaRef.current) {
          mediaRef.current.currentTime = 0;
          mediaRef.current.play().catch(() => {});
          setIsPlaying(true);
        }
      } else {
        setCurrentIndex(0);
      }
    } else {
      setIsPlaying(false);
      if (mediaRef.current) {
        mediaRef.current.pause();
      }
    }
  }, [currentIndex, isShuffling, repeatMode, safeFiles.length]);

  const handleNext = useCallback(() => {
    if (isShuffling && safeFiles.length > 1) {
      let nextIdx = Math.floor(Math.random() * safeFiles.length);
      if (nextIdx === currentIndex) nextIdx = (currentIndex + 1) % safeFiles.length;
      setCurrentIndex(nextIdx);
    } else if (currentIndex < safeFiles.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else if (repeatMode === 'all' || repeatMode === 'one') {
      if (safeFiles.length === 1) {
        if (mediaRef.current) {
          mediaRef.current.currentTime = 0;
          mediaRef.current.play().catch(() => {});
          setIsPlaying(true);
        }
      } else {
        setCurrentIndex(0);
      }
    }
  }, [currentIndex, isShuffling, repeatMode, safeFiles.length]);

  const handleRewind10 = useCallback(() => {
    if (mediaRef.current) {
      mediaRef.current.currentTime = Math.max(0, mediaRef.current.currentTime - 10);
      setCurrentTime(mediaRef.current.currentTime);
    }
  }, []);

  const handleForward30 = useCallback(() => {
    if (mediaRef.current) {
      mediaRef.current.currentTime = Math.min(duration || 0, mediaRef.current.currentTime + 30);
      setCurrentTime(mediaRef.current.currentTime);
    }
  }, [duration]);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prev) => {
      const next = prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off';
      try {
        localStorage.setItem('md_player_repeat', next);
      } catch {}
      return next;
    });
  }, []);
  const toggleShuffle = useCallback(() => {
    setIsShuffling((prev) => !prev);
  }, []);
  const toggleMute = () => setIsMuted((prev) => !prev);

  const handleSeek = (e) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (mediaRef.current) {
      mediaRef.current.currentTime = val;
    }
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (isMuted && val > 0) setIsMuted(false);
  };

  const getFullscreenElement = () => {
    return document.fullscreenElement ||
      document.webkitFullscreenElement ||
      document.mozFullScreenElement ||
      document.msFullscreenElement ||
      null;
  };

  const exitFullscreenSafe = async () => {
    try {
      if (getFullscreenElement()) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          await document.webkitExitFullscreen();
        } else if (document.mozCancelFullScreen) {
          await document.mozCancelFullScreen();
        } else if (document.msExitFullscreen) {
          await document.msExitFullscreen();
        }
      }
    } catch (err) {
      console.warn('exitFullscreen error:', err);
    } finally {
      setIsFullscreen(false);
    }
  };

  const enterFullscreenSafe = async () => {
    const el = modalContainerRef.current;
    if (!el) return;
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
      setIsFullscreen(true);
    } catch (err) {
      console.warn('requestFullscreen fallback:', err);
      setIsFullscreen(true);
    }
  };

  const toggleFullscreen = () => {
    if (isFullscreen || getFullscreenElement()) {
      exitFullscreenSafe();
    } else {
      enterFullscreenSafe();
    }
  };

  const handleMinimizeToMini = async () => {
    if (isFullscreen || getFullscreenElement()) {
      await exitFullscreenSafe();
    }
    setIsQueueOpen(false);
    setShowSpeedMenu(false);
    setShowExitConfirmDialog(false);
    setIsMinimized(true);
  };

  // Sync fullscreen state with native browser fullscreen changes
  useEffect(() => {
    const handleFsChange = () => {
      const fsEl = getFullscreenElement();
      setIsFullscreen(Boolean(fsEl));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    document.addEventListener('mozfullscreenchange', handleFsChange);
    document.addEventListener('MSFullscreenChange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
      document.removeEventListener('mozfullscreenchange', handleFsChange);
      document.removeEventListener('MSFullscreenChange', handleFsChange);
      if (getFullscreenElement()) {
        exitFullscreenSafe();
      }
    };
  }, []);

  const handleFullClose = () => {
    if (isFullscreen || getFullscreenElement()) {
      exitFullscreenSafe();
    }
    if (mediaRef.current) {
      mediaRef.current.pause();
    }
    setIsPlaying(false);
    setIsMinimized(false);
    setShowExitConfirmDialog(false);
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch (e) {}
    }
    if (onClose) onClose();
  };

  const handleBackOrEscape = () => {
    // If confirmation dialog is open, cancel/dismiss it
    if (showExitConfirmDialog) {
      setShowExitConfirmDialog(false);
      return;
    }
    // If speed menu or queue drawer is open, close them first
    if (showSpeedMenu) {
      setShowSpeedMenu(false);
      return;
    }
    if (isQueueOpen) {
      setIsQueueOpen(false);
      return;
    }
    // If native OS/browser fullscreen is active, exit native fullscreen
    if (isFullscreen || getFullscreenElement()) {
      exitFullscreenSafe();
    }

    if (isAudio) {
      const audioPref = localStorage.getItem('md_player_audio_exit') || 'mini';
      if (audioPref === 'exit') {
        handleFullClose();
      } else {
        handleMinimizeToMini();
      }
    } else {
      const videoPref = localStorage.getItem('md_player_video_exit') || 'ask';
      if (videoPref === 'mini') {
        handleMinimizeToMini();
      } else if (videoPref === 'exit') {
        handleFullClose();
      } else {
        // 'ask' (default): prompt with confirmation dialog
        setRememberChoice(false);
        setShowExitConfirmDialog(true);
      }
    }
  };

  // ── Windows System Media Transport Controls (SMTC) via MediaSession API ──
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (!active) {
      try {
        navigator.mediaSession.playbackState = 'none';
        document.title = 'NovaDrop';
      } catch (e) {}
      return;
    }

    let artistName = 'NovaDrop';
    let trackTitle = trackDisplayName;

    if (trackDisplayName.includes(' - ')) {
      const parts = trackDisplayName.split(' - ');
      artistName = parts[0].trim();
      trackTitle = parts.slice(1).join(' - ').trim();
    }

    // Update document.title so Chromium / WebView2 broadcasts the track name to Windows
    document.title = `${trackTitle} • ${artistName}`;

    try {
      const artwork = coverArtUrl
        ? [
            { src: coverArtUrl, sizes: '512x512', type: 'image/jpeg' },
            { src: DEFAULT_MEDIA_ARTWORK, sizes: '512x512', type: 'image/svg+xml' },
          ]
        : [
            { src: DEFAULT_MEDIA_ARTWORK, sizes: '512x512', type: 'image/svg+xml' },
          ];

      navigator.mediaSession.metadata = new MediaMetadata({
        title: trackTitle,
        artist: artistName,
        album: safeFiles.length > 1 ? `Playlist (${currentIndex + 1}/${safeFiles.length})` : 'NovaDrop',
        artwork: artwork,
      });
    } catch (e) {
      console.debug('MediaSession metadata assignment error:', e);
    }

    return () => {
      document.title = 'NovaDrop';
    };
  }, [active, trackDisplayName, coverArtUrl, currentIndex, safeFiles.length]);

  // Hook up MediaSession action handlers (Hardware Media Keys & Windows 11 Flyout)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !active) return;

    const actionHandlers = [
      ['play', () => {
        mediaRef.current?.play().then(() => setIsPlaying(true)).catch(() => {});
      }],
      ['pause', () => {
        mediaRef.current?.pause();
        setIsPlaying(false);
      }],
      ['previoustrack', () => handlePrev()],
      ['nexttrack', () => handleNext()],
      ['seekto', (details) => {
        if (details.seekTime != null && mediaRef.current) {
          mediaRef.current.currentTime = details.seekTime;
          setCurrentTime(details.seekTime);
        }
      }],
      ['seekbackward', (details) => {
        if (mediaRef.current) {
          const skip = details.seekOffset || 10;
          const target = Math.max(mediaRef.current.currentTime - skip, 0);
          mediaRef.current.currentTime = target;
          setCurrentTime(target);
        }
      }],
      ['seekforward', (details) => {
        if (mediaRef.current) {
          const skip = details.seekOffset || 30;
          const target = Math.min(mediaRef.current.currentTime + skip, duration || 0);
          mediaRef.current.currentTime = target;
          setCurrentTime(target);
        }
      }],
      ['stop', () => {
        if (mediaRef.current) {
          mediaRef.current.pause();
          mediaRef.current.currentTime = 0;
        }
        setIsPlaying(false);
      }],
    ];

    for (const [action, handler] of actionHandlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch (e) {}
    }

    return () => {
      for (const [action] of actionHandlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch (e) {}
      }
    };
  }, [active, handlePrev, handleNext, duration]);

  // Sync MediaSession playbackState (playing/paused)
  useEffect(() => {
    if (!('mediaSession' in navigator) || !active) return;
    try {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    } catch (e) {}
  }, [active, isPlaying]);

  // Sync MediaSession positionState for live Windows 11 flyout scrubber
  useEffect(() => {
    if (!('mediaSession' in navigator) || !active || !('setPositionState' in navigator.mediaSession)) return;
    if (duration > 0 && currentTime >= 0 && currentTime <= duration) {
      try {
        navigator.mediaSession.setPositionState({
          duration: duration,
          playbackRate: playbackRate || 1,
          position: currentTime,
        });
      } catch (e) {}
    }
  }, [active, duration, currentTime, playbackRate]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!active || isMinimized) return;
    const handleKeyDown = (e) => {
      if (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName) ||
        e.target?.isContentEditable ||
        e.target?.closest?.('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (mediaRef.current) {
          mediaRef.current.currentTime = Math.max(0, mediaRef.current.currentTime - 5);
          setCurrentTime(mediaRef.current.currentTime);
        }
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (mediaRef.current) {
          mediaRef.current.currentTime = Math.min(duration || 0, mediaRef.current.currentTime + 5);
          setCurrentTime(mediaRef.current.currentTime);
        }
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        setVolume((v) => Math.min(1, parseFloat((v + 0.1).toFixed(2))));
        if (isMuted) setIsMuted(false);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        setVolume((v) => Math.max(0, parseFloat((v - 0.1).toFixed(2))));
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        toggleRepeat();
      } else if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        toggleShuffle();
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'j' || e.key === 'J') {
        e.preventDefault();
        handleRewind10();
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        handleForward30();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        if (showExitConfirmDialog) {
          setShowExitConfirmDialog(false);
          return;
        }
        if (showSpeedMenu) {
          setShowSpeedMenu(false);
          return;
        }
        if (isQueueOpen) {
          setIsQueueOpen(false);
          return;
        }
        if (isFullscreen || getFullscreenElement()) {
          exitFullscreenSafe();
          return;
        }
        handleBackOrEscape();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [active, isMinimized, isFullscreen, duration, togglePlay, isMuted, handleRewind10, handleForward30, handleNext, handlePrev, isQueueOpen, showSpeedMenu, showExitConfirmDialog, isAudio, toggleRepeat, toggleShuffle]);

  if (!active) return null;

  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;
  const bufferedPercent = Math.max(progressPercent, Math.min(100, Math.max(0, buffered)));

  const DEFAULT_APP_PALETTE = {
    dominant: '#1e293b',
    accent: '#38bdf8',
    secondary: '#818cf8',
    background: '#090a0f',
    text: '#ffffff',
  };
  const effectivePalette = (playerSettings.use_art_colors && trackPalette) ? trackPalette : DEFAULT_APP_PALETTE;

  return (
    <>
      {/* Floating Mini Player Widget (Shown when minimized) */}
      <MiniPlayer
        isOpen={isMinimized}
        isPlaying={isPlaying}
        currentFile={currentFile}
        coverArtUrl={coverArtUrl}
        title={trackDisplayName}
        currentIndex={currentIndex}
        totalFiles={safeFiles.length}
        isAudio={isAudio}
        currentTime={currentTime}
        duration={duration}
        mediaRef={mediaRef}
        repeatMode={repeatMode}
        onToggleRepeat={toggleRepeat}
        onTogglePlay={togglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onExpand={() => setIsMinimized(false)}
        onClose={handleFullClose}
      />

      {/* Main Fullscreen / Media Player Surface */}
      <div
        className={`fixed inset-0 bg-black flex items-center justify-center select-none transition-[opacity,transform,background-color,border-color,color] duration-300 ${
          isMinimized
            ? 'invisible pointer-events-none opacity-0 -z-50 scale-95'
            : 'visible pointer-events-auto opacity-100 z-50 scale-100'
        }`}
        onMouseMove={isMinimized ? undefined : handleUserActivity}
        onClick={isMinimized ? undefined : handleUserActivity}
      >
        <div
          ref={modalContainerRef}
          className={`w-full h-full bg-black relative overflow-hidden select-none transition-colors duration-500 ${
            !controlsVisible && isPlaying && !isAudio ? 'cursor-none' : ''
          }`}
          style={{
            '--player-dominant': effectivePalette.dominant,
            '--player-accent': effectivePalette.accent,
            '--player-secondary': effectivePalette.secondary,
            '--player-bg': effectivePalette.background,
            '--player-text': effectivePalette.text,
            transition: 'background-color 550ms cubic-bezier(0.23, 1, 0.32, 1), color 550ms cubic-bezier(0.23, 1, 0.32, 1)',
          }}
        >
          {/* ── WINDOWS 11 MEDIA PLAYER TOP BAR ── */}
          <div
            className={`absolute top-0 left-0 right-0 z-30 h-16 px-5 bg-gradient-to-b from-black/90 via-black/50 to-transparent flex items-center justify-between transition-[opacity,transform,background-color,border-color,color] duration-300 ${
              controlsVisible && !isMinimized
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 -translate-y-2 pointer-events-none'
            }`}
          >
            {/* Top Left: Back Arrow + App Icon + "Media Player" */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleBackOrEscape}
                className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-2)] hover:text-white hover:bg-white/10 active:scale-95 transition-[opacity,transform,background-color,border-color,color]"
                title="Back (Esc)"
                aria-label="Back"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="flex items-center gap-2 select-none">
                {/* Windows 11 Media Player Play Icon Badge */}
                <div className="w-5 h-5 rounded-full bg-brand-acc/20 border border-brand-acc/40 flex items-center justify-center text-brand-acc ">
                  <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                </div>
                <span className="text-[length:var(--fs-base)] font-semibold text-[var(--text-2)] tracking-tight">
                  Media Player
                </span>
                {safeFiles.length > 1 && (
                  <span className="text-[length:var(--fs-sm)] text-[var(--text-3)] font-normal ml-1">
                    ({currentIndex + 1} of {safeFiles.length})
                  </span>
                )}
              </div>
            </div>

            {/* Top Right: Minimal Controls */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleMinimizeToMini}
                className="p-2 rounded-lg text-[var(--text-3)] hover:text-white hover:bg-white/10 transition-colors"
                title="Mini player (Picture-in-Picture)"
                aria-label="Switch to mini player"
              >
                <MiniPlayerIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleFullClose}
                className="p-2 rounded-lg text-[var(--text-3)] hover:text-[var(--danger)] hover:bg-white/10 transition-colors"
                title="Close player"
                aria-label="Close player"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
          </div>

          {/* ── MEDIA CANVAS (VIDEO / AUDIO VISUALIZER) ── */}
          <div className="absolute inset-0 w-full h-full bg-black flex items-center justify-center overflow-hidden">
            {playbackError ? (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[var(--bg)] gap-4 select-none">
                <div className="w-16 h-16 rounded-[12px] bg-[rgba(240,138,126,0.1)] border border-[rgba(240,138,126,0.25)] flex items-center justify-center text-[var(--danger)] ">
                  <AlertCircle className="w-8 h-8" />
                </div>
                <div className="flex flex-col gap-1 max-w-sm">
                  <h4 className="text-sm font-bold text-[var(--text)]">Unable to Play File</h4>
                  <p className="text-[length:var(--fs-sm)] text-[var(--text-3)] leading-relaxed">{playbackError}</p>
                  <p className="text-[length:var(--fs-xs)] font-mono text-[var(--text-3)] truncate mt-1 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5 max-w-xs mx-auto">
                    {currentFile?.path || currentFile?.name}
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-1">
                  {currentFile?.path && (
                    <button
                      type="button"
                      onClick={() => api.openFile(currentFile.path)}
                      className="h-9 px-3.5 rounded-[6px] text-[length:var(--fs-sm)] font-semibold flex items-center gap-2 bg-white/10 text-[var(--text-2)] hover:bg-white/15 hover:text-white transition-colors"
                    >
                      <ExternalLink className="w-4 h-4" /> Open in default app
                    </button>
                  )}
                  {safeFiles.length > 1 && (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="h-9 px-3.5 rounded-[6px] text-[length:var(--fs-sm)] font-semibold flex items-center gap-2 bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90 active:scale-[0.97] transition-[opacity,transform]"
                    >
                      <SkipForward className="w-4 h-4 fill-current" /> Next track
                    </button>
                  )}
                </div>
              </div>
            ) : isAudio ? (
              <>
                <audio
                  ref={mediaRef}
                  src={mediaUrl}
                  title={trackDisplayName}
                  aria-label={trackDisplayName}
                  crossOrigin="anonymous"
                  onTimeUpdate={() => {
                    if (mediaRef.current) {
                      setCurrentTime(mediaRef.current.currentTime);
                      updateBuffered();
                    }
                  }}
                  onProgress={updateBuffered}
                  onDurationChange={() => mediaRef.current && setDuration(mediaRef.current.duration)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={handleTrackEnded}
                  onError={() => setPlaybackError('Playback error: Unable to decode audio stream.')}
                />
                <AudioVisualizer
                  mediaRef={mediaRef}
                  isPlaying={isPlaying}
                  coverArtUrl={coverArtUrl}
                  title={trackDisplayName}
                  palette={effectivePalette}
                  bgMode={playerSettings.background_mode}
                  artDisplay={playerSettings.art_display}
                  visualizerStyle={playerSettings.visualizer_style}
                  beatPulseEnabled={playerSettings.beat_pulse}
                  beatPulseIntensity={playerSettings.beat_pulse_intensity}
                  visualizerSensitivity={playerSettings.sensitivity}
                  visualizerSmoothing={playerSettings.smoothing}
                  performanceFps={playerSettings.performance_fps}
                />
              </>
            ) : (
              <div
                className="relative w-full h-full flex items-center justify-center bg-black cursor-pointer group select-none"
                onClick={togglePlay}
                onDoubleClick={toggleFullscreen}
              >
                <video
                  ref={mediaRef}
                  src={mediaUrl}
                  title={trackDisplayName}
                  aria-label={trackDisplayName}
                  crossOrigin="anonymous"
                  className="w-full h-full object-contain"
                  onTimeUpdate={() => {
                    if (mediaRef.current) {
                      setCurrentTime(mediaRef.current.currentTime);
                      updateBuffered();
                    }
                  }}
                  onProgress={updateBuffered}
                  onDurationChange={() => mediaRef.current && setDuration(mediaRef.current.duration)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={handleTrackEnded}
                  onError={() => setPlaybackError('Playback error: Unable to play video.')}
                  playsInline
                />
                {!isPlaying && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/35 pointer-events-none transition-opacity">
                    <div className="w-16 h-16 rounded-full bg-surface-1/90 border border-white/20 text-white flex items-center justify-center  transition-transform group-hover:scale-105">
                      <Play className="w-7 h-7 ml-0.5 fill-current text-white" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Slide-out Queue / Playlist Drawer (Windows 11 Media Player side drawer) */}
            {safeFiles.length > 1 && !isMinimized && (
              <div
                className={`absolute top-0 right-0 bottom-0 w-80 max-w-[85vw] z-40 bg-[var(--bg-sidebar)]/95 backdrop-blur-2xl border-l border-white/10  flex flex-col transition-transform duration-300 ${
                  isQueueOpen ? 'translate-x-0' : 'translate-x-full'
                }`}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ListMusic className="w-4 h-4 text-brand-acc" />
                    <span className="text-sm font-semibold text-white">Play Queue</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">({safeFiles.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsQueueOpen(false)}
                    className="p-1 rounded-lg text-[var(--text-3)] hover:text-white hover:bg-white/10"
                    title="Close queue"
                    aria-label="Close queue"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-2 flex flex-col gap-1">
                  {safeFiles.map((file, idx) => {
                    const isActive = currentIndex === idx;
                    const itemName = file.name ? file.name.replace(/\.[^/.]+$/, '') : `Item ${idx + 1}`;
                    const fExt = (file.name?.split('.').pop() || '').toLowerCase();
                    const isAudioItem = AUDIO_EXT.includes(fExt);
                    return (
                      <div
                        key={idx}
                        ref={(el) => { queueItemRefs.current[idx] = el; }}
                        onClick={() => {
                          setCurrentIndex(idx);
                        }}
                        className={`p-2.5 rounded-[6px] flex items-center justify-between cursor-pointer transition-colors ${
                          isActive
                            ? 'bg-brand-acc/15 border border-brand-acc/35 text-white font-medium'
                            : 'hover:bg-white/5 text-[var(--text-2)] border border-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-7 h-7 rounded-[6px] flex items-center justify-center shrink-0 ${
                              isActive ? 'bg-[var(--accent)] text-[var(--on-accent)] font-bold' : 'bg-white/5 text-[var(--text-3)]'
                            }`}
                          >
                            {isActive ? (
                              <Equalizer playing={isPlaying} />
                            ) : (
                              <span className="text-[length:var(--fs-sm)] font-mono">{idx + 1}</span>
                            )}
                          </div>
                          <div className="flex flex-col min-w-0">
                            <span className="text-[length:var(--fs-sm)] truncate">{itemName}</span>
                            <span className="text-[10px] text-[var(--text-3)] flex items-center gap-1.5">
                              <span>{isActive ? 'Now Playing' : `Track #${idx + 1}`}</span>
                              <span className="opacity-40">·</span>
                              <span className="uppercase text-[9px] font-mono tracking-wider opacity-75">
                                {isAudioItem ? 'Audio' : 'Video'}{fExt ? ` · ${fExt}` : ''}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── WINDOWS 11 MEDIA PLAYER BOTTOM CONTROLS BAR ── */}
          <div
            className={`absolute bottom-0 left-0 right-0 z-30 pt-12 pb-4 bg-gradient-to-t from-black/95 via-black/65 to-transparent transition-[opacity,transform,background-color,border-color,color] duration-300 ${
              controlsVisible && !isMinimized
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 translate-y-2 pointer-events-none'
            }`}
            onClick={isMinimized ? undefined : (e) => e.stopPropagation()}
          >
            {/* ROW 1: FULL-WIDTH PRECISE SEEKBAR */}
            <div className="px-5 sm:px-8 pt-3 pb-1 flex items-center gap-3.5 w-full">
              {/* Left Timestamp: m:ss or h:mm:ss */}
              <span className="font-mono tabular-nums text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] text-[var(--text-2)] font-medium select-none min-w-[42px] text-left">
                {fmtPlayerTime(currentTime, duration)}
              </span>

              {/* Windows 11 Styled Scrub Track */}
              <div className="relative flex-1 flex items-center group py-2 cursor-pointer">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  step={0.1}
                  value={currentTime}
                  onChange={handleSeek}
                  aria-label="Seek time"
                  className="w-full h-1 group-hover:h-1.5 rounded-full appearance-none cursor-pointer bg-white/20 transition-[opacity,transform,background-color,border-color,color] focus:outline-none"
                  style={{
                    background: `linear-gradient(to right, var(--acc, #38bdf8) 0%, var(--acc, #38bdf8) ${progressPercent}%, rgba(255,255,255,0.28) ${progressPercent}%, rgba(255,255,255,0.28) ${bufferedPercent}%, rgba(255,255,255,0.12) ${bufferedPercent}%)`,
                    accentColor: 'var(--acc, #38bdf8)',
                  }}
                />
              </div>

              {/* Right Timestamp: m:ss or h:mm:ss */}
              <span className="font-mono tabular-nums text-[length:var(--fs-xs)] sm:text-[length:var(--fs-sm)] text-[var(--text-2)] font-medium select-none min-w-[42px] text-right">
                {fmtPlayerTime(duration, duration)}
              </span>
            </div>

            {/* ROW 2: CONTROLS CLUSTER (LEFT: TITLE | CENTER: PLAYBACK | RIGHT: UTILITIES) */}
            <div className="px-5 sm:px-8 pt-0.5 pb-4 flex items-center justify-between gap-4">
              {/* Left Section: Track Title (Matching Windows 11 Media Player) */}
              <div className="flex items-center min-w-0 w-1/4">
                <h3
                  className="text-sm sm:text-base font-semibold text-white truncate tracking-tight select-text"
                  title={trackDisplayName}
                >
                  {trackDisplayName}
                </h3>
              </div>

              {/* Center Section: Playback Controls (Perfect Windows 11 alignment) */}
              <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 shrink-0">
                {/* 1. Shuffle */}
                <button
                  type="button"
                  onClick={toggleShuffle}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-[opacity,transform,background-color,border-color,color] ${
                    isShuffling
                      ? 'text-brand-acc bg-brand-acc/10'
                      : 'text-[var(--text-3)] hover:text-white hover:bg-white/10'
                  }`}
                  title={isShuffling ? 'Shuffle On' : 'Shuffle Off'}
                  aria-label={isShuffling ? 'Turn shuffle off' : 'Turn shuffle on'}
                  aria-pressed={isShuffling}
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                {/* 2. Previous Track */}
                <button
                  type="button"
                  onClick={handlePrev}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-2)] hover:text-white hover:bg-white/10 active:scale-95 transition-[opacity,transform,background-color,border-color,color]"
                  title="Previous track"
                  aria-label="Previous track"
                >
                  <SkipBack className="w-4.5 h-4.5 fill-current" />
                </button>

                {/* 3. Rewind 10 seconds (Windows 11 signature control) */}
                <button
                  type="button"
                  onClick={handleRewind10}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-2)] hover:text-white hover:bg-white/10 active:scale-95 transition-[opacity,transform,background-color,border-color,color]"
                  title="Rewind 10 seconds (Left Arrow)"
                  aria-label="Rewind 10 seconds"
                >
                  <Rewind10Icon className="w-4.5 h-4.5" />
                </button>

                {/* 4. Play / Pause Button */}
                <button
                  type="button"
                  onClick={togglePlay}
                  className="w-12 h-12 sm:w-13 sm:h-13 rounded-full bg-[var(--surface)] hover:bg-[var(--raised)] border-[2px] border-[var(--accent)] flex items-center justify-center active:scale-[0.97] transition-[background-color,border-color,transform] cursor-pointer mx-1 shrink-0"
                  title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="w-5 h-5 fill-white text-white" />
                  ) : (
                    <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                  )}
                </button>

                {/* 5. Fast Forward 30 seconds (Windows 11 signature control) */}
                <button
                  type="button"
                  onClick={handleForward30}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-2)] hover:text-white hover:bg-white/10 active:scale-[0.97] transition-[opacity,transform,background-color,color]"
                  title="Forward 30 seconds (Right Arrow)"
                  aria-label="Forward 30 seconds"
                >
                  <Forward30Icon className="w-4.5 h-4.5" />
                </button>

                {/* 6. Next Track */}
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-2)] hover:text-white hover:bg-white/10 active:scale-[0.97] transition-[opacity,transform,background-color,color]"
                  title="Next track"
                  aria-label="Next track"
                >
                  <SkipForward className="w-4.5 h-4.5 fill-current" />
                </button>

                {/* 7. Repeat / Loop */}
                <button
                  type="button"
                  onClick={toggleRepeat}
                  aria-label={`Repeat: ${repeatMode}`}
                  aria-pressed={repeatMode !== 'off'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-[opacity,transform,background-color,border-color,color] active:scale-[0.97] ${
                    repeatMode !== 'off'
                      ? 'text-[var(--accent)] bg-[var(--acc-dim)] border border-[var(--acc-border)]'
                      : 'text-[var(--text-3)] hover:text-white hover:bg-white/10'
                  }`}
                  title={
                    repeatMode === 'one'
                      ? 'Repeat: one (Click to turn off repeat)'
                      : repeatMode === 'all'
                      ? 'Repeat: all (Click to repeat current track)'
                      : 'Repeat: off (Click to repeat all)'
                  }
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-4 h-4" />
                  ) : (
                    <Repeat className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Right Section: Utility Cluster (PIP, Volume, Fullscreen, Queue, More) */}
              <div className="flex items-center justify-end gap-1 sm:gap-2 w-1/4">
                {/* 1. Mini Player (PIP) */}
                <button
                  type="button"
                  onClick={handleMinimizeToMini}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-white hover:bg-white/10 active:scale-95 transition-[opacity,transform,background-color,border-color,color]"
                  title="Mini Player (Picture in Picture)"
                  aria-label="Switch to mini player"
                >
                  <MiniPlayerIcon className="w-4 h-4" />
                </button>

                {/* 2. Volume with smooth hover slider */}
                <div className="relative flex items-center group/vol">
                  <button
                    type="button"
                    onClick={toggleMute}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-white hover:bg-white/10 transition-[opacity,transform,background-color,border-color,color]"
                    title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                    aria-label={isMuted ? 'Unmute' : 'Mute'}
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4.5 h-4.5 text-[var(--danger)]" />
                    ) : (
                      <Volume2 className="w-4.5 h-4.5" />
                    )}
                  </button>
                  <div className="w-0 group-hover/vol:w-20 transition-[opacity,transform,background-color,border-color,color] duration-200 overflow-hidden flex items-center pr-1">
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={isMuted ? 0 : volume}
                      onChange={handleVolumeChange}
                      aria-label="Volume"
                      className="w-18 h-1 rounded-full cursor-pointer bg-white/20"
                      style={{ accentColor: 'var(--acc, #38bdf8)' }}
                      title={`Volume: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                    />
                  </div>
                </div>

                {/* 3. Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[var(--text-3)] hover:text-white hover:bg-white/10 active:scale-95 transition-[opacity,transform,background-color,border-color,color]"
                  title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4.5 h-4.5 text-brand-acc" />
                  ) : (
                    <Maximize2 className="w-4.5 h-4.5" />
                  )}
                </button>

                {/* 4. Queue / Playlist Drawer Toggle */}
                {safeFiles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setIsQueueOpen((prev) => !prev)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-[opacity,transform,background-color,border-color,color] ${
                      isQueueOpen
                        ? 'text-brand-acc bg-brand-acc/15'
                        : 'text-[var(--text-3)] hover:text-white hover:bg-white/10'
                    }`}
                    title="Toggle Queue Drawer"
                    aria-label="Toggle queue drawer"
                    aria-expanded={isQueueOpen}
                  >
                    <ListMusic className="w-4.5 h-4.5" />
                  </button>
                )}

                {/* 5. More Options (Playback Speed, etc.) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowSpeedMenu((prev) => !prev)}
                    className={`h-9 min-w-[44px] px-2 rounded-full flex items-center justify-center gap-0.5 text-[length:var(--fs-sm)] font-semibold tabular-nums transition-[opacity,transform,background-color,border-color,color] ${
                      showSpeedMenu || playbackRate !== 1
                        ? 'text-brand-acc bg-brand-acc/15 border border-brand-acc/30'
                        : 'text-[var(--text-3)] hover:text-white hover:bg-white/10'
                    }`}
                    title="Playback Speed"
                    aria-label="Playback speed"
                    aria-haspopup="true"
                  >
                    <span>{playbackRate}×</span>
                  </button>

                  {/* Windows 11 Fluent Context Menu */}
                  {showSpeedMenu && !isMinimized && (
                    <div
                      className="absolute right-0 bottom-11 w-44 bg-[var(--raised)]/95 backdrop-blur-xl border border-white/10 rounded-[12px] p-1.5 flex flex-col gap-1 z-50 text-[length:var(--fs-sm)] animate-fadeIn origin-bottom-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[length:var(--fs-xs)] font-medium text-[var(--text-3)] px-2 py-1">
                        Playback speed
                      </span>
                      {[0.5, 0.75, 1, 1.25, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => {
                            setPlaybackRate(spd);
                            setShowSpeedMenu(false);
                          }}
                          className={`px-2.5 py-1.5 rounded-[6px] flex items-center justify-between transition-colors ${
                            playbackRate === spd
                              ? 'bg-brand-acc/20 text-brand-acc font-semibold'
                              : 'text-[var(--text-2)] hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <span>{spd === 1 ? '1.0x (Normal)' : `${spd}x`}</span>
                          {playbackRate === spd && <Check className="w-3.5 h-3.5 text-brand-acc" />}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── VIDEO FULLSCREEN EXIT CONFIRMATION DIALOG ── */}
      {showExitConfirmDialog && !isMinimized && (
        <div
          className="fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center p-4 select-none animate-fade-in"
          onClick={() => setShowExitConfirmDialog(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[12px] p-6 max-w-md w-full flex flex-col gap-4 text-left animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] flex items-center justify-center text-[var(--text-2)] shrink-0 mt-0.5">
                <Film className="w-4 h-4" strokeWidth={1.5} />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-[15px] font-semibold text-[var(--text)]">Continue watching?</h3>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-2)] leading-relaxed">
                  Your video is still playing. Would you like to switch to the mini-player or exit the player?
                </p>
              </div>
            </div>

            {/* Remember my choice checkbox */}
            <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none group">
              <input
                type="checkbox"
                checked={rememberChoice}
                onChange={(e) => setRememberChoice(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded-[4px] border-[var(--border-strong)] bg-[var(--bg)] cursor-pointer accent-[var(--accent)] focus:ring-0"
              />
              <div className="flex flex-col">
                <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text)]">
                  Remember my choice
                </span>
                <span className="text-[length:var(--fs-xs)] text-[var(--text-3)]">
                  You can change this anytime in Settings.
                </span>
              </div>
            </label>

            {/* Action buttons */}
            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setShowExitConfirmDialog(false)}
                className="w-full sm:w-auto px-3.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] font-medium text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors order-3 sm:order-1"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => {
                  if (rememberChoice) {
                    localStorage.setItem('md_player_video_exit', 'exit');
                    window.dispatchEvent(new Event('md-player-settings-changed'));
                  }
                  setShowExitConfirmDialog(false);
                  handleFullClose();
                }}
                className="w-full sm:w-auto px-3.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] font-medium bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--danger)] border border-[var(--border)] transition-colors order-2"
              >
                Exit player
              </button>

              <button
                type="button"
                onClick={() => {
                  if (rememberChoice) {
                    localStorage.setItem('md_player_video_exit', 'mini');
                    window.dispatchEvent(new Event('md-player-settings-changed'));
                  }
                  setShowExitConfirmDialog(false);
                  handleMinimizeToMini();
                }}
                className="w-full sm:w-auto px-3.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] font-semibold bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-90 transition-opacity order-1 sm:order-3"
              >
                Switch to mini-player
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
