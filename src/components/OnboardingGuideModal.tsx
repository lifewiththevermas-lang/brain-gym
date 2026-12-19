import React, { useEffect, useState } from 'react';
import {
  Brain,
  Sparkles,
  TrendingUp,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Play,
  X,
  Eye,
  Zap,
  Shuffle,
  Compass,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { PILLAR_COLORS, PILLAR_ORDER } from '../services/gameRegistry';
import type { Pillar } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { WellnessDisclaimer } from './WellnessDisclaimer';

interface OnboardingGuideModalProps {
  open: boolean;
  onClose: () => void;
  onStartFirstSession: () => void;
}

const STEP_ICONS = [Brain, Sparkles, TrendingUp, ShieldCheck];

const PILLAR_ICONS: Record<Pillar, React.ComponentType<{ className?: string }>> = {
  memory: Brain,
  attention: Eye,
  speed: Zap,
  flexibility: Shuffle,
  spatial: Compass,
};

export const OnboardingGuideModal: React.FC<OnboardingGuideModalProps> = ({
  open,
  onClose,
  onStartFirstSession,
}) => {
  const { t, isHindi } = useLanguage();
  const [step, setStep] = useState(0);
  const steps = t.onboarding.steps;
  const totalSteps = steps.length;

  // Reset to step 0 whenever reopened
  useEffect(() => {
    if (open) {
      setStep(0);
    }
  }, [open]);

  // Keyboard navigation: Escape to close, ArrowLeft / ArrowRight to navigate
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioService.play('click');
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStep((prev) => {
          if (prev < totalSteps - 1) {
            audioService.play('click');
            return prev + 1;
          }
          return prev;
        });
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStep((prev) => {
          if (prev > 0) {
            audioService.play('click');
            return prev - 1;
          }
          return prev;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, totalSteps]);

  if (!open) return null;

  const current = steps[step]!;
  const StepIcon = STEP_ICONS[step] ?? Brain;
  const isFirst = step === 0;
  const isLast = step === totalSteps - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/55 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] sm:p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-guide-title"
      aria-describedby="onboarding-guide-desc"
      onClick={() => {
        audioService.play('click');
        onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border border-border bg-white shadow-elevated flex flex-col my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <StepIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold uppercase tracking-wider text-primary-700">
              {t.onboarding.stepCounter} {step + 1} / {totalSteps}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onClose();
              }}
              className="min-h-[40px] rounded-xl px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-ink"
            >
              {t.onboarding.skipBtn}
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onClose();
              }}
              aria-label="Close User Guide"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-border text-slate-500 hover:bg-slate-100 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="space-y-2">
            <span className="inline-flex items-center rounded-full bg-secondary-50 border border-secondary-100 px-3 py-0.5 text-xs font-bold text-secondary-700">
              {current.badge}
            </span>
            <h2 id="onboarding-guide-title" className="text-xl sm:text-2xl font-extrabold text-ink leading-tight">
              {current.title}
            </h2>
            <p id="onboarding-guide-desc" className="text-sm text-slate-600 leading-relaxed">
              {current.body}
            </p>
          </div>

          {/* Step-Specific Visual Highlight */}
          {step === 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PILLAR_ORDER.map((pillar) => {
                const PIcon = PILLAR_ICONS[pillar];
                const colors = PILLAR_COLORS[pillar];
                return (
                  <div
                    key={pillar}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-slate-50/80 px-3 py-2.5"
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${colors.bg} ${colors.text}`}>
                      <PIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">{t.pillars[pillar]}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {t.pillarDescriptions[pillar]}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {step === 1 && (
            <div className="rounded-2xl border border-primary-200 bg-primary-50/60 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-primary-800">
                {isHindi ? 'रोज़ का 5-मिनट मिक्स कैसे काम करता है' : 'How Your 5-Min Mix Works'}
              </p>
              <div className="grid grid-cols-3 gap-2 text-center">
                {(isHindi ? ['खेल 1', 'खेल 2', 'खेल 3'] : ['Game 1', 'Game 2', 'Game 3']).map(
                  (label, idx) => (
                    <div
                      key={label}
                      className="rounded-xl border border-primary-200/80 bg-white px-2 py-2.5"
                    >
                      <p className="font-mono text-xs font-extrabold text-primary-700">{label}</p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {isHindi
                          ? idx === 0
                            ? 'कम खेला गया'
                            : idx === 1
                              ? 'सुधार का हिस्सा'
                              : 'संतुलन अभ्यास'
                          : idx === 0
                            ? 'Least Played'
                            : idx === 1
                              ? 'Growth Focus'
                              : 'Balance Pillar'}
                      </p>
                    </div>
                  )
                )}
              </div>
              <p className="text-xs text-primary-900/85">
                {isHindi
                  ? 'हर खेल लगभग 60–90 सेकंड चलता है और हर खेल से पहले आसान निर्देश मिलते हैं।'
                  : 'Each exercise runs ~60–90 seconds with built-in rest briefings and instant transitions.'}
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-border bg-slate-50 p-3 text-center">
                <p className="font-mono text-base font-extrabold text-secondary-700">
                  {isHindi ? '3 अभ्यास' : '3 Sessions'}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-600">
                  {isHindi ? 'बेसलाइन सेट करें' : 'Lock Personal Baseline'}
                </p>
              </div>
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-center">
                <p className="font-mono text-base font-extrabold text-teal-800">
                  {isHindi ? '≥ 85% सही' : '≥ 85% Acc'}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-teal-900">
                  {isHindi ? 'लेवल +1 बढ़ेगा' : 'Adaptive Level +1'}
                </p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-center">
                <p className="font-mono text-base font-extrabold text-amber-800">
                  {isHindi ? '< 60% सही' : '< 60% Acc'}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-amber-900">
                  {isHindi ? 'लेवल −1 आसान होगा' : 'Adaptive Level −1'}
                </p>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 text-xs text-teal-900">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                <p className="leading-relaxed">
                  {isHindi ? (
                    <>
                      <strong>एक डिवाइस, कई छात्र:</strong> सेटिंग्स से कभी भी भाषा बदलें, कक्षा कोड से जुड़ें या PDF रिपोर्ट डाउनलोड करें।
                    </>
                  ) : (
                    <>
                      <strong>Multi-Profile Ready:</strong> Switch between Personal, Family, or Guest
                      profiles anytime in Settings, and export a printable PDF Cognitive Wellness
                      Snapshot from Analytics.
                    </>
                  )}
                </p>
              </div>
              <WellnessDisclaimer variant="card" />
            </div>
          )}

          {/* Progress Dots */}
          <div className="flex items-center justify-center gap-2 pt-1" role="tablist" aria-label="Guide steps">
            {steps.map((s, idx) => (
              <button
                key={s.badge}
                type="button"
                role="tab"
                aria-selected={idx === step}
                aria-label={`Go to step ${idx + 1}: ${s.badge}`}
                onClick={() => {
                  audioService.play('click');
                  setStep(idx);
                }}
                className={`h-2.5 rounded-full transition-all ${
                  idx === step ? 'w-7 bg-primary-600' : 'w-2.5 bg-slate-300 hover:bg-slate-400'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-border bg-slate-50/80 px-5 py-4">
          <button
            type="button"
            disabled={isFirst}
            onClick={() => {
              audioService.play('click');
              setStep((prev) => Math.max(0, prev - 1));
            }}
            className="btn-secondary min-h-[44px] px-4 py-2 text-sm"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t.onboarding.backBtn}</span>
          </button>

          {!isLast ? (
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                setStep((prev) => Math.min(totalSteps - 1, prev + 1));
              }}
              className="btn-primary min-h-[44px] px-5 py-2 text-sm"
              autoFocus
            >
              <span>{t.onboarding.nextBtn}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onStartFirstSession();
              }}
              className="btn-primary min-h-[44px] px-5 py-2 text-sm"
              autoFocus
            >
              <Play className="h-4 w-4" aria-hidden="true" />
              <span>{t.onboarding.startBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
