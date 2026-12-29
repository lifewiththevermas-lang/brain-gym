import React from 'react';
import { Info } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

type DisclaimerVariant = 'footer' | 'inline' | 'card' | 'print';

interface WellnessDisclaimerProps {
  variant?: DisclaimerVariant;
  extraNote?: string;
  className?: string;
  compact?: boolean;
  onOpenAdmin?: () => void;
}

export const WellnessDisclaimer: React.FC<WellnessDisclaimerProps> = ({
  variant = 'footer',
  extraNote,
  className = '',
  compact = false,
  onOpenAdmin,
}) => {
  const { t, isHindi } = useLanguage();

  if (variant === 'inline') {
    return (
      <div
        role="note"
        aria-label="Cognitive wellness disclaimer"
        className={`flex items-start gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed ${className}`}
      >
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
        <p>{t.app.disclaimer}</p>
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div
        role="note"
        aria-label="Cognitive wellness disclaimer"
        className={`flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 leading-relaxed ${className}`}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" aria-hidden="true" />
        <p className="font-medium">
          {t.app.disclaimer}
          {extraNote ? ` ${extraNote}` : ''}
        </p>
      </div>
    );
  }

  if (variant === 'print') {
    return (
      <footer
        role="note"
        aria-label="Cognitive wellness disclaimer"
        className={`print-break-avoid flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 leading-relaxed ${className}`}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        <p>
          <strong className="text-slate-700">{isHindi ? 'सूचना:' : 'Disclaimer:'}</strong>{' '}
          {t.app.disclaimer}
          {extraNote ? ` ${extraNote}` : ''}
        </p>
      </footer>
    );
  }

  // Default: compact dignified page footer inside scrollable main container (+ optional subtle #admin link)
  return (
    <footer
      role="contentinfo"
      aria-label="Cognitive wellness disclaimer"
      className={`${compact ? 'mt-0 pt-0 pb-0 border-t-0' : 'mt-8 border-t border-slate-200/80 pt-4 pb-2'} ${className}`}
    >
      <div
        className={`flex flex-wrap items-start sm:items-center justify-center ${
          compact
            ? 'gap-x-2 gap-y-0.5 text-[10px] sm:text-xs text-slate-500 leading-snug'
            : 'gap-x-3 gap-y-1.5 text-xs text-slate-500 leading-relaxed'
        }`}
      >
        <div className="flex items-start sm:items-center gap-1.5">
          <Info
            className={`${compact ? 'mt-0.5 sm:mt-0 h-3 w-3' : 'mt-0.5 sm:mt-0 h-3.5 w-3.5'} shrink-0 text-slate-400`}
            aria-hidden="true"
          />
          <p>{t.app.disclaimer}</p>
        </div>
        {onOpenAdmin && (
          <a
            href="#admin"
            onClick={(e) => {
              e.preventDefault();
              onOpenAdmin();
            }}
            className={`${compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px]'} font-semibold text-slate-400 hover:text-secondary-700 underline underline-offset-2 transition-colors`}
          >
            {isHindi ? 'एडमिन' : 'Admin'}
          </a>
        )}
      </div>
    </footer>
  );
};
