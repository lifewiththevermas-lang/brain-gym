import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getNBackConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

interface StimulusItem {
  id: string;
  shape: 'circle' | 'square' | 'triangle' | 'diamond';
  colorKey: 'teal' | 'indigo' | 'amber' | 'rose';
  hex: string;
  label: string;
  code: string;
}

const STIMULI: StimulusItem[] = [
  { id: 'teal-circle', shape: 'circle', colorKey: 'teal', hex: '#0D9488', label: 'Teal Circle', code: 'TC' },
  { id: 'indigo-square', shape: 'square', colorKey: 'indigo', hex: '#4F46E5', label: 'Indigo Square', code: 'IS' },
  { id: 'amber-triangle', shape: 'triangle', colorKey: 'amber', hex: '#D97706', label: 'Amber Triangle', code: 'AT' },
  { id: 'rose-diamond', shape: 'diamond', colorKey: 'rose', hex: '#E11D48', label: 'Rose Diamond', code: 'RD' },
];

function buildStream(n: number, scorableCount: number, matchRate: number, lureRate: number): StimulusItem[] {
  const total = n + scorableCount;
  const items: StimulusItem[] = [];

  for (let i = 0; i < total; i++) {
    if (i < n) {
      items.push(STIMULI[Math.floor(Math.random() * STIMULI.length)]!);
      continue;
    }

    const targetItem = items[i - n]!;
    const roll = Math.random();

    if (roll < matchRate) {
      items.push(targetItem);
    } else if (roll < matchRate + lureRate) {
      // Clinical lure: matches N-1 or N+1 (adjacent lag) without matching exact N!
      const lureCandidates: StimulusItem[] = [];
      if (i - (n - 1) >= 0 && n > 1) {
        const cand = items[i - (n - 1)]!;
        if (cand.id !== targetItem.id) lureCandidates.push(cand);
      }
      if (i - (n + 1) >= 0) {
        const cand = items[i - (n + 1)]!;
        if (cand.id !== targetItem.id) lureCandidates.push(cand);
      }
      if (lureCandidates.length > 0) {
        items.push(lureCandidates[Math.floor(Math.random() * lureCandidates.length)]!);
      } else {
        const alts = STIMULI.filter((s) => s.id !== targetItem.id);
        items.push(alts[Math.floor(Math.random() * alts.length)]!);
      }
    } else {
      const alts = STIMULI.filter((s) => s.id !== targetItem.id);
      items.push(alts[Math.floor(Math.random() * alts.length)]!);
    }
  }
  return items;
}

const ShapeGraphic: React.FC<{ item: StimulusItem; size?: number }> = ({ item, size = 104 }) => (
  <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
    {item.shape === 'circle' && <circle cx="50" cy="50" r="38" fill={item.hex} />}
    {item.shape === 'square' && <rect x="16" y="16" width="68" height="68" rx="12" fill={item.hex} />}
    {item.shape === 'triangle' && <polygon points="50,12 88,84 12,84" fill={item.hex} />}
    {item.shape === 'diamond' && <polygon points="50,10 90,50 50,90 10,50" fill={item.hex} />}
  </svg>
);

