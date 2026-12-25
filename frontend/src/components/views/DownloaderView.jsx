import React, { useState, useEffect } from 'react';
import {
  Play, Pause, X, RotateCcw, Folder,
  ChevronDown, ChevronUp, Trash2, Search,
  Clock, Layers,
  ExternalLink, Copy, Check,
} from 'lucide-react';
import {
  fmtBytes, fmtDate,
  playableFilesFor, galleryFilesFor,
  friendlyError, getBundleInfo,
} from '../../lib/formatters';
import { api } from '../../lib/api';
import MediaThumbnail from '../common/MediaThumbnail';

function ScheduledCountdown({ scheduledTime, scheduledTimeStr }) {
  const [timeLeft, setTimeLeft] = useState('');

  useEffect(() => {
    function calc() {
      if (!scheduledTime) {
        setTimeLeft(scheduledTimeStr || 'Pending');
        return;
      }
      const target = new Date(scheduledTime).getTime();
      const diff = Math.max(0, Math.floor((target - Date.now()) / 1000));
      if (diff <= 0) {
        setTimeLeft('Resuming shortly…');
        return;
      }
      const hours = Math.floor(diff / 3600);
      const minutes = Math.floor((diff % 3600) / 60);
      const seconds = diff % 60;
      if (hours > 0) {
        setTimeLeft(`${hours}h ${minutes.toString().padStart(2, '0')}m ${seconds.toString().padStart(2, '0')}s`);
      } else if (minutes > 0) {
        setTimeLeft(`${minutes}m ${seconds.toString().padStart(2, '0')}s`);
      } else {
        setTimeLeft(`${seconds}s`);
      }
    }
    calc();
    const timer = setInterval(calc, 1000);
    return () => clearInterval(timer);
  }, [scheduledTime, scheduledTimeStr]);

  return <span>{timeLeft}</span>;
}

