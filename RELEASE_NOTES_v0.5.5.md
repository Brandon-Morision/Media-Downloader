# NovaDrop v0.5.5 — Release Notes

**Release Date:** November 2026  
**Tag:** `v0.5.5`  
**Target Platform:** Windows 10 / Windows 11 (64-bit)

---

## 🚀 Full-Screen Audio Player & Reactive Visualizer, Multi-Engine Router, Night-Owl Scheduler & Motion Polish

NovaDrop `v0.5.5` represents a major milestone release delivering a redesigned modern full-screen audio player with real audio-reactive visualizers, dynamic per-track palette extraction, an intelligent dual-engine router with automatic fallback, the Night-Owl scheduled download manager, batch paste URL importing, full-window gallery viewer improvements, and extensive Emil Kowalski-inspired design engineering and accessibility polish across the desktop app.

---

## 🌟 Highlights & Key Features

### 1. Modern Full-Screen Audio Player & Dynamic Visualizer (`GlobalMediaPlayer.jsx` & `AudioVisualizer.jsx`)
* **Album Art-Driven Ambience**:
  * **4 Full-Screen Backdrop Treatments**:
    * *Blurred Art (Default)*: Soft, atmospheric blurred art backdrop with high-contrast scrim overlay.
    * *Full-bleed Art*: Immersive edge-to-edge artwork for high-resolution covers, with automatic graceful fallback to blurred backdrop for lower-resolution art (< 1280x720).
    * *Palette Gradient*: Smooth radial and conic gradient derived directly from track colors.
    * *Solid Color*: Clean, deep clamped dark backdrop for maximum minimalist contrast.
* **Per-Track Dynamic Palette Extraction**:
  * Client-side canvas sampling extracts dominant, accent, and secondary vibrant hues from the album cover.
  * Contrast clamping ensures all UI text and icons strictly satisfy WCAG AA legibility against dynamic backgrounds.
  * CSS variables (`--player-dominant`, `--player-accent`, `--player-secondary`, `--player-bg`) transition with smooth 400ms ease-out timing.
* **Real Audio-Reactive Visualizers (`Web Audio API`)**:
  * Driven by a live `AnalyserNode` connected to the underlying audio element.
  * **4 Visualizer Modes**:
    * *Log-Spaced Bars (Default)*: 32 perceptually calibrated frequency bands from sub-bass (20–60 Hz) to treble (> 12 kHz) with dual-speed gravity decay.
    * *Waveform*: Mirrored oscilloscope time-domain waveform with dynamic glow.
    * *Ambient Glow*: Breathing radial glow reacting to music presence.
    * *Off*: Clean view displaying only album art and metadata.
  * **Beat Pulse Detection**: Analyzes 40–120 Hz low-frequency transients against a moving energy history to subtly pulse the album card to kick drums and bass hits.
* **Playback & Queue Ergonomics**:
  * **Tri-State Repeat**: Seamlessly cycles between *Off*, *Repeat All* (playlist loop), and *Repeat One* (single track repeat).
  * **Shuffle Mode**: Randomized playback queue order with persistent toggle.
  * **Tabular Timers**: Monospace playback clocks (`font-variant-numeric: tabular-nums`) preventing layout jitter.
  * **Artwork Crossfade**: 400ms smooth image transitions between tracks without layout pop.
  * **Player Settings in App Settings**: Background mode, album art display, beat pulse, and sensitivity moved to **Settings -> Media Player** with backend persistence.

---

### 2. Gallery Viewer Overhaul (`GalleryModal.jsx`)
* **Full-Window Immersive View by Default**:
  * Photos and illustrations now open filling the window on 1280x860 and 1920x1080 screens without letterboxing.
  * Instant windowed toggle via the <kbd>F</kbd> key or maximize button without slow layout transitions.
* **Streamlined Control Architecture**:
  * Close button moved to the top-right action cluster for standard muscle memory.
  * Left-aligned image title and metadata count.
  * Filmstrip thumbnail rail bottom clipping and corner scrollbar overlap resolved.
  * Fully isolated keyboard navigation: <kbd>R</kbd> (rotate), <kbd>F</kbd> (fill window), <kbd>Esc</kbd> (close), <kbd>←</kbd>/<kbd>→</kbd> (previous/next).

---

### 3. Intelligent Engine Router & Download Reliability
* **Dual-Engine Architecture (`yt-dlp` & `gallery-dl`)**:
  * Automatic domain routing directing streaming audio/video to `yt-dlp` and image/gallery boards to `gallery-dl`.
  * **Automatic Single-Retry Fallback**: If an engine exits with an unsupported URL signature, NovaDrop automatically retries once with the alternate engine for both active downloads and link inspection (`preview_link`).
* **Audio Format Fidelity**:
  * Fixed an issue where selecting M4A in the download modal derived an incorrect MP3 label or format argument. Downloads now strictly adhere to chosen audio codecs (MP3, M4A, FLAC).
* **Safe In-Place Component Updating**:
  * Engine components (`yt-dlp`, `gallery-dl`, `ffmpeg`, `ffprobe`) update smoothly without interrupting active downloads.
  * If downloads are in flight, updates are cleanly deferred and applied automatically once queues finish.

---

### 4. Queue Management & Productivity Tools
* **Night-Owl Scheduled Downloads**:
  * Direct Night-Owl entry point in the queue header to configure off-peak bandwidth scheduling.
* **Batch URL Downloader Modal**:
  * Ported batch paste modal to modern React with real-time URL validation, deduplication, comment stripping (`#`), and multi-link text/CSV file import.
* **Home Screen Recent Downloads Management**:
  * Added "Clear recent" downloads action with an accessible undo toast and backend persistence.
  * Dynamic `ResizeObserver` grid ensuring full, balanced card rows across all window widths.

---

### 5. Windows 11 Design Engineering & Accessibility
* **Emil Kowalski-Inspired Motion Polish**:
  * Active press feedback at `0.97` scale and hover effects gated to pointer devices (`hover: hover`).
  * Trigger-anchored popovers and scale-in modal entrances with 200ms ease-out transitions.
  * Complete `prefers-reduced-motion` compliance across all view swaps, spinners, and audio visualizer motions.
* **Accessibility & Contrast (WCAG AA)**:
  * Minimum 24px interactive hit targets on theme accent dots and modal close triggers.
  * Elevated secondary labels and navigation text contrast across dark backgrounds.
  * Dynamic version binding in navigation rails pulling directly from `get_app_info()`.

---

### 6. Windows Installer & Packaging Hardening
* **Inno Setup Privileges Alignment (`installer.iss`)**:
  * Switched registry keys to `HKA` (`HKEY_AUTO`) with `PrivilegesRequiredOverridesAllowed=dialog` to ensure correct user vs admin installation hives.
  * Modernized Inno Setup 7 task selection helpers (`WizardIsTaskSelected`).
* **PyInstaller Desktop Bundle (`MediaDownloader.spec`)**:
  * Enforced flat-layout bundling so `yt-dlp.exe`, `gallery-dl.exe`, `ffmpeg.exe`, and `ffprobe.exe` reside directly alongside `NovaDrop.exe`.

---

## 📦 Installation & Upgrade

1. Download `NovaDrop Setup.exe` from the GitHub Releases page.
2. Run the installer. If a previous version is installed, NovaDrop will automatically update your existing installation while preserving your download history and settings.
3. Launch NovaDrop from your Start Menu or Desktop shortcut.
