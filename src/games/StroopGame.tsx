import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getStroopConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';
import { useLanguage } from '../context/LanguageContext';

interface StroopColor {
  id: 'teal' | 'indigo' | 'crimson' | 'amber';
  word: string;
  wordHi: string;
  hex: string;
  hotkey: string;
  shape: '●' | '■' | '▲' | '◆';
  code: string;
}

const COLORS: StroopColor[] = [
  { id: 'teal', word: 'GREEN', wordHi: 'हरा', hex: '#0D9488', hotkey: '1', shape: '●', code: 'GR' },
  { id: 'indigo', word: 'BLUE', wordHi: 'नीला', hex: '#4F46E5', hotkey: '2', shape: '■', code: 'BL' },
  { id: 'crimson', word: 'RED', wordHi: 'लाल', hex: '#DC2626', hotkey: '3', shape: '▲', code: 'RD' },
  { id: 'amber', word: 'YELLOW', wordHi: 'पीला', hex: '#D97706', hotkey: '4', shape: '◆', code: 'YL' },
];

interface StroopTrial {
  wordColor: StroopColor;
  inkColor: StroopColor;
  distractorColor: StroopColor;
  incongruent: boolean;
}

function nextTrial(incongruentRatio: number): StroopTrial {
  const inkColor = COLORS[Math.floor(Math.random() * COLORS.length)]!;
  const isIncongruent = Math.random() < incongruentRatio;
  let wordColor = inkColor;
  if (isIncongruent) {
    const others = COLORS.filter((c) => c.id !== inkColor.id);
    wordColor = others[Math.floor(Math.random() * others.length)]!;
  }
  const distOthers = COLORS.filter((c) => c.id !== inkColor.id);
  const distractorColor = distOthers[Math.floor(Math.random() * distOthers.length)]!;
  return { wordColor, inkColor, distractorColor, incongruent: isIncongruent };
}

