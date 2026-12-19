import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getTrailMakingConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

interface TrailNode {
  index: number;
  label: string;
  kind: 'number' | 'letter';
  xPct: number;
  yPct: number;
}

const LETTERS = 'ABCDEFGHIJKLMN'.split('');

function generateTrailNodes(pairCount: number, clutterFactor: number): TrailNode[] {
  const total = pairCount * 2;
  const cols = total <= 12 ? 4 : total <= 18 ? 5 : 6;
  const rows = Math.ceil(total / cols);

  const slots: Array<{ xPct: number; yPct: number }> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellW = 100 / cols;
      const cellH = 100 / rows;
      const jitterX = (Math.random() - 0.5) * cellW * clutterFactor;
      const jitterY = (Math.random() - 0.5) * cellH * clutterFactor;
      const xPct = Math.max(8, Math.min(92, cellW * (c + 0.5) + jitterX));
      const yPct = Math.max(9, Math.min(91, cellH * (r + 0.5) + jitterY));
      slots.push({ xPct, yPct });
    }
  }

  for (let i = slots.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [slots[i], slots[j]] = [slots[j]!, slots[i]!];
  }

  const nodes: TrailNode[] = [];
  for (let i = 0; i < total; i++) {
    const isNumber = i % 2 === 0;
    const stepNum = Math.floor(i / 2);
    const label = isNumber ? String(stepNum + 1) : LETTERS[stepNum]!;
    const slot = slots[i]!;
    nodes.push({
      index: i,
      label,
      kind: isNumber ? 'number' : 'letter',
      xPct: slot.xPct,
      yPct: slot.yPct,
    });
  }
  return nodes;
}

