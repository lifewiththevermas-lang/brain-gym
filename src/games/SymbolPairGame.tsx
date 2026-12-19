import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getSymbolPairConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

interface SymbolDef {
  id: string;
  name: string;
  render: (size?: number) => React.ReactNode;
}

const ALL_SYMBOLS: SymbolDef[] = [
  {
    id: 'diamond-dot',
    name: 'Diamond Dot',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,3 33,18 18,33 3,18" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="18" cy="18" r="4" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'hex',
    name: 'Hexagon',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    ),
  },
  {
    id: 'tri-up',
    name: 'Triangle Up',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,4 33,31 3,31" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    ),
  },
  {
    id: 'cross-box',
    name: 'Plus Grid',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <rect x="5" y="5" width="26" height="26" rx="4" fill="none" stroke="currentColor" strokeWidth="2.8" />
        <line x1="18" y1="5" x2="18" y2="31" stroke="currentColor" strokeWidth="2.6" />
        <line x1="5" y1="18" x2="31" y2="18" stroke="currentColor" strokeWidth="2.6" />
      </svg>
    ),
  },
  {
    id: 'rings',
    name: 'Concentric',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="14" fill="none" stroke="currentColor" strokeWidth="2.8" />
        <circle cx="18" cy="18" r="6" fill="none" stroke="currentColor" strokeWidth="2.8" />
      </svg>
    ),
  },
  {
    id: 'star',
    name: 'Four-Point Star',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <path
          d="M18 3 L22 14 L33 18 L22 22 L18 33 L14 22 L3 18 L14 14 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  // High-level visually similar distractors (Levels 6–10)
  {
    id: 'diamond-open',
    name: 'Open Diamond',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,3 33,18 18,33 3,18" fill="none" stroke="currentColor" strokeWidth="3" />
        <line x1="11" y1="18" x2="25" y2="18" stroke="currentColor" strokeWidth="2.6" />
      </svg>
    ),
  },
  {
    id: 'tri-down',
    name: 'Inverted Delta',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="3,6 33,6 18,32" fill="none" stroke="currentColor" strokeWidth="3" />
      </svg>
    ),
  },
  {
    id: 'hex-dot',
    name: 'Hexagon Core',
    render: (s = 30) => (
      <svg width={s} height={s} viewBox="0 0 36 36" aria-hidden="true">
        <polygon points="18,3 31,10.5 31,25.5 18,33 5,25.5 5,10.5" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="18" cy="18" r="4" fill="currentColor" />
      </svg>
    ),
  },
];

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export const SymbolPairGame: React.FC<GameProps> = ({
  level,
  paused,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getSymbolPairConfig(level), [level]);
  const durationMs = cfg.durationSec * 1000;
  const activeSymbols = useMemo(() => ALL_SYMBOLS.slice(0, cfg.activeSymbols), [cfg.activeSymbols]);

  const [keyOrder, setKeyOrder] = useState<SymbolDef[]>(() => shuffleArray(activeSymbols));
  const [targetSymbol, setTargetSymbol] = useState<SymbolDef>(
    () => activeSymbols[Math.floor(Math.random() * activeSymbols.length)]!
  );
  const [timeRemainingSec, setTimeRemainingSec] = useState(cfg.durationSec);
  const [shuffleNotice, setShuffleNotice] = useState(false);
  const [flashState, setFlashState] = useState<'ok' | 'err' | null>(null);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const totalRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const shufflesRef = useRef(0);
  const nextShuffleBucketRef = useRef(1);
  const reactionsRef = useRef<number[]>([]);
  const startTimeRef = useRef<number>(performance.now());
  const itemStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      const delta = performance.now() - pauseStartRef.current;
      startTimeRef.current += delta;
      itemStartRef.current += delta;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const total = Math.max(1, totalRef.current);
    const accuracy = totalRef.current === 0 ? 0 : Math.round((correctRef.current / total) * 100);
    const avgReactionMs =
      reactionsRef.current.length > 0
        ? Math.round(
            reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length
          )
        : 0;
    const rtVariabilityMs = computeStdDev(reactionsRef.current);

    onHudUpdate({
      progress: 100,
      progressLabel: `${correctRef.current} matched`,
      score: scoreRef.current,
      streak: streakRef.current,
      timeRemainingSec: 0,
    });

    onComplete({
      score: scoreRef.current,
      accuracy,
      avgReactionMs,
      rtVariabilityMs,
      omissionErrors: 0,
      commissionErrors: commissionErrorsRef.current,
      trialsCompleted: totalRef.current,
      correctCount: correctRef.current,
      meta: {
        'Active Symbols': cfg.activeSymbols,
        'Matches / Min': correctRef.current,
        'Key Shuffles': shufflesRef.current,
      },
    });
  }, [cfg.activeSymbols, onComplete, onHudUpdate]);

  // 60-second sprint timer + timed key shuffles at Level 6+
  useEffect(() => {
    if (paused || finishedRef.current) return;
    let rafId = 0;
    let lastWholeSec = cfg.durationSec + 1;

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const elapsedSec = elapsed / 1000;
      const remaining = Math.max(0, (durationMs - elapsed) / 1000);
      const wholeSec = Math.ceil(remaining);

      // Timed key shuffle every 15s (L6–8) or 12s (L9–10)
      if (
        cfg.shuffleIntervalSec > 0 &&
        elapsedSec >= nextShuffleBucketRef.current * cfg.shuffleIntervalSec &&
        elapsed < durationMs - 2000
      ) {
        nextShuffleBucketRef.current += 1;
        shufflesRef.current += 1;
        setKeyOrder((prev) => shuffleArray(prev));
        setShuffleNotice(true);
        audioService.play('cue');
        window.setTimeout(() => setShuffleNotice(false), 1400);
      }

      if (wholeSec !== lastWholeSec) {
        lastWholeSec = wholeSec;
        setTimeRemainingSec(wholeSec);
        onHudUpdate({
          progress: Math.min(100, Math.round((elapsed / durationMs) * 100)),
          progressLabel: `${correctRef.current} matched`,
          score: scoreRef.current,
          streak: streakRef.current,
          timeRemainingSec: wholeSec,
        });
      }

      if (elapsed >= durationMs) {
        finishGame();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg.durationSec, cfg.shuffleIntervalSec, durationMs, finishGame, onHudUpdate, paused]);

  const handleDigitSelect = useCallback(
    (digitIndex: number) => {
      if (paused || finishedRef.current) return;
      const mappedSymbol = keyOrder[digitIndex];
      if (!mappedSymbol) return;

      const rt = Math.max(80, Math.round(performance.now() - itemStartRef.current));
      reactionsRef.current.push(rt);
      itemStartRef.current = performance.now();
      totalRef.current += 1;

      if (mappedSymbol.id === targetSymbol.id) {
        audioService.play('correct');
        correctRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(5, Math.round(58 - rt / 30));
        scoreRef.current += 65 + level * 9 + speedBonus + Math.min(40, streakRef.current * 3);
        setFlashState('ok');

        const others = activeSymbols.filter((s) => s.id !== targetSymbol.id);
        setTargetSymbol(others[Math.floor(Math.random() * others.length)]!);
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        setFlashState('err');
      }

      window.setTimeout(() => setFlashState(null), 180);
      onHudUpdate({
        progress: Math.min(
          100,
          Math.round(((performance.now() - startTimeRef.current) / durationMs) * 100)
        ),
        progressLabel: `${correctRef.current} matched`,
        score: scoreRef.current,
        streak: streakRef.current,
        timeRemainingSec,
      });
    },
    [activeSymbols, durationMs, keyOrder, level, onHudUpdate, paused, targetSymbol, timeRemainingSec]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= cfg.activeSymbols) {
        e.preventDefault();
        handleDigitSelect(num - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cfg.activeSymbols, handleDigitSelect, paused]);

  const keyCols = cfg.activeSymbols <= 5 ? cfg.activeSymbols : cfg.activeSymbols <= 6 ? 6 : 5;
  const padCols = cfg.activeSymbols <= 4 ? 4 : cfg.activeSymbols <= 6 ? 3 : 5;

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      {/* Reference Key Bar */}
      <div className="w-full max-w-xl space-y-2">
        <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500">
          <span>
            Symbol-to-Digit Key ({cfg.activeSymbols} symbols
            {cfg.shuffleIntervalSec > 0 ? ` · Shuffles every ${cfg.shuffleIntervalSec}s` : ''})
          </span>
          {shuffleNotice && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
              Key Shuffled!
            </span>
          )}
        </div>
        <div
          className="grid gap-1.5 sm:gap-2"
          style={{ gridTemplateColumns: `repeat(${keyCols}, minmax(0, 1fr))` }}
        >
          {keyOrder.map((sym, idx) => (
            <div
              key={sym.id}
              className="flex flex-col items-center justify-center rounded-xl border border-border bg-slate-50 py-2 px-1 text-ink"
            >
              <div className="text-primary-700">{sym.render(24)}</div>
              <span className="mt-1 font-mono text-sm font-extrabold text-ink">{idx + 1}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Target Symbol Card */}
      <div
        className={`flex h-32 w-full max-w-xs flex-col items-center justify-center rounded-3xl border-2 transition-colors ${
          flashState === 'ok'
            ? 'border-teal-400 bg-teal-50 text-teal-800'
            : flashState === 'err'
              ? 'border-rose-400 bg-rose-50 text-rose-700'
              : 'border-secondary-200 bg-secondary-50/50 text-secondary-700'
        }`}
      >
        {targetSymbol.render(60)}
        <span className="mt-1.5 text-xs font-semibold text-slate-600">{targetSymbol.name}</span>
      </div>

      {/* Digit Input Pad */}
      <div
        className="grid w-full max-w-lg gap-2"
        style={{ gridTemplateColumns: `repeat(${padCols}, minmax(0, 1fr))` }}
      >
        {keyOrder.map((_, idx) => (
          <button
            key={idx}
            type="button"
            disabled={paused}
            onClick={() => handleDigitSelect(idx)}
            className="btn-secondary min-h-[52px] font-mono text-lg font-extrabold hover:border-primary-500 hover:text-primary-700"
          >
            {idx + 1}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500">
        Press number keys 1–{cfg.activeSymbols} or tap the matching digit pad.
      </p>
    </div>
  );
};