export const StroopGame: React.FC<GameProps> = ({
  level,
  paused,
  colorBlindMode,
  onHudUpdate,
  onComplete,
}) => {
  const { isHindi } = useLanguage();
  const colorLabel = useCallback((c: StroopColor) => (isHindi ? c.wordHi : c.word), [isHindi]);
  const cfg = useMemo(() => getStroopConfig(level), [level]);
  const [trialIndex, setTrialIndex] = useState(0);
  const [trial, setTrial] = useState<StroopTrial>(() => nextTrial(cfg.incongruentRatio));
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [locked, setLocked] = useState(false);
  const [timeRatio, setTimeRatio] = useState(1);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const omissionErrorsRef = useRef(0);
  const incongruentCorrectRef = useRef(0);
  const incongruentTotalRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const trialStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((trialIndex / cfg.totalTrials) * 100),
      progressLabel: `${isHindi ? 'प्रश्न' : 'Trial'} ${Math.min(trialIndex + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [trialIndex, cfg.totalTrials, isHindi, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      trialStartRef.current += performance.now() - pauseStartRef.current;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const proceedNext = useCallback(
    (nextIdx: number) => {
      const waitStart = performance.now();
      const wait = (now: number) => {
        if (now - waitStart >= 340) {
          if (nextIdx >= cfg.totalTrials) {
            finishedRef.current = true;
            const accuracy = Math.round((correctRef.current / cfg.totalTrials) * 100);
            const avgReactionMs =
              reactionsRef.current.length > 0
                ? Math.round(
                    reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length
                  )
                : cfg.timeoutMs;
            const rtVariabilityMs = computeStdDev(reactionsRef.current);
            const incAcc =
              incongruentTotalRef.current > 0
                ? `${Math.round((incongruentCorrectRef.current / incongruentTotalRef.current) * 100)}%`
                : '—';

            onComplete({
              score: scoreRef.current,
              accuracy,
              avgReactionMs,
              rtVariabilityMs,
              omissionErrors: omissionErrorsRef.current,
              commissionErrors: commissionErrorsRef.current,
              trialsCompleted: cfg.totalTrials,
              correctCount: correctRef.current,
              meta: {
                'Conflict Rate': `${Math.round(cfg.incongruentRatio * 100)}%`,
                'Time Limit': `${cfg.timeoutMs} ms`,
                'Incongruent Acc': incAcc,
              },
            });
            return;
          }
          setTrialIndex(nextIdx);
          setTrial(nextTrial(cfg.incongruentRatio));
          setFeedback(null);
          setLocked(false);
          setTimeRatio(1);
          trialStartRef.current = performance.now();
          return;
        }
        window.requestAnimationFrame(wait);
      };
      window.requestAnimationFrame(wait);
    },
    [cfg, onComplete]
  );

  // Per-trial timeout timer (omission error on timeout!)
  useEffect(() => {
    if (paused || locked || finishedRef.current) return;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - trialStartRef.current;
      const remaining = Math.max(0, 1 - elapsed / cfg.timeoutMs);
      setTimeRatio(remaining);

      if (elapsed >= cfg.timeoutMs) {
        setLocked(true);
        audioService.play('wrong');
        omissionErrorsRef.current += 1;
        if (trial.incongruent) incongruentTotalRef.current += 1;
        streakRef.current = 0;
        setFeedback({
          ok: false,
          msg: isHindi
            ? `समय समाप्त — स्याही का रंग ${colorLabel(trial.inkColor)} था`
            : `Timeout (${cfg.timeoutMs}ms) — Ink was ${colorLabel(trial.inkColor)}`,
        });
        const nextIdx = trialIndex + 1;
        onHudUpdate({
          progress: Math.round((nextIdx / cfg.totalTrials) * 100),
          progressLabel: `${isHindi ? 'प्रश्न' : 'Trial'} ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
          score: scoreRef.current,
          streak: streakRef.current,
        });
        proceedNext(nextIdx);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg.timeoutMs, cfg.totalTrials, locked, onHudUpdate, paused, proceedNext, trial, trialIndex]);

  const handleSelect = useCallback(
    (chosen: StroopColor) => {
      if (paused || locked || finishedRef.current) return;
      setLocked(true);

      const rt = Math.max(90, Math.round(performance.now() - trialStartRef.current));
      reactionsRef.current.push(rt);
      if (trial.incongruent) incongruentTotalRef.current += 1;

      const isCorrect = chosen.id === trial.inkColor.id;
      if (isCorrect) {
        audioService.play('correct');
        correctRef.current += 1;
        if (trial.incongruent) incongruentCorrectRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round((cfg.timeoutMs - rt) / 24));
        scoreRef.current += 100 + level * 14 + speedBonus + Math.min(60, streakRef.current * 5);
        setFeedback({ ok: true, msg: `${rt} ms` });
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        setFeedback({
          ok: false,
          msg: isHindi
            ? `स्याही का रंग ${colorLabel(trial.inkColor)} था`
            : `Ink was ${colorLabel(trial.inkColor)}`,
        });
      }

      const nextIdx = trialIndex + 1;
      onHudUpdate({
        progress: Math.round((nextIdx / cfg.totalTrials) * 100),
        progressLabel: `${isHindi ? 'प्रश्न' : 'Trial'} ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
        score: scoreRef.current,
        streak: streakRef.current,
      });
      proceedNext(nextIdx);
    },
    [cfg.timeoutMs, cfg.totalTrials, level, locked, onHudUpdate, paused, proceedNext, trial, trialIndex]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || locked) return;
      const matched = COLORS.find((c) => c.hotkey === e.key);
      if (matched) {
        e.preventDefault();
        handleSelect(matched);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSelect, locked, paused]);

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500 text-center">
          {isHindi
            ? 'स्याही का रंग चुनें (लिखे शब्द को नज़रअंदाज़ करें)'
            : 'Select the INK COLOR (Ignore the Word)'}
        </p>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">
          {(cfg.timeoutMs / 1000).toFixed(1)}s {isHindi ? 'समय' : 'window'}
        </span>
      </div>

      {/* Stimulus Card with Timeout Bar + Optional Interference Distractors at L5+ */}
      <div className="relative flex min-h-[158px] w-full max-w-md flex-col items-center justify-center rounded-3xl border-2 border-border bg-slate-50 px-6 py-8 overflow-hidden">
        {cfg.distractorFlankers && (
          <div
            aria-hidden="true"
            className="mb-1.5 flex items-center gap-6 text-[11px] font-extrabold uppercase tracking-widest opacity-40 select-none"
            style={{ color: trial.distractorColor.hex }}
          >
            <span>{colorLabel(trial.distractorColor)}</span>
            <span>{colorLabel(trial.wordColor)}</span>
          </div>
        )}

        <div className="flex items-center gap-3">
          {colorBlindMode && (
            <span
              className="text-3xl font-bold"
              style={{ color: trial.inkColor.hex }}
              aria-label={`Color-blind ink shape cue ${trial.inkColor.shape}`}
            >
              {trial.inkColor.shape}
            </span>
          )}
          <span
            className="text-4xl sm:text-5xl font-black tracking-wide select-none leading-snug"
            style={{ color: trial.inkColor.hex }}
          >
            {colorLabel(trial.wordColor)}
          </span>
          {colorBlindMode && (
            <span
              className="text-3xl font-bold"
              style={{ color: trial.inkColor.hex }}
              aria-hidden="true"
            >
              {trial.inkColor.shape}
            </span>
          )}
        </div>

        {colorBlindMode && (
          <p className="mt-2 text-xs text-slate-500">
            {isHindi
              ? `रंग-पहचान संकेत: बाहरी आकार (${trial.inkColor.shape}) मिलाएं`
              : `Color-blind cue: Match the outer shape symbol (${trial.inkColor.shape})`}
          </p>
        )}

        {/* Per-trial countdown bar */}
        <div className="absolute bottom-2.5 left-4 right-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className={`h-full ${timeRatio < 0.3 ? 'bg-rose-500' : 'bg-primary-600'}`}
            style={{ width: `${Math.round(timeRatio * 100)}%` }}
          />
        </div>
      </div>

      <div className="h-6 text-center">
        {feedback && (
          <span className={`font-mono text-sm font-bold ${feedback.ok ? 'text-teal-700' : 'text-rose-600'}`}>
            {feedback.msg}
          </span>
        )}
      </div>

      <div className="grid w-full max-w-lg grid-cols-2 gap-3">
        {COLORS.map((color) => (
          <button
            key={color.id}
            type="button"
            disabled={paused || locked}
            onClick={() => handleSelect(color)}
            className="flex min-h-[58px] items-center justify-between rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 text-left font-bold text-ink shadow-xs hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] transition-all"
          >
            <span className="flex items-center gap-2.5">
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold text-white"
                style={{ backgroundColor: color.hex }}
                aria-hidden="true"
              >
                {color.shape}
              </span>
              <span>
                {colorLabel(color)}
                {colorBlindMode ? ` (${color.code})` : ''}
              </span>
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
              {color.hotkey}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