export const TrailMakingGame: React.FC<GameProps> = ({
  level,
  paused,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getTrailMakingConfig(level), [level]);
  const nodes = useMemo(
    () => generateTrailNodes(cfg.pairCount, cfg.clutterFactor),
    [cfg.pairCount, cfg.clutterFactor]
  );
  const totalNodes = nodes.length;

  const [nextExpected, setNextExpected] = useState(0);
  const [wrongNodeIdx, setWrongNodeIdx] = useState<number | null>(null);
  const [hintText, setHintText] = useState<string>('Start at 1, then alternate 1 → A → 2 → B...');

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const errorPenaltyMsRef = useRef(0);
  const tapsRef = useRef(0);
  const transitionsRef = useRef<number[]>([]);
  const stepStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((nextExpected / totalNodes) * 100),
      progressLabel: `Node ${nextExpected}/${totalNodes}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [nextExpected, totalNodes, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      stepStartRef.current += performance.now() - pauseStartRef.current;
      pauseStartRef.current = null;
    }
  }, [paused]);

  const handleNodeTap = useCallback(
    (node: TrailNode) => {
      if (paused || finishedRef.current) return;
      if (node.index < nextExpected) return;

      tapsRef.current += 1;
      if (node.index === nextExpected) {
        const rt = Math.max(90, Math.round(performance.now() - stepStartRef.current));
        transitionsRef.current.push(rt);
        stepStartRef.current = performance.now();

        audioService.play('correct');
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round(105 - rt / 25));
        scoreRef.current += 110 + level * 14 + speedBonus + Math.min(50, streakRef.current * 4);

        const upcoming = nextExpected + 1;
        setNextExpected(upcoming);
        setWrongNodeIdx(null);

        if (upcoming >= totalNodes) {
          finishedRef.current = true;
          const accuracy = Math.round((totalNodes / Math.max(totalNodes, tapsRef.current)) * 100);
          const allRts = transitionsRef.current;
          const avgReactionMs = Math.round(
            allRts.reduce((a, b) => a + b, 0) / Math.max(1, allRts.length)
          );
          const rtVariabilityMs = computeStdDev(allRts);

          // Executive Switch Cost: alternating transitions mean vs fastest 25th-pct visual-search baseline
          const sortedRts = [...allRts].sort((a, b) => a - b);
          const p25 = sortedRts[Math.floor(sortedRts.length * 0.25)] ?? avgReactionMs;
          const switchCostMs = Math.max(0, Math.round(avgReactionMs - p25));

          onHudUpdate({
            progress: 100,
            progressLabel: `Node ${totalNodes}/${totalNodes}`,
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
            switchCostMs,
            trialsCompleted: tapsRef.current,
            correctCount: totalNodes,
            meta: {
              'Trail Span': `1–${cfg.pairCount} / A–${LETTERS[cfg.pairCount - 1]}`,
              'Switch Cost': `+${switchCostMs} ms`,
              'Error Latency': `${errorPenaltyMsRef.current} ms`,
            },
          });
        } else {
          setHintText(`Connected ${node.label} · Continue alternating order`);
        }
      } else {
        // Track strict error latency without resetting progress
        const errLatency = Math.max(50, Math.round(performance.now() - stepStartRef.current));
        errorPenaltyMsRef.current += errLatency;
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        scoreRef.current = Math.max(0, scoreRef.current - 25);
        setWrongNodeIdx(node.index);
        const expectedNode = nodes[nextExpected]!;
        setHintText(`Wrong node (${node.label}) — Next target is ${expectedNode.label}`);
        window.setTimeout(() => setWrongNodeIdx(null), 420);
      }
    },
    [cfg.pairCount, level, nextExpected, nodes, onComplete, onHudUpdate, paused, totalNodes]
  );

  const connectedNodes = nodes.slice(0, nextExpected);
  const compactNode = totalNodes >= 20;

  return (
    <div className="flex flex-col items-center justify-center space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-2 text-center">
        <span className="rounded-full bg-amber-50 border border-amber-200 px-3.5 py-1 text-xs font-bold text-amber-900">
          1 → A → 2 → B ... → {cfg.pairCount} → {LETTERS[cfg.pairCount - 1]}
        </span>
        <span className="text-xs font-medium text-slate-600">{hintText}</span>
      </div>

      <div className="relative h-[370px] sm:h-[420px] w-full max-w-2xl rounded-3xl border-2 border-border bg-slate-50 overflow-hidden">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {connectedNodes.map((node, i) => {
            if (i === 0) return null;
            const prev = connectedNodes[i - 1]!;
            return (
              <line
                key={node.index}
                x1={prev.xPct}
                y1={prev.yPct}
                x2={node.xPct}
                y2={node.yPct}
                stroke="#0D9488"
                strokeWidth="0.85"
                strokeLinecap="round"
                strokeOpacity="0.65"
              />
            );
          })}
        </svg>

        {nodes.map((node) => {
          const isCompleted = node.index < nextExpected;
          const isLastCompleted = node.index === nextExpected - 1;
          const isWrong = wrongNodeIdx === node.index;
          const isFirstPrompt = nextExpected === 0 && node.index === 0;

          return (
            <button
              key={node.index}
              type="button"
              disabled={paused || isCompleted}
              onClick={() => handleNodeTap(node)}
              style={{
                left: `${node.xPct}%`,
                top: `${node.yPct}%`,
                transform: 'translate(-50%, -50%)',
              }}
              aria-label={`Node ${node.label}${isCompleted ? ', completed' : ''}`}
              className={`absolute flex items-center justify-center rounded-full border-2 font-mono font-extrabold transition-all select-none ${
                compactNode ? 'h-10 w-10 text-xs sm:h-11 sm:w-11 sm:text-sm' : 'h-12 w-12 text-base'
              } ${
                isCompleted
                  ? isLastCompleted
                    ? 'bg-primary-600 border-primary-800 text-white scale-105 shadow-md'
                    : 'bg-teal-100 border-teal-400 text-teal-900'
                  : isWrong
                    ? 'bg-rose-500 border-rose-700 text-white scale-105'
                    : isFirstPrompt
                      ? 'bg-white border-primary-600 text-primary-800 ring-4 ring-primary-100 shadow-card'
                      : node.kind === 'number'
                        ? 'bg-white border-slate-300 text-ink hover:border-primary-500 hover:bg-primary-50 shadow-card'
                        : 'bg-indigo-50/70 border-indigo-200 text-secondary-700 hover:border-secondary-500 hover:bg-indigo-100 shadow-card'
              }`}
            >
              {node.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
