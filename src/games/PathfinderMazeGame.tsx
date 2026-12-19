import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getPathfinderMazeConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type MazePhase = 'preview' | 'trace' | 'roundDone';

function countTurns(path: number[], gridSize: number): number {
  let turns = 0;
  for (let i = 2; i < path.length; i++) {
    const a = path[i - 2]!;
    const b = path[i - 1]!;
    const c = path[i]!;
    const dr1 = Math.floor(b / gridSize) - Math.floor(a / gridSize);
    const dc1 = (b % gridSize) - (a % gridSize);
    const dr2 = Math.floor(c / gridSize) - Math.floor(b / gridSize);
    const dc2 = (c % gridSize) - (b % gridSize);
    if (dr1 !== dr2 || dc1 !== dc2) turns += 1;
  }
  return turns;
}

function generateValidPath(gridSize: number, targetLen: number, minDesiredTurns: number): number[] {
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;

  let bestPath: number[] | null = null;
  let bestTurnDiff = Number.POSITIVE_INFINITY;

  for (let attempt = 0; attempt < 140; attempt++) {
    const startR = Math.floor(Math.random() * gridSize);
    const path: number[] = [startR * gridSize];
    const visited = new Set<number>(path);

    let stuck = false;
    while (path.length < targetLen) {
      const curr = path[path.length - 1]!;
      const r = Math.floor(curr / gridSize);
      const c = curr % gridSize;

      const neighbors = dirs
        .map(([dr, dc]) => [r + dr, c + dc] as const)
        .filter(([nr, nc]) => {
          if (nr < 0 || nr >= gridSize || nc < 0 || nc >= gridSize) return false;
          const idx = nr * gridSize + nc;
          if (visited.has(idx)) return false;
          let adjVisited = 0;
          for (const [ar, ac] of dirs) {
            const rr = nr + ar;
            const cc = nc + ac;
            if (rr >= 0 && rr < gridSize && cc >= 0 && cc < gridSize) {
              if (visited.has(rr * gridSize + cc)) adjVisited += 1;
            }
          }
          return adjVisited === 1;
        })
        .map(([nr, nc]) => nr * gridSize + nc);

      if (neighbors.length === 0) {
        stuck = true;
        break;
      }

      // Encourage turns when minDesiredTurns is higher
      neighbors.sort(() => Math.random() - 0.5);
      const next = neighbors[0]!;
      path.push(next);
      visited.add(next);
    }

    if (!stuck && path.length === targetLen) {
      const turns = countTurns(path, gridSize);
      const diff = Math.abs(turns - minDesiredTurns);
      if (diff < bestTurnDiff) {
        bestTurnDiff = diff;
        bestPath = path;
      }
      if (turns >= Math.min(minDesiredTurns, targetLen - 3)) {
        return path;
      }
    }
  }

  if (bestPath) return bestPath;

  const fallback: number[] = [];
  for (let i = 0; i < gridSize; i++) fallback.push(i);
  for (let r = 1; r < gridSize && fallback.length < targetLen; r++) {
    fallback.push(r * gridSize + (gridSize - 1));
  }
  return fallback.slice(0, targetLen);
}

