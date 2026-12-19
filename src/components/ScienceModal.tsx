import React, { useEffect } from 'react';
import { X, Brain, Sparkles, Activity } from 'lucide-react';
import type { GameDefinition } from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { PILLAR_COLORS } from '../services/gameRegistry';

interface ScienceModalProps {
  game: GameDefinition | null;
  onClose: () => void;
  onPlay?: () => void;
}

export const ScienceModal: React.FC<ScienceModalProps> = ({ game, onClose, onPlay }) => {
  const { t } = useLanguage();
  useEffect(() => {
    if (!game) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, onClose]);

  if (!game) return null;
  const colors = PILLAR_COLORS[game.pillar];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="science-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl border border-border shadow-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border p-5 sm:p-6">
          <div className="space-y-1.5">
            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${colors.badge}`}>
              {t.pillars[game.pillar]} · {t.gamesHub.scienceModalTitle}
            </span>
            <h2 id="science-modal-title" className="text-xl font-bold text-ink">
              {game.name}
            </h2>
            <p className="text-sm text-slate-600">{game.targetSkill}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.gamesHub.close}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border text-slate-600 hover:bg-slate-100 hover:text-ink"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <div className="rounded-xl bg-slate-50 border border-border p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700">
              <Brain className="h-4 w-4" aria-hidden="true" />
              {t.gamesHub.scienceMechanism}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{game.science.mechanism}</p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-border p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-secondary-700">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              {t.gamesHub.scienceBenefit}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{game.science.realWorldBenefit}</p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-border p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
              <Activity className="h-4 w-4" aria-hidden="true" />
              {t.gamesHub.scienceMetrics}
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{game.science.measuredMetrics}</p>
          </div>

          <p className="text-xs text-slate-500 pt-1">{t.app.disclaimer}</p>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-border bg-slate-50/70 px-5 py-4 sm:px-6">
          <button type="button" onClick={onClose} className="btn-secondary">
            {t.gamesHub.close}
          </button>
          {onPlay && (
            <button type="button" onClick={onPlay} className="btn-primary">
              {t.gamesHub.play}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
