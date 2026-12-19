import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getSequenceGridConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type RoundPhase = 'watching' | 'input' | 'feedback';

function getRoundSpan(startSpan: number, maxSpan: number, roundIndex: number, maxCells: number): number {
  const growth = Math.floor(roundIndex / 2);
  return Math.min(maxCells - 1, maxSpan, startSpan + growth);
}

function generateSequence(totalCells: number, length: number): number[] {
  const seq: number[] = [];
  let prev = -1;
  for (let i = 0; i < length; i++) {
    let candidate = Math.floor(Math.random() * totalCells);
    if (candidate === prev) {
      candidate = (candidate + 1 + Math.floor(Math.random() * (totalCells - 1))) % totalCells;
    }
    seq.push(candidate);
    prev = candidate;
  }
  return seq;
}

export const SequenceGridGame: React.FC<GameProps> = ({
  level,
  paused,
  colorBlindMode,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getSequenceGridConfig(level), [level]);
  const totalCells = cfg.gridSize * cfg.gridSize;

  const [roundIdx, setRoundIdx] = useState(0);
  const [phase, setPhase] = useState<RoundPhase>('watching');
  const [sequence, setSequence] = useState<number[]>(() =>
    generateSequence(totalCells, getRoundSpan(cfg.startSpan, cfg.maxSpan, 0, totalCells))
  );
  const [litTile, setLitTile] = useState<number | null>(null);
  const [userIndex, setUserIndex] = useState(0);
  const [pressedTile, setPressedTile] = useState<{ idx: number; ok: boolean } | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [focusedTile, setFocusedTile] = useState(0);

  const expectedSequence = useMemo(
    () => (cfg.reverseMode ? [...sequence].reverse() : sequence),
    [cfg.reverseMode, sequence]
  );

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctStepsRef = useRef(0);
  const totalStepsRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const omissionErrorsRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const stepStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      const pausedDelta = performance.now() - pauseStartRef.current;
      stepStartRef.current += pausedDelta;
      pauseStartRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((roundIdx / cfg.totalRounds) * 100),
      progressLabel: `Round ${Math.min(roundIdx + 1, cfg.totalRounds)}/${cfg.totalRounds}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [roundIdx, phase, userIndex, cfg.totalRounds, onHudUpdate]);

  // Sequence playback driven by performance.now()
  useEffect(() => {
    if (phase !== 'watching' || paused) return;

    const cycleMs = cfg.flashMs + cfg.gapMs;
    const totalDuration = sequence.length * cycleMs + 240;
    const startTs = performance.now();
    let lastLitIdx = -1;
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTs;
      if (elapsed >= totalDuration) {
        setLitTile(null);
        setUserIndex(0);
        stepStartRef.current = performance.now();
        setPhase('input');
        return;
      }

      const seqPos = Math.floor(elapsed / cycleMs);
      const within = elapsed - seqPos * cycleMs;

      if (seqPos < sequence.length && within < cfg.flashMs) {
        const tile = sequence[seqPos]!;
        if (lastLitIdx !== seqPos) {
          lastLitIdx = seqPos;
          audioService.play('cue');
        }
        setLitTile(tile);
      } else {
        setLitTile(null);
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
      setLitTile(null);
    };
  }, [phase, paused, sequence, cfg.flashMs, cfg.gapMs]);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const trials = Math.max(1, totalStepsRef.current);
    const accuracy = Math.round((correctStepsRef.current / trials) * 100);
    const avgReactionMs =
      reactionsRef.current.length > 0
        ? Math.round(
            reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length
          )
        : cfg.expectedRtMs;
    const rtVariabilityMs = computeStdDev(reactionsRef.current);

    onHudUpdate({
      progress: 100,
      progressLabel: `Round ${cfg.totalRounds}/${cfg.totalRounds}`,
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
      trialsCompleted: trials,
      correctCount: correctStepsRef.current,
      meta: {
        Grid: `${cfg.gridSize}×${cfg.gridSize}`,
        'Flash Time': `${cfg.flashMs} ms`,
        Mode: cfg.reverseMode ? 'Reverse Span' : 'Forward Span',
      },
    });
  }, [cfg, onComplete, onHudUpdate]);

  const advanceRound = useCallback(
    (nextRound: number) => {
      if (nextRound >= cfg.totalRounds) {
        finishGame();
        return;
      }
      const nextLen = getRoundSpan(cfg.startSpan, cfg.maxSpan, nextRound, totalCells);
      setRoundIdx(nextRound);
      setSequence(generateSequence(totalCells, nextLen));
      setUserIndex(0);
      setFeedbackBanner(null);
      setPressedTile(null);
      setPhase('watching');
    },
    [cfg.maxSpan, cfg.startSpan, cfg.totalRounds, finishGame, totalCells]
  );

  useEffect(() => {
    if (phase !== 'feedback' || paused) return;
    const startTs = performance.now();
    let rafId = 0;
    const wait = (now: number) => {
      if (now - startTs >= 820) {
        advanceRound(roundIdx + 1);
        return;
      }
      rafId = window.requestAnimationFrame(wait);
    };
    rafId = window.requestAnimationFrame(wait);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, paused, roundIdx, advanceRound]);

  const handleTileSelect = useCallback(
    (tileIdx: number) => {
      if (paused || phase !== 'input') return;

      const rt = Math.max(80, Math.round(performance.now() - stepStartRef.current));
      reactionsRef.current.push(rt);
      stepStartRef.current = performance.now();
      totalStepsRef.current += 1;

      const expected = expectedSequence[userIndex];
      const isCorrect = tileIdx === expected;

      setPressedTile({ idx: tileIdx, ok: isCorrect });
      window.setTimeout(() => setPressedTile(null), 220);

      if (isCorrect) {
        audioService.play('correct');
        correctStepsRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round(65 - rt / 32));
        scoreRef.current += 100 + level * 15 + speedBonus + Math.min(50, streakRef.current * 5);

        const nextPos = userIndex + 1;
        setUserIndex(nextPos);
        onHudUpdate({
          progress: Math.round(((roundIdx + nextPos / sequence.length) / cfg.totalRounds) * 100),
          progressLabel: `Round ${roundIdx + 1}/${cfg.totalRounds}`,
          score: scoreRef.current,
          streak: streakRef.current,
        });

        if (nextPos >= expectedSequence.length) {
          setFeedbackBanner({ ok: true, text: 'Sequence complete!' });
          setPhase('feedback');
        }
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        const remaining = expectedSequence.length - userIndex - 1;
        omissionErrorsRef.current += Math.max(0, remaining);
        totalStepsRef.current += Math.max(0, remaining);
        setFeedbackBanner({
          ok: false,
          text: `Missed step ${userIndex + 1} of ${expectedSequence.length}. Advancing...`,
        });
        setPhase('feedback');
      }
    },
    [cfg.totalRounds, expectedSequence, level, onHudUpdate, paused, phase, roundIdx, sequence.length, userIndex]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || phase !== 'input') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setFocusedTile((prev) => (prev + 1) % totalCells);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setFocusedTile((prev) => (prev - 1 + totalCells) % totalCells);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedTile((prev) => (prev + cfg.gridSize) % totalCells);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedTile((prev) => (prev - cfg.gridSize + totalCells) % totalCells);
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleTileSelect(focusedTile);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cfg.gridSize, focusedTile, handleTileSelect, paused, phase, totalCells]);

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        {cfg.reverseMode && (
          <span className="inline-flex items-center rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-amber-900">
            Reverse Span Mode (Tap Backwards!)
          </span>
        )}
        <span
          className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
            phase === 'watching'
              ? 'bg-secondary-50 text-secondary-700 border border-secondary-200'
              : phase === 'input'
                ? 'bg-primary-50 text-primary-800 border border-primary-200'
                : feedbackBanner?.ok
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
          }`}
        >
          {phase === 'watching'
            ? `Watch Sequence (${sequence.length} tiles · ${cfg.flashMs}ms)`
            : phase === 'input'
              ? cfg.reverseMode
                ? `Tap Backwards — Step ${userIndex + 1} of ${sequence.length}`
                : `Your Turn — Tap ${userIndex + 1} of ${sequence.length}`
              : feedbackBanner?.text}
        </span>
      </div>

      <div
        className="grid gap-2.5 sm:gap-3 w-full max-w-[360px]"
        style={{ gridTemplateColumns: `repeat(${cfg.gridSize}, minmax(0, 1fr))` }}
        role="grid"
        aria-label="Sequence memory grid"
      >
        {Array.from({ length: totalCells }, (_, idx) => {
          const isLit = litTile === idx;
          const isPressed = pressedTile?.idx === idx;
          const isFocused = phase === 'input' && focusedTile === idx;

          return (
            <button
              key={idx}
              type="button"
              disabled={phase !== 'input' || paused}
              onClick={() => {
                setFocusedTile(idx);
                handleTileSelect(idx);
              }}
              aria-label={`Grid tile ${idx + 1}`}
              className={`relative aspect-square min-h-[50px] rounded-2xl border-2 font-mono text-sm font-bold transition-all select-none ${
                isLit
                  ? 'bg-primary-600 border-primary-700 text-white scale-[1.03] shadow-elevated'
                  : isPressed
                    ? pressedTile.ok
                      ? 'bg-teal-500 border-teal-700 text-white'
                      : 'bg-rose-500 border-rose-700 text-white'
                    : 'bg-slate-50 border-slate-200 text-slate-400 hover:border-primary-300 hover:bg-primary-50/40'
              } ${isFocused ? 'ring-3 ring-secondary-500 ring-offset-2' : ''}`}
            >
              {isLit ? (
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-white">
                  ●
                </span>
              ) : colorBlindMode ? (
                <span className="text-xs opacity-70">{idx + 1}</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-500 text-center">
        {cfg.reverseMode
          ? 'Reverse Span (Level 7+): Repeat tiles from LAST to FIRST.'
          : 'Use tap/click or Arrow keys + Space/Enter during your turn.'}
      </p>
    </div>
  );
};