export const NBackGame: React.FC<GameProps> = ({
  level,
  paused,
  colorBlindMode,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getNBackConfig(level), [level]);
  const stream = useMemo(
    () => buildStream(cfg.n, cfg.scorableCount, cfg.matchRate, cfg.lureRate),
    [cfg.n, cfg.scorableCount, cfg.matchRate, cfg.lureRate]
  );

  const [index, setIndex] = useState(0);
  const [responded, setResponded] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; label: string } | null>(null);
  const [elapsedRatio, setElapsedRatio] = useState(0);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const trialsRef = useRef(0);
  const hitsRef = useRef(0);
  const commissionErrorsRef = useRef(0); // False alarms
  const omissionErrorsRef = useRef(0); // Missed matches / timeouts
  const reactionsRef = useRef<number[]>([]);
  const trialStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const currentItem = stream[index]!;
  const isWarmup = index < cfg.n;
  const isTrueMatch = !isWarmup && currentItem.id === stream[index - cfg.n]!.id;

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const total = Math.max(1, trialsRef.current);
    const accuracy = Math.round((correctRef.current / total) * 100);
    const avgReactionMs =
      reactionsRef.current.length > 0
        ? Math.round(
            reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length
          )
        : cfg.expectedRtMs;
    const rtVariabilityMs = computeStdDev(reactionsRef.current);

    onHudUpdate({
      progress: 100,
      progressLabel: `${cfg.scorableCount}/${cfg.scorableCount}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });

    onComplete({
      score: scoreRef.current,
      accuracy,
      avgReactionMs,
      rtVariabilityMs,
      omissionErrors: omissionErrorsRef.current,
      commissionErrors: commissionErrorsRef.current,
      trialsCompleted: total,
      correctCount: correctRef.current,
      meta: {
        Mode: `${cfg.n}-Back`,
        ISI: `${cfg.stimulusIntervalMs} ms`,
        'Lure Rate': `${Math.round(cfg.lureRate * 100)}%`,
        Hits: hitsRef.current,
      },
    });
  }, [cfg, onComplete, onHudUpdate]);

  const advanceTrial = useCallback(() => {
    setResponded(false);
    setFeedback(null);
    setElapsedRatio(0);
    setIndex((prev) => {
      const next = prev + 1;
      if (next >= stream.length) {
        finishGame();
        return prev;
      }
      trialStartRef.current = performance.now();
      return next;
    });
  }, [finishGame, stream.length]);

  const submitAnswer = useCallback(
    (choseMatch: boolean) => {
      if (paused || isWarmup || responded || finishedRef.current) return;
      setResponded(true);
      const rt = Math.max(90, Math.round(performance.now() - trialStartRef.current));
      reactionsRef.current.push(rt);
      trialsRef.current += 1;

      const correct = choseMatch === isTrueMatch;
      if (correct) {
        audioService.play('correct');
        correctRef.current += 1;
        if (choseMatch) hitsRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round((cfg.stimulusIntervalMs - rt) / 35));
        scoreRef.current += 110 + level * 15 + speedBonus + Math.min(60, streakRef.current * 5);
        setFeedback({ ok: true, label: choseMatch ? `Match confirmed (${rt} ms)` : `Clean rejection (${rt} ms)` });
      } else {
        audioService.play('wrong');
        if (choseMatch && !isTrueMatch) {
          commissionErrorsRef.current += 1;
        } else {
          omissionErrorsRef.current += 1;
        }
        streakRef.current = 0;
        setFeedback({
          ok: false,
          label: isTrueMatch ? `Missed ${cfg.n}-Back match` : 'Lure / Non-match false alarm',
        });
      }

      onHudUpdate({
        progress: Math.round((trialsRef.current / cfg.scorableCount) * 100),
        progressLabel: `${trialsRef.current}/${cfg.scorableCount}`,
        score: scoreRef.current,
        streak: streakRef.current,
      });
    },
    [cfg.n, cfg.scorableCount, cfg.stimulusIntervalMs, isTrueMatch, isWarmup, level, onHudUpdate, paused, responded]
  );

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      const delta = performance.now() - pauseStartRef.current;
      trialStartRef.current += delta;
      pauseStartRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    if (paused || finishedRef.current) return;
    const duration = isWarmup ? Math.min(1800, cfg.stimulusIntervalMs) : responded ? 480 : cfg.stimulusIntervalMs;
    const phaseStart = responded ? performance.now() : trialStartRef.current;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - phaseStart;
      if (!responded) {
        setElapsedRatio(Math.min(1, elapsed / duration));
      }
      if (elapsed >= duration) {
        if (!isWarmup && !responded) {
          trialsRef.current += 1;
          if (!isTrueMatch) {
            correctRef.current += 1;
            scoreRef.current += 75;
            streakRef.current += 1;
          } else {
            audioService.play('wrong');
            omissionErrorsRef.current += 1;
            streakRef.current = 0;
          }
          onHudUpdate({
            progress: Math.round((trialsRef.current / cfg.scorableCount) * 100),
            progressLabel: `${trialsRef.current}/${cfg.scorableCount}`,
            score: scoreRef.current,
            streak: streakRef.current,
          });
        }
        advanceTrial();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [advanceTrial, cfg.scorableCount, cfg.stimulusIntervalMs, index, isTrueMatch, isWarmup, onHudUpdate, paused, responded]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || isWarmup || responded) return;
      if (e.key === ' ' || e.key === '1' || e.key === 'ArrowLeft') {
        e.preventDefault();
        submitAnswer(true);
      } else if (e.key === '2' || e.key === 'ArrowRight') {
        e.preventDefault();
        submitAnswer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isWarmup, paused, responded, submitAnswer]);

  return (
    <div className="flex flex-col items-center justify-center space-y-6">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-full bg-secondary-50 border border-secondary-200 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-secondary-800">
          {cfg.n}-Back · {cfg.stimulusIntervalMs}ms ISI
        </span>
        {isWarmup ? (
          <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-800">
            Memorize item {index + 1} of {cfg.n}
          </span>
        ) : (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Does this match {cfg.n} {cfg.n === 1 ? 'step' : 'steps'} ago?
          </span>
        )}
      </div>

      <div className="relative flex h-48 w-48 sm:h-56 sm:w-56 flex-col items-center justify-center rounded-3xl border-2 border-border bg-slate-50 shadow-inner">
        <ShapeGraphic item={currentItem} size={108} />
        <span className="mt-2 text-xs font-bold uppercase tracking-wider text-slate-700">
          {colorBlindMode ? `${currentItem.label} [${currentItem.code}]` : currentItem.label}
        </span>

        <div className="absolute bottom-2.5 left-4 right-4 h-1.5 overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full bg-primary-600"
            style={{ width: `${Math.round((1 - elapsedRatio) * 100)}%` }}
          />
        </div>
      </div>

      <div className="h-6 text-center">
        {feedback && (
          <span className={`text-sm font-bold ${feedback.ok ? 'text-teal-700' : 'text-rose-600'}`}>
            {feedback.label}
          </span>
        )}
      </div>

      <div className="grid w-full max-w-md grid-cols-2 gap-3">
        <button
          type="button"
          disabled={isWarmup || responded || paused}
          onClick={() => submitAnswer(true)}
          className="btn-primary min-h-[56px] text-base flex-col gap-0.5 py-2"
        >
          <span>MATCH</span>
          <span className="text-[11px] font-normal opacity-90">Space / Key 1</span>
        </button>
        <button
          type="button"
          disabled={isWarmup || responded || paused}
          onClick={() => submitAnswer(false)}
          className="btn-secondary min-h-[56px] text-base flex-col gap-0.5 py-2"
        >
          <span>NO MATCH</span>
          <span className="text-[11px] font-normal text-slate-500">Key 2 / →</span>
        </button>
      </div>
    </div>
  );
};
