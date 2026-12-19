import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getMentalRotationConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type Cell = [number, number];

interface RotationOption {
  id: string;
  hotkey: string;
  cells: Cell[];
  angleDeg: number;
  isCorrect: boolean;
}

interface RotationTrial {
  gridSize: number;
  reference: Cell[];
  options: RotationOption[];
  rotationDeg: number;
}

function normalizeCells(cells: Cell[]): Cell[] {
  const minR = Math.min(...cells.map((c) => c[0]));
  const minC = Math.min(...cells.map((c) => c[1]));
  return cells
    .map(([r, c]): Cell => [r - minR, c - minC])
    .sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
}

function serializeCells(cells: Cell[]): string {
  return normalizeCells(cells)
    .map(([r, c]) => `${r},${c}`)
    .join('|');
}

function rotate90(cells: Cell[]): Cell[] {
  const norm = normalizeCells(cells);
  const maxR = Math.max(...norm.map((c) => c[0]));
  return normalizeCells(norm.map(([r, c]) => [c, maxR - r]));
}

function rotateTimes(cells: Cell[], times: number): Cell[] {
  let out = normalizeCells(cells);
  for (let i = 0; i < times; i++) {
    out = rotate90(out);
  }
  return out;
}

function mirrorHorizontal(cells: Cell[]): Cell[] {
  const norm = normalizeCells(cells);
  const maxC = Math.max(...norm.map((c) => c[1]));
  return normalizeCells(norm.map(([r, c]) => [r, maxC - c]));
}

function getAllRotationKeys(cells: Cell[]): Set<string> {
  const keys = new Set<string>();
  for (let t = 0; t < 4; t++) {
    keys.add(serializeCells(rotateTimes(cells, t)));
  }
  return keys;
}

