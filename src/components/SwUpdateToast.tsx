import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export const SwUpdateToast: React.FC = () => {
  const { isHindi } = useLanguage();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ worker?: ServiceWorker }>).detail;
      if (detail?.worker) {
        setWaitingWorker(detail.worker);
        setDismissed(false);
      }
    };
    window.addEventListener('brain-gym-sw-waiting', handler);
    return () => window.removeEventListener('brain-gym-sw-waiting', handler);
  }, []);

  if (!waitingWorker || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-[max(4rem,calc(3.75rem+env(safe-area-inset-bottom)))] left-3 right-3 mx-auto z-[90] max-w-sm rounded-2xl border border-teal-500/40 bg-slate-900/95 px-3.5 py-2.5 text-white shadow-elevated backdrop-blur-md animate-pop-in"
    >
      <div className="flex items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={() => {
            waitingWorker.postMessage({ type: 'SKIP_WAITING' });
          }}
          className="flex flex-1 min-h-[40px] items-center gap-2 text-left text-xs font-bold text-teal-100 hover:text-white"
        >
          <RefreshCw className="h-4 w-4 shrink-0 text-teal-300" aria-hidden="true" />
          <span>
            {isHindi
              ? 'नया अपडेट उपलब्ध है — रीफ़्रेश करने के लिए टैप करें'
              : 'New version available — Tap to refresh'}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={isHindi ? 'बंद करें' : 'Dismiss update notice'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
