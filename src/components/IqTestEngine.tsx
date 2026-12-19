import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Pause,
  Play,
  LogOut,
  Lightbulb,
  CheckCircle2,
  XCircle,
  RotateCcw,
  SkipForward,
  Flag,
} from 'lucide-react';
import type {
  IqAgeBand,
  IqMode,
  IqQuestion,
  IqQuestionAttempt,
} from '../types/iq';
import { getLocalizedIqPillarMeta } from '../services/iq/iqEngine';
import { MatrixCellSvg, MatrixGrid3x3, SpatialSpecSvg } from './IqVisuals';
import { WellnessDisclaimer } from './WellnessDisclaimer';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

interface IqTestEngineProps {
  mode: IqMode;
  ageBand: IqAgeBand;
  questions: IqQuestion[];
  strictTimerSec: number | null; // e.g., 1500 (25 min) for timed Full Baseline, null for untimed
  onComplete: (attempts: IqQuestionAttempt[]) => void;
  onExit: () => void;
}

export const IqTestEngine: React.FC<IqTestEngineProps> = ({
  mode,
  questions,
  strictTimerSec,
  onComplete,
  onExit,
}) => {
  const { locale, isHindi, t } = useLanguage();
  const isPractice = mode === 'practice' || mode === 'weak-spot';
  const total = questions.length;

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Array<number | null>>(() => Array(total).fill(null));
  const [bookmarks, setBookmarks] = useState<boolean[]>(() => Array(total).fill(false));
  const [reactionTimes, setReactionTimes] = useState<number[]>(() => Array(total).fill(0));
  const [paused, setPaused] = useState(false);
  const [timeLeftSec, setTimeLeftSec] = useState<number | null>(strictTimerSec);

  // Practice-mode interactive rule explanation state
  const [showExplanation, setShowExplanation] = useState(false);
  const [activeRowHighlight, setActiveRowHighlight] = useState<number | null>(0);

  // Memory-flash state for Reverse Digit Span items
  const [memoryRevealed, setMemoryRevealed] = useState(true);
  const [memoryCountdownPct, setMemoryCountdownPct] = useState(100);

  const qStartRef = useRef<number>(performance.now());
  const globalStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const completedRef = useRef(false);

  const currentQuestion = questions[index]!;
  const selectedOpt = answers[index] ?? null;
  const isBookmarked = bookmarks[index] ?? false;
  const pillarMeta = getLocalizedIqPillarMeta(currentQuestion.pillar, locale);

  const finishAssessment = useCallback(
    (finalAnswers: Array<number | null>, finalRts: number[], finalBookmarks: boolean[]) => {
      if (completedRef.current) return;
      completedRef.current = true;
      const attempts: IqQuestionAttempt[] = questions.map((q, i) => {
        const chosen = finalAnswers[i] ?? null;
        const rt = finalRts[i] && finalRts[i]! > 0 ? finalRts[i]! : 1500;
        return {
          question: q,
          selectedIndex: chosen,
          isCorrect: chosen === q.correctIndex,
          reactionMs: Math.max(250, Math.min(60000, Math.round(rt))),
          bookmarked: finalBookmarks[i] ?? false,
        };
      });
      audioService.play('complete');
      onComplete(attempts);
    },
    [onComplete, questions]
  );

  // Pause clock compensation
  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      const delta = performance.now() - pauseStartRef.current;
      qStartRef.current += delta;
      globalStartRef.current += delta;
      pauseStartRef.current = null;
    }
  }, [paused]);

  // Strict countdown timer (if enabled) driven by performance.now()
  useEffect(() => {
    if (strictTimerSec === null || paused || completedRef.current) return;
    let rafId = 0;
    let lastSec = strictTimerSec + 1;

    const tick = (now: number) => {
      const elapsedSec = (now - globalStartRef.current) / 1000;
      const rem = Math.max(0, Math.ceil(strictTimerSec - elapsedSec));
      if (rem !== lastSec) {
        lastSec = rem;
        setTimeLeftSec(rem);
      }
      if (rem <= 0) {
        finishAssessment(answers, reactionTimes, bookmarks);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [answers, bookmarks, finishAssessment, paused, reactionTimes, strictTimerSec]);

  // Memory-flash reveal timer for Reverse Digit Span questions
  useEffect(() => {
    if (currentQuestion.visual?.kind !== 'memory-flash') {
      setMemoryRevealed(false);
      return;
    }
    const revealMs = currentQuestion.visual.revealMs;
    setMemoryRevealed(true);
    setMemoryCountdownPct(100);
    const startTs = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      if (paused) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const elapsed = now - startTs;
      const pct = Math.max(0, Math.round((1 - elapsed / revealMs) * 100));
      setMemoryCountdownPct(pct);
      if (elapsed >= revealMs) {
        setMemoryRevealed(false);
        qStartRef.current = performance.now();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [currentQuestion.id, currentQuestion.visual, paused]);

  const navigateTo = useCallback(
    (nextIdx: number) => {
      if (nextIdx < 0 || nextIdx >= total) return;
      setIndex(nextIdx);
      setShowExplanation(false);
      setActiveRowHighlight(0);
      qStartRef.current = performance.now();
    },
    [total]
  );

  const handleSelectOption = useCallback(
    (optIdx: number) => {
      if (paused) return;
      if (currentQuestion.visual?.kind === 'memory-flash' && memoryRevealed) return;
      const rt = Math.max(250, Math.min(60000, Math.round(performance.now() - qStartRef.current)));

      setAnswers((prev) => {
        const next = [...prev];
        next[index] = optIdx;
        return next;
      });
      setReactionTimes((prev) => {
        const next = [...prev];
        next[index] = (next[index] ?? 0) > 0 ? next[index]! : rt;
        return next;
      });

      if (isPractice) {
        audioService.play(optIdx === currentQuestion.correctIndex ? 'correct' : 'wrong');
      } else {
        audioService.play('click');
      }
    },
    [currentQuestion.correctIndex, currentQuestion.visual?.kind, index, isPractice, memoryRevealed, paused]
  );

  const handleNextOrSubmit = useCallback(() => {
    audioService.play('click');
    if (index < total - 1) {
      navigateTo(index + 1);
    } else {
      finishAssessment(answers, reactionTimes, bookmarks);
    }
  }, [answers, bookmarks, finishAssessment, index, navigateTo, reactionTimes, total]);

  // Keyboard shortcuts: 1–6 select option, Enter next/submit, Escape pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        audioService.play('click');
        setPaused((p) => !p);
        return;
      }
      if (paused) return;
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= currentQuestion.options.length) {
        e.preventDefault();
        handleSelectOption(num - 1);
      } else if (e.key === 'Enter' && selectedOpt !== null) {
        e.preventDefault();
        handleNextOrSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentQuestion.options.length, handleNextOrSubmit, handleSelectOption, paused, selectedOpt]);

  const answeredCount = useMemo(() => answers.filter((a) => a !== null).length, [answers]);

  const formatClock = (sec: number): string => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const isVisualOptions = Boolean(
    currentQuestion.options[0]?.matrixCell || currentQuestion.options[0]?.spatialSpec
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-3 py-4 sm:px-6 sm:py-6 space-y-4">
      {/* Top Assessment HUD */}
      <div className="bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${pillarMeta.badge}`}>
              {pillarMeta.label}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700">
              Q{index + 1} / {total} · L{currentQuestion.level}
            </span>
            {timeLeftSec !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                  timeLeftSec <= 120
                    ? 'bg-rose-100 text-rose-800'
                    : 'bg-secondary-50 text-secondary-800'
                }`}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {formatClock(timeLeftSec)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                setBookmarks((prev) => {
                  const next = [...prev];
                  next[index] = !next[index];
                  return next;
                });
              }}
              aria-pressed={isBookmarked}
              className={`inline-flex min-h-[40px] items-center gap-1 rounded-xl border px-3 text-xs font-bold transition-colors ${
                isBookmarked
                  ? 'border-amber-300 bg-amber-50 text-amber-800'
                  : 'border-border bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {isBookmarked ? (isHindi ? 'बुकमार्क किया' : 'Bookmarked') : isHindi ? 'बुकमार्क' : 'Bookmark'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                setPaused((p) => !p);
              }}
              className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs"
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isHindi ? 'रोकें' : 'Pause'}</span>
            </button>
          </div>
        </div>

        {/* Question Navigator Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {questions.map((q, i) => {
            const isCurr = i === index;
            const isAns = answers[i] !== null;
            const isBk = bookmarks[i];
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => navigateTo(i)}
                aria-label={`Jump to question ${i + 1}${isAns ? ', answered' : ''}${isBk ? ', bookmarked' : ''}`}
                className={`relative flex h-8 min-w-[32px] shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold transition-all ${
                  isCurr
                    ? 'bg-secondary-600 text-white shadow-xs'
                    : isAns
                      ? 'bg-teal-100 text-teal-900 border border-teal-300'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {i + 1}
                {isBk && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-amber-500 border border-white"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Question Stage */}
      <div className="relative bg-card p-5 sm:p-7 space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-ink leading-snug">
            {currentQuestion.prompt}
          </h2>
          {currentQuestion.subPrompt && (
            <p className="text-xs sm:text-sm text-slate-600">{currentQuestion.subPrompt}</p>
          )}
        </div>

        {/* Visual Stimulus Block */}
        {currentQuestion.visual?.kind === 'matrix' && (
          <MatrixGrid3x3
            cells={currentQuestion.visual.cells}
            highlightRow={showExplanation ? activeRowHighlight : null}
            rowNotes={currentQuestion.explanation.rowHighlights}
            filledAnswer={
              showExplanation
                ? currentQuestion.options[currentQuestion.correctIndex]?.matrixCell ?? null
                : null
            }
          />
        )}

        {currentQuestion.visual?.kind === 'sequence' && (
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3 rounded-2xl border border-border bg-slate-50 p-5">
            {currentQuestion.visual.tokens.map((tok, i) => {
              const isMissing = tok === '?';
              const isHi = currentQuestion.visual?.kind === 'sequence' && currentQuestion.visual.highlightIndices?.includes(i);
              return (
                <span
                  key={i}
                  className={`flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border-2 px-3 font-mono text-lg sm:text-xl font-extrabold ${
                    isMissing
                      ? 'border-dashed border-secondary-400 bg-secondary-50 text-secondary-700'
                      : isHi
                        ? 'border-primary-300 bg-primary-50 text-primary-900'
                        : 'border-slate-200 bg-white text-ink'
                  }`}
                >
                  {tok}
                </span>
              );
            })}
          </div>
        )}

        {currentQuestion.visual?.kind === 'spatial-reference' && (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
            <span className="mb-2 text-[11px] font-bold uppercase tracking-wider text-secondary-700">
              {currentQuestion.visual.spec.variant === 'paper-fold'
                ? isHindi
                  ? 'मुड़ा और छिद्रित कागज़'
                  : 'Folded & Punched Sheet'
                : isHindi
                  ? 'संदर्भ आकृति'
                  : 'Reference Block'}
            </span>
            <SpatialSpecSvg spec={currentQuestion.visual.spec} size={132} />
          </div>
        )}

        {currentQuestion.visual?.kind === 'memory-flash' && (
          <div className="rounded-2xl border-2 border-amber-200 bg-amber-50/50 p-5 text-center space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-900">
              {currentQuestion.visual.instruction}
            </p>
            {memoryRevealed ? (
              <>
                <p className="font-mono text-3xl sm:text-4xl font-black tracking-[0.22em] text-ink select-none">
                  {currentQuestion.visual.sequence}
                </p>
                <div className="mx-auto h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-amber-200">
                  <div
                    className="h-full bg-amber-600"
                    style={{ width: `${memoryCountdownPct}%` }}
                  />
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-sm font-bold text-slate-600">
                  {isHindi
                    ? 'क्रम छिपा दिया गया है — नीचे ठीक उल्टा क्रम चुनें'
                    : 'Sequence hidden — select the exact REVERSE order below'}
                </p>
                {isPractice && (
                  <button
                    type="button"
                    onClick={() => {
                      setMemoryRevealed(true);
                      window.setTimeout(() => setMemoryRevealed(false), 1800);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 text-xs font-bold text-amber-900"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    {isHindi ? 'फिर से देखें (अभ्यास)' : 'Replay Flash (Practice)'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {currentQuestion.visual?.kind === 'pattern-scan' && (
          <div className="rounded-2xl border border-secondary-200 bg-secondary-50/50 p-5 space-y-3 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-secondary-800">
              {isHindi ? 'सक्रिय नियम:' : 'Active Rule:'} {currentQuestion.visual.ruleText}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {currentQuestion.visual.sourceTokens.map((tok, i) => (
                <span
                  key={i}
                  className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-secondary-300 bg-white font-mono text-xl font-black text-ink"
                >
                  {tok}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 6 Unique Answer Options (1–6 Keyboard Hotkeys + >=48px Touch Targets) */}
        <div
          className={`grid gap-2.5 sm:gap-3 ${
            isVisualOptions ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {currentQuestion.options.map((opt, idx) => {
            const isSelected = selectedOpt === idx;
            const showPracticeResult = isPractice && selectedOpt !== null;
            const isCorrectOpt = idx === currentQuestion.correctIndex;

            let borderStyle = 'border-slate-200 bg-white hover:border-secondary-400 hover:bg-slate-50';
            if (showPracticeResult && isCorrectOpt) {
              borderStyle = 'border-teal-500 bg-teal-50 ring-2 ring-teal-200';
            } else if (showPracticeResult && isSelected && !isCorrectOpt) {
              borderStyle = 'border-rose-500 bg-rose-50';
            } else if (isSelected) {
              borderStyle = 'border-secondary-600 bg-secondary-50 ring-2 ring-secondary-200';
            }

            const disabled =
              paused || (currentQuestion.visual?.kind === 'memory-flash' && memoryRevealed);

            return (
              <button
                key={opt.id}
                type="button"
                disabled={disabled}
                onClick={() => handleSelectOption(idx)}
                className={`relative flex min-h-[54px] items-center justify-between gap-3 rounded-2xl border-2 p-3 text-left transition-all disabled:opacity-50 ${borderStyle} ${
                  isVisualOptions ? 'flex-col justify-center py-3' : 'px-4'
                }`}
              >
                {opt.matrixCell ? (
                  <MatrixCellSvg spec={opt.matrixCell} size={76} />
                ) : opt.spatialSpec ? (
                  <SpatialSpecSvg spec={opt.spatialSpec} size={86} />
                ) : (
                  <span className="text-sm sm:text-base font-bold text-ink leading-snug">
                    {opt.label}
                  </span>
                )}

                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-600 shrink-0">
                  {opt.id} · {idx + 1}
                  {showPracticeResult && isCorrectOpt && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  )}
                  {showPracticeResult && isSelected && !isCorrectOpt && (
                    <XCircle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive "Explain the Rule" Panel in Practice Lab */}
        {isPractice && selectedOpt !== null && (
          <div className="space-y-3 pt-1">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                setShowExplanation((s) => !s);
              }}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-secondary-200 bg-secondary-50 px-4 text-xs font-bold text-secondary-800 hover:bg-secondary-100"
            >
              <Lightbulb className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>{showExplanation ? t.iqLab.hideRule : t.iqLab.explainRule}</span>
            </button>

            {showExplanation && (
              <div className="rounded-2xl border border-secondary-200 bg-secondary-50/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-secondary-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {currentQuestion.explanation.ruleFamily}
                  </span>
                  {currentQuestion.visual?.kind === 'matrix' &&
                    currentQuestion.explanation.rowHighlights && (
                      <div className="inline-flex items-center gap-1">
                        {[0, 1, 2].map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setActiveRowHighlight(r)}
                            className={`min-h-[30px] rounded-lg px-2.5 text-[11px] font-bold ${
                              activeRowHighlight === r
                                ? 'bg-secondary-600 text-white'
                                : 'bg-white border border-secondary-200 text-secondary-800'
                            }`}
                          >
                            {isHindi ? `पंक्ति ${r + 1}` : `Row ${r + 1}`}
                          </button>
                        ))}
                      </div>
                    )}
                </div>
                <p className="text-sm font-bold text-ink">{currentQuestion.explanation.summary}</p>
                <ol className="space-y-1.5 text-xs text-slate-700 list-decimal list-inside">
                  {currentQuestion.explanation.steps.map((step, i) => (
                    <li key={i} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}

        {/* Bottom Navigation Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-border">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => navigateTo(index - 1)}
            className="btn-secondary min-h-[46px] px-4"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            <span>{isHindi ? 'पिछला' : 'Previous'}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {index < total - 1 && selectedOpt === null && (
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  navigateTo(index + 1);
                }}
                className="btn-secondary min-h-[46px] px-4 text-sm"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                <span>{isHindi ? 'छोड़ें' : 'Skip'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleNextOrSubmit}
              className="btn-indigo min-h-[46px] px-6"
            >
              {index < total - 1 ? (
                <>
                  <span>{isHindi ? 'अगला प्रश्न' : 'Next Question'}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  <Flag className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isHindi
                      ? `समाप्त और परिणाम देखें (${answeredCount}/${total})`
                      : `Finish & Score (${answeredCount}/${total})`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        <WellnessDisclaimer variant="inline" />

        {/* Pause Overlay */}
        {paused && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-slate-900/65 p-4 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-labelledby="iq-pause-title"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-elevated space-y-4">
              <h2 id="iq-pause-title" className="text-xl font-bold text-ink">
                {isHindi ? 'परीक्षा रुकी हुई है' : 'Assessment Paused'}
              </h2>
              <p className="text-sm text-slate-600">
                {isHindi
                  ? `रुकने के दौरान आपका टाइमर बंद है। (${answeredCount}/${total} उत्तर दिए गए)`
                  : `Your question timer is suspended while paused. (${answeredCount}/${total} answered)`}
              </p>
              <div className="flex flex-col gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setPaused(false);
                  }}
                  className="btn-indigo w-full"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  {isHindi ? 'परीक्षा जारी रखें' : 'Resume Assessment'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    onExit();
                  }}
                  className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  {isHindi ? 'IQ लैब पर वापस जाएं' : 'Exit to IQ Lab'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