export default function DownloaderView({
  downloads = [],
  onAddDownload: _onAddDownload,
  onCancelDownload,
  onPauseDownload,
  onResumeDownload,
  onDeleteDownload,
  onRetryDownload,
  onClearFinished,
  onClearWaiting,
  onOpenPlayer,
  onOpenGallery,
  onOpenNightOwlModal,
  onInspectPlaylist: _onInspectPlaylist,
  onMoveItemUp,
  onMoveItemDown,
  onTogglePauseQueue,
  isQueuePaused,
  nightOwlEnabled,
  defaultFormat: _defaultFormat,
  onShowToast,
  onRefreshHistory,
  onOpenBatchModal,
}) {
  const [queueTab, setQueueTab] = useState('all'); // all | active | completed | failed | cancelled | scheduled
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  const handleCopyErrorDetails = (item) => {
    const parts = [
      `URL: ${item.url || 'N/A'}`,
      `Filename: ${item.filename || 'N/A'}`,
      `State: ${item.state || 'error'}`,
      `Error: ${item.error || 'Unknown error'}`,
      item.log ? `Log Output:\n${item.log}` : '',
    ].filter(Boolean);
    navigator.clipboard.writeText(parts.join('\n\n'));
    setCopiedId(item.id);
    if (onShowToast) onShowToast('Error details copied to clipboard');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Filter downloads by state
  const activeDownloads = downloads.filter((i) => ['pending', 'running', 'paused', 'scheduled'].includes(i.state));
  const completedDownloads = downloads.filter((i) => i.state === 'done');
  const failedDownloads = downloads.filter((i) => i.state === 'error');
  const cancelledDownloads = downloads.filter((i) => i.state === 'cancelled');
  const scheduledDownloads = downloads.filter((i) => i.state === 'scheduled');

  const filterItemBySearch = (item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const name = (item.filename || '').toLowerCase();
    const url = (item.url || '').toLowerCase();
    return name.includes(q) || url.includes(q);
  };

  const currentList = (() => {
    let list = [];
    if (queueTab === 'all') {
      list = downloads;
    } else if (queueTab === 'active') {
      list = activeDownloads;
    } else if (queueTab === 'completed') {
      list = completedDownloads;
    } else if (queueTab === 'failed') {
      list = failedDownloads;
    } else if (queueTab === 'cancelled') {
      list = cancelledDownloads;
    } else if (queueTab === 'scheduled') {
      list = scheduledDownloads;
    }
    return list.filter(filterItemBySearch);
  })();

  const handleClearSection = () => {
    if (queueTab === 'failed') {
      failedDownloads.forEach((i) => onDeleteDownload(i.id));
      if (onShowToast) onShowToast('Cleared failed downloads');
    } else if (queueTab === 'cancelled') {
      cancelledDownloads.forEach((i) => onDeleteDownload(i.id));
      if (onShowToast) onShowToast('Cleared cancelled downloads');
    } else if (queueTab === 'completed') {
      completedDownloads.forEach((i) => onDeleteDownload(i.id));
      if (onShowToast) onShowToast('Cleared completed downloads');
    } else if (queueTab === 'active') {
      if (onClearWaiting) onClearWaiting();
    } else {
      if (onClearFinished) onClearFinished();
    }
  };

  const handleStartScheduledNow = async (jobId) => {
    try {
      const res = await api.startScheduledDownloadNow(jobId);
      if (res?.error) {
        if (onShowToast) onShowToast(res.error, false);
      } else {
        if (onShowToast) onShowToast('Resuming scheduled download now…');
        if (onRefreshHistory) onRefreshHistory();
      }
    } catch (err) {
      if (onShowToast) onShowToast(String(err), false);
    }
  };

  const handleCancelScheduled = async (jobId, itemId) => {
    try {
      await api.cancelScheduledDownload(jobId);
      if (onCancelDownload) onCancelDownload(itemId);
      if (onShowToast) onShowToast('Scheduled download cancelled');
    } catch (err) {
      if (onShowToast) onShowToast(String(err), false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 select-none overflow-hidden" style={{ background: 'var(--bg)' }}>
      {/* ── TOOLBAR (spec: text tabs, search input, Clear history as muted text button) ── */}
      <div
        className="shrink-0 flex flex-col gap-3 z-10"
        style={{
          padding: '24px 32px 12px',
          background: 'var(--bg)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        {/* Top line: Tabs + Search + Toolbar Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Text Tabs: All (with count), Active, Completed, Failed */}
          <div className="flex items-center gap-1" role="tablist" aria-label="Downloads tabs">
            {[
              { id: 'all', label: 'All', count: downloads.length },
              { id: 'active', label: 'Active', count: activeDownloads.length },
              { id: 'completed', label: 'Completed', count: completedDownloads.length },
              { id: 'failed', label: 'Failed', count: failedDownloads.length },
              ...(cancelledDownloads.length > 0 ? [{ id: 'cancelled', label: 'Cancelled', count: cancelledDownloads.length }] : []),
              ...(scheduledDownloads.length > 0 ? [{ id: 'scheduled', label: 'Scheduled', count: scheduledDownloads.length }] : []),
            ].map((tab) => {
              const isSelected = queueTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setQueueTab(tab.id)}
                  className="rounded-[6px] flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97]"
                  style={{
                    height: '32px',
                    padding: '0 10px',
                    fontSize: 'var(--fs-base)',
                    color: isSelected ? 'var(--text)' : 'var(--text-3)',
                    background: isSelected ? 'var(--raised)' : 'transparent',
                    border: isSelected ? '1px solid var(--border-strong)' : '1px solid transparent',
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.color = 'var(--text-2)';
                      e.currentTarget.style.background = 'var(--surface)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.color = 'var(--text-3)';
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  <span>{tab.label}</span>
                  {tab.count !== undefined && (
                    <span
                      className="font-['Geist_Mono'] tabular-nums"
                      style={{
                        fontSize: 'var(--fs-xs)',
                        color: isSelected ? 'var(--text-2)' : 'var(--text-3)',
                      }}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Right Toolbar: Search input, Batch, Night-Owl, Sync, Clear history */}
          <div className="flex items-center gap-2">
            {/* Search Input */}
            <div className="relative flex items-center">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 pointer-events-none"
                style={{ color: 'var(--text-3)' }}
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search downloads…"
                aria-label="Search downloads"
                className="rounded-[6px] border focus:outline-none transition-colors duration-150 select-text"
                style={{
                  height: '32px',
                  width: '180px',
                  paddingLeft: '28px',
                  paddingRight: searchQuery ? '24px' : '8px',
                  fontSize: 'var(--fs-base)',
                  color: 'var(--text)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-1.5 flex items-center justify-center rounded-[4px]"
                  style={{ width: '20px', height: '20px', color: 'var(--text-3)' }}
                  title="Clear search"
                >
                  <X className="w-3 h-3" strokeWidth={1.5} />
                </button>
              )}
            </div>

            {/* Batch Paste text button */}
            {onOpenBatchModal && (
              <button
                type="button"
                onClick={onOpenBatchModal}
                className="rounded-[6px] transition-colors duration-150 active:scale-[0.97]"
                style={{
                  height: '32px',
                  padding: '0 10px',
                  fontSize: 'var(--fs-base)',
                  color: 'var(--text-2)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
                title="Batch paste links"
              >
                Batch
              </button>
            )}

            {/* Pause / Resume Queue */}
            {activeDownloads.some((d) => ['running', 'paused'].includes(d.state)) && onTogglePauseQueue && (
              <button
                type="button"
                onClick={onTogglePauseQueue}
                className="rounded-[6px] flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97]"
                style={{
                  height: '32px',
                  padding: '0 10px',
                  fontSize: 'var(--fs-base)',
                  color: isQueuePaused ? 'var(--accent)' : 'var(--text-2)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
                title={isQueuePaused ? 'Resume all active downloads' : 'Pause all active downloads'}
              >
                {isQueuePaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isQueuePaused ? 'Resume queue' : 'Pause queue'}</span>
              </button>
            )}

            {/* Night-Owl Scheduler */}
            {onOpenNightOwlModal && (
              <button
                type="button"
                onClick={onOpenNightOwlModal}
                className="rounded-[6px] flex items-center gap-1.5 transition-colors duration-150 active:scale-[0.97]"
                style={{
                  height: '32px',
                  padding: '0 10px',
                  fontSize: 'var(--fs-base)',
                  color: nightOwlEnabled ? 'var(--accent)' : 'var(--text-3)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
                title="Night-owl scheduler"
              >
                <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Night-owl</span>
              </button>
            )}

            {/* Sync History button */}
            {onRefreshHistory && (
              <button
                type="button"
                onClick={onRefreshHistory}
                className="rounded-[6px] flex items-center justify-center transition-colors duration-150 active:scale-[0.97]"
                style={{
                  width: '32px',
                  height: '32px',
                  color: 'var(--text-3)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
                title="Sync history"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              </button>
            )}

            {/* Clear history as a muted text button */}
            {downloads.length > 0 && (
              <button
                type="button"
                onClick={handleClearSection}
                className="transition-colors duration-150 text-[length:var(--fs-base)] whitespace-nowrap ml-1"
                style={{ color: 'var(--text-3)' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--text-2)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-3)'; }}
              >
                Clear history
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── LIST AREA (spec: one bordered container, 56px rows separated by hairlines) ── */}
      <div className="flex-1 min-h-0 overflow-y-auto" style={{ padding: '24px 32px 32px' }}>
        {currentList.length === 0 ? (
          <div
            className="rounded-[12px] border border-dashed flex flex-col items-center justify-center py-20 text-center gap-2"
            style={{ border: '1px dashed var(--border-strong)', background: 'transparent' }}
          >
            <p style={{ fontSize: 'var(--fs-base)', color: 'var(--text-2)', fontWeight: 500 }}>
              {searchQuery.trim()
                ? `No downloads matching "${searchQuery}"`
                : queueTab === 'active'
                  ? 'No active downloads'
                  : queueTab === 'completed'
                    ? 'No completed downloads'
                    : queueTab === 'failed'
                      ? 'No failed downloads'
                      : 'No downloads found'}
            </p>
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[length:var(--fs-sm)] transition-colors"
                style={{ color: 'var(--accent)' }}
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <div
            className="rounded-[12px] border overflow-hidden"
            style={{
              border: '1px solid var(--border-strong)',
              background: 'var(--surface)',
            }}
          >
            {currentList.map((item, idx) => {
              const pct = typeof item.progressPercent === 'number'
                ? item.progressPercent
                : (parseFloat(item.progressPercent) || 0);

              const isActive = ['pending', 'running', 'paused'].includes(item.state);
              const isPaused = item.state === 'paused';
              const isScheduled = item.state === 'scheduled';
              const isDone = item.state === 'done';
              const isError = item.state === 'error';
              const isCancelled = item.state === 'cancelled';

              const firstFile = item.files?.[0];
              const filePath = typeof firstFile === 'string' ? firstFile : firstFile?.path || '';
              const playable = playableFilesFor(item);
              const galleries = galleryFilesFor(item);
              const hasPlayable = playable.length > 0;
              const hasGallery = galleries.length > 0;
              const bundleInfo = getBundleInfo(item);

              return (
                <div
                  key={item.id}
                  className="relative group transition-colors duration-100"
                  style={{
                    height: '56px',
                    borderTop: idx > 0 ? '1px solid var(--border)' : undefined,
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-hover)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                >
                  <div className="flex items-center gap-3 px-4 h-full">
                    {/* Thumbnail: 36px rounded 4px */}
                    <div
                      className="w-[36px] h-[36px] rounded-[4px] overflow-hidden shrink-0 flex items-center justify-center relative"
                      style={{ background: 'var(--raised)', border: '1px solid var(--border)' }}
                    >
                      <MediaThumbnail
                        item={item}
                        className="w-full h-full object-cover"
                        iconClassName="w-4 h-4"
                      />
                      {bundleInfo.count > 1 && (
                        <div
                          className="absolute bottom-0.5 right-0.5 px-1 rounded-[2px] bg-black/85 font-['Geist_Mono'] text-[9px] font-medium text-white flex items-center gap-0.5"
                        >
                          <Layers className="w-2.5 h-2.5" style={{ color: 'var(--accent)' }} />
                          <span>{bundleInfo.count}</span>
                        </div>
                      )}
                    </div>

                    {/* Pending Move Up/Down Controls (if pending) */}
                    {item.state === 'pending' && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        {onMoveItemUp && (
                          <button
                            type="button"
                            onClick={() => onMoveItemUp(item.id)}
                            className="w-6 h-6 rounded-[3px] flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-3)' }}
                            title="Move up"
                            aria-label="Move up in queue"
                          >
                            <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                        {onMoveItemDown && (
                          <button
                            type="button"
                            onClick={() => onMoveItemDown(item.id)}
                            className="w-6 h-6 rounded-[3px] flex items-center justify-center transition-colors"
                            style={{ color: 'var(--text-3)' }}
                            title="Move down"
                            aria-label="Move down in queue"
                          >
                            <ChevronDown className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    )}

                    {/* Title + Mono Meta */}
                    <div className="flex-1 min-w-0">
                      <span
                        className="block truncate text-[length:var(--fs-md)] font-medium leading-tight"
                        style={{ color: 'var(--text)' }}
                        title={item.filename || item.url}
                      >
                        {item.filename || item.url || 'Downloading…'}
                      </span>

                      {/* Muted mono metadata line */}
                      <div
                        className="flex items-center gap-2 mt-0.5 font-['Geist_Mono'] tabular-nums truncate leading-none"
                        style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-3)' }}
                      >
                        {isActive && (
                          <span>
                            {isPaused
                              ? 'Paused'
                              : [
                                item.speedStr,
                                item.etaStr && `${item.etaStr} left`,
                                item.downloadedBytes && item.totalBytes
                                  ? `${fmtBytes(item.downloadedBytes)} / ${fmtBytes(item.totalBytes)}`
                                  : (item.downloadedBytes ? fmtBytes(item.downloadedBytes) : (item.sizeBytes ? fmtBytes(item.sizeBytes) : null)),
                              ].filter(Boolean).join(' · ') || 'Active'}
                          </span>
                        )}

                        {isDone && (
                          <span>
                            {[
                              item.sizeBytes || item.downloadedBytes ? fmtBytes(item.sizeBytes || item.downloadedBytes) : null,
                              bundleInfo.count > 1 ? `${bundleInfo.count} files` : null,
                              item.finishedAt ? fmtDate(item.finishedAt) : null,
                            ].filter(Boolean).join(' · ')}
                          </span>
                        )}

                        {isError && (
                          <span style={{ color: 'var(--danger)' }} className="truncate" title={item.error}>
                            {friendlyError(item.error) || 'Failed to download'}
                          </span>
                        )}

                        {isCancelled && (
                          <span>
                            Cancelled
                            {item.finishedAt && ` · ${fmtDate(item.finishedAt)}`}
                          </span>
                        )}

                        {isScheduled && (
                          <span style={{ color: 'var(--text-2)' }}>
                            Resumes at {item.scheduled_time_str || fmtDate(item.scheduled_time)}
                            {' ('}
                            <ScheduledCountdown scheduledTime={item.scheduled_time} scheduledTimeStr={item.scheduled_time_str} />
                            {')'}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Secondary Actions (Visible on row hover/focus for keyboard accessibility) */}
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-120 shrink-0">
                      {/* Copy error reason if failed */}
                      {isError && (
                        <button
                          type="button"
                          onClick={() => handleCopyErrorDetails(item)}
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border)',
                            color: copiedId === item.id ? 'var(--accent)' : 'var(--text-3)',
                          }}
                          title="Copy error details"
                          aria-label="Copy error details"
                        >
                          {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      )}

                      {/* Open containing folder */}
                      {(filePath || item.outputDir || item.output_dir) && (
                        <button
                          type="button"
                          onClick={() => {
                            const target = filePath || item.outputDir || item.output_dir;
                            if (target) api.openOutputFolder(target);
                          }}
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-3)',
                          }}
                          title="Open folder"
                          aria-label="Open containing folder"
                        >
                          <Folder className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}

                      {/* Open web link in browser */}
                      {item.url && (
                        <button
                          type="button"
                          onClick={() => api.openUrlExternal(item.url)}
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-3)',
                          }}
                          title="Open in browser"
                          aria-label="Open original link in browser"
                        >
                          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}

                      {/* Cancel active download */}
                      {isActive && onCancelDownload && (
                        <button
                          type="button"
                          onClick={() => onCancelDownload(item.id)}
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-3)',
                          }}
                          title="Cancel download"
                          aria-label="Cancel download"
                        >
                          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}

                      {/* Delete from list/history */}
                      {!isActive && onDeleteDownload && (
                        <button
                          type="button"
                          onClick={() => onDeleteDownload(item.id)}
                          className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border)',
                            color: 'var(--text-3)',
                          }}
                          title="Delete from list"
                          aria-label="Delete from list"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </button>
                      )}
                    </div>

                    {/* ── ONE PRIMARY ACTION VISIBLE BY STATE ── */}
                    <div className="flex items-center gap-2 shrink-0">
                      {/* Active: percent + pause button */}
                      {isActive && (
                        <>
                          <span
                            className="font-['Geist_Mono'] tabular-nums"
                            style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-2)', minWidth: '32px', textAlign: 'right' }}
                          >
                            {Math.round(pct)}%
                          </span>
                          {(onPauseDownload || onResumeDownload) && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isPaused) {
                                  onResumeDownload?.(item.jobId);
                                } else {
                                  onPauseDownload?.(item.jobId);
                                }
                              }}
                              disabled={!item.jobId || item.state === 'pending'}
                              className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97] disabled:opacity-40"
                              style={{
                                background: 'var(--raised)',
                                border: '1px solid var(--border)',
                                color: 'var(--text-2)',
                              }}
                              title={isPaused ? 'Resume download' : 'Pause download'}
                              aria-label={isPaused ? 'Resume download' : 'Pause download'}
                            >
                              {isPaused ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
                            </button>
                          )}
                        </>
                      )}

                      {/* Completed: "Open file" primary action */}
                      {isDone && (
                        <button
                          type="button"
                          onClick={() => {
                            if (hasPlayable && onOpenPlayer) {
                              onOpenPlayer(playable, item.filename);
                            } else if (hasGallery && onOpenGallery) {
                              onOpenGallery(item);
                            } else if (filePath) {
                              api.openFile(filePath);
                            }
                          }}
                          className="h-8 px-3 rounded-[4px] flex items-center gap-1.5 text-[length:var(--fs-base)] font-medium transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text)',
                          }}
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Open file</span>
                        </button>
                      )}

                      {/* Failed or Cancelled: "Retry" primary action */}
                      {(isError || isCancelled) && onRetryDownload && (
                        <button
                          type="button"
                          onClick={() => onRetryDownload(item.id)}
                          className="h-8 px-3 rounded-[4px] flex items-center gap-1.5 text-[length:var(--fs-base)] font-medium transition-colors active:scale-[0.97]"
                          style={{
                            background: 'var(--raised)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text)',
                          }}
                        >
                          <RotateCcw className="w-3 h-3" strokeWidth={1.5} />
                          <span>Retry</span>
                        </button>
                      )}

                      {/* Scheduled: "Start now" primary action */}
                      {isScheduled && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartScheduledNow(item.jobId || item.id)}
                            className="h-8 px-3 rounded-[4px] flex items-center gap-1.5 text-[length:var(--fs-base)] font-medium transition-colors active:scale-[0.97]"
                            style={{
                              background: 'var(--accent)',
                              color: 'var(--on-accent)',
                            }}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            <span>Start now</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelScheduled(item.jobId || item.id, item.id)}
                            className="w-7 h-7 rounded-[4px] flex items-center justify-center transition-colors active:scale-[0.97]"
                            style={{
                              background: 'var(--raised)',
                              border: '1px solid var(--border)',
                              color: 'var(--text-3)',
                            }}
                            title="Cancel scheduled"
                          >
                            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Active row 2px progress hairline on bottom edge animated with scaleX */}
                  {isActive && (
                    <div
                      className="absolute inset-x-0 bottom-0 h-[2px] origin-left transition-transform duration-300"
                      style={{
                        background: 'var(--accent)',
                        transform: `scaleX(${pct / 100})`,
                      }}
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
