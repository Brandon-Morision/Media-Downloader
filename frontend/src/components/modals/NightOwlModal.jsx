import React, { useState } from 'react';
import { Moon, Clock, X, Check } from 'lucide-react';

export default function NightOwlModal({ isOpen, onClose, nightOwlSettings, onSaveSettings }) {
  const [enabled, setEnabled] = useState(nightOwlSettings?.enabled || false);
  const [startTime, setStartTime] = useState(nightOwlSettings?.startTime || '02:00');
  const [endTime, setEndTime] = useState(nightOwlSettings?.endTime || '06:00');
  const [dayRateLimit, setDayRateLimit] = useState(nightOwlSettings?.dayRateLimit || '500');

  const handleSave = () => {
    onSaveSettings({
      enabled,
      startTime,
      endTime,
      dayRateLimit,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center p-4 animate-fade-in motion-reduce:animate-none">
      <div className="w-full max-w-md bg-[var(--surface)] rounded-[12px] border border-[var(--border-strong)] overflow-hidden p-6 flex flex-col gap-5 animate-scale-in motion-reduce:animate-none">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <Moon className="w-4 h-4 text-[var(--text-2)] shrink-0" strokeWidth={1.5} />
            <div>
              <h3 className="text-[length:var(--fs-md)] font-semibold text-[var(--text)]">Night-Owl scheduler</h3>
              <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Queue heavy downloads for off-peak hours</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 min-w-[24px] min-h-[24px] flex items-center justify-center rounded-[6px] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Enable Toggle */}
        <div className="flex items-center justify-between p-3.5 rounded-[12px] bg-[var(--bg)] border border-[var(--border)]">
          <div>
            <div className="text-[length:var(--fs-base)] font-medium text-[var(--text)]">Activate Night-Owl window</div>
            <div className="text-[length:var(--fs-sm)] text-[var(--text-3)]">Pause large downloads until nighttime</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Activate Night-Owl window"
            onClick={() => setEnabled(!enabled)}
            className={`w-9 h-5 rounded-[6px] transition-colors relative p-0.5 shrink-0 cursor-pointer ${
              enabled ? 'bg-[var(--accent)]' : 'bg-[var(--surface-hover)] border border-[var(--border)]'
            }`}
          >
            <div
              className={`w-4 h-4 rounded-[4px] transform transition-transform duration-150 ${
                enabled ? 'translate-x-4 bg-[var(--on-accent)]' : 'translate-x-0 bg-[var(--text-3)]'
              }`}
            />
          </button>
        </div>

        {/* Schedule Inputs */}
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1.5">
            <label className="text-[length:var(--fs-sm)] text-[var(--text-2)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--text-3)]" strokeWidth={1.5} />
              <span>Window start</span>
            </label>
            <input
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="h-9 px-3 rounded-[6px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] font-mono focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[length:var(--fs-sm)] text-[var(--text-2)] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[var(--text-3)]" strokeWidth={1.5} />
              <span>Window end</span>
            </label>
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="h-9 px-3 rounded-[6px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] font-mono focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        </div>

        {/* Day Speed Throttle */}
        <div className="flex flex-col gap-1.5">
          <label className="text-[length:var(--fs-sm)] text-[var(--text-2)]">Daytime bandwidth throttle (KB/s)</label>
          <input
            type="number"
            min="50"
            max="100000"
            value={dayRateLimit}
            onChange={(e) => setDayRateLimit(e.target.value)}
            placeholder="500"
            className="h-9 px-3 rounded-[6px] bg-[var(--bg)] border border-[var(--border)] text-[var(--text)] text-[length:var(--fs-sm)] font-mono tabular-nums focus:outline-none focus:border-[var(--accent)]"
          />
          <span className="text-[length:var(--fs-xs)] text-[var(--text-3)]">
            Speed is unrestricted during the scheduled night window.
          </span>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
          <button
            onClick={onClose}
            className="h-8 px-3.5 rounded-[6px] bg-[var(--surface-hover)] hover:bg-[var(--raised)] text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--border)] text-[length:var(--fs-sm)] font-medium transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="h-8 px-4 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] text-[length:var(--fs-sm)] font-semibold hover:opacity-90 flex items-center gap-1.5 transition-opacity"
          >
            <Check className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Save schedule</span>
          </button>
        </div>
      </div>
    </div>
  );
}
