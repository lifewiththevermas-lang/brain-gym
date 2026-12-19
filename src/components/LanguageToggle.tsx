import React from 'react';
import { Languages } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { audioService } from '../services/audioService';

interface LanguageToggleProps {
  compact?: boolean;
  className?: string;
}

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  compact = false,
  className = '',
}) => {
  const { locale, setLocale } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language switch / भाषा बदलें"
      data-testid="language-toggle"
      className={`inline-flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 shadow-xs ${className}`}
    >
      {!compact && (
        <span className="hidden sm:inline-flex items-center pl-2 pr-1 text-slate-500">
          <Languages className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      )}
      <button
        type="button"
        aria-pressed={locale === 'en'}
        onClick={() => {
          if (locale !== 'en') {
            audioService.play('click');
            setLocale('en');
          }
        }}
        className={`rounded-lg font-extrabold tracking-wide transition-all ${
          compact ? 'min-h-[36px] px-2.5 text-[11px]' : 'min-h-[40px] px-3 text-xs'
        } ${
          locale === 'en'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        aria-pressed={locale === 'hi'}
        onClick={() => {
          if (locale !== 'hi') {
            audioService.play('click');
            setLocale('hi');
          }
        }}
        className={`rounded-lg font-bold transition-all ${
          compact ? 'min-h-[36px] px-2.5 text-xs' : 'min-h-[40px] px-3 text-xs'
        } ${
          locale === 'hi'
            ? 'bg-primary-600 text-white shadow-xs'
            : 'text-slate-700 hover:text-slate-900'
        }`}
      >
        हिंदी
      </button>
    </div>
  );
};
