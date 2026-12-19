import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, ArrowDown, Minus } from 'lucide-react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getFlankerConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type Direction = 'left' | 'right' | 'up' | 'down';
type FlankerGlyph = Direction | 'neutral';

interface FlankerTrial {
  center: Direction;
  flankers: FlankerGlyph;
  congruent: boolean;
  isNeutral: boolean;
}

const DIR_META: Record<Direction, { label: string; hotkey: string }> = {
  left: { label: 'Left', hotkey: '← / 1' },
  right: { label: 'Right', hotkey: '→ / 2' },
  up: { label: 'Up', hotkey: '↑ / 3' },
  down: { label: 'Down', hotkey: '↓ / 4' },
};

function generateTrial(
  directions: Direction[],
  incongruentRatio: number,
  neutralRatio: number
): FlankerTrial {
  const center = directions[Math.floor(Math.random() * directions.length)]!;
  const roll = Math.random();
  if (roll < neutralRatio) {
    return { center, flankers: 'neutral', congruent: false, isNeutral: true };
  }
  if (roll < neutralRatio + incongruentRatio) {
    const others = directions.filter((d) => d !== center);
    return {
      center,
      flankers: others[Math.floor(Math.random() * others.length)]!,
      congruent: false,
      isNeutral: false,
    };
  }
  return { center, flankers: center, congruent: true, isNeutral: false };
}

const ArrowGlyph: React.FC<{ dir: FlankerGlyph; highlight?: boolean }> = ({ dir, highlight }) => {
  const cls = `h-8 w-8 sm:h-10 sm:w-10 ${highlight ? 'text-primary-700' : 'text-slate-700'}`;
  switch (dir) {
    case 'left':
      return <ArrowLeft className={cls} strokeWidth={3} aria-hidden="true" />;
    case 'right':
      return <ArrowRight className={cls} strokeWidth={3} aria-hidden="true" />;
    case 'up':
      return <ArrowUp className={cls} strokeWidth={3} aria-hidden="true" />;
    case 'down':
      return <ArrowDown className={cls} strokeWidth={3} aria-hidden="true" />;
    case 'neutral':
      return <Minus className="h-8 w-8 text-slate-400" strokeWidth={3} aria-hidden="true" />;
  }
};

