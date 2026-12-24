import React, { useState } from 'react';
import { Film, Music, X, Download } from 'lucide-react';
import { fmtBytes } from '../../lib/formatters';

export default function VideoDownloadModal({
  isOpen,
  onClose,
  data,
  outputDir,
  onPickFolder,
  onStartDownload,
}) {
  const [selectedFormat, setSelectedFormat] = useState('video'); // video | audio
  const [selectedQuality, setSelectedQuality] = useState('1080p');

  if (!isOpen || !data) return null;

  const qualityOptions = (data.available_qualities && data.available_qualities.length > 0)
    ? data.available_qualities.filter((q) => (selectedFormat === 'video' ? q.type === 'video' : q.type === 'audio'))
    : selectedFormat === 'audio'
      ? [
          { id: 'mp3', label: 'MP3 Audio (High Quality)', ext: 'MP3', size_bytes: 5000000 },
          { id: 'm4a', label: 'M4A Audio (Apple AAC)', ext: 'M4A', size_bytes: 4500000 },
        ]
      : [
          { id: '1080p', label: '1080p (Full HD)', ext: 'MP4', size_bytes: 25800000 },
          { id: '720p', label: '720p (HD)', ext: 'MP4', size_bytes: 14900000 },
          { id: '480p', label: '480p (SD)', ext: 'MP4', size_bytes: 8500000 },
          { id: '360p', label: '360p', ext: 'MP4', size_bytes: 5800000 },
        ];

  const handleDownloadClick = () => {
    const isAudio = selectedFormat === 'audio';
    const chosenFormat = isAudio ? (selectedQuality || 'mp3') : (selectedQuality || 'mp4');
    onStartDownload(data.url, {
      format: chosenFormat,
      quality: isAudio ? 'best' : selectedQuality.replace('p', ''),
      title: data.title,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center p-4 animate-fade-in motion-reduce:animate-none select-none">
      <div className="bg-[var(--surface)] border border-[var(--border-strong)] rounded-[12px] max-w-lg w-full p-6 flex flex-col gap-4 animate-scale-in motion-reduce:animate-none">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
          <span className="font-semibold text-[length:var(--fs-md)] text-[var(--text)]">
            {selectedFormat === 'audio' ? 'Audio download' : 'Video download'}
          </span>

          <button
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Video Preview Card */}
        <div className="flex gap-3.5 items-start">
          <div className="relative aspect-video w-36 rounded-[6px] overflow-hidden bg-[var(--surface-hover)] border border-[var(--border)] shrink-0 flex items-center justify-center">
            {data.thumbnail ? (
              <img
                src={data.thumbnail}
                alt={data.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <Film className="w-8 h-8 text-[var(--text-3)]" strokeWidth={1.5} />
            )}
          </div>

          <div className="flex flex-col min-w-0">
            <h3 className="font-semibold text-[length:var(--fs-md)] text-[var(--text)] truncate tracking-tight">
              {data.title || 'Media item'}
            </h3>
            <p className="text-[length:var(--fs-sm)] text-[var(--text-3)] font-mono tabular-nums mt-1">
              {data.channel || 'Video'} {data.duration ? `· ${Math.floor(data.duration / 60)}:${String(data.duration % 60).padStart(2, '0')}` : ''} {data.views ? `· ${(data.views / 1000000).toFixed(1)}M views` : ''}
            </p>
          </div>
        </div>

        {/* Select Format */}
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text-2)]">Format</span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSelectedFormat('video');
                if (selectedQuality === 'mp3' || selectedQuality === 'm4a') {
                  setSelectedQuality('1080p');
                }
              }}
              className={`px-3.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] font-semibold flex items-center gap-2 border transition-colors ${
                selectedFormat === 'video'
                  ? 'bg-[var(--raised)] text-[var(--text)] border-[var(--border-strong)]'
                  : 'bg-transparent text-[var(--text-2)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Film className={`w-3.5 h-3.5 ${selectedFormat === 'video' ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'}`} strokeWidth={1.5} />
              <span>Video (MP4)</span>
            </button>
            <button
              onClick={() => {
                setSelectedFormat('audio');
                if (selectedQuality !== 'mp3' && selectedQuality !== 'm4a') {
                  setSelectedQuality('mp3');
                }
              }}
              className={`px-3.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] font-semibold flex items-center gap-2 border transition-colors ${
                selectedFormat === 'audio'
                  ? 'bg-[var(--raised)] text-[var(--text)] border-[var(--border-strong)]'
                  : 'bg-transparent text-[var(--text-2)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Music className={`w-3.5 h-3.5 ${selectedFormat === 'audio' ? 'text-[var(--accent)]' : 'text-[var(--text-3)]'}`} strokeWidth={1.5} />
              <span>Audio</span>
            </button>
          </div>
        </div>

        {/* Select Quality */}
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text-2)]">Quality</span>
          <div className="flex flex-col gap-1.5">
            {qualityOptions.map((opt) => {
              const isSelected = selectedQuality === opt.id;
              return (
                <div
                  key={opt.id}
                  onClick={() => setSelectedQuality(opt.id)}
                  className={`p-2.5 rounded-[6px] border flex items-center justify-between cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[var(--raised)] border-[var(--border-strong)]'
                      : 'bg-[var(--bg)] border-[var(--border)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                        isSelected ? 'border-[var(--accent)] bg-[var(--accent)]' : 'border-[var(--border-strong)]'
                      }`}
                    >
                      {isSelected && <div className="w-1.5 h-1.5 rounded-full bg-[var(--on-accent)]" />}
                    </div>
                    <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text)]">
                      {opt.label || opt.id}
                    </span>
                  </div>

                  <span className="text-[length:var(--fs-sm)] font-mono tabular-nums text-[var(--text-3)]">
                    {opt.ext || 'MP4'} {opt.size_bytes ? `· ${fmtBytes(opt.size_bytes)}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Save to Directory Picker */}
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[length:var(--fs-sm)] font-medium text-[var(--text-2)]">Save to</span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={outputDir || '~/Downloads/media'}
              className="flex-1 h-9 px-3 rounded-[6px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text-2)] text-[length:var(--fs-sm)] font-mono focus:outline-none"
            />
            <button
              onClick={onPickFolder}
              className="h-9 px-3.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text)] border border-[var(--border)] font-medium text-[length:var(--fs-sm)] transition-colors"
            >
              Change
            </button>
          </div>
        </div>

        {/* Primary Download CTA */}
        <button
          onClick={handleDownloadClick}
          className="w-full h-10 rounded-[6px] bg-[var(--accent)] hover:opacity-95 text-[var(--on-accent)] font-semibold text-[length:var(--fs-base)] flex items-center justify-center gap-2 transition-opacity active:scale-[0.97] mt-1"
        >
          <Download className="w-4 h-4" strokeWidth={1.5} />
          <span>
            Download {selectedFormat === 'audio' ? (selectedQuality || 'mp3').toUpperCase() : selectedQuality}
          </span>
        </button>
      </div>
    </div>
  );
}
