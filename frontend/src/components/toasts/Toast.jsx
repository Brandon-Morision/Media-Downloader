import React, { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X, Download } from 'lucide-react';

export function Toast({
  message,
  isSuccess = true,
  action = null,
  onClose,
  duration = 3000,
}) {
  useEffect(() => {
    if (!message) return;
    if (!duration || duration <= 0) return;
    const timer = setTimeout(() => {
      onClose();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, duration, onClose]);

  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 right-6 z-50 animate-scale-in motion-reduce:!animate-none max-w-md select-none"
    >
      <div className="glass-panel-elevated rounded-[12px] px-4 py-3 flex items-center gap-3 border border-[var(--border-strong)] text-[length:var(--fs-sm)] font-medium text-[var(--text)] transition-[opacity,transform]">
        {isSuccess ? (
          <CheckCircle2 className="w-4 h-4 text-[var(--accent)] shrink-0" strokeWidth={1.5} />
        ) : (
          <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" strokeWidth={1.5} />
        )}
        <span className="leading-snug">{message}</span>

        {action && (
          <button
            type="button"
            onClick={() => {
              if (action.onClick) action.onClick();
              onClose();
            }}
            className="px-2.5 py-1 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-[length:var(--fs-sm)] hover:opacity-90 active:scale-[0.97] transition-[opacity,transform] ml-1 shrink-0 cursor-pointer"
          >
            {action.label}
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="text-[var(--text-3)] hover:text-[var(--text)] p-1 rounded-[6px] hover:bg-[var(--surface-hover)] transition-colors ml-1 min-w-[24px] min-h-[24px] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}

export function ClipboardToast({ detectedUrl, onStart, onDismiss }) {
  if (!detectedUrl) return null;

  return (
    <div className="fixed bottom-6 left-24 z-50 animate-fade-in motion-reduce:animate-none max-w-md">
      <div className="glass-panel-elevated rounded-[12px] p-4 flex items-center justify-between gap-4 border border-[var(--border-strong)]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-[6px] bg-[var(--surface-hover)] text-[var(--accent)] border border-[var(--border)] flex items-center justify-center shrink-0">
            <Download className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div className="flex flex-col min-w-0">
            <span className="text-[length:var(--fs-xs)] font-medium text-[var(--text-2)]">
              Link detected on clipboard
            </span>
            <span className="text-[length:var(--fs-sm)] font-mono text-[var(--text)] truncate" title={detectedUrl}>
              {detectedUrl}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onDismiss}
            className="px-2.5 py-1.5 rounded-[6px] text-[length:var(--fs-sm)] text-[var(--text-3)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            Dismiss
          </button>
          <button
            onClick={() => onStart(detectedUrl)}
            className="px-3.5 py-1.5 rounded-[6px] bg-[var(--accent)] text-[var(--on-accent)] text-[length:var(--fs-sm)] font-semibold hover:opacity-90 transition-opacity"
          >
            Download
          </button>
        </div>
      </div>
    </div>
  );
}