export const PathfinderMazeGame: React.FC<GameProps> = ({
  level,
  paused,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getPathfinderMazeConfig(level), [level]);

  const [roundIdx, setRoundIdx] = useState(0);
  const [path, setPath] = useState<number[]>(() =>
    generateValidPath(cfg.gridSize, cfg.pathLength, cfg.targetTurns)
  );
  const [phase, setPhase] = useState<MazePhase>('preview');
  const [tracedStep, setTracedStep] = useState(1);
  const [wrongTile, setWrongTile] = useState<number | null>(null);
  const [hintTile, setHintTile] = useState<number | null>(null);
  const [previewProgress, setPreviewProgress] = useState(100);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctStepsRef = useRef(0);
  const attemptsRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const missesOnCurrentStepRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const phaseStartRef = useRef<number>(performance.now());
  const stepStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const startCell = path[0]!;
  const endCell = path[path.length - 1]!;
  const tracedSet = useMemo(() => new Set(path.slice(0, tracedStep)), [path, tracedStep]);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((roundIdx / cfg.totalRounds) * 100),
      progressLabel: `Maze ${Math.min(roundIdx + 1, cfg.totalRounds)}/${cfg.totalRounds}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [roundIdx, cfg.totalRounds, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      const delta = performance.now() - pauseStartRef.current;
      phaseStartRef.current += delta;
      stepStartRef.current += delta;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const totalAttempts = Math.max(1, attemptsRef.current);
    const accuracy = Math.round((correctStepsRef.current / totalAttempts) * 100);
    const avgReactionMs =
      reactionsRef.current.length > 0
        ? Math.round(
            reactionsRef.current.reduce((a, b) => a + b, 0) / reactionsRef.current.length
          )
        : cfg.expectedRtMs;
    const rtVariabilityMs = computeStdDev(reactionsRef.current);

    onHudUpdate({
      progress: 100,
      progressLabel: `Maze ${cfg.totalRounds}/${cfg.totalRounds}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });

    onComplete({
      score: scoreRef.current,
      accuracy,
      avgReactionMs,
      rtVariabilityMs,
      omissionErrors: 0,
      commissionErrors: commissionErrorsRef.current,
      trialsCompleted: totalAttempts,
      correctCount: correctStepsRef.current,
      meta: {
        Grid: `${cfg.gridSize}×${cfg.gridSize}`,
        'Reveal Time': `${cfg.revealMs} ms`,
        'Path Steps': cfg.pathLength - 1,
      },
    });
  }, [cfg, onComplete, onHudUpdate]);

  useEffect(() => {
    if (paused || finishedRef.current) return;
    if (phase === 'trace') return;

    const targetDuration = phase === 'preview' ? cfg.revealMs : 720;
    phaseStartRef.current = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - phaseStartRef.current;
      if (phase === 'preview') {
        setPreviewProgress(Math.max(0, Math.round((1 - elapsed / targetDuration) * 100)));
      }
      if (elapsed >= targetDuration) {
        if (phase === 'preview') {
          setPhase('trace');
          stepStartRef.current = performance.now();
        } else {
          const nextRound = roundIdx + 1;
          if (nextRound >= cfg.totalRounds) {
            finishGame();
          } else {
            setRoundIdx(nextRound);
            setPath(generateValidPath(cfg.gridSize, cfg.pathLength, cfg.targetTurns));
            setTracedStep(1);
            setWrongTile(null);
            setHintTile(null);
            missesOnCurrentStepRef.current = 0;
            setPreviewProgress(100);
            setPhase('preview');
          }
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg, finishGame, paused, phase, roundIdx]);

  const attemptStep = useCallback(
    (tileIdx: number) => {
      if (paused || phase !== 'trace' || finishedRef.current) return;
      if (tracedSet.has(tileIdx)) return;

      const currentHead = path[tracedStep - 1]!;
      const hr = Math.floor(currentHead / cfg.gridSize);
      const hc = currentHead % cfg.gridSize;
      const tr = Math.floor(tileIdx / cfg.gridSize);
      const tc = tileIdx % cfg.gridSize;

      if (Math.abs(hr - tr) + Math.abs(hc - tc) !== 1) return;

      const rt = Math.max(80, Math.round(performance.now() - stepStartRef.current));
      reactionsRef.current.push(rt);
      stepStartRef.current = performance.now();
      attemptsRef.current += 1;

      const expectedIdx = path[tracedStep]!;
      if (tileIdx === expectedIdx) {
        audioService.play('correct');
        correctStepsRef.current += 1;
        streakRef.current += 1;
        missesOnCurrentStepRef.current = 0;
        setHintTile(null);
        setWrongTile(null);

        const speedBonus = Math.max(10, Math.round(70 - rt / 35));
        scoreRef.current += 95 + level * 14 + speedBonus + Math.min(45, streakRef.current * 4);

        const nextStep = tracedStep + 1;
        setTracedStep(nextStep);
        onHudUpdate({
          progress: Math.round(((roundIdx + nextStep / path.length) / cfg.totalRounds) * 100),
          progressLabel: `Maze ${roundIdx + 1}/${cfg.totalRounds}`,
          score: scoreRef.current,
          streak: streakRef.current,
        });

        if (nextStep >= path.length) {
          scoreRef.current += 100;
          setPhase('roundDone');
        }
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        missesOnCurrentStepRef.current += 1;
        setWrongTile(tileIdx);
        window.setTimeout(() => setWrongTile(null), 320);

        if (missesOnCurrentStepRef.current >= 2) {
          setHintTile(expectedIdx);
        }
      }
    },
    [cfg.gridSize, cfg.totalRounds, level, onHudUpdate, path, paused, phase, roundIdx, tracedSet, tracedStep]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || phase !== 'trace') return;
      const head = path[tracedStep - 1]!;
      const r = Math.floor(head / cfg.gridSize);
      const c = head % cfg.gridSize;
      let nr = r;
      let nc = c;
      if (e.key === 'ArrowUp') nr -= 1;
      else if (e.key === 'ArrowDown') nr += 1;
      else if (e.key === 'ArrowLeft') nc -= 1;
      else if (e.key === 'ArrowRight') nc += 1;
      else return;

      e.preventDefault();
      if (nr >= 0 && nr < cfg.gridSize && nc >= 0 && nc < cfg.gridSize) {
        attemptStep(nr * cfg.gridSize + nc);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [attemptStep, cfg.gridSize, path, paused, phase, tracedStep]);

  const pathSet = useMemo(() => new Set(path), [path]);
  const headCell = path[tracedStep - 1]!;

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      <div className="text-center space-y-2 w-full max-w-sm">
        <span
          className={`inline-flex items-center rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
            phase === 'preview'
              ? 'bg-violet-50 border border-violet-200 text-violet-800'
              : phase === 'trace'
                ? 'bg-primary-50 border border-primary-200 text-primary-800'
                : 'bg-teal-50 border border-teal-200 text-teal-800'
          }`}
        >
          {phase === 'preview'
            ? `Memorize Route (${cfg.gridSize}×${cfg.gridSize} · ${(cfg.revealMs / 1000).toFixed(1)}s)`
            : phase === 'trace'
              ? `Fog Active — Trace from S to F (${tracedStep}/${path.length})`
              : 'Route Traced!'}
        </span>

        {phase === 'preview' && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div className="h-full bg-violet-600" style={{ width: `${previewProgress}%` }} />
          </div>
        )}
      </div>

      <div
        className="grid gap-1.5 sm:gap-2 w-full max-w-[380px]"
        style={{ gridTemplateColumns: `repeat(${cfg.gridSize}, minmax(0, 1fr))` }}
        role="grid"
        aria-label="Pathfinder maze grid"
      >
        {Array.from({ length: cfg.gridSize * cfg.gridSize }, (_, idx) => {
          const isStart = idx === startCell;
          const isEnd = idx === endCell;
          const isInPath = pathSet.has(idx);
          const isTraced = tracedSet.has(idx);
          const isHead = phase === 'trace' && idx === headCell;
          const isWrong = wrongTile === idx;
          const isHint = hintTile === idx;
          const pathOrder = path.indexOf(idx);
          const revealed = phase === 'preview' || phase === 'roundDone';

          return (
            <button
              key={idx}
              type="button"
              disabled={paused || phase !== 'trace'}
              onClick={() => attemptStep(idx)}
              aria-label={`Maze cell ${idx + 1}${isStart ? ' Start' : isEnd ? ' Finish' : ''}`}
              className={`aspect-square rounded-xl border-2 font-mono font-extrabold transition-all select-none ${
                cfg.gridSize >= 7 ? 'min-h-[38px] text-xs' : 'min-h-[46px] text-sm'
              } ${
                isWrong
                  ? 'bg-rose-500 border-rose-700 text-white'
                  : revealed && isInPath
                    ? isStart
                      ? 'bg-primary-700 border-primary-800 text-white'
                      : isEnd
                        ? 'bg-secondary-600 border-secondary-800 text-white'
                        : 'bg-violet-500 border-violet-600 text-white'
                    : isTraced
                      ? isHead
                        ? 'bg-primary-600 border-primary-800 text-white ring-3 ring-primary-200'
                        : 'bg-teal-500 border-teal-600 text-white'
                      : isEnd
                        ? 'bg-secondary-50 border-secondary-400 text-secondary-800'
                        : isHint
                          ? 'bg-amber-100 border-amber-500 text-amber-900'
                          : 'bg-slate-200/80 border-slate-300 text-slate-400 hover:bg-slate-100 hover:border-primary-300'
              }`}
            >
              {isStart ? 'S' : isEnd ? 'F' : revealed && isInPath ? pathOrder : isTraced ? '•' : ''}
            </button>
          );
        })}
      </div>

      <p className="text-xs text-slate-500 text-center">
        Tap adjacent tiles or use Arrow keys to trace from <strong>S</strong> to <strong>F</strong>.
      </p>
    </div>
  );
};