export const FlankerGame: React.FC<GameProps> = ({
  level,
  paused,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getFlankerConfig(level), [level]);
  const directions = useMemo<Direction[]>(
    () => (cfg.verticalMode ? ['left', 'right', 'up', 'down'] : ['left', 'right']),
    [cfg.verticalMode]
  );

  const [trialIndex, setTrialIndex] = useState(0);
  const [trial, setTrial] = useState<FlankerTrial>(() =>
    generateTrial(directions, cfg.incongruentRatio, cfg.neutralRatio)
  );
  const [stimulusVisible, setStimulusVisible] = useState(true);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [locked, setLocked] = useState(false);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const omissionErrorsRef = useRef(0);
  const congruentRtsRef = useRef<number[]>([]);
  const incongruentRtsRef = useRef<number[]>([]);
  const allRtsRef = useRef<number[]>([]);
  const trialStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((trialIndex / cfg.totalTrials) * 100),
      progressLabel: `Trial ${Math.min(trialIndex + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [trialIndex, cfg.totalTrials, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      trialStartRef.current += performance.now() - pauseStartRef.current;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const advanceTrial = useCallback(
    (nextIdx: number) => {
      const waitStart = performance.now();
      const wait = (now: number) => {
        if (now - waitStart >= 290) {
          if (nextIdx >= cfg.totalTrials) {
            finishedRef.current = true;
            const avgReactionMs =
              allRtsRef.current.length > 0
                ? Math.round(
                    allRtsRef.current.reduce((a, b) => a + b, 0) / allRtsRef.current.length
                  )
                : cfg.responseWindowMs;
            const rtVariabilityMs = computeStdDev(allRtsRef.current);
            const congAvg =
              congruentRtsRef.current.length > 0
                ? Math.round(
                    congruentRtsRef.current.reduce((a, b) => a + b, 0) /
                      congruentRtsRef.current.length
                  )
                : 0;
            const incongAvg =
              incongruentRtsRef.current.length > 0
                ? Math.round(
                    incongruentRtsRef.current.reduce((a, b) => a + b, 0) /
                      incongruentRtsRef.current.length
                  )
                : 0;

            onComplete({
              score: scoreRef.current,
              accuracy: Math.round((correctRef.current / cfg.totalTrials) * 100),
              avgReactionMs,
              rtVariabilityMs,
              omissionErrors: omissionErrorsRef.current,
              commissionErrors: commissionErrorsRef.current,
              trialsCompleted: cfg.totalTrials,
              correctCount: correctRef.current,
              meta: {
                'Flash Duration': `${cfg.flashMs} ms`,
                'Congruent RT': congAvg ? `${congAvg} ms` : '—',
                'Incongruent RT': incongAvg ? `${incongAvg} ms` : '—',
              },
            });
            return;
          }
          setTrialIndex(nextIdx);
          setTrial(generateTrial(directions, cfg.incongruentRatio, cfg.neutralRatio));
          setStimulusVisible(true);
          setFeedback(null);
          setLocked(false);
          trialStartRef.current = performance.now();
          return;
        }
        window.requestAnimationFrame(wait);
      };
      window.requestAnimationFrame(wait);
    },
    [cfg, directions, onComplete]
  );

  // Flash duration + response window timeout driven by performance.now()
  useEffect(() => {
    if (paused || locked || finishedRef.current) return;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - trialStartRef.current;
      if (elapsed >= cfg.flashMs && stimulusVisible) {
        setStimulusVisible(false);
      }
      if (elapsed >= cfg.responseWindowMs) {
        setLocked(true);
        audioService.play('wrong');
        omissionErrorsRef.current += 1;
        streakRef.current = 0;
        setFeedback({ ok: false, text: `Timeout — Center was ${DIR_META[trial.center].label}` });
        const nextIdx = trialIndex + 1;
        onHudUpdate({
          progress: Math.round((nextIdx / cfg.totalTrials) * 100),
          progressLabel: `Trial ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
          score: scoreRef.current,
          streak: streakRef.current,
        });
        advanceTrial(nextIdx);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [advanceTrial, cfg.flashMs, cfg.responseWindowMs, cfg.totalTrials, locked, onHudUpdate, paused, stimulusVisible, trial.center, trialIndex]);

  const handleDirection = useCallback(
    (dir: Direction) => {
      if (paused || locked || finishedRef.current) return;
      setLocked(true);

      const rt = Math.max(80, Math.round(performance.now() - trialStartRef.current));
      allRtsRef.current.push(rt);
      if (trial.congruent) {
        congruentRtsRef.current.push(rt);
      } else if (!trial.isNeutral) {
        incongruentRtsRef.current.push(rt);
      }

      const ok = dir === trial.center;
      if (ok) {
        audioService.play('correct');
        correctRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round((cfg.responseWindowMs - rt) / 22));
        scoreRef.current += 95 + level * 14 + speedBonus + Math.min(50, streakRef.current * 4);
        setFeedback({ ok: true, text: `${rt} ms` });
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        setFeedback({ ok: false, text: `Center pointed ${DIR_META[trial.center].label}` });
      }

      const nextIdx = trialIndex + 1;
      onHudUpdate({
        progress: Math.round((nextIdx / cfg.totalTrials) * 100),
        progressLabel: `Trial ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
        score: scoreRef.current,
        streak: streakRef.current,
      });
      advanceTrial(nextIdx);
    },
    [advanceTrial, cfg.responseWindowMs, cfg.totalTrials, level, locked, onHudUpdate, paused, trial, trialIndex]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || locked) return;
      if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        handleDirection('left');
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        handleDirection('right');
      } else if ((e.key === 'ArrowUp' || e.key === '3') && directions.includes('up')) {
        e.preventDefault();
        handleDirection('up');
      } else if ((e.key === 'ArrowDown' || e.key === '4') && directions.includes('down')) {
        e.preventDefault();
        handleDirection('down');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [directions, handleDirection, locked, paused]);

  const arrowArray: FlankerGlyph[] = [
    trial.flankers,
    trial.flankers,
    trial.center,
    trial.flankers,
    trial.flankers,
  ];

  // Alternate vertical cross flankers at Level 6+ on Up/Down trials
  const renderVertical = cfg.verticalMode && (trial.center === 'up' || trial.center === 'down');

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
          Match ONLY the CENTER Arrow
        </p>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">
          {cfg.flashMs}ms flash
        </span>
      </div>

      {/* 5-Arrow Array (Horizontal or Vertical at L6+) */}
      <div
        className={`flex items-center justify-center rounded-3xl border-2 border-border bg-slate-50 px-5 py-6 w-full max-w-lg min-h-[170px] ${
          renderVertical ? 'flex-col gap-1.5' : 'flex-row gap-2 sm:gap-4'
        }`}
        aria-label="Five arrows display"
      >
        {stimulusVisible ? (
          arrowArray.map((dir, i) => (
            <div
              key={i}
              className={`flex items-center justify-center rounded-2xl ${
                renderVertical ? 'h-10 w-14' : 'h-14 w-12 sm:h-16 sm:w-16'
              } ${
                i === 2
                  ? 'bg-primary-50 border-2 border-primary-300 shadow-xs'
                  : 'bg-white/70 border border-slate-200'
              }`}
            >
              <ArrowGlyph dir={dir} highlight={i === 2} />
            </div>
          ))
        ) : (
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
            Respond now from flash!
          </p>
        )}
      </div>

      <div className="h-6 text-center">
        {feedback && (
          <span className={`font-mono text-sm font-bold ${feedback.ok ? 'text-teal-700' : 'text-rose-600'}`}>
            {feedback.text}
          </span>
        )}
      </div>

      <div className="grid w-full max-w-md grid-cols-2 gap-3">
        {directions.map((dir) => (
          <button
            key={dir}
            type="button"
            disabled={paused || locked}
            onClick={() => handleDirection(dir)}
            className="btn-secondary min-h-[56px] justify-between px-4"
          >
            <span className="flex items-center gap-2 font-bold">
              <ArrowGlyph dir={dir} highlight />
              <span>{DIR_META[dir].label}</span>
            </span>
            <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
              {DIR_META[dir].hotkey}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