function generateAsymmetricShape(gridSize: number, blockCount: number): Cell[] {
  for (let attempt = 0; attempt < 90; attempt++) {
    const startR = Math.floor(gridSize / 2);
    const startC = Math.floor(gridSize / 2);
    const chosen: Cell[] = [[startR, startC]];
    const used = new Set<string>([`${startR},${startC}`]);

    while (chosen.length < blockCount) {
      const base = chosen[Math.floor(Math.random() * chosen.length)]!;
      const dirs: Cell[] = (
        [
          [base[0] + 1, base[1]],
          [base[0] - 1, base[1]],
          [base[0], base[1] + 1],
          [base[0], base[1] - 1],
        ] as Cell[]
      ).filter(
        ([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && !used.has(`${r},${c}`)
      );
      if (dirs.length === 0) break;
      const pick = dirs[Math.floor(Math.random() * dirs.length)]!;
      chosen.push(pick);
      used.add(`${pick[0]},${pick[1]}`);
    }

    if (chosen.length < blockCount) continue;
    const rotKeys = getAllRotationKeys(chosen);
    const mirroredKey = serializeCells(mirrorHorizontal(chosen));
    if (!rotKeys.has(mirroredKey) && rotKeys.size === 4) {
      return normalizeCells(chosen);
    }
  }

  const fallbackCells: Cell[] = [
    [0, 0],
    [1, 0],
    [2, 0],
    [2, 1],
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ];
  return normalizeCells(fallbackCells.slice(0, blockCount));
}

function mutateShape(base: Cell[], gridSize: number, forbidden: Set<string>): Cell[] {
  for (let attempt = 0; attempt < 50; attempt++) {
    const idxToMove = Math.floor(Math.random() * base.length);
    const remaining = base.filter((_, idx) => idx !== idxToMove);
    const used = new Set(remaining.map(([r, c]) => `${r},${c}`));
    const anchor = remaining[Math.floor(Math.random() * remaining.length)]!;
    const candidates: Cell[] = (
      [
        [anchor[0] + 1, anchor[1]],
        [anchor[0] - 1, anchor[1]],
        [anchor[0], anchor[1] + 1],
        [anchor[0], anchor[1] - 1],
      ] as Cell[]
    ).filter(([r, c]) => r >= 0 && r < gridSize && c >= 0 && c < gridSize && !used.has(`${r},${c}`));

    if (candidates.length === 0) continue;
    const mutated = normalizeCells([
      ...remaining,
      candidates[Math.floor(Math.random() * candidates.length)]!,
    ]);
    const key = serializeCells(mutated);
    if (!forbidden.has(key)) {
      return mutated;
    }
  }
  return mirrorHorizontal(base);
}

function buildTrial(
  gridSize: number,
  blockCount: number,
  angles: number[],
  mirrorDistractorCount: number
): RotationTrial {
  const reference = generateAsymmetricShape(gridSize, blockCount);
  const targetAngle = angles[Math.floor(Math.random() * angles.length)]!;
  const mirrored = mirrorHorizontal(reference);

  const forbidden = getAllRotationKeys(reference);
  const usedMutatedKeys = new Set<string>();
  const rawOptions: Array<{ cells: Cell[]; angleDeg: number; isCorrect: boolean }> = [
    { cells: reference, angleDeg: targetAngle, isCorrect: true },
  ];

  // Add subtle mirrored distractors at distinct rotation angles
  const shuffledAngles = [...angles].sort(() => Math.random() - 0.5);
  for (let m = 0; m < Math.min(3, mirrorDistractorCount); m++) {
    const mAngle = shuffledAngles[m % shuffledAngles.length]!;
    rawOptions.push({ cells: mirrored, angleDeg: mAngle, isCorrect: false });
  }

  // Fill remaining distractors with mutated shapes at arbitrary angles
  while (rawOptions.length < 4) {
    const mutated = mutateShape(reference, gridSize, new Set([...forbidden, ...usedMutatedKeys]));
    usedMutatedKeys.add(serializeCells(mutated));
    const dAngle = angles[Math.floor(Math.random() * angles.length)]!;
    rawOptions.push({ cells: mutated, angleDeg: dAngle, isCorrect: false });
  }

  for (let i = rawOptions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rawOptions[i], rawOptions[j]] = [rawOptions[j]!, rawOptions[i]!];
  }

  const labels = ['A', 'B', 'C', 'D'];
  return {
    gridSize,
    reference,
    rotationDeg: targetAngle,
    options: rawOptions.map((opt, idx) => ({
      id: labels[idx]!,
      hotkey: String(idx + 1),
      cells: opt.cells,
      angleDeg: opt.angleDeg,
      isCorrect: opt.isCorrect,
    })),
  };
}

/** Renders block cluster inside a spacious 120x120 viewBox so arbitrary 30°/45°/135° rotations never clip */
const BlockFigure: React.FC<{
  cells: Cell[];
  gridSize: number;
  angleDeg?: number;
  accent: string;
  size?: number;
}> = ({ cells, gridSize, angleDeg = 0, accent, size = 112 }) => {
  const maxR = Math.max(...cells.map((c) => c[0]));
  const maxC = Math.max(...cells.map((c) => c[1]));
  const widthBlocks = maxC + 1;
  const heightBlocks = maxR + 1;
  const cellSize = 72 / gridSize;
  const startX = 60 - (widthBlocks * cellSize) / 2;
  const startY = 60 - (heightBlocks * cellSize) / 2;

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="54" fill="#F8FAFC" stroke="#E2E8F0" strokeWidth="1.2" />
      <g transform={`rotate(${angleDeg} 60 60)`}>
        {cells.map(([r, c], idx) => (
          <rect
            key={`${r}-${c}-${idx}`}
            x={startX + c * cellSize + 1}
            y={startY + r * cellSize + 1}
            width={cellSize - 2}
            height={cellSize - 2}
            rx={3}
            fill={accent}
            stroke="#0F172A"
            strokeOpacity={0.22}
            strokeWidth={1.1}
          />
        ))}
      </g>
    </svg>
  );
};

