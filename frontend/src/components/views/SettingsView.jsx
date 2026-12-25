import React, { useState, useEffect, useRef } from 'react';
import {
  Folder, Palette, RefreshCw, Check,
  ExternalLink, ShieldCheck,
  ChevronRight, Bell, Info, Puzzle,
  Zap, Download,
  Music, RotateCcw, X, FileText
} from 'lucide-react';
import { api, waitForApi } from '../../lib/api';

const ACCENT_THEMES = [
  { id: 'default', label: 'NovaDrop Lime (Default)', color: '#D4F56A' },
  { id: 'violet', label: 'Violet Glow', color: '#8e80ff' },
  { id: 'emerald', label: 'Emerald Mint', color: '#00e599' },
  { id: 'ocean', label: 'Ocean Blue', color: '#38bdf8' },
  { id: 'amber', label: 'Solar Amber', color: '#f59e0b' },
  { id: 'rose', label: 'Crimson Rose', color: '#f43f5e' },
];

const ENGINE_METADATA = [
  {
    id: 'yt-dlp',
    name: 'yt-dlp',
    desc: 'Video and audio extractor (YouTube, Twitch, Vimeo, and 1000+ sites)',
    tag: 'Video & Audio',
  },
  {
    id: 'gallery-dl',
    name: 'gallery-dl',
    desc: 'Image board, multi-post manga, and art gallery scraper',
    tag: 'Galleries',
  },
  {
    id: 'ffmpeg',
    name: 'FFmpeg',
    desc: 'Media remuxing, audio conversion, stream merging, and cover art',
    tag: 'Core Muxer',
  },
];

const SUB_NAV_ITEMS = [
  { id: 'downloads', label: 'Downloads', icon: Folder },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'player', label: 'Player', icon: Music },
  { id: 'updates', label: 'Updates', icon: RefreshCw },
  { id: 'extension', label: 'Browser extension', icon: Puzzle },
  { id: 'about', label: 'About and licences', icon: Info },
];

function ToggleSwitch({ checked, onChange, disabled = false, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`w-9 h-5 rounded-[6px] transition-colors relative p-0.5 shrink-0 focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer select-none active:scale-[0.97] ${
        checked
          ? 'bg-[var(--accent)]'
          : 'bg-[var(--surface-hover)] border border-[var(--border)]'
      } ${disabled ? 'opacity-40 cursor-not-allowed' : ''}`}
    >
      <div
        className={`w-4 h-4 rounded-[4px] transform transition-transform duration-150 ease-out ${
          checked
            ? 'translate-x-4 bg-[var(--on-accent)]'
            : 'translate-x-0 bg-[var(--text-3)]'
        }`}
      />
    </button>
  );
}

function formatPathDisplay(p) {
  if (!p) return '~/Downloads/media';
  const parts = p.replace(/\\/g, '/').split('/');
  return parts.slice(-2).join('/');
}

