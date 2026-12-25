import React, { useState, useMemo } from 'react';
import {
  Film, Music, Image as ImageIcon, Search, Folder,
  Play, LayoutGrid, List, ExternalLink,
  Layers, Eye, Images, ListVideo, ListMusic, RotateCcw, Shuffle
} from 'lucide-react';
import { fmtBytes, getMediaCategory, playableFilesFor, galleryFilesFor, isImage, AUDIO_EXT } from '../../lib/formatters';
import { api } from '../../lib/api';
import MediaThumbnail from '../common/MediaThumbnail';

/**
 * Categorize media and detect multi-item bundles/albums across videos, photos, and audio.
 */
export function getBundleInfo(item) {
  const filesList = Array.isArray(item.files) ? item.files : [];
  const playableList = playableFilesFor(item);

  let videoFilesCount = 0;
  let audioFilesCount = 0;
  let imageFilesCount = 0;

  for (const f of filesList) {
    const name = typeof f === 'string' ? f : f?.name || f?.path || '';
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (['mp4', 'mkv', 'webm', 'avi', 'mov', 'flv', 'm4v', 'ts', 'wmv'].includes(ext)) {
      videoFilesCount++;
    } else if (AUDIO_EXT.includes(ext)) {
      audioFilesCount++;
    } else if (isImage(name)) {
      imageFilesCount++;
    }
  }

  // File-content authoritative category detection
  let cat = item.category;
  const hasImagesAndVideos = imageFilesCount > 0 && videoFilesCount > 0;
  if (audioFilesCount > videoFilesCount && audioFilesCount >= imageFilesCount) {
    cat = 'music';
  } else if (hasImagesAndVideos) {
    cat = 'image';
  } else if (imageFilesCount > videoFilesCount && imageFilesCount > audioFilesCount) {
    cat = 'image';
  } else if (videoFilesCount > audioFilesCount && videoFilesCount >= imageFilesCount) {
    cat = 'video';
  } else if (!cat) {
    const detected = getMediaCategory(item);
    cat = detected === 'audio' ? 'music' : detected === 'gallery' ? 'image' : detected;
  }

  const totalCount = filesList.length || (item.itemsDone > 0 ? item.itemsDone : 0);
  const isAudioCat = cat === 'music' || cat === 'audio';
  const isVideoCat = cat === 'video';
  const isImageCat = cat === 'image' || cat === 'gallery';

  const isAudioBundle = audioFilesCount > 1 || (isAudioCat && totalCount > 1 && videoFilesCount === 0);
  const isVideoBundle = !hasImagesAndVideos && (videoFilesCount > 1 || (isVideoCat && (totalCount > 1 || playableList.length > 1) && audioFilesCount === 0));
  const isImageBundle = hasImagesAndVideos || imageFilesCount > 1 || (isImageCat && (totalCount > 1 || item.isAlbum) && audioFilesCount === 0);
  const isMixedBundle = !isVideoBundle && !isAudioBundle && !isImageBundle && totalCount > 1;

  const count = isAudioBundle
    ? (audioFilesCount || totalCount)
    : isVideoBundle
    ? (videoFilesCount || playableList.length || totalCount)
    : isImageBundle
    ? (totalCount || (item.isAlbum ? 6 : 1))
    : totalCount;

  return {
    cat,
    filesList,
    playableList,
    totalCount,
    isAudioCat,
    isVideoCat,
    isImageCat,
    isVideoBundle,
    isAudioBundle,
    isImageBundle,
    isMixedBundle,
    hasImagesAndVideos,
    imageFilesCount,
    videoFilesCount,
    count,
  };
}