export const MentalRotationGame: React.FC<GameProps> = ({
  level,
  paused,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getMentalRotationConfig(level), [level]);
  const [trialIdx, setTrialIdx] = useState(0);
  const [trial, setTrial] = useState<RotationTrial>(() =>
    buildTrial(cfg.gridSize, cfg.blockCount, cfg.angles, cfg.mirrorDistractorCount)
  );
  const [locked, setLocked] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const reactionsRef = useRef<number[]>([]);
  const trialStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((trialIdx / cfg.totalTrials) * 100),
      progressLabel: `Figure ${Math.min(trialIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [trialIdx, cfg.totalTrials, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      trialStartRef.current += performance.now() - pauseStartRef.current;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const handleChoose = useCallback(
    (opt: RotationOption) => {
      if (paused || locked || finishedRef.current) return;
      setLocked(true);
      setSelectedId(opt.id);

      const rt = Math.max(120, Math.round(performance.now() - trialStartRef.current));
      reactionsRef.current.push(rt);

      if (opt.isCorrect) {
        audioService.play('correct');
        correctRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round(125 - rt / 45));
        scoreRef.current += 140 + level * 18 + speedBonus + Math.min(60, streakRef.current * 5);
        setFeedback({ ok: true, msg: `Exact ${trial.rotationDeg}° rotation (${rt} ms)` });
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        const rightOpt = trial.options.find((o) => o.isCorrect)!;
        setFeedback({
          ok: false,
          msg: `Option ${rightOpt.id} was the true ${trial.rotationDeg}° rotation`,
        });
      }

      const nextIdx = trialIdx + 1;
      onHudUpdate({
        progress: Math.round((nextIdx / cfg.totalTrials) * 100),
        progressLabel: `Figure ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
        score: scoreRef.current,
        streak: streakRef.current,
      });

      const waitStart = performance.now();
      const wait = (now: number) => {
        if (now - waitStart >= 520) {
          if (nextIdx >= cfg.totalTrials) {
            finishedRef.current = true;
            const avgReactionMs = Math.round(
              reactionsRef.current.reduce((a, b) => a + b, 0) /
                Math.max(1, reactionsRef.current.length)
            );
            const rtVariabilityMs = computeStdDev(reactionsRef.current);
            onComplete({
              score: scoreRef.current,
              accuracy: Math.round((correctRef.current / cfg.totalTrials) * 100),
              avgReactionMs,
              rtVariabilityMs,
              omissionErrors: 0,
              commissionErrors: commissionErrorsRef.current,
              trialsCompleted: cfg.totalTrials,
              correctCount: correctRef.current,
              meta: {
                Blocks: cfg.blockCount,
                Angles: cfg.angles.includes(30) ? '30°/45°/135°' : cfg.angles.includes(45) ? '45°/135°' : '90° steps',
              },
            });
            return;
          }
          setTrialIdx(nextIdx);
          setTrial(buildTrial(cfg.gridSize, cfg.blockCount, cfg.angles, cfg.mirrorDistractorCount));
          setSelectedId(null);
          setFeedback(null);
          setLocked(false);
          trialStartRef.current = performance.now();
          return;
        }
        window.requestAnimationFrame(wait);
      };
      window.requestAnimationFrame(wait);
    },
    [cfg, level, locked, onComplete, onHudUpdate, paused, trial, trialIdx]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || locked) return;
      const opt = trial.options.find((o) => o.hotkey === e.key);
      if (opt) {
        e.preventDefault();
        handleChoose(opt);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleChoose, locked, paused, trial.options]);

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-slate-500">
          Pick the True Rotated Match (No Mirror Flips)
        </p>
        <span className="rounded-full bg-violet-50 border border-violet-200 px-2.5 py-0.5 font-mono text-[11px] font-bold text-violet-800">
          {cfg.blockCount} blocks · {cfg.angles.includes(30) ? '30°/45°/135°' : cfg.angles.includes(45) ? '45°/135°' : '90°'}
        </span>
      </div>

      <div className="flex flex-col items-center rounded-3xl border-2 border-violet-200 bg-violet-50/40 p-3">
        <BlockFigure cells={trial.reference} gridSize={trial.gridSize} accent="#7C3AED" size={126} />
      </div>

      <div className="h-5 text-center">
        {feedback && (
          <span className={`font-mono text-sm font-bold ${feedback.ok ? 'text-teal-700' : 'text-rose-600'}`}>
            {feedback.msg}
          </span>
        )}
      </div>

      <div className="grid w-full max-w-xl grid-cols-2 sm:grid-cols-4 gap-3">
        {trial.options.map((opt) => {
          const isPicked = selectedId === opt.id;
          const revealRight = locked && opt.isCorrect;
          const revealWrong = locked && isPicked && !opt.isCorrect;

          return (
            <button
              key={opt.id}
              type="button"
              disabled={paused || locked}
              onClick={() => handleChoose(opt)}
              aria-label={`Option ${opt.id} (Key ${opt.hotkey})`}
              className={`flex flex-col items-center justify-center gap-2 rounded-2xl border-2 p-2.5 transition-all ${
                revealRight
                  ? 'border-teal-500 bg-teal-50'
                  : revealWrong
                    ? 'border-rose-500 bg-rose-50'
                    : 'border-slate-200 bg-white hover:border-violet-400 hover:bg-violet-50/30'
              }`}
            >
              <BlockFigure
                cells={opt.cells}
                gridSize={trial.gridSize}
                angleDeg={opt.angleDeg}
                accent="#0D9488"
                size={96}
              />
              <span className="rounded-md bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-700">
                {opt.id} · Key {opt.hotkey}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
