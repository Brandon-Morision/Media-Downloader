import React, { useState, useEffect } from 'react';
import { Power } from 'lucide-react';
import { api } from '../../lib/api';

export default function ShutdownWarningModal({ isOpen, onClose, remainingSeconds = 30 }) {
  const [count, setCount] = useState(remainingSeconds);

  useEffect(() => {
    setCount(remainingSeconds);
    const interval = setInterval(() => {
      setCount((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [remainingSeconds]);

  const handleAbort = async () => {
    try {
      await api.cancelShutdown();
    } catch { }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[rgba(10,10,9,0.62)] flex items-center justify-center p-4 animate-fade-in motion-reduce:animate-none">
      <div className="w-full max-w-sm bg-[var(--surface)] rounded-[12px] border border-[rgba(240,138,126,0.35)] p-6 flex flex-col items-center text-center gap-4 animate-scale-in motion-reduce:animate-none">
        <div className="w-12 h-12 rounded-[12px] bg-[rgba(240,138,126,0.12)] text-[var(--danger)] flex items-center justify-center border border-[rgba(240,138,126,0.28)]">
          <Power className="w-6 h-6" strokeWidth={1.5} />
        </div>

        <div className="flex flex-col gap-1">
          <h3 className="text-[length:var(--fs-md)] font-semibold text-[var(--text)]">Automatic shutdown pending</h3>
          <p className="text-[length:var(--fs-sm)] text-[var(--text-3)]">
            Queue finished. Your computer will shut down in:
          </p>
        </div>

        <div className="text-[32px] font-semibold font-mono tabular-nums text-[var(--danger)]">
          {count}s
        </div>

        <button
          onClick={handleAbort}
          className="w-full h-10 rounded-[6px] bg-[var(--danger)] hover:opacity-90 text-[var(--on-accent)] font-semibold text-[length:var(--fs-base)] transition-opacity mt-2"
        >
          Cancel shutdown
        </button>
      </div>
    </div>
  );
}