export default function SettingsView({
  themeAccent,
  setThemeAccent,
  outputDir,
  setOutputDir,
  defaultFormat,
  setDefaultFormat,
  _onFinishAction,
  _setOnFinishAction,
  clipAutostart,
  setClipAutostart,
  onShowToast,
}) {
  const [activeTab, setActiveTab] = useState('downloads');
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [versions, setVersions] = useState({
    'yt-dlp': '',
    'gallery-dl': '',
    ffmpeg: '',
    app: '0.5.5',
  });
  const [toolMeta, setToolMeta] = useState({});
  const [isLoadingVersions, setIsLoadingVersions] = useState(true);

  const [isCheckingAll, setIsCheckingAll] = useState(false);
  const [isAutoUpdatingAll, setIsAutoUpdatingAll] = useState(false);
  const [autoUpdateStatusMsg, setAutoUpdateStatusMsg] = useState('');

  const [engineStates, setEngineStates] = useState({
    'yt-dlp': { checking: false, updating: false, info: null, progress: null, error: null },
    'gallery-dl': { checking: false, updating: false, info: null, progress: null, error: null },
    ffmpeg: { checking: false, updating: false, info: null, progress: null, error: null },
  });

  const [appState, setAppState] = useState({
    checking: false,
    downloading: false,
    info: null,
    progress: null,
    installerPath: null,
    error: null,
  });

  const [autoUpdateEnabled, setAutoUpdateEnabled] = useState(() => localStorage.getItem('md_auto_update') !== 'false');
  const [autoDownloadEngines, setAutoDownloadEngines] = useState(() => localStorage.getItem('md_auto_download_engines') !== 'false');

  const [notifyOnComplete, setNotifyOnComplete] = useState(() => localStorage.getItem('md_notify_complete') !== 'false');
  const [notifyClipboardToast, setNotifyClipboardToast] = useState(() => localStorage.getItem('md_notify_clipboard') !== 'false');
  const [notifyOnError, setNotifyOnError] = useState(() => localStorage.getItem('md_notify_error') !== 'false');
  const [soundOnComplete, setSoundOnComplete] = useState(() => localStorage.getItem('md_sound_complete') === 'true');
  const [preventSleep, setPreventSleep] = useState(() => localStorage.getItem('md_prevent_sleep') !== 'false');

  const [playerAudioExit, setPlayerAudioExit] = useState(() => localStorage.getItem('md_player_audio_exit') || 'mini');
  const [playerVideoExit, setPlayerVideoExit] = useState(() => localStorage.getItem('md_player_video_exit') || 'ask');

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

  const handleUpdatePlayerSetting = (key, val) => {
    setPlayerSettings((prev) => {
      const next = { ...prev, [key]: val };
      api.setMediaPlayerSettings(next);
      window.dispatchEvent(new Event('md-player-settings-changed'));
      return next;
    });
  };

  const handleUpdateSingleEngineRef = useRef(null);
  const handleAutoUpdateAllRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    const loadPlayerConfig = async () => {
      try {
        const res = await api.getMediaPlayerSettings();
        if (mounted && res?.ok && res.settings) {
          setPlayerSettings((prev) => ({ ...prev, ...res.settings }));
        }
      } catch (e) {
        console.warn('Failed to load player config:', e);
      }
    };
    loadPlayerConfig();

    const handlePlayerSettingsChanged = () => {
      setPlayerAudioExit(localStorage.getItem('md_player_audio_exit') || 'mini');
      setPlayerVideoExit(localStorage.getItem('md_player_video_exit') || 'ask');
      loadPlayerConfig();
    };
    window.addEventListener('md-player-settings-changed', handlePlayerSettingsChanged);
    window.addEventListener('storage', handlePlayerSettingsChanged);
    return () => {
      mounted = false;
      window.removeEventListener('md-player-settings-changed', handlePlayerSettingsChanged);
      window.removeEventListener('storage', handlePlayerSettingsChanged);
    };
  }, []);

  useEffect(() => {
    loadVersions();

    window.onUpdateCheckComplete = (res) => {
      setIsCheckingAll(false);
      if (res?.ok) {
        if (res.app) {
          setAppState((prev) => ({
            ...prev,
            checking: false,
            info: res.app,
            error: null,
          }));
        }
        if (res.tools) {
          setEngineStates((prev) => {
            const next = { ...prev };
            for (const [tool, tinfo] of Object.entries(res.tools)) {
              if (next[tool]) {
                next[tool] = { ...next[tool], checking: false, info: tinfo, error: null };
              }
            }
            return next;
          });
          setVersions((prev) => {
            const next = { ...prev };
            for (const [tool, tinfo] of Object.entries(res.tools)) {
              if (tinfo?.current_version && tinfo.current_version !== 'Unknown') {
                next[tool] = tinfo.current_version;
              }
            }
            return next;
          });
        }
        if (res.any_update) {
          onShowToast('New updates found');
        } else {
          onShowToast('All components and application are up to date');
        }
      } else {
        setEngineStates((prev) => ({
          'yt-dlp': { ...prev['yt-dlp'], checking: false },
          'gallery-dl': { ...prev['gallery-dl'], checking: false },
          ffmpeg: { ...prev.ffmpeg, checking: false },
        }));
        setAppState((prev) => ({ ...prev, checking: false }));
        onShowToast(res?.error || 'Failed to check updates', false);
      }
    };

    window.onSingleToolCheckComplete = (res) => {
      const tool = res?.tool;
      if (tool && engineStates[tool]) {
        setEngineStates((prev) => ({
          ...prev,
          [tool]: {
            ...prev[tool],
            checking: false,
            info: res.info,
            error: res.ok ? null : res.error,
          },
        }));
        if (res.ok && res.info?.current_version && res.info.current_version !== 'Unknown') {
          setVersions((prev) => ({ ...prev, [tool]: res.info.current_version }));
        }
        if (res.ok && res.info?.update_available) {
          onShowToast(`Update available for ${tool}: v${res.info.latest_version}`);
        } else if (res.ok) {
          onShowToast(`${tool} is up to date`);
        } else {
          onShowToast(res.error || `Failed to check ${tool}`, false);
        }
      }
    };

    window.onAppCheckComplete = (res) => {
      setAppState((prev) => ({
        ...prev,
        checking: false,
        info: res.ok ? res.info : null,
        error: res.ok ? null : res.error,
      }));
      if (res.ok && res.info?.update_available) {
        onShowToast(`NovaDrop v${res.info.latest_version} available`);
      } else if (res.ok) {
        onShowToast('NovaDrop is up to date');
      } else {
        onShowToast(res.error || 'Failed to check app update', false);
      }
    };

    window.onSingleToolProgress = (data) => {
      const tool = data?.tool;
      if (tool && engineStates[tool]) {
        setEngineStates((prev) => ({
          ...prev,
          [tool]: {
            ...prev[tool],
            updating: true,
            progress: data,
          },
        }));
      }
    };

    window.onSingleToolUpdateComplete = (res) => {
      const tool = res?.tool;
      if (tool && engineStates[tool]) {
        setEngineStates((prev) => ({
          ...prev,
          [tool]: {
            ...prev[tool],
            updating: false,
            progress: null,
            error: res.ok ? null : res.error,
            info: res.ok
              ? {
                  ...prev[tool].info,
                  update_available: false,
                  current_version: res.version || prev[tool].info?.latest_version,
                  latest_version: res.version || prev[tool].info?.latest_version,
                }
              : prev[tool].info,
          },
        }));
        if (res.ok) {
          if (res.version) {
            setVersions((prev) => ({ ...prev, [tool]: res.version }));
          }
          onShowToast('Component updated to latest version', true, { duration: 3000 });
          loadVersions();
        } else if (res.deferred || (res.error && res.error.toLowerCase().includes('active'))) {
          onShowToast('Update scheduled — will apply when downloads finish', true, { duration: 4000 });
        } else {
          onShowToast("Couldn't update component", false, {
            action: {
              label: 'Retry',
              onClick: () => handleUpdateSingleEngineRef.current?.(tool),
            },
            duration: 0,
          });
        }
      }
    };

    window.onAppDownloadProgress = (data) => {
      setAppState((prev) => ({
        ...prev,
        downloading: true,
        progress: data,
      }));
    };

    window.onAppDownloadComplete = (res) => {
      setAppState((prev) => ({
        ...prev,
        downloading: false,
        progress: null,
        installerPath: res.ok ? res.installer_path : null,
        error: res.ok ? null : res.error,
      }));
      if (res.ok) {
        onShowToast('Installer downloaded. Click "Install and relaunch".');
      } else {
        onShowToast(`Installer download failed: ${res.error}`, false);
      }
    };

    window.onAutoUpdateStep = (msg) => {
      setAutoUpdateStatusMsg(msg);
    };

    window.onAutoUpdateStatus = (data) => {
      if (!data) return;
      if (data.status === 'completed' || data.status === 'error') {
        setIsAutoUpdatingAll(false);
        setAutoUpdateStatusMsg(data.message || (data.status === 'error' ? 'Auto-update failed' : 'All updates complete'));
        loadVersions();
        if (data.status === 'completed') {
          onShowToast('Components updated to latest version', true, { duration: 3000 });
        } else if (data.deferred) {
          onShowToast('Update scheduled — will apply when downloads finish', true, { duration: 4000 });
        } else {
          onShowToast("Couldn't update components", false, {
            action: {
              label: 'Retry',
              onClick: () => handleAutoUpdateAllRef.current?.(),
            },
            duration: 0,
          });
        }
      } else if (data.message) {
        setAutoUpdateStatusMsg(data.message);
      }
    };

    if (localStorage.getItem('md_auto_update') !== 'false') {
      setTimeout(() => {
        handleCheckAllUpdatesSilently();
      }, 1500);
    }

    return () => {
      window.onUpdateCheckComplete = null;
      window.onSingleToolCheckComplete = null;
      window.onAppCheckComplete = null;
      window.onSingleToolProgress = null;
      window.onSingleToolUpdateComplete = null;
      window.onAppDownloadProgress = null;
      window.onAppDownloadComplete = null;
      window.onAutoUpdateStep = null;
      window.onAutoUpdateStatus = null;
    };
  }, []);

  const loadVersions = async () => {
    setIsLoadingVersions(true);
    try {
      await waitForApi();
      const v = await api.getInstalledVersions();
      setVersions({
        'yt-dlp': v['yt-dlp'] && v['yt-dlp'] !== 'Not detected' ? v['yt-dlp'] : 'Not detected',
        'gallery-dl': v['gallery-dl'] && v['gallery-dl'] !== 'Not detected' ? v['gallery-dl'] : 'Not detected',
        ffmpeg: v['ffmpeg'] && v['ffmpeg'] !== 'Not detected' ? v['ffmpeg'] : 'Not detected',
        app: v['app'] || '0.5.5',
      });
      if (v.raw) {
        setToolMeta(v.raw);
      }
    } catch (err) {
      console.warn('Failed to load engine versions:', err);
    } finally {
      setIsLoadingVersions(false);
    }
  };

  const handlePickFolder = async () => {
    try {
      const folder = await api.chooseFolder(outputDir);
      if (folder) {
        setOutputDir(folder);
        localStorage.setItem('md_output_folder', folder);
        localStorage.setItem('md_output_dir', folder);
        onShowToast('Download directory updated');
      }
    } catch (e) {
      onShowToast(`Failed to pick folder: ${e.message}`, false);
    }
  };

  const handleCheckAllUpdatesSilently = async () => {
    try {
      await waitForApi();
      setIsCheckingAll(true);
      setEngineStates((prev) => ({
        'yt-dlp': { ...prev['yt-dlp'], checking: true, error: null },
        'gallery-dl': { ...prev['gallery-dl'], checking: true, error: null },
        ffmpeg: { ...prev.ffmpeg, checking: true, error: null },
      }));
      setAppState((prev) => ({ ...prev, checking: true, error: null }));
      await api.checkForUpdates();
    } catch {
      setIsCheckingAll(false);
      setEngineStates((prev) => ({
        'yt-dlp': { ...prev['yt-dlp'], checking: false },
        'gallery-dl': { ...prev['gallery-dl'], checking: false },
        ffmpeg: { ...prev.ffmpeg, checking: false },
      }));
      setAppState((prev) => ({ ...prev, checking: false }));
    }
  };

  const handleCheckAllUpdates = async () => {
    try {
      await waitForApi();
      setIsCheckingAll(true);
      setEngineStates((prev) => ({
        'yt-dlp': { ...prev['yt-dlp'], checking: true, error: null },
        'gallery-dl': { ...prev['gallery-dl'], checking: true, error: null },
        ffmpeg: { ...prev.ffmpeg, checking: true, error: null },
      }));
      setAppState((prev) => ({ ...prev, checking: true, error: null }));
      onShowToast('Checking for component and application updates…');
      await api.checkForUpdates();
    } catch (e) {
      setIsCheckingAll(false);
      setEngineStates((prev) => ({
        'yt-dlp': { ...prev['yt-dlp'], checking: false },
        'gallery-dl': { ...prev['gallery-dl'], checking: false },
        ffmpeg: { ...prev.ffmpeg, checking: false },
      }));
      setAppState((prev) => ({ ...prev, checking: false }));
      onShowToast(`Update check failed: ${e.message}`, false);
    }
  };

  const handleCheckSingleEngine = async (tool) => {
    try {
      await waitForApi();
      setEngineStates((prev) => ({
        ...prev,
        [tool]: { ...prev[tool], checking: true, error: null },
      }));
      onShowToast(`Checking updates for ${tool}…`);
      await api.checkSingleToolUpdate(tool);
    } catch (e) {
      setEngineStates((prev) => ({
        ...prev,
        [tool]: { ...prev[tool], checking: false, error: e.message },
      }));
      onShowToast(`Failed to check ${tool}: ${e.message}`, false);
    }
  };

  const handleUpdateSingleEngine = async (tool) => {
    try {
      await waitForApi();
      setEngineStates((prev) => ({
        ...prev,
        [tool]: { ...prev[tool], updating: true, error: null },
      }));
      onShowToast(`Updating ${tool}…`);
      await api.updateSingleTool(tool);
    } catch (e) {
      setEngineStates((prev) => ({
        ...prev,
        [tool]: { ...prev[tool], updating: false, error: e.message },
      }));
      onShowToast("Couldn't update component", false, {
        action: {
          label: 'Retry',
          onClick: () => handleUpdateSingleEngineRef.current?.(tool),
        },
        duration: 0,
      });
    }
  };
  useEffect(() => {
    handleUpdateSingleEngineRef.current = handleUpdateSingleEngine;
    handleAutoUpdateAllRef.current = handleAutoUpdateAll;
  });

  const handleCheckApp = async () => {
    try {
      await waitForApi();
      setAppState((prev) => ({ ...prev, checking: true, error: null }));
      onShowToast('Checking for application updates…');
      await api.checkAppUpdate();
    } catch (e) {
      setAppState((prev) => ({ ...prev, checking: false, error: e.message }));
      onShowToast(`Failed to check app: ${e.message}`, false);
    }
  };

  const handleDownloadApp = async () => {
    try {
      await waitForApi();
      const downloadUrl = appState.info?.asset_url || appState.info?.download_url;
      const assetName = appState.info?.asset_name || 'MediaDownloader_Setup.exe';
      const htmlUrl = appState.info?.html_url || 'https://github.com/Brandon-Morision/Media-Downloader/releases';

      if (!downloadUrl || appState.info?.has_direct_installer === false) {
        onShowToast('Opening latest release on GitHub…');
        await api.openUrlExternal(htmlUrl);
        return;
      }
      setAppState((prev) => ({ ...prev, downloading: true, error: null }));
      onShowToast('Downloading application update…');
      await api.downloadAppUpdate(downloadUrl, assetName);
    } catch (e) {
      setAppState((prev) => ({ ...prev, downloading: false, error: e.message }));
      onShowToast(`Download failed: ${e.message}`, false);
    }
  };

  const handleInstallApp = async () => {
    if (!appState.installerPath) return;
    try {
      onShowToast('Launching installer and closing application…');
      const fn = api.installAppUpdate || api.applyAppUpdate;
      await fn.call(api, appState.installerPath);
    } catch (e) {
      onShowToast(`Launch failed: ${e.message}`, false);
    }
  };

  const handleAutoUpdateAll = async () => {
    try {
      await waitForApi();
      setIsAutoUpdatingAll(true);
      setAutoUpdateStatusMsg('Scanning for component updates…');
      onShowToast('Updating components…');
      await api.autoUpdateAllEngines();
    } catch {
      setIsAutoUpdatingAll(false);
      onShowToast("Couldn't update components", false, {
        action: {
          label: 'Retry',
          onClick: () => handleAutoUpdateAllRef.current?.(),
        },
        duration: 0,
      });
    }
  };

  return (
    <div className="flex-1 flex min-h-0 w-full overflow-hidden select-none bg-[var(--bg)]">
      {/* ── LEFT SUB-NAV (176px wide) ── */}
      <nav
        aria-label="Settings sub-navigation"
        className="w-[208px] min-[1600px]:w-[224px] shrink-0 border-r border-[var(--border)] p-2.5 flex flex-col gap-1 overflow-y-auto"
      >
        {SUB_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-[6px] text-[length:var(--fs-md)] font-medium transition-colors text-left active:scale-[0.97] cursor-pointer ${
                isActive
                  ? 'bg-[var(--surface-hover)] text-[var(--text)] font-semibold'
                  : 'text-[var(--text-2)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]/60'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors ${
                  isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'
                }`}
                strokeWidth={1.5}
              />
              <span className="leading-snug">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── RIGHT PANEL (max 680px wide) ── */}
      <main className="flex-1 overflow-y-auto px-6 py-6 md:px-10 md:py-8 flex justify-center min-h-0">
        <div className="max-w-[680px] w-full flex flex-col gap-6 pb-16">
          {/* ══════════ SECTION: DOWNLOADS ══════════ */}
          {activeTab === 'downloads' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Downloads</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">File locations, default quality preset, and sleep preferences</p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {/* Download location */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Download location</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Folder where media is saved</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-2)] max-w-[200px] truncate" title={outputDir}>
                      {formatPathDisplay(outputDir)}
                    </span>
                    <button
                      type="button"
                      onClick={handlePickFolder}
                      className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      Browse
                    </button>
                  </div>
                </div>

                {/* Default format */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Default format</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Preset applied when inspecting media</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <select
                      value={defaultFormat}
                      onChange={(e) => setDefaultFormat(e.target.value)}
                      className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                    >
                      <option value="auto">Auto (Best Match)</option>
                      <option value="video">Best Video (MP4)</option>
                      <option value="mp3">Audio (MP3 320k)</option>
                      <option value="m4a">Audio (M4A AAC)</option>
                    </select>
                  </div>
                </div>

                {/* Clipboard detection */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Auto-detect clipboard links</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Prompt automatically when a video or audio link is copied</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={clipAutostart}
                      ariaLabel="Auto-detect clipboard links"
                      onChange={(val) => {
                        setClipAutostart(val);
                        localStorage.setItem('md_clip_autostart', String(val));
                        onShowToast(val ? 'Clipboard auto-detect enabled' : 'Clipboard auto-detect disabled');
                      }}
                    />
                  </div>
                </div>

                {/* Prevent sleep */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Prevent sleep while downloading</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Keep Windows awake during active downloads</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={preventSleep}
                      ariaLabel="Prevent sleep while downloading"
                      onChange={(val) => {
                        setPreventSleep(val);
                        localStorage.setItem('md_prevent_sleep', String(val));
                        api.setSleepPrevention(val);
                        onShowToast(val ? 'Windows sleep prevention enabled' : 'Sleep prevention disabled');
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Storage and history container */}
              <div className="flex flex-col gap-2">
                <span className="text-[length:var(--fs-base)] font-medium text-[var(--text-2)] pl-1">Storage and history</span>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Open download directory</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Reveal saved media in File Explorer</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <button
                        type="button"
                        onClick={() => api.openOutputFolder(outputDir)}
                        className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                      >
                        Open folder
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Salvage quarantined history</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Recover entries from quarantined history backups</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await api.salvageHistory();
                          if (res?.ok) {
                            onShowToast(`Salvaged ${res.salvaged_count || 0} entries (${res.added_count || 0} restored)`);
                          } else {
                            onShowToast(res?.error || 'No quarantined history to restore', false);
                          }
                        }}
                        className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                      >
                        Salvage history
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Clear download history</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Remove finished records from history (files remain intact)</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.clearHistory();
                          onShowToast('History cleared');
                        }}
                        className="h-8 px-3 rounded-[6px] bg-transparent hover:bg-[rgba(240,138,126,0.1)] text-[var(--danger)] text-[length:var(--fs-base)] font-medium border border-[rgba(240,138,126,0.25)] transition-colors active:scale-[0.97] cursor-pointer"
                      >
                        Clear history
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══════════ SECTION: APPEARANCE ══════════ */}
          {activeTab === 'appearance' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Appearance</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Choose an accent color for active indicators, progress lines, and primary actions</p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {ACCENT_THEMES.map((theme) => {
                  const isSelected = themeAccent === theme.id;
                  return (
                    <div
                      key={theme.id}
                      onClick={() => setThemeAccent(theme.id)}
                      className={`flex items-center justify-between px-4 py-3 min-h-[52px] cursor-pointer transition-colors active:scale-[0.99] ${
                        isSelected ? 'bg-[var(--surface-hover)]' : 'hover:bg-[var(--surface-hover)]/50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className="w-3.5 h-3.5 rounded-full shrink-0  border border-[rgba(236,233,228,0.15)]"
                          style={{ backgroundColor: theme.color }}
                        />
                        <span className={`text-[length:var(--fs-base)] ${isSelected ? 'font-semibold text-[var(--text)]' : 'font-medium text-[var(--text-2)]'}`}>
                          {theme.label}
                        </span>
                      </div>
                      <div
                        className={`w-4 h-4 rounded-[4px] border flex items-center justify-center transition-colors ${
                          isSelected ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-strong)] bg-transparent'
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 text-[var(--on-accent)] stroke-[2.5]" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ══════════ SECTION: NOTIFICATIONS ══════════ */}
          {activeTab === 'notifications' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Notifications</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Completion alerts, in-app toasts, and audio cues</p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {/* Desktop notifications */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Desktop notifications</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Send Windows notifications when downloads complete</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={notifyOnComplete}
                      ariaLabel="Desktop notifications"
                      onChange={(val) => {
                        setNotifyOnComplete(val);
                        localStorage.setItem('md_notify_complete', String(val));
                        api.setNativeToastEnabled(val);
                        onShowToast(val ? 'Windows notifications enabled' : 'Notifications disabled');
                      }}
                    />
                  </div>
                </div>

                {/* Clipboard prompt toasts */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Clipboard prompt toasts</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Display quick toast when a media link is copied</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={notifyClipboardToast}
                      ariaLabel="Clipboard prompt toasts"
                      onChange={(val) => {
                        setNotifyClipboardToast(val);
                        localStorage.setItem('md_notify_clipboard', String(val));
                        onShowToast(val ? 'Clipboard toasts enabled' : 'Clipboard toasts disabled');
                      }}
                    />
                  </div>
                </div>

                {/* Error alerts */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Error alerts</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Notify immediately when a download fails</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={notifyOnError}
                      ariaLabel="Error alerts"
                      onChange={(val) => {
                        setNotifyOnError(val);
                        localStorage.setItem('md_notify_error', String(val));
                        onShowToast(val ? 'Error alerts enabled' : 'Error alerts disabled');
                      }}
                    />
                  </div>
                </div>

                {/* Sound on completion */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Sound on completion</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Play a subtle audio cue when downloads finish</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={soundOnComplete}
                      ariaLabel="Sound on completion"
                      onChange={(val) => {
                        setSoundOnComplete(val);
                        localStorage.setItem('md_sound_complete', String(val));
                        onShowToast(val ? 'Completion audio enabled' : 'Completion audio disabled');
                      }}
                    />
                  </div>
                </div>

                {/* Test notification */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Test notification</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Trigger a sample Windows notification</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        const sampleUri = outputDir ? `file:///${outputDir.replace(/\\/g, '/')}` : '';
                        api.showNativeToast(
                          'NovaDrop • Sample Download Complete',
                          'sample_video.mp4 (48.5 MB)\nReady to play',
                          null,
                          sampleUri ? [{ content: 'Open Folder', arguments: sampleUri, type: 'protocol' }] : []
                        );
                        onShowToast('Windows notification sent');
                      }}
                      className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      Send test toast
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══════════ SECTION: PLAYER ══════════ */}
          {activeTab === 'player' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Player</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Audio visualizer style, background presentation, and exit behavior</p>
              </div>

              {/* Presentation container */}
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {/* Visualizer style */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Visualizer style</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Audio frequency spectrum response</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <select
                      value={playerSettings.visualizer_style}
                      onChange={(e) => handleUpdatePlayerSetting('visualizer_style', e.target.value)}
                      className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                    >
                      <option value="bars">Bars (Default)</option>
                      <option value="waveform">Waveform</option>
                      <option value="glow">Glow / Particles</option>
                      <option value="off">Off</option>
                    </select>
                  </div>
                </div>

                {/* Background mode */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Background mode</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Full-screen backdrop treatment</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <select
                      value={playerSettings.background_mode}
                      onChange={(e) => handleUpdatePlayerSetting('background_mode', e.target.value)}
                      className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                    >
                      <option value="blurred">Blurred Art (Default)</option>
                      <option value="full_bleed">Full-bleed Art</option>
                      <option value="gradient">Palette Gradient</option>
                      <option value="solid">Solid Color</option>
                    </select>
                  </div>
                </div>

                {/* Album art display */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Album art display</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Foreground album card presentation</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <select
                      value={playerSettings.art_display}
                      onChange={(e) => handleUpdatePlayerSetting('art_display', e.target.value)}
                      className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                    >
                      <option value="card">Centered Card (Default)</option>
                      <option value="full_bleed">Full-bleed Only</option>
                    </select>
                  </div>
                </div>

                {/* Dynamic art colors */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Dynamic art colors</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Extract vibrant accent and background colors per track</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={playerSettings.use_art_colors}
                      ariaLabel="Dynamic art colors"
                      onChange={(checked) => handleUpdatePlayerSetting('use_art_colors', checked)}
                    />
                  </div>
                </div>

                {/* Beat pulse */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Beat pulse</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Subtly pulse the album art card to kick drums and bass</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {playerSettings.beat_pulse && (
                      <select
                        value={playerSettings.beat_pulse_intensity}
                        onChange={(e) => handleUpdatePlayerSetting('beat_pulse_intensity', e.target.value)}
                        className="h-7 px-2 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-xs)] font-medium focus:outline-none cursor-pointer"
                      >
                        <option value="subtle">Subtle</option>
                        <option value="normal">Normal</option>
                        <option value="off">Off</option>
                      </select>
                    )}
                    <ToggleSwitch
                      checked={playerSettings.beat_pulse}
                      ariaLabel="Beat pulse"
                      onChange={(checked) => handleUpdatePlayerSetting('beat_pulse', checked)}
                    />
                  </div>
                </div>

                {/* Sensitivity */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Sensitivity</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Audio amplitude response multiplier</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-3">
                    <input
                      type="range"
                      min="0.5"
                      max="2.0"
                      step="0.1"
                      value={playerSettings.sensitivity}
                      onChange={(e) => handleUpdatePlayerSetting('sensitivity', parseFloat(e.target.value))}
                      className="w-24 sm:w-32 accent-[var(--accent)] h-1.5 bg-[var(--surface-hover)] rounded-[6px] cursor-pointer"
                      aria-label="Visualizer sensitivity"
                    />
                    <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-2)] tabular-nums w-8 text-right">
                      {playerSettings.sensitivity.toFixed(1)}x
                    </span>
                  </div>
                </div>

                {/* Smoothing */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Smoothing</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Frequency response damping rate</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-3">
                    <input
                      type="range"
                      min="0.50"
                      max="0.95"
                      step="0.05"
                      value={playerSettings.smoothing}
                      onChange={(e) => handleUpdatePlayerSetting('smoothing', parseFloat(e.target.value))}
                      className="w-24 sm:w-32 accent-[var(--accent)] h-1.5 bg-[var(--surface-hover)] rounded-[6px] cursor-pointer"
                      aria-label="Frequency smoothing"
                    />
                    <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-2)] tabular-nums w-8 text-right">
                      {playerSettings.smoothing.toFixed(2)}
                    </span>
                  </div>
                </div>

                {/* Frame rate */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Frame rate</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Animation rendering target</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-1.5">
                    {[
                      { id: 60, label: '60 FPS' },
                      { id: 30, label: '30 FPS' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleUpdatePlayerSetting('performance_fps', opt.id)}
                        className={`h-7 px-2.5 rounded-[6px] text-[length:var(--fs-xs)] font-mono transition-colors active:scale-[0.97] cursor-pointer ${
                          playerSettings.performance_fps === opt.id
                            ? 'bg-[var(--accent)] text-[var(--on-accent)] font-semibold'
                            : 'bg-[var(--surface-hover)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Exit behavior container */}
              <div className="flex flex-col gap-2">
                <span className="text-[length:var(--fs-base)] font-medium text-[var(--text-2)] pl-1">Fullscreen exit behavior</span>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                  {/* Audio exit */}
                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">When leaving fullscreen (audio)</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Action when exiting full-screen audio playback</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <select
                        value={playerAudioExit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPlayerAudioExit(val);
                          localStorage.setItem('md_player_audio_exit', val);
                          window.dispatchEvent(new Event('md-player-settings-changed'));
                          onShowToast(val === 'mini' ? 'Audio will switch to mini-player on leave' : 'Audio will exit on leave');
                        }}
                        className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                      >
                        <option value="mini">Switch to mini-player</option>
                        <option value="exit">Exit player</option>
                      </select>
                    </div>
                  </div>

                  {/* Video exit */}
                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">When leaving fullscreen (video)</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Action when exiting full-screen video playback</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <select
                        value={playerVideoExit}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPlayerVideoExit(val);
                          localStorage.setItem('md_player_video_exit', val);
                          window.dispatchEvent(new Event('md-player-settings-changed'));
                          onShowToast(
                            val === 'mini'
                              ? 'Video will switch to mini-player on leave'
                              : val === 'exit'
                              ? 'Video will exit on leave'
                              : 'Video will prompt on leave'
                          );
                        }}
                        className="h-8 px-2.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-base)] font-medium focus:outline-none focus:ring-1 focus:ring-[var(--accent)] cursor-pointer"
                      >
                        <option value="ask">Ask every time</option>
                        <option value="mini">Switch to mini-player</option>
                        <option value="exit">Exit player</option>
                      </select>
                    </div>
                  </div>

                  {/* Reset defaults */}
                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Reset player settings</span>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Restore visualizer and exit behavior to defaults</span>
                    </div>
                    <div className="shrink-0 flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          const defaults = {
                            art_display: 'card',
                            background_mode: 'blurred',
                            visualizer_style: 'bars',
                            use_art_colors: true,
                            beat_pulse: true,
                            beat_pulse_intensity: 'subtle',
                            sensitivity: 1.0,
                            smoothing: 0.8,
                            performance_fps: 60,
                          };
                          setPlayerSettings(defaults);
                          api.setMediaPlayerSettings(defaults);
                          setPlayerAudioExit('mini');
                          setPlayerVideoExit('ask');
                          localStorage.setItem('md_player_audio_exit', 'mini');
                          localStorage.setItem('md_player_video_exit', 'ask');
                          window.dispatchEvent(new Event('md-player-settings-changed'));
                          onShowToast('Player settings restored to defaults');
                        }}
                        className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset to defaults</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ══════════ SECTION: UPDATES ══════════ */}
          {activeTab === 'updates' && (
            <div className="flex flex-col gap-6">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div className="flex flex-col gap-1">
                  <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Updates</h2>
                  <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Application releases and extractor components</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCheckAllUpdates}
                    disabled={isCheckingAll || isAutoUpdatingAll}
                    className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] disabled:opacity-50 text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingAll ? 'animate-spin text-[var(--accent)]' : ''}`} />
                    <span>{isCheckingAll ? 'Checking…' : 'Check all'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoUpdateAll}
                    disabled={isAutoUpdatingAll || isCheckingAll}
                    className="h-8 px-3 rounded-[6px] bg-[var(--accent)] hover:opacity-95 disabled:opacity-50 text-[var(--on-accent)] text-[length:var(--fs-base)] font-semibold transition-opacity active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>{isAutoUpdatingAll ? 'Updating…' : 'Auto-update all'}</span>
                  </button>
                </div>
              </div>

              {isAutoUpdatingAll && autoUpdateStatusMsg && (
                <div className="p-3 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] flex items-center gap-2.5 text-[length:var(--fs-sm)] text-[var(--accent)]">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{autoUpdateStatusMsg}</span>
                </div>
              )}

              {/* Automated updates container */}
              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Auto-update engines in background</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Automatically install extractor component updates</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={autoDownloadEngines}
                      ariaLabel="Auto-update engines in background"
                      onChange={(val) => {
                        setAutoDownloadEngines(val);
                        localStorage.setItem('md_auto_download_engines', String(val));
                        onShowToast(val ? 'Engine auto-update enabled' : 'Engine auto-update disabled');
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Check for updates on launch</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Scan upstream repositories on application startup</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <ToggleSwitch
                      checked={autoUpdateEnabled}
                      ariaLabel="Check for updates on launch"
                      onChange={(val) => {
                        setAutoUpdateEnabled(val);
                        localStorage.setItem('md_auto_update', String(val));
                        onShowToast(val ? 'Startup update checks enabled' : 'Startup update checks disabled');
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Desktop App Card */}
              <div className="flex flex-col gap-2">
                <span className="text-[length:var(--fs-base)] font-medium text-[var(--text-2)] pl-1">Desktop application</span>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[length:var(--fs-base)] font-semibold text-[var(--text)]">NovaDrop Desktop</span>
                      <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-2)] bg-[var(--surface-hover)] px-1.5 py-0.5 rounded-[4px] border border-[var(--border)]">
                        v{versions.app || '0.5.5'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {appState.downloading ? (
                        <span className="text-[length:var(--fs-xs)] font-mono text-[var(--accent)] flex items-center gap-1.5">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span>Downloading… {appState.progress?.percent || 0}%</span>
                        </span>
                      ) : appState.installerPath ? (
                        <button
                          type="button"
                          onClick={handleInstallApp}
                          className="h-8 px-3 rounded-[6px] bg-[var(--accent)] hover:opacity-95 text-[var(--on-accent)] text-[length:var(--fs-base)] font-semibold transition-opacity active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Install and relaunch</span>
                        </button>
                      ) : appState.info?.update_available ? (
                        (appState.info?.has_direct_installer !== false && (appState.info?.asset_url || appState.info?.download_url)) ? (
                          <button
                            type="button"
                            onClick={handleDownloadApp}
                            disabled={appState.downloading}
                            className="h-8 px-3 rounded-[6px] bg-[var(--accent)] hover:opacity-95 text-[var(--on-accent)] text-[length:var(--fs-base)] font-semibold transition-opacity active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download v{appState.info.latest_version}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const url = appState.info?.html_url || 'https://github.com/Brandon-Morision/Media-Downloader/releases';
                              onShowToast('Opening release page…');
                              api.openUrlExternal(url);
                            }}
                            className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>View on GitHub</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={handleCheckApp}
                          disabled={appState.checking || appState.downloading || isCheckingAll}
                          className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] disabled:opacity-50 text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${appState.checking || isCheckingAll ? 'animate-spin text-[var(--accent)]' : ''}`} />
                          <span>{appState.checking || isCheckingAll ? 'Checking…' : 'Check'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* App progress bar */}
                  {appState.downloading && appState.progress && (
                    <div className="w-full bg-[var(--surface-hover)] h-1 rounded-[6px] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-transform duration-150 origin-left"
                        style={{ transform: `scaleX(${(appState.progress.percent || 0) / 100})` }}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Extractor Engines container */}
              <div className="flex flex-col gap-2">
                <span className="text-[length:var(--fs-base)] font-medium text-[var(--text-2)] pl-1">Extractor engines</span>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                  {ENGINE_METADATA.map((engine) => {
                    const state = engineStates[engine.id] || {};
                    const currentVer = versions[engine.id];
                    const hasUpdate = state.info?.update_available;
                    const latestVer = state.info?.latest_version;
                    const isUserTool = toolMeta[engine.id]?.is_user_tool;

                    return (
                      <div key={engine.id} className="flex flex-col px-4 py-3 gap-2">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex flex-col min-w-0 pr-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">{engine.name}</span>
                              {isUserTool !== undefined && (
                                <span className="font-mono text-[length:var(--fs-2xs)] text-[var(--text-3)] bg-[var(--surface-hover)] px-1 rounded-[4px] border border-[var(--border)]">
                                  {isUserTool ? 'Patch' : 'Core'}
                                </span>
                              )}
                            </div>
                            <span className="text-[length:var(--fs-sm)] text-[var(--text-3)] truncate">{engine.desc}</span>
                          </div>

                          <div className="shrink-0 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleCheckSingleEngine(engine.id)}
                              disabled={state.checking || state.updating || isCheckingAll}
                              className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] disabled:opacity-50 text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                            >
                              <RefreshCw className={`w-3.5 h-3.5 ${state.checking || isCheckingAll ? 'animate-spin text-[var(--accent)]' : ''}`} />
                              <span>{state.checking || isCheckingAll ? 'Checking…' : 'Check'}</span>
                            </button>

                            {hasUpdate ? (
                              <button
                                type="button"
                                onClick={() => handleUpdateSingleEngine(engine.id)}
                                disabled={state.updating}
                                className="h-8 px-3 rounded-[6px] bg-[var(--accent)] hover:opacity-95 text-[var(--on-accent)] text-[length:var(--fs-base)] font-semibold transition-opacity active:scale-[0.97] flex items-center gap-1.5 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Update</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleUpdateSingleEngine(engine.id)}
                                disabled={state.updating || state.checking || isCheckingAll}
                                title="Re-download and verify this engine binary"
                                className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] disabled:opacity-40 text-[var(--text-2)] hover:text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                              >
                                <span>Re-sync</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Version info line */}
                        <div className="flex items-center gap-4 text-[length:var(--fs-xs)] font-mono text-[var(--text-3)]">
                          <span>
                            Installed:{' '}
                            <strong className="text-[var(--text-2)] font-normal">
                              {isLoadingVersions ? 'Detecting…' : currentVer || 'Not detected'}
                            </strong>
                          </span>
                          {latestVer && (
                            <span>
                              Latest:{' '}
                              <strong className={`font-normal ${hasUpdate ? 'text-[var(--accent)]' : 'text-[var(--text-2)]'}`}>
                                v{latestVer}
                              </strong>
                            </span>
                          )}
                          {hasUpdate && (
                            <span className="text-[var(--accent)] font-sans text-[length:var(--fs-xs)] font-medium">Update available</span>
                          )}
                        </div>

                        {/* Progress bar if updating */}
                        {state.updating && state.progress && (
                          <div className="w-full bg-[var(--surface-hover)] h-1 rounded-[6px] overflow-hidden mt-1">
                            <div
                              className="h-full bg-[var(--accent)] transition-transform duration-150 origin-left"
                              style={{ transform: `scaleX(${(state.progress.percent || 0) / 100})` }}
                            />
                          </div>
                        )}

                        {/* Error line */}
                        {state.error && (
                          <div className="text-[length:var(--fs-xs)] text-[var(--danger)] mt-0.5">
                            {state.error}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ══════════ SECTION: BROWSER EXTENSION ══════════ */}
          {activeTab === 'extension' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Browser extension</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Companion extension for Chrome, Edge, and Brave browsers</p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {/* Bridge Status */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Bridge server</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Local WebSocket companion listener</span>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[var(--accent)]" />
                    <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-2)]">Active · 127.0.0.1:6789</span>
                  </div>
                </div>

                {/* Extension Directory */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Extension files</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Directory containing unpacked browser extension</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await api.openExtensionFolder();
                          onShowToast('Opened browser_extension folder');
                        } catch (e) {
                          onShowToast(`Failed to open folder: ${e.message}`, false);
                        }
                      }}
                      className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer"
                    >
                      Open folder
                    </button>
                  </div>
                </div>

                {/* Quiet Details Disclosure for port & setup */}
                <div className="px-4 py-3 bg-[var(--surface)]">
                  <details className="group">
                    <summary className="text-[length:var(--fs-sm)] text-[var(--text-3)] hover:text-[var(--text)] cursor-pointer select-none font-medium flex items-center gap-1.5 list-none">
                      <ChevronRight className="w-3.5 h-3.5 transition-transform duration-150 group-open:rotate-90 text-[var(--text-3)]" />
                      <span>Connection details and manual installation</span>
                    </summary>
                    <div className="mt-3 pl-5 space-y-2.5 text-[length:var(--fs-sm)] text-[var(--text-2)]">
                      <div className="flex items-center gap-3">
                        <span className="text-[var(--text-3)]">Port:</span>
                        <code className="px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-hover)] border border-[var(--border)] font-mono text-[length:var(--fs-xs)] text-[var(--text)]">
                          6789
                        </code>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[var(--text-3)]">Host:</span>
                        <code className="px-1.5 py-0.5 rounded-[4px] bg-[var(--surface-hover)] border border-[var(--border)] font-mono text-[length:var(--fs-xs)] text-[var(--text)]">
                          127.0.0.1
                        </code>
                      </div>
                      <div className="pt-1 text-[var(--text-3)] leading-relaxed">
                        To install:
                        <ol className="list-decimal list-inside space-y-1 mt-1 pl-1 text-[var(--text-2)]">
                          <li>
                            Open <code className="text-[var(--text)] font-mono">chrome://extensions</code> or{' '}
                            <code className="text-[var(--text)] font-mono">edge://extensions</code>
                          </li>
                          <li>Enable Developer mode in the top right</li>
                          <li>Click Load unpacked and choose the extension directory</li>
                        </ol>
                      </div>
                    </div>
                  </details>
                </div>
              </div>
            </div>
          )}

          {/* ══════════ SECTION: ABOUT AND LICENCES ══════════ */}
          {activeTab === 'about' && (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">About and licences</h2>
                <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Project details, open-source repository, and third-party notices</p>
              </div>

              <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                {/* App Version Row */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">NovaDrop</span>
                    <span className="font-mono text-[length:var(--fs-xs)] text-[var(--text-3)]">v{versions.app || '0.5.5'}</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">© 2024–2026 Brandon Morision</span>
                  </div>
                </div>

                {/* Terms of use */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Terms of use and legal notices</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Software license, acceptable use, and privacy disclosure</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={() => setShowTermsModal(true)}
                      className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5 text-[var(--text-3)]" />
                      <span>View terms</span>
                    </button>
                  </div>
                </div>

                {/* Source code */}
                <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                  <div className="flex flex-col min-w-0 pr-2">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">Source code repository</span>
                    <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Project page, issues, and release notes on GitHub</span>
                  </div>
                  <div className="shrink-0 flex items-center">
                    <button
                      type="button"
                      onClick={() => api.openUrlExternal('https://github.com/Brandon-Morision/Media-Downloader')}
                      className="h-8 px-3 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--text-3)]" />
                      <span>GitHub</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Open source components list */}
              <div className="flex flex-col gap-2">
                <span className="text-[length:var(--fs-base)] font-medium text-[var(--text-2)] pl-1">Third-party open-source components</span>
                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">yt-dlp</span>
                        <span className="font-mono text-[length:var(--fs-2xs)] text-[var(--text-3)] bg-[var(--surface-hover)] px-1 rounded-[4px] border border-[var(--border)]">
                          The Unlicense
                        </span>
                      </div>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Core media extractor</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => api.openUrlExternal('https://github.com/yt-dlp/yt-dlp')}
                      className="text-[length:var(--fs-sm)] text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Repository</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">gallery-dl</span>
                        <span className="font-mono text-[length:var(--fs-2xs)] text-[var(--text-3)] bg-[var(--surface-hover)] px-1 rounded-[4px] border border-[var(--border)]">
                          GPL-2.0
                        </span>
                      </div>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Image board and gallery scraper</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => api.openUrlExternal('https://github.com/mikf/gallery-dl')}
                      className="text-[length:var(--fs-sm)] text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>Repository</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
                    <div className="flex flex-col min-w-0 pr-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)]">FFmpeg</span>
                        <span className="font-mono text-[length:var(--fs-2xs)] text-[var(--text-3)] bg-[var(--surface-hover)] px-1 rounded-[4px] border border-[var(--border)]">
                          LGPL-2.1+ / GPL
                        </span>
                      </div>
                      <span className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Media muxing and conversion</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => api.openUrlExternal('https://ffmpeg.org')}
                      className="text-[length:var(--fs-sm)] text-[var(--accent)] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>ffmpeg.org</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* ── TERMS OF USE MODAL ── */}
      {showTermsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[rgba(10,10,9,0.62)] animate-fade-in">
          <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[12px] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden select-text">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--surface-hover)]">
              <div className="flex items-center gap-3">
                <ShieldCheck className="w-5 h-5 text-[var(--accent)]" />
                <div className="flex flex-col">
                  <span className="text-[length:var(--fs-base)] font-semibold text-[var(--text)]">Terms of Use and Legal Notices</span>
                  <span className="text-[length:var(--fs-xs)] text-[var(--text-3)]">Software license, acceptable use, and privacy disclosure</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="w-7 h-7 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-[length:var(--fs-sm)] text-[var(--text-2)] leading-relaxed font-sans">
              <div className="p-3.5 rounded-[6px] bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text)]">
                <p className="font-semibold text-[var(--accent)] mb-1">Important Summary for Users</p>
                <p className="text-[length:var(--fs-xs)] text-[var(--text-2)] leading-normal">
                  NovaDrop is a local-first client-side desktop software utility. You are solely responsible for all content retrieved. The software does not host or proxy media and operates strictly on your local machine.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">1.</span> Nature of the Software and Client Architecture
                </h3>
                <p className="text-[var(--text-3)]">
                  NovaDrop functions as a client-side automation parser. It does not operate remote servers, cache media streams, index third-party works, or distribute audio/video content. Network requests occur directly between your device and upstream host servers. The browser companion bridge operates strictly on loopback interface (<code className="text-[var(--accent)] font-mono">127.0.0.1:6789</code>) protected by cryptographic tokens.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">2.</span> Copyright Compliance and User Responsibility
                </h3>
                <p className="text-[var(--text-3)]">
                  You agree to respect intellectual property rights. You warrant that you hold legitimate licenses, permissions, or valid statutory exemptions (such as Fair Use, fair dealing, or personal format shifting in your jurisdiction) for any media URLs you submit. The software must not be used for unauthorized commercial distribution or monetization.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">3.</span> Acceptable Use and DRM Policy
                </h3>
                <p className="text-[var(--text-3)]">
                  You agree not to use NovaDrop to circumvent Digital Rights Management (DRM) or access controls (such as Widevine or FairPlay) in violation of applicable laws (e.g. 17 U.S.C. § 1201). You agree not to overwhelm remote servers, abuse network bandwidth, or violate applicable rate limits.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">4.</span> Third-Party Open Source Engines
                </h3>
                <p className="text-[var(--text-3)]">
                  NovaDrop interacts with independent open-source projects including <strong className="text-[var(--text)]">yt-dlp</strong> (The Unlicense), <strong className="text-[var(--text)]">gallery-dl</strong> (GPL-2.0), and <strong className="text-[var(--text)]">FFmpeg</strong> (GPL-3.0, built with --enable-gpl --enable-version3). These components remain subject to their respective upstream licenses.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">5.</span> Privacy and Zero-Telemetry Guarantee
                </h3>
                <p className="text-[var(--text-3)]">
                  NovaDrop enforces a strict zero-telemetry policy. We do not collect, monitor, track, or transmit your URLs, download history, or personal identifiers. All configuration files and media libraries are saved strictly on your local disk.
                </p>
              </div>

              <div>
                <h3 className="font-semibold text-[var(--text)] text-[length:var(--fs-sm)] mb-1.5 flex items-center gap-1.5">
                  <span className="text-[var(--accent)]">6.</span> Warranty Disclaimer and Limitation of Liability
                </h3>
                <p className="text-[var(--text-3)]">
                  The software is provided "AS IS", without warranty of any kind. To the fullest extent permitted by law, Brandon Morision and contributors disclaim liability for any direct, indirect, incidental, or consequential damages resulting from the use or inability to use this software.
                </p>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between px-6 py-3.5 border-t border-[var(--border)] bg-[var(--surface-hover)]">
              <span className="text-[length:var(--fs-xs)] text-[var(--text-3)]">
                Author: Brandon Morision · © 2024–2026
              </span>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    api.openUrlExternal('https://github.com/Brandon-Morision/Media-Downloader/blob/main/TERMS_OF_USE.md');
                  }}
                  className="h-8 px-3 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] text-[length:var(--fs-base)] font-medium border border-[var(--border)] transition-colors active:scale-[0.97] cursor-pointer flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Full document</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowTermsModal(false)}
                  className="h-8 px-3.5 rounded-[6px] bg-[var(--accent)] hover:opacity-95 text-[var(--on-accent)] text-[length:var(--fs-base)] font-semibold transition-opacity active:scale-[0.97] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
