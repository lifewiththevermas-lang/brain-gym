import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ShieldCheck } from 'lucide-react';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

export const STUDIO_NAME = 'SUM & SAN LAB';
export const STUDIO_SUBTITLE = 'A Suman & Sandeep creation';
export const STUDIO_CREDIT_LINE = 'A product of SUM & SAN LAB • A Suman & Sandeep creation';
export const STUDIO_MISSION =
  'We build free, privacy-first, offline-first tools designed to help everyday minds stay sharp, curious, and connected—with zero ads and zero paywalls.';

export const StudioBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const uid = useId().replace(/:/g, '');
  const tealMaskId = `sumsan-teal-${uid}`;
  const indigoMaskId = `sumsan-indigo-${uid}`;

  return (
    <svg
      viewBox="0 0 40 24"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <defs>
        {/* Cut clean transparent gap in Teal ring where Indigo passes over at (15.5, 17.0) */}
        <mask id={tealMaskId}>
          <rect x="0" y="0" width="40" height="24" fill="#FFFFFF" />
          <rect x="12.5" y="14.2" width="6" height="5.6" rx="1.2" fill="#000000" />
        </mask>
        {/* Cut clean transparent gap in Indigo ring where Teal passes over at (24.5, 7.0) */}
        <mask id={indigoMaskId}>
          <rect x="0" y="0" width="40" height="24" fill="#FFFFFF" />
          <rect x="21.5" y="4.2" width="6" height="5.6" rx="1.2" fill="#000000" />
        </mask>
      </defs>

      {/* Left interlocking rounded-rectangle ring — Teal (#0D9488) */}
      <rect
        x="2.5"
        y="2.5"
        width="22"
        height="14.5"
        rx="5"
        stroke="#0D9488"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#${tealMaskId})`}
      />

      {/* Right interlocking rounded-rectangle ring — Indigo (#4F46E5) */}
      <rect
        x="15.5"
        y="7"
        width="22"
        height="14.5"
        rx="5"
        stroke="#4F46E5"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#${indigoMaskId})`}
      />
    </svg>
  );
};

interface StudioCreditBadgeProps {
  compact?: boolean;
  className?: string;
}

export const StudioCreditBadge: React.FC<StudioCreditBadgeProps> = ({
  compact = false,
  className = '',
}) => {
  const { isHindi } = useLanguage();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          audioService.play('click');
          setOpen(true);
        }}
        aria-label={`About ${STUDIO_NAME}`}
        className={`inline-flex max-w-full items-center justify-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 ${
          compact
            ? 'text-slate-600 hover:text-ink hover:bg-slate-200/60'
            : 'text-slate-500 hover:text-slate-700 hover:bg-slate-100/80'
        } ${className}`}
      >
        <StudioBrandIcon className="w-6 h-6" />
        <span className="leading-snug text-center">
          {compact ? (
            <span className="font-bold tracking-wide text-slate-600">{STUDIO_NAME}</span>
          ) : (
            <>
              A product of <span className="font-semibold text-slate-600">{STUDIO_NAME}</span> •{' '}
              {STUDIO_SUBTITLE}
            </>
          )}
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-start sm:items-center justify-center bg-slate-900/55 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="studio-credit-modal-title"
            onClick={() => {
              audioService.play('click');
              setOpen(false);
            }}
          >
            <div
              className="relative my-auto w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-slate-200/90 bg-white p-6 shadow-elevated animate-pop-in space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  setOpen(false);
                }}
                aria-label="Close studio info"
                className="absolute top-3 right-3 flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:text-ink transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>

              <div className="flex items-center gap-3.5 pr-10">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 shadow-xs">
                  <StudioBrandIcon className="w-9 h-9" />
                </div>
                <div>
                  <h2
                    id="studio-credit-modal-title"
                    className="text-base font-extrabold tracking-tight text-ink"
                  >
                    {STUDIO_NAME}
                  </h2>
                  <p className="text-xs font-semibold text-primary-700">{STUDIO_SUBTITLE}</p>
                </div>
              </div>

              <p className="text-sm text-slate-600 leading-relaxed">
                {isHindi
                  ? 'हम मुफ़्त, गोपनीयता-प्रथम और ऑफ़लाइन चलने वाले टूल बनाते हैं ताकि हर व्यक्ति का दिमाग तेज, जिज्ञासु और सक्रिय रहे — बिना किसी विज्ञापन या शुल्क के।'
                  : STUDIO_MISSION}
              </p>

              <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800">
                  <ShieldCheck className="h-4 w-4 text-primary-600 shrink-0" aria-hidden="true" />
                  {isHindi
                    ? '100% मुफ़्त · ऑफ़लाइन · कोई विज्ञापन नहीं'
                    : '100% Free · Offline-First · Zero Ads'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setOpen(false);
                  }}
                  className="font-bold text-indigo-700 hover:text-indigo-900 px-2 py-1"
                >
                  {isHindi ? 'बंद करें' : 'Close'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
