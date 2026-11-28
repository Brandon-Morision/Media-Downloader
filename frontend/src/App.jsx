import React, { useState, useEffect, useCallback, useRef } from 'react';
import NavigationRail from './components/NavigationRail';

import HomeView from './components/views/HomeView';
import DownloaderView from './components/views/DownloaderView';
import ExploreView from './components/views/ExploreView';
import LibraryView from './components/views/LibraryView';
import SettingsView from './components/views/SettingsView';
import GlobalMediaPlayer from './components/player/GlobalMediaPlayer';
import GalleryModal from './components/modals/GalleryModal';
import PlaylistInspectorModal from './components/modals/PlaylistInspectorModal';
import NightOwlModal from './components/modals/NightOwlModal';
import BatchPasteModal from './components/modals/BatchPasteModal';
import ShutdownWarningModal from './components/modals/ShutdownWarningModal';
import DownloadInspectorDialog from './components/modals/DownloadInspectorDialog';
import { Toast, ClipboardToast } from './components/toasts/Toast';
import { api, waitForApi } from './lib/api';
import { detectTool, isLikelyUrl, normalizeUrl, toolLabel } from './lib/formatters';

export default function App() {
  const [currentView, setCurrentView] = useState(() => localStorage.getItem('md_current_view') || 'home');
  const [themeAccent, setThemeAccent] = useState(() => localStorage.getItem('md_theme_accent') || 'ocean');
  const [outputDir, setOutputDir] = useState(() => localStorage.getItem('md_output_folder') || '~/Downloads/media');
  const [defaultFormat, setDefaultFormat] = useState(() => localStorage.getItem('md_default_format') || 'auto');
  const [onFinishAction, setOnFinishAction] = useState(() => localStorage.getItem('md_on_finish') || 'nothing');
  const [clipAutostart, setClipAutostart] = useState(() => localStorage.getItem('md_clip_autostart') === 'true');
  const [initialAnalyzeUrl, setInitialAnalyzeUrl] = useState('');
  const [initialSearchQuery, setInitialSearchQuery] = useState('');

  const [downloads, setDownloads] = useState([]);
  const [libraryItems, setLibraryItems] = useState([]);
  const [isLibraryLoading, setIsLibraryLoading] = useState(false);
  const [recentClearedAt, setRecentClearedAt] = useState(0);

  // Modals state
  const [playerModal, setPlayerModal] = useState({ isOpen: false, files: [], title: '' });
  const [galleryModal, setGalleryModal] = useState({ isOpen: false, item: null });
  const [playlistModal, setPlaylistModal] = useState({ isOpen: false, data: null, isLoading: false, error: '' });
  const [isQueuePaused, setIsQueuePaused] = useState(false);
  const [nightOwlModalOpen, setNightOwlModalOpen] = useState(false);
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [nightOwlSettings, setNightOwlSettings] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('md_night_owl') || '{}');
    } catch {
      return { enabled: false, startTime: '02:00', endTime: '06:00', dayRateLimit: '500' };
    }
  });
  const [shutdownModal, setShutdownModal] = useState({ isOpen: false, remainingSeconds: 30 });
  const [inspectorModal, setInspectorModal] = useState({
    isOpen: false,
    url: '',
    isAnalyzing: false,
    data: null,
    error: '',
    selectedFormatType: 'video',
    selectedQualityId: '1080p',
    galleryLimit: 0,
    triggerRef: null,
  });

  // Notifications
  const [toast, setToast] = useState({ message: '', isSuccess: true, action: null, duration: 3000 });
  const [clipboardUrl, setClipboardUrl] = useState(null);
  const [hasUpdate, setHasUpdate] = useState(false);
  const engineUpdateNotifiedRef = useRef(false);

  const showToast = useCallback((message, isSuccess = true, options = {}) => {
    if (typeof isSuccess === 'object' && isSuccess !== null) {
      setToast({
        message,
        isSuccess: isSuccess.isSuccess ?? true,
        action: isSuccess.action || null,
        duration: isSuccess.duration !== undefined ? isSuccess.duration : 3000,
      });
      return;
    }
    setToast({
      message,
      isSuccess: Boolean(isSuccess),
      action: options.action || null,
      duration: options.duration !== undefined ? options.duration : 3000,
    });
  }, []);

  // Search Explore state
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // Keep ref to avoid stale closures in pywebview event callbacks
  const downloadsRef = useRef(downloads);
  downloadsRef.current = downloads;
  const onFinishActionRef = useRef(onFinishAction);
  onFinishActionRef.current = onFinishAction;

  useEffect(() => {
    const prevHandler = window.onUpdateAvailable;
    window.onUpdateAvailable = (payload) => {
      if (payload?.any_update) {
        setHasUpdate(true);
      }
      if (payload?.tools_update && !engineUpdateNotifiedRef.current) {
        engineUpdateNotifiedRef.current = true;
        showToast('Download components update available', true, {
          action: {
            label: 'Update now',
            onClick: () => {
              setCurrentView('settings');
            },
          },
          duration: 6000,
        });
      }
      if (typeof prevHandler === 'function') {
        prevHandler(payload);
      }
    };
  }, [showToast]);

  // Apply theme data attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', themeAccent);
    localStorage.setItem('md_theme_accent', themeAccent);
  }, [themeAccent]);

  // Save preferences changes
  useEffect(() => {
    localStorage.setItem('md_default_format', defaultFormat);
  }, [defaultFormat]);

  useEffect(() => {
    localStorage.setItem('md_on_finish', onFinishAction);
  }, [onFinishAction]);

  useEffect(() => {
    localStorage.setItem('md_clip_autostart', String(clipAutostart));
  }, [clipAutostart]);

  useEffect(() => {
    localStorage.setItem('md_current_view', currentView);
  }, [currentView]);

  // ── Load history from backend ──
  const loadHistory = useCallback(async () => {
    try {
      await waitForApi(10000);
      const historyRes = await api.listHistory();
      if (historyRes?.warning) {
        showToast(historyRes.warning, false);
      }
      if (historyRes?.ok && Array.isArray(historyRes.entries)) {
        const seeded = historyRes.entries.map((entry) => {
          let state = 'error';
          if (entry.status === 'done') state = 'done';
          else if (entry.status === 'cancelled') state = 'cancelled';
          else if (entry.status === 'running') state = 'running';
          else if (entry.status === 'scheduled') state = 'scheduled';
          else if (entry.status === 'pending') state = 'pending';

          return {
            id: entry.id,
            historyId: entry.id,
            url: entry.url,
            tool: entry.tool || 'gallery-dl',
            state,
            jobId: entry.job_id || null,
            outputDir: entry.output_dir,
            itemsDone: entry.files?.length || 0,
            files: entry.files || [],
            filename: entry.filename || '',
            sizeBytes: entry.size_bytes || 0,
            thumbnail: entry.thumbnail || '',
            error: entry.error || '',
            finishedAt: (entry.finished_at || 0) * 1000,
          };
        });

        setDownloads((prev) => {
          const active = prev.filter((p) => ['pending', 'running', 'paused', 'scheduled'].includes(p.state));
          const activeJobIds = new Set(active.map((a) => a.jobId).filter(Boolean));
          const activeHistIds = new Set(active.map((a) => a.historyId || a.id).filter(Boolean));
          const activeUrls = new Set(active.map((a) => a.url).filter(Boolean));

          const nonActiveSeeded = seeded.filter((s) => {
            if (s.jobId && activeJobIds.has(s.jobId)) return false;
            if (s.historyId && activeHistIds.has(s.historyId)) return false;
            if (s.id && activeHistIds.has(s.id)) return false;
            if (s.state === 'running' && (activeUrls.has(s.url) || (s.jobId && activeJobIds.has(s.jobId)))) return false;
            return true;
          });

          const updatedActive = active.map((a) => {
            if (!a.historyId) {
              const match = seeded.find((s) => (a.jobId && s.jobId === a.jobId) || (s.url && s.url === a.url));
              if (match) return { ...a, historyId: match.id };
            }
            return a;
          });

          return [...updatedActive, ...nonActiveSeeded];
        });
      }
    } catch (err) {
      console.error('Failed to load initial history:', err);
    }
  }, []);

  // ── Load full media library from disk & history ──
  const loadLibrary = useCallback(async () => {
    try {
      setIsLibraryLoading(true);
      await waitForApi(10000);
      const targetDir = outputDir || localStorage.getItem('md_output_folder') || '';
      const res = await api.scanMediaLibrary(targetDir);
      if (res?.ok && Array.isArray(res.entries)) {
        const formatted = res.entries.map((entry) => ({
          id: entry.id,
          historyId: entry.historyId || (entry.isDiskItem ? null : entry.id),
          url: entry.url || '',
          tool: entry.tool || 'local',
          state: 'done',
          jobId: null,
          outputDir: entry.output_dir || entry.outputDir,
          itemsDone: entry.files?.length || 0,
          files: entry.files || [],
          filename: entry.filename || '',
          category: entry.category,
          isAlbum: Boolean(entry.isAlbum),
          sizeBytes: entry.size_bytes || entry.sizeBytes || 0,
          thumbnail: entry.thumbnail || '',
          error: '',
          finishedAt: entry.finished_at ? (entry.finished_at * 1000) : (entry.finishedAt || Date.now()),
          isDiskItem: Boolean(entry.isDiskItem),
        }));
        setLibraryItems(formatted);
      }
    } catch (err) {
      console.error('Failed to scan media library:', err);
    } finally {
      setIsLibraryLoading(false);
    }
  }, [outputDir]);

  // ── Load initial data on mount & pywebview ready ──
  useEffect(() => {
    loadHistory();
    loadLibrary();

    const loadRecentClearedAt = async () => {
      try {
        const res = await api.getRecentClearedAt();
        if (res?.ok && typeof res.recent_cleared_at === 'number') {
          setRecentClearedAt(res.recent_cleared_at);
        }
      } catch {}
    };
    loadRecentClearedAt();

    const onReady = () => {
      loadHistory();
      loadLibrary();
      loadRecentClearedAt();
    };
    window.addEventListener('pywebviewready', onReady);

    // Initial check for default output dir
    async function initOutputDir() {
      const savedOut = localStorage.getItem('md_output_folder');
      if (!savedOut) {
        try {
          const defaultOut = await api.getDefaultOutputDir();
          if (defaultOut) {
            setOutputDir(defaultOut);
            localStorage.setItem('md_output_folder', defaultOut);
          }
        } catch {}
      }
    }
    initOutputDir();

    return () => {
      window.removeEventListener('pywebviewready', onReady);
    };
  }, [loadHistory, loadLibrary]);

  // Re-sync history whenever switching to library or downloader
  useEffect(() => {
    if (currentView === 'library') {
      loadLibrary();
    } else if (currentView === 'downloader') {
      loadHistory();
    }
  }, [currentView, loadLibrary, loadHistory]);

  // ── Register PyWebView Python push event hooks ──
  useEffect(() => {
    window.onDownloadProgress = (jobId, dataOrPercent, speedArg, etaArg, fileArg) => {
      let percent = 0;
      let speedStr = speedArg || '';
      let etaStr = etaArg || '';
      let fileName = fileArg || '';
      let itemsDone = 0;
      let limit = 0;
      let downloadedBytes = null;
      let totalBytes = null;

      if (dataOrPercent && typeof dataOrPercent === 'object') {
        const rawPct = dataOrPercent.percent;
        percent = typeof rawPct === 'number' ? rawPct : (parseFloat(rawPct) || 0);
        speedStr = dataOrPercent.speed || speedStr;
        etaStr = dataOrPercent.eta || etaStr;
        fileName = dataOrPercent.current_file || fileName;
        itemsDone = dataOrPercent.items_done || 0;
        limit = dataOrPercent.limit || 0;
        downloadedBytes = dataOrPercent.downloaded_bytes ?? null;
        totalBytes = dataOrPercent.total_bytes ?? null;
      } else if (typeof dataOrPercent === 'number') {
        percent = dataOrPercent;
      } else if (typeof dataOrPercent === 'string') {
        percent = parseFloat(dataOrPercent) || 0;
      }

      if (isNaN(percent) || percent == null) {
        percent = 0;
      }

      setDownloads((prev) =>
        prev.map((item) => {
          if (item.jobId === jobId) {
            return {
              ...item,
              state: 'running',
              progressPercent: percent,
              speedStr: speedStr || item.speedStr,
              etaStr: etaStr || item.etaStr,
              filename: fileName || item.filename,
              itemsDone: itemsDone || item.itemsDone,
              limit: limit || item.limit,
              downloadedBytes: downloadedBytes ?? item.downloadedBytes,
              totalBytes: totalBytes ?? item.totalBytes,
            };
          }
          return item;
        })
      );
    };

    window.onDownloadDone = (jobId, ok, error, outputDir, files, historyId, thumbUrl) => {
      setDownloads((prev) => {
        const found = prev.some((item) => item.jobId === jobId);
        if (found) {
          return prev.map((item) => {
            if (item.jobId === jobId) {
              const hasFiles = files && files.length > 0;
              return {
                ...item,
                state: ok ? 'done' : (error === 'Cancelled by user.' || item.state === 'cancelled') ? 'cancelled' : 'error',
                error: ok ? '' : error,
                progressPercent: ok ? 100 : item.progressPercent,
                outputDir: outputDir || item.outputDir,
                files: hasFiles ? files : item.files,
                filename: (hasFiles && files.length === 1 && files[0]?.name)
                  ? files[0].name
                  : (hasFiles && files.length > 1 && (!item.filename || item.filename === item.url))
                    ? `${files.length} files`
                    : item.filename,
                historyId: historyId || item.historyId,
                thumbnail: thumbUrl || item.thumbnail || '',
                finishedAt: Date.now(),
              };
            }
            return item;
          });
        }

        const hasFiles = files && files.length > 0;
        const fname = (hasFiles && files[0]?.name) || 'Freshly Completed Video.mp4';
        const newItem = {
          id: historyId || jobId || `done-${Date.now()}`,
          historyId: historyId || jobId,
          jobId,
          url: '',
          filename: fname,
          state: ok ? 'done' : 'error',
          error: ok ? '' : error,
          progressPercent: ok ? 100 : 0,
          outputDir: outputDir || '',
          files: hasFiles ? files : [],
          thumbnail: thumbUrl || '',
          finishedAt: Date.now(),
        };
        return [newItem, ...prev];
      });

      // Refresh media library when download completes successfully
      if (ok) {
        setTimeout(() => {
          loadLibrary();
        }, 300);
      }

      // Check if queue has any more running items
      setTimeout(() => {
        const remainingRunning = downloadsRef.current.filter(
          (i) => i.jobId !== jobId && i.state === 'running'
        );
        if (remainingRunning.length === 0) {
          handleQueueFinished();
        }
      }, 500);
    };

    window.onClipboardUrlDetected = (url, _title) => {
      if (clipAutostart) {
        handleAddDownload(url, { format: defaultFormat });
        showToast('Auto-download started from clipboard');
      } else {
        setClipboardUrl(url);
      }
    };

    window.onSearchResults = (results, query) => {
      setIsSearching(false);
      setSearchResults(results || []);
      setSearchError(results?.length ? '' : `No results found for "${query}"`);
    };

    window.onSearchError = (msg) => {
      setIsSearching(false);
      setSearchError(msg || 'Search failed');
    };

    window.onPlaylistPreview = (reqId, res) => {
      if (res?.ok) {
        setPlaylistModal((prev) => ({ ...prev, isLoading: false, data: res, error: '' }));
      } else {
        setPlaylistModal((prev) => ({ ...prev, isLoading: false, error: res?.error || 'Failed to inspect playlist' }));
      }
    };

    window.onBrowserUrl = (url, title) => {
      setCurrentView('downloader');
      handleAddDownload(url, { format: defaultFormat, title: title || undefined });
      showToast(`Link received from browser: ${title || url}`);
    };

    window.onLinkPreview = (_reqId, res) => {
      setInspectorModal((prev) => {
        if (res?.ok) {
          let qId = prev.selectedQualityId;
          if (res.available_qualities && res.available_qualities.length > 0) {
            const matchQ = res.available_qualities.find((q) => q.type === prev.selectedFormatType || q.type === 'video');
            if (matchQ) qId = matchQ.id;
          }
          return {
            ...prev,
            isAnalyzing: false,
            data: res,
            error: '',
            selectedQualityId: qId,
          };
        } else {
          return {
            ...prev,
            isAnalyzing: false,
            error: res?.error || res?.reason || 'Could not fetch metadata for this link',
          };
        }
      });
    };

    window.onDownloadScheduled = (jobId, targetTimestamp, resetTimeStr, _title) => {
      setDownloads((prev) =>
        prev.map((item) => {
          if (item.jobId === jobId) {
            return {
              ...item,
              state: 'scheduled',
              targetTimestamp,
              resetTimeStr,
              error: `Rate limit will reset at ${resetTimeStr}`,
            };
          }
          return item;
        })
      );
      showToast(`Rate limit reached: Scheduled to resume at ${resetTimeStr}`);
    };

    window.onScheduledDownloadStartingSoon = (jobId, title) => {
      showToast(`Scheduled download for "${title}" will start in 1 minute`);
    };

    window.onScheduledDownloadResumed = (jobId, title) => {
      showToast(`Rate limit cleared: Resuming "${title}"`);
      setDownloads((prev) =>
        prev.map((item) => {
          if (item.jobId === jobId) {
            return {
              ...item,
              state: 'running',
              error: '',
              startedAt: Date.now(),
            };
          }
          return item;
        })
      );
    };

    return () => {
      delete window.onDownloadProgress;
      delete window.onDownloadDone;
      delete window.onDownloadScheduled;
      delete window.onScheduledDownloadStartingSoon;
      delete window.onScheduledDownloadResumed;
      delete window.onClipboardUrlDetected;
      delete window.onSearchResults;
      delete window.onSearchError;
      delete window.onPlaylistPreview;
      delete window.onBrowserUrl;
      delete window.onLinkPreview;
    };
  }, [clipAutostart, defaultFormat, showToast]);

  const handleSearch = useCallback(async (query, limit = 12) => {
    setIsSearching(true);
    setSearchError('');
    try {
      await api.search(query, limit);
    } catch (e) {
      setIsSearching(false);
      setSearchError(e.message || 'Search request failed');
    }
  }, []);

  const handleInspectLink = useCallback(async (rawUrl, triggerRef = null) => {
    const text = (rawUrl || '').trim();
    if (!text) return;
    const norm = normalizeUrl(text);
    setInspectorModal({
      isOpen: true,
      url: norm,
      isAnalyzing: true,
      data: null,
      error: '',
      selectedFormatType: 'video',
      selectedQualityId: '1080p',
      galleryLimit: 0,
      triggerRef,
    });
    try {
      await api.previewLink(norm);
    } catch (e) {
      setInspectorModal((prev) => ({
        ...prev,
        isAnalyzing: false,
        error: e.message || 'Failed to inspect link',
      }));
    }
  }, []);

  const handleCloseInspector = useCallback(() => {
    setInspectorModal((prev) => ({ ...prev, isOpen: false, data: null, error: '', url: '' }));
  }, []);

  const handleConfirmInspectorDownload = (andSwitch = true) => {
    const { url, data, selectedFormatType, selectedQualityId, galleryLimit } = inspectorModal;
    if (!url) return;
    const tool = data?.tool || detectTool(url);
    const isGallery = tool === 'gallery-dl' || data?.type === 'gallery';

    if (isGallery) {
      handleAddDownload(url, {
        tool: 'gallery-dl',
        title: data?.title || undefined,
        limit: galleryLimit > 0 ? galleryLimit : undefined,
      });
    } else {
      let formatOption = selectedQualityId || 'mp4';
      let qualityOption = selectedQualityId ? selectedQualityId.replace('p', '') : 'best';
      if (selectedFormatType === 'audio') {
        formatOption = (selectedQualityId || 'mp3').toLowerCase();
        qualityOption = 'best';
      }
      handleAddDownload(url, {
        tool: 'yt-dlp',
        format: formatOption,
        quality: qualityOption,
        title: data?.title || undefined,
      });
    }

    setInspectorModal((prev) => ({ ...prev, isOpen: false, data: null, url: '' }));
    showToast(`Queued ${toolLabel(tool)} download`);
    if (andSwitch) {
      setCurrentView('downloader');
    }
  };

  const handleAnalyzeUrl = useCallback((input) => {
    const text = (input || '').trim();
    if (!text) return;
    if (isLikelyUrl(text)) {
      handleInspectLink(text);
    } else {
      setInitialSearchQuery(text);
      setCurrentView('explore');
      handleSearch(text);
    }
  }, [handleSearch, handleInspectLink]);

  // ── Queue Completion Handlers ──
  const handleQueueFinished = async () => {
    const action = onFinishActionRef.current;
    if (action === 'chime') {
      try {
        const audio = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
        audio.play();
      } catch {}
    } else if (action === 'folder') {
      if (outputDir) api.openOutputFolder(outputDir);
    } else if (action === 'quit') {
      api.closeApp();
    } else if (action === 'shutdown') {
      setShutdownModal({ isOpen: true, remainingSeconds: 30 });
      api.executeCompletionAction('shutdown', 30);
    }
  };

  // ── Download Actions ──
  const handleAddDownload = async (url, options = {}) => {
    const newId = 'dl-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4);
    const detectedTool = options.tool || detectTool(url);
    const newItem = {
      id: newId,
      url,
      filename: options.title || '',
      tool: detectedTool,
      state: 'pending',
      cfg: { ...options, output: outputDir || '~/Downloads/media' },
      progressPercent: 0,
      sizeBytes: 0,
      startedAt: Date.now(),
      files: [],
    };

    setDownloads((prev) => [newItem, ...prev]);

    // Send to backend
    try {
      const res = await api.startDownload(url, newItem.cfg, detectedTool);
      if (res?.ok && res.job_id) {
        if (isQueuePaused) {
          api.pauseDownload(res.job_id);
          setDownloads((prev) =>
            prev.map((i) => (i.id === newId ? { ...i, jobId: res.job_id, historyId: res.history_id || i.historyId, state: 'paused' } : i))
          );
        } else {
          setDownloads((prev) =>
            prev.map((i) => (i.id === newId ? { ...i, jobId: res.job_id, historyId: res.history_id || i.historyId, state: 'running' } : i))
          );
          setActiveJobId(res.job_id);
        }
      } else {
        setDownloads((prev) =>
          prev.map((i) => (i.id === newId ? { ...i, state: 'error', error: res?.error || 'Failed to start' } : i))
        );
      }
    } catch (e) {
      setDownloads((prev) =>
        prev.map((i) => (i.id === newId ? { ...i, state: 'error', error: e.message } : i))
      );
    }
  };

  const handleBatchSubmit = ({ urls, config }) => {
    if (!urls || urls.length === 0) return;
    for (const u of urls) {
      handleAddDownload(u, { ...config });
    }
    setCurrentView('downloader');
    showToast(`Added ${urls.length} download${urls.length === 1 ? '' : 's'} to queue`);
  };

  const handleCancelDownload = async (id) => {
    const item = downloads.find((i) => i.id === id);
    if (!item) return;
    if (item.jobId) {
      await api.cancelDownload(item.jobId);
    }
    setDownloads((prev) =>
      prev.map((i) => (i.id === id ? { ...i, state: 'cancelled' } : i))
    );
    showToast('Download cancelled');
  };

  const handlePauseDownload = async (jobId) => {
    if (!jobId) return;
    // Optimistically set state to 'paused' immediately for responsive UI
    setDownloads((prev) =>
      prev.map((i) => (i.jobId === jobId ? { ...i, state: 'paused' } : i))
    );
    try {
      const res = await api.pauseDownload(jobId);
      if (!res?.ok) {
        // Rollback on failure
        setDownloads((prev) =>
          prev.map((i) => (i.jobId === jobId ? { ...i, state: 'running' } : i))
        );
        showToast(res?.error || 'Could not pause download', false);
      }
    } catch {
      // Rollback on error
      setDownloads((prev) =>
        prev.map((i) => (i.jobId === jobId ? { ...i, state: 'running' } : i))
      );
      showToast('Failed to pause download', false);
    }
  };

  const handleResumeDownload = async (jobId) => {
    if (!jobId) return;
    // Optimistically set state to 'running' immediately for responsive UI
    setDownloads((prev) =>
      prev.map((i) => (i.jobId === jobId ? { ...i, state: 'running' } : i))
    );
    try {
      const res = await api.resumeDownload(jobId);
      if (!res?.ok) {
        // Rollback on failure
        setDownloads((prev) =>
          prev.map((i) => (i.jobId === jobId ? { ...i, state: 'paused' } : i))
        );
        showToast(res?.error || 'Could not resume download', false);
      }
    } catch {
      // Rollback on error
      setDownloads((prev) =>
        prev.map((i) => (i.jobId === jobId ? { ...i, state: 'paused' } : i))
      );
      showToast('Failed to resume download', false);
    }
  };

  const handleDeleteDownload = async (id) => {
    const item = downloads.find((i) => i.id === id);
    if (item?.historyId) {
      await api.deleteHistoryEntry(item.historyId);
    }
    setDownloads((prev) => prev.filter((i) => i.id !== id));
    showToast('Removed from list');
  };

  const handleDeleteLibraryItem = async (id) => {
    const item = libraryItems.find((i) => i.id === id);
    if (item?.historyId) {
      await api.deleteHistoryEntry(item.historyId);
    }
    setLibraryItems((prev) => prev.filter((i) => i.id !== id));
    showToast('Removed from library');
  };

  const handleRetryDownload = (id) => {
    const item = downloads.find((i) => i.id === id);
    if (item) {
      handleAddDownload(item.url, item.cfg);
    }
  };

  const handleClearFinished = async () => {
    setDownloads((prev) => prev.filter((i) => !['done', 'error', 'cancelled'].includes(i.state)));
    await api.clearHistory();
    showToast('Cleared finished downloads');
  };

  const handleClearWaiting = () => {
    setDownloads((prev) => prev.filter((i) => i.state !== 'pending'));
    showToast('Cleared waiting queue');
  };

  const handleClearRecent = useCallback(async () => {
    const prevClearedAt = recentClearedAt;
    const now = Date.now();
    setRecentClearedAt(now);
    try {
      await api.setRecentClearedAt(now);
    } catch (err) {
      console.error('Failed to persist recentClearedAt:', err);
    }
    showToast('Recent downloads cleared from home', true, {
      action: {
        label: 'Undo',
        onClick: async () => {
          setRecentClearedAt(prevClearedAt);
          try {
            await api.setRecentClearedAt(prevClearedAt);
          } catch (err) {
            console.error('Failed to reset recentClearedAt:', err);
          }
        },
      },
      duration: 5000,
    });
  }, [recentClearedAt, showToast]);

  const handleInspectPlaylist = async (url) => {
    setPlaylistModal({ isOpen: true, data: null, isLoading: true, error: '' });
    try {
      await api.inspectPlaylist(url);
    } catch (e) {
      setPlaylistModal({ isOpen: true, data: null, isLoading: false, error: e.message || 'Inspection failed' });
    }
  };

  const handleDownloadPlaylistSelected = ({ tracks, playlistUrl, mode, format }) => {
    if (mode === 'bundle') {
      const itemsRange = tracks.map((t) => t.index).join(',');
      handleAddDownload(playlistUrl, { format, playlist_items: itemsRange });
      showToast(`Bundled ${tracks.length} tracks into queue`);
    } else {
      tracks.forEach((track) => {
        handleAddDownload(track.url, { format, title: track.title });
      });
      showToast(`Queued ${tracks.length} playlist tracks`);
    }
  };

  const handleMoveItemUp = (id) => {
    setDownloads((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      if (idx <= 0) return prev;
      const copy = [...prev];
      const temp = copy[idx - 1];
      copy[idx - 1] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleMoveItemDown = (id) => {
    setDownloads((prev) => {
      const idx = prev.findIndex((i) => i.id === id);
      if (idx < 0 || idx >= prev.length - 1) return prev;
      const copy = [...prev];
      const temp = copy[idx + 1];
      copy[idx + 1] = copy[idx];
      copy[idx] = temp;
      return copy;
    });
  };

  const handleTogglePauseQueue = () => {
    const next = !isQueuePaused;
    setIsQueuePaused(next);
    if (next) {
      downloads.forEach((i) => {
        if (i.state === 'running' && i.jobId) api.pauseDownload(i.jobId);
      });
      showToast('Queue paused');
    } else {
      downloads.forEach((i) => {
        if (i.state === 'paused' && i.jobId) api.resumeDownload(i.jobId);
      });
      showToast('Queue resumed');
    }
  };

  // Modals openers
  const handleOpenPlayer = (files, title) => {
    const list = Array.isArray(files) ? files : files ? [files] : [];
    setPlayerModal({
      isOpen: true,
      files: list,
      title: title || (list[0]?.name || 'Now playing'),
    });
  };

  const handleOpenGallery = (idOrItem) => {
    if (!idOrItem) return;
    if (typeof idOrItem === 'object' && idOrItem !== null) {
      setGalleryModal({ isOpen: true, item: idOrItem });
      return;
    }
    const item = downloads.find((i) => i.id === idOrItem || i.historyId === idOrItem);
    if (item) setGalleryModal({ isOpen: true, item });
  };

  const handleSaveNightOwlSettings = (settings) => {
    setNightOwlSettings(settings);
    localStorage.setItem('md_night_owl', JSON.stringify(settings));
    showToast(`Night-Owl scheduler ${settings.enabled ? 'activated' : 'deactivated'}`);
  };

  // ── Windows 11 Taskbar Progress Bar Sync (ITaskbarList3) ──
  useEffect(() => {
    const runningJobs = downloads.filter((i) => i.state === 'running');
    const pausedJobs = downloads.filter((i) => i.state === 'paused');

    if (runningJobs.length === 0 && pausedJobs.length === 0) {
      api.clearTaskbarProgress().catch(() => {});
      return;
    }

    if (pausedJobs.length > 0 && runningJobs.length === 0) {
      // All active jobs are paused -> show yellow paused bar
      const avg = pausedJobs.reduce((acc, curr) => acc + (curr.progressPercent || 0), 0) / pausedJobs.length;
      api.setTaskbarProgress(avg, 'paused').catch(() => {});
      return;
    }

    // Active downloading -> show green progress bar with average percent
    const allActive = [...runningJobs, ...pausedJobs];
    const avgPercent = allActive.reduce((acc, curr) => acc + (curr.progressPercent || 0), 0) / allActive.length;
    api.setTaskbarProgress(avgPercent, 'normal').catch(() => {});
  }, [downloads]);

  const runningCount = downloads.filter((i) => i.state === 'running').length;
  const doneCount = downloads.filter((i) => i.state === 'done').length;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface-0 text-[var(--text)] font-sans">
      {/* 1. Left Navigation Rail */}
      <NavigationRail
        currentView={currentView}
        setView={setCurrentView}
        activeCount={runningCount}
        libraryCount={doneCount}
        nightOwlEnabled={nightOwlSettings.enabled}
        hasUpdate={hasUpdate}
      />

      {/* 2. Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Dynamic View Panel */}
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
          <div key={currentView} className="flex-1 flex flex-col min-h-0 animate-view-enter">
          {currentView === 'home' && (
            <HomeView
              onAnalyzeUrl={handleAnalyzeUrl}
              onInspectLink={handleInspectLink}
              onAddDownload={handleAddDownload}
              onOpenPlayer={handleOpenPlayer}
              onOpenGallery={handleOpenGallery}
              onSwitchToLibrary={() => setCurrentView('library')}
              onSwitchToDownloader={() => setCurrentView('downloader')}
              downloads={downloads}
              recentClearedAt={recentClearedAt}
              onClearRecent={handleClearRecent}
              onShowToast={showToast}
              onOpenBatchModal={() => setBatchModalOpen(true)}
              onPauseDownload={handlePauseDownload}
              onResumeDownload={handleResumeDownload}
            />
          )}

          {currentView === 'downloader' && (
            <DownloaderView
              downloads={downloads}
              onAddDownload={handleAddDownload}
              onCancelDownload={handleCancelDownload}
              onPauseDownload={handlePauseDownload}
              onResumeDownload={handleResumeDownload}
              onDeleteDownload={handleDeleteDownload}
              onRetryDownload={handleRetryDownload}
              onClearFinished={handleClearFinished}
              onClearWaiting={handleClearWaiting}
              onOpenPlayer={handleOpenPlayer}
              onOpenGallery={handleOpenGallery}
              onOpenNightOwlModal={() => setNightOwlModalOpen(true)}
              onInspectPlaylist={handleInspectPlaylist}
              onMoveItemUp={handleMoveItemUp}
              onMoveItemDown={handleMoveItemDown}
              onTogglePauseQueue={handleTogglePauseQueue}
              isQueuePaused={isQueuePaused}
              onFinishAction={onFinishAction}
              setOnFinishAction={setOnFinishAction}
              nightOwlEnabled={nightOwlSettings.enabled}
              defaultFormat={defaultFormat}
              onShowToast={showToast}
              onRefreshHistory={loadHistory}
              onOpenBatchModal={() => setBatchModalOpen(true)}
            />
          )}

          {currentView === 'explore' && (
            <ExploreView
              searchResults={searchResults}
              isSearching={isSearching}
              searchError={searchError}
              onSearch={handleSearch}
              onClearSearch={() => {
                setSearchResults([]);
                setSearchError('');
              }}
              initialSearchQuery={initialSearchQuery}
              onClearInitialSearchQuery={() => setInitialSearchQuery('')}
              initialAnalyzeUrl={initialAnalyzeUrl}
              onClearInitialAnalyzeUrl={() => setInitialAnalyzeUrl('')}
              onAddDownload={handleAddDownload}
              onOpenPlayer={handleOpenPlayer}
              onSwitchToDownloader={() => setCurrentView('downloader')}
              onShowToast={showToast}
              outputDir={outputDir}
              onInspectLink={handleInspectLink}
            />
          )}

          {currentView === 'library' && (
            <LibraryView
              downloads={libraryItems}
              onDeleteDownload={handleDeleteLibraryItem}
              onClearHistory={handleClearFinished}
              onOpenPlayer={handleOpenPlayer}
              onOpenGallery={handleOpenGallery}
              onSwitchToDownloader={() => setCurrentView('downloader')}
              onRefreshHistory={loadLibrary}
              isLoading={isLibraryLoading}
            />
          )}

          {currentView === 'settings' && (
            <SettingsView
              themeAccent={themeAccent}
              setThemeAccent={setThemeAccent}
              outputDir={outputDir}
              setOutputDir={setOutputDir}
              defaultFormat={defaultFormat}
              setDefaultFormat={setDefaultFormat}
              onFinishAction={onFinishAction}
              setOnFinishAction={setOnFinishAction}
              clipAutostart={clipAutostart}
              setClipAutostart={setClipAutostart}
              onShowToast={showToast}
            />
          )}
          </div>
        </main>
      </div>

      {/* ── Global Media Player (Persistent Audio/Video, Visualizer, Mini Player) ── */}
      <GlobalMediaPlayer
        active={playerModal.isOpen}
        files={playerModal.files}
        title={playerModal.title}
        onClose={() => setPlayerModal({ isOpen: false, files: [], title: '' })}
      />

      {galleryModal.isOpen && (
        <GalleryModal
          isOpen={galleryModal.isOpen}
          onClose={() => setGalleryModal({ isOpen: false, item: null })}
          downloadItem={galleryModal.item}
        />
      )}

      {playlistModal.isOpen && (
        <PlaylistInspectorModal
          isOpen={playlistModal.isOpen}
          onClose={() => setPlaylistModal({ isOpen: false, data: null, isLoading: false, error: '' })}
          playlistData={playlistModal.data}
          isLoading={playlistModal.isLoading}
          error={playlistModal.error}
          onDownloadSelected={handleDownloadPlaylistSelected}
        />
      )}

      {nightOwlModalOpen && (
        <NightOwlModal
          isOpen={nightOwlModalOpen}
          onClose={() => setNightOwlModalOpen(false)}
          nightOwlSettings={nightOwlSettings}
          onSaveSettings={handleSaveNightOwlSettings}
        />
      )}

      {batchModalOpen && (
        <BatchPasteModal
          isOpen={batchModalOpen}
          onClose={() => setBatchModalOpen(false)}
          outputDir={outputDir}
          onBatchSubmit={handleBatchSubmit}
        />
      )}

      {shutdownModal.isOpen && (
        <ShutdownWarningModal
          isOpen={shutdownModal.isOpen}
          onClose={() => setShutdownModal({ isOpen: false, remainingSeconds: 30 })}
          remainingSeconds={shutdownModal.remainingSeconds}
        />
      )}

      {/* Centered Link Inspector Dialog (opened over current screen) */}
      <DownloadInspectorDialog
        isOpen={inspectorModal.isOpen}
        onClose={handleCloseInspector}
        isAnalyzing={inspectorModal.isAnalyzing}
        analyzedData={inspectorModal.data}
        analyzeError={inspectorModal.error}
        selectedFormatType={inspectorModal.selectedFormatType}
        setSelectedFormatType={(type) => setInspectorModal((prev) => ({ ...prev, selectedFormatType: type }))}
        selectedQualityId={inspectorModal.selectedQualityId}
        setSelectedQualityId={(id) => setInspectorModal((prev) => ({ ...prev, selectedQualityId: id }))}
        qualityOptions={
          (inspectorModal.data?.available_qualities && inspectorModal.data.available_qualities.length > 0)
            ? inspectorModal.data.available_qualities.filter((q) => q.type === inspectorModal.selectedFormatType)
            : inspectorModal.selectedFormatType === 'audio'
              ? [
                  { id: 'mp3', label: 'MP3 audio', ext: 'MP3' },
                  { id: 'm4a', label: 'M4A audio', ext: 'M4A' },
                ]
              : [
                  { id: '1080p', label: '1080p full HD', ext: 'MP4' },
                  { id: '720p',  label: '720p HD',       ext: 'MP4' },
                  { id: '480p',  label: '480p',           ext: 'MP4' },
                  { id: '360p',  label: '360p',           ext: 'MP4' },
                ]
        }
        galleryLimit={inspectorModal.galleryLimit}
        setGalleryLimit={(limit) => setInspectorModal((prev) => ({ ...prev, galleryLimit: limit }))}
        outputDir={outputDir}
        onConfirmDownload={() => handleConfirmInspectorDownload(true)}
        onAddToQueue={() => handleConfirmInspectorDownload(false)}
        query={inspectorModal.url}
        triggerRef={inspectorModal.triggerRef}
      />

      {/* Toast Notification */}
      <Toast
        message={toast.message}
        isSuccess={toast.isSuccess}
        action={toast.action}
        duration={toast.duration}
        onClose={() => setToast({ message: '', isSuccess: true, action: null, duration: 3000 })}
      />

      {/* Clipboard Detector Toast */}
      <ClipboardToast
        detectedUrl={clipboardUrl}
        onStart={(url) => {
          handleAddDownload(url, { format: defaultFormat });
          setClipboardUrl(null);
          showToast('Download started');
        }}
        onDismiss={() => setClipboardUrl(null)}
      />
    </div>
  );
}