function resolveItemFolderPath(item) {
  if (!item) return '';
  const first = item.files?.[0];
  let filePath = typeof first === 'string' ? first : first?.path || '';
  const outDir = item.outputDir || item.output_dir || '';

  if (filePath && (filePath.includes(':\\') || filePath.includes(':/') || filePath.startsWith('/'))) {
    return filePath;
  }
  if (outDir && filePath) {
    const cleanOut = outDir.replace(/[\\/]+$/, '');
    const cleanFile = filePath.replace(/^[\\/]+/, '');
    return `${cleanOut}/${cleanFile}`;
  }
  return filePath || outDir || '';
}

export default function LibraryView({
  downloads = [],
  onDeleteDownload: _onDeleteDownload,
  onClearHistory: _onClearHistory,
  onOpenPlayer,
  onOpenGallery,
  onSwitchToDownloader,
  onRefreshHistory,
  isLoading = false,
}) {
  const [filter, setFilter] = useState('all'); // all | video | music | image
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('grid'); // grid | list

  const doneDownloads = downloads.filter(
    (d) => d.state === 'done' || (d.files && d.files.length > 0)
  );

  const isDesktop = typeof window !== 'undefined' && Boolean(window.pywebview?.api);

  // Fallback demo items ONLY when previewing in standard browser without pywebview backend
  const displayItems = doneDownloads.length > 0 ? doneDownloads : (isDesktop ? [] : [
    {
      id: 'lib-1',
      filename: 'Amazing Travel Video.mp4',
      sizeBytes: 25800000,
      res: '1080p',
      duration: '12:43',
      category: 'video',
      thumbnail: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80',
    },
    {
      id: 'lib-2',
      filename: 'Sunset Beach.mp4',
      sizeBytes: 19100000,
      res: '720p',
      duration: '8:21',
      category: 'video',
      thumbnail: 'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=600&auto=format&fit=crop&q=80',
    },
    {
      id: 'lib-3',
      filename: 'City Lights.mp4',
      sizeBytes: 12900000,
      res: '1080p',
      duration: '14:32',
      category: 'video',
      thumbnail: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?w=600&auto=format&fit=crop&q=80',
    },
    {
      id: 'lib-4',
      filename: 'My Favorite Song.mp3',
      sizeBytes: 8800000,
      res: '320 kbps',
      duration: null,
      category: 'music',
      thumbnail: null,
    },
    {
      id: 'lib-7',
      filename: 'Nature & Landscape Photography',
      sizeBytes: 28400000,
      res: '6 Photos',
      duration: null,
      category: 'gallery',
      isAlbum: true,
      thumbnail: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=600&auto=format&fit=crop&q=80',
      files: [
        { name: 'Nature Wallpaper 01.jpg', path: 'https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?w=1200&auto=format&fit=crop&q=80' },
        { name: 'Forest Mist 02.jpg', path: 'https://images.unsplash.com/photo-1448375240586-882707db888b?w=1200&auto=format&fit=crop&q=80' },
        { name: 'Ocean Sunset 03.jpg', path: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80' },
        { name: 'Tropical Paradise 04.jpg', path: 'https://images.unsplash.com/photo-1519046904884-53103b34b206?w=1200&auto=format&fit=crop&q=80' },
        { name: 'Mountain Peak 05.jpg', path: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?w=1200&auto=format&fit=crop&q=80' },
        { name: 'Autumn Woods 06.jpg', path: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=1200&auto=format&fit=crop&q=80' },
      ],
    },
  ]);

  // Filter items
  const filteredItems = displayItems.filter((item) => {
    const info = getBundleInfo(item);
    const cat = info.cat;

    if (filter === 'video' && cat !== 'video') return false;
    if (filter === 'music' && cat !== 'music' && cat !== 'audio') return false;
    if (filter === 'image' && cat !== 'image' && cat !== 'gallery' && !info.hasImagesAndVideos && info.imageFilesCount === 0) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const title = (item.filename || '').toLowerCase();
      return title.includes(q);
    }
    return true;
  });

  // Extract deduplicated playable media files for current view
  const allPlayableFiles = useMemo(() => {
    const seen = new Set();
    const result = [];
    for (const item of filteredItems) {
      const list = playableFilesFor(item);
      for (const f of list) {
        const key = f.path || f.name;
        if (key && !seen.has(key)) {
          seen.add(key);
          result.push(f);
        }
      }
    }
    return result;
  }, [filteredItems]);

  const handlePlayAll = (shuffle = false) => {
    if (!onOpenPlayer || allPlayableFiles.length === 0) return;
    let list = [...allPlayableFiles];
    if (shuffle) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    const label = filter === 'music'
      ? `Music Library (${list.length} tracks)`
      : filter === 'video'
      ? `Video Library (${list.length} videos)`
      : `Library Playback (${list.length} items)`;

    onOpenPlayer(list, label);
  };

  const handleCardClick = (item) => {
    const info = getBundleInfo(item);

    // Image bundles and single images open with Gallery modal
    if (info.isImageCat) {
      onOpenGallery(item);
      return;
    }

    // Video bundles / single videos / audio albums
    if (info.playableList && info.playableList.length > 0) {
      onOpenPlayer(info.playableList, item.filename);
      return;
    }

    if (item.files && item.files.length > 0) {
      const galleries = galleryFilesFor(item);
      if (galleries.length > 0) {
        onOpenGallery(item);
        return;
      }
    }

    // Fallback open file if local path available
    const first = item.files?.[0];
    const path = typeof first === 'string' ? first : first?.path || '';
    if (path) api.openFile(path);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 select-none bg-[var(--bg)]">
      {/* ── STICKY TOP: Library header + search + category pills ── */}
      <div className="shrink-0 px-8 pt-6 pb-4 flex flex-col gap-3 w-full border-b border-[var(--border)]">
        <h1 className="text-[length:var(--fs-title)] font-semibold text-[var(--text)] tracking-tight">Library</h1>

        <div className="flex items-center gap-2.5">
          {/* Search Input Bar */}
          <div className="relative flex-1 flex items-center bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] rounded-[6px] px-3 h-9 focus-within:border-[var(--accent)] transition-colors">
            <Search className="w-4 h-4 text-[var(--text-3)] mr-2.5 pointer-events-none" strokeWidth={1.5} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search your media…"
              className="w-full bg-transparent text-[length:var(--fs-base)] text-[var(--text)] placeholder-[var(--text-3)] focus:outline-none"
            />
          </div>

          {/* Sync History / Refresh Library Button */}
          {onRefreshHistory && (
            <button
              onClick={onRefreshHistory}
              disabled={isLoading}
              className={`h-9 w-9 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[var(--text-3)] hover:text-[var(--text)] border border-[var(--border)] flex items-center justify-center transition-colors shrink-0 ${
                isLoading ? 'opacity-60 cursor-not-allowed' : ''
              }`}
              title="Refresh library media from disk"
            >
              <RotateCcw className={`w-4 h-4 ${isLoading ? 'animate-spin text-[var(--accent)]' : ''}`} strokeWidth={1.5} />
            </button>
          )}

          {/* Grid vs List View Mode Switcher */}
          <div className="flex items-center bg-[var(--surface)] border border-[var(--border)] p-0.5 rounded-[6px] shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-[4px] transition-colors ${
                viewMode === 'grid' ? 'bg-[var(--raised)] text-[var(--text)]' : 'text-[var(--text-3)] hover:text-[var(--text)]'
              }`}
              title="Grid view"
            >
              <LayoutGrid className="w-4 h-4" strokeWidth={1.5} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-[4px] transition-colors ${
                viewMode === 'list' ? 'bg-[var(--raised)] text-[var(--text)]' : 'text-[var(--text-3)] hover:text-[var(--text)]'
              }`}
              title="List view"
            >
              <List className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* ── CATEGORY FILTER TABS & ACTION ROW ── */}
        <div className="flex items-center justify-between gap-2 pt-0.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'all', label: 'All' },
              { id: 'video', label: 'Videos', icon: Film },
              { id: 'music', label: 'Music', icon: Music },
              { id: 'image', label: 'Images', icon: ImageIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`h-8 px-3 rounded-[6px] text-[length:var(--fs-base)] font-medium flex items-center gap-1.5 transition-colors ${
                    isActive
                      ? 'bg-[var(--raised)] text-[var(--text)] border border-[var(--border-strong)] font-semibold'
                      : 'bg-transparent text-[var(--text-3)] border border-transparent hover:text-[var(--text-2)] hover:bg-[var(--surface)]'
                  }`}
                >
                  {Icon && (
                    <Icon
                      className={`w-3.5 h-3.5 ${isActive ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'}`}
                      strokeWidth={1.5}
                    />
                  )}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Play All & Shuffle Actions */}
          {(filter === 'music' || filter === 'video') && allPlayableFiles.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePlayAll(false)}
                className="h-8 px-3 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[length:var(--fs-base)] hover:opacity-95 transition-opacity active:scale-[0.97] flex items-center gap-1.5"
                title={`Play all ${allPlayableFiles.length} ${filter === 'music' ? 'tracks' : 'videos'} sequentially`}
              >
                <Play className="w-3.5 h-3.5 fill-current" strokeWidth={1.5} />
                <span>Play all (<span className="font-mono tabular-nums">{allPlayableFiles.length}</span>)</span>
              </button>

              <button
                type="button"
                onClick={() => handlePlayAll(true)}
                className="h-8 px-3 rounded-[6px] bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border)] text-[var(--text-2)] hover:text-[var(--text)] text-[length:var(--fs-base)] font-medium transition-colors active:scale-[0.97] flex items-center gap-1.5"
                title={`Shuffle and play all ${allPlayableFiles.length} ${filter === 'music' ? 'tracks' : 'videos'}`}
              >
                <Shuffle className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span className="hidden sm:inline">Shuffle</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── SCROLLABLE CONTENT: empty state + media cards ── */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="px-8 py-6 flex flex-col gap-6 w-full">

      <div key={filter + String(search)} className="flex flex-col gap-6">


      {/* ── LOADING SKELETON GRID ── */}
      {isLoading && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {[...Array(12)].map((_, i) => (
            <div
              key={i}
              className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] overflow-hidden flex flex-col animate-pulse"
            >
              <div className="aspect-[16/11] sm:aspect-[4/3] w-full bg-[var(--surface-hover)]" />
              <div className="p-3 flex flex-col gap-2">
                <div className="h-3.5 bg-[var(--raised)] rounded-[4px] w-3/4" />
                <div className="h-2.5 bg-[var(--raised)] rounded-[4px] w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── EMPTY STATE ── */}
      {!isLoading && filteredItems.length === 0 && (
        <div className="py-20 border border-dashed border-[var(--border)] rounded-[12px] flex flex-col items-center justify-center text-[var(--text-3)] gap-3">
          <Folder className="w-9 h-9 text-[var(--text-3)] opacity-50" strokeWidth={1.5} />
          <div className="flex flex-col items-center gap-1">
            <p className="text-[length:var(--fs-md)] font-semibold text-[var(--text-2)]">
              No media found in Library
            </p>
            <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">
              {search
                ? `No items matched "${search}"`
                : 'Videos, music, and images in your media folder will appear here.'}
            </p>
          </div>
          {onSwitchToDownloader && (
            <button
              onClick={onSwitchToDownloader}
              className="mt-2 h-8 px-4 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[length:var(--fs-base)] transition-opacity hover:opacity-90 active:scale-[0.97]"
            >
              Go to Downloads
            </button>
          )}
        </div>
      )}

      {/* ── MEDIA CARDS VIEW ── */}
      {!isLoading && filteredItems.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {filteredItems.map((item) => {
            const info = getBundleInfo(item);
            const {
              cat,
              isAudioCat,
              isVideoCat,
              isImageCat,
              isVideoBundle,
              isAudioBundle,
              isImageBundle,
              isMixedBundle,
              hasImagesAndVideos,
              imageFilesCount,
              videoFilesCount,
              count,
            } = info;

            const isSingleImage = isImageCat && !isImageBundle;
            const isSingleVideo = isVideoCat && !isVideoBundle;

            return (
              <div
                key={item.id}
                onClick={() => handleCardClick(item)}
                className="bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--border-strong)] rounded-[12px] overflow-hidden flex flex-col cursor-pointer hover:bg-[var(--surface-hover)] transition-colors duration-150 group relative"
              >
                {/* Visual Area */}
                <div className="relative aspect-[16/11] sm:aspect-[4/3] w-full overflow-hidden bg-[var(--bg)] flex items-center justify-center">
                  <MediaThumbnail
                    item={item}
                    type={cat}
                    className="w-full h-full object-cover"
                  />

                  {/* Bundle Indicators */}
                  {hasImagesAndVideos ? (
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text)] flex items-center gap-1 z-10">
                      <Layers className="w-3 h-3 text-[var(--text-2)]" strokeWidth={1.5} />
                      <span>{imageFilesCount}P · {videoFilesCount}V</span>
                    </div>
                  ) : isImageBundle ? (
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text)] flex items-center gap-1 z-10">
                      <Layers className="w-3 h-3 text-[var(--text-2)]" strokeWidth={1.5} />
                      <span>{count}</span>
                    </div>
                  ) : isVideoBundle ? (
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text)] flex items-center gap-1 z-10">
                      <ListVideo className="w-3 h-3 text-[var(--text-2)]" strokeWidth={1.5} />
                      <span>{count}</span>
                    </div>
                  ) : isAudioBundle ? (
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text)] flex items-center gap-1 z-10">
                      <ListMusic className="w-3 h-3 text-[var(--text-2)]" strokeWidth={1.5} />
                      <span>{count}</span>
                    </div>
                  ) : isMixedBundle ? (
                    <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text)] flex items-center gap-1 z-10">
                      <Layers className="w-3 h-3 text-[var(--text-2)]" strokeWidth={1.5} />
                      <span>{count}</span>
                    </div>
                  ) : null}

                  {/* Single Video Duration Badge */}
                  {(isSingleVideo || isAudioCat) && item.duration && (
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-[4px] bg-black/80 border border-[var(--border)] text-[length:var(--fs-xs)] font-mono tabular-nums text-white z-10">
                      {item.duration}
                    </span>
                  )}

                  {/* Action buttons: Open in Folder & External Link (row hover 120ms) */}
                  <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-120 z-20">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const path = resolveItemFolderPath(item);
                        if (path) api.openOutputFolder(path);
                      }}
                      className="p-1.5 rounded-[6px] bg-black/80 hover:bg-black text-[var(--text-2)] hover:text-white border border-[var(--border)] transition-colors"
                      title="Open containing folder"
                    >
                      <Folder className="w-3.5 h-3.5" strokeWidth={1.5} />
                    </button>
                    {item.url && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          api.openUrlExternal(item.url);
                        }}
                        className="p-1.5 rounded-[6px] bg-black/80 hover:bg-black text-[var(--text-2)] hover:text-white border border-[var(--border)] transition-colors"
                        title="Open source link in browser"
                      >
                        <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>

                  {/* Hover Open / Play Overlay (120ms opacity) */}
                  <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-120 z-10 pointer-events-none">
                    <div className="w-10 h-10 rounded-full bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center">
                      {isImageBundle ? (
                        <Images className="w-4 h-4" strokeWidth={1.5} />
                      ) : isSingleImage ? (
                        <Eye className="w-4 h-4" strokeWidth={1.5} />
                      ) : isAudioBundle ? (
                        <ListMusic className="w-4 h-4" strokeWidth={1.5} />
                      ) : isVideoBundle ? (
                        <ListVideo className="w-4 h-4" strokeWidth={1.5} />
                      ) : (
                        <Play className="w-4 h-4 ml-0.5 fill-current" strokeWidth={1.5} />
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Info */}
                <div className="flex flex-col px-3 pt-2.5 pb-3 gap-0.5 min-w-0">
                  <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)] truncate leading-tight">
                    {item.filename}
                  </span>
                  <div className="flex items-center justify-between text-[length:var(--fs-xs)] font-mono tabular-nums text-[var(--text-3)] mt-0.5">
                    <span>{fmtBytes(item.sizeBytes)}</span>
                    <span className="truncate ml-2">
                      {hasImagesAndVideos ? (
                        <span>{imageFilesCount} photos · {videoFilesCount} videos</span>
                      ) : isImageBundle ? (
                        <span>{count} photos</span>
                      ) : isVideoBundle ? (
                        <span>{count} videos</span>
                      ) : isAudioBundle ? (
                        <span>{count} tracks</span>
                      ) : isMixedBundle ? (
                        <span>{count} items</span>
                      ) : isSingleImage ? (
                        <span>{item.res || 'Photo'}</span>
                      ) : isAudioCat ? (
                        <span>{item.res || '320 kbps'}</span>
                      ) : (
                        <span>{item.res || '1080p'}</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── LIST VIEW (single bordered container, 56px hairline rows) ── */}
      {!isLoading && filteredItems.length > 0 && viewMode === 'list' && (
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[12px] divide-y divide-[var(--border)] overflow-hidden">
          {filteredItems.map((item) => {
            const info = getBundleInfo(item);
            const {
              cat,
              isAudioCat,
              isImageCat,
              isVideoBundle,
              isAudioBundle,
              isImageBundle,
              isMixedBundle,
              hasImagesAndVideos,
              imageFilesCount,
              videoFilesCount,
              count,
            } = info;

            return (
              <div
                key={item.id}
                onClick={() => handleCardClick(item)}
                className="h-[56px] px-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-[var(--surface-hover)] transition-colors group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-8 rounded-[6px] overflow-hidden bg-[var(--bg)] border border-[var(--border)] shrink-0 flex items-center justify-center relative">
                    <MediaThumbnail
                      item={item}
                      type={cat}
                      className="w-full h-full object-cover"
                      iconClassName="w-4 h-4"
                    />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-[length:var(--fs-md)] font-medium text-[var(--text)] truncate">
                      {item.filename}
                    </span>
                    <span className="text-[length:var(--fs-xs)] text-[var(--text-3)] font-mono tabular-nums truncate">
                      {fmtBytes(item.sizeBytes)} ·{' '}
                      {hasImagesAndVideos
                        ? `${imageFilesCount} photos · ${videoFilesCount} videos`
                        : isImageBundle
                        ? `${count} photos`
                        : isVideoBundle
                        ? `${count} videos`
                        : isAudioBundle
                        ? `${count} tracks`
                        : isMixedBundle
                        ? `${count} items`
                        : isImageCat
                        ? (item.res || 'Photo')
                        : isAudioCat
                        ? (item.res || '320 kbps')
                        : (item.res || '1080p')}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity duration-120 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const path = resolveItemFolderPath(item);
                      if (path) api.openOutputFolder(path);
                    }}
                    className="p-1.5 rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] transition-colors"
                    title="Open in folder"
                  >
                    <Folder className="w-4 h-4" strokeWidth={1.5} />
                  </button>

                  {item.url && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        api.openUrlExternal(item.url);
                      }}
                      className="p-1.5 rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--raised)] transition-colors"
                      title="Open source link in browser"
                    >
                      <ExternalLink className="w-4 h-4" strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>
      </div>
      </div>
    </div>
  );
}
