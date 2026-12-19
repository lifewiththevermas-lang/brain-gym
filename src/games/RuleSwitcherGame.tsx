import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getRuleSwitcherConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type RuleMode = 'COLOR' | 'SHAPE' | 'COUNT';
type ColorId = 'teal' | 'indigo' | 'crimson' | 'amber';
type ShapeId = 'circle' | 'square' | 'triangle' | 'diamond';

interface BinSpec {
  id: number;
  hotkey: string;
  countValue: number;
  colorId: ColorId;
  colorName: string;
  colorCode: string;
  hex: string;
  shapeId: ShapeId;
  shapeName: string;
}

const BINS: BinSpec[] = [
  { id: 0, hotkey: '1', countValue: 1, colorId: 'teal', colorName: 'Teal', colorCode: 'TL', hex: '#0D9488', shapeId: 'circle', shapeName: 'Circle' },
  { id: 1, hotkey: '2', countValue: 2, colorId: 'indigo', colorName: 'Indigo', colorCode: 'IN', hex: '#4F46E5', shapeId: 'square', shapeName: 'Square' },
  { id: 2, hotkey: '3', countValue: 3, colorId: 'crimson', colorName: 'Red', colorCode: 'RD', hex: '#DC2626', shapeId: 'triangle', shapeName: 'Triangle' },
  { id: 3, hotkey: '4', countValue: 4, colorId: 'amber', colorName: 'Amber', colorCode: 'AM', hex: '#D97706', shapeId: 'diamond', shapeName: 'Diamond' },
];

interface SwitchTrial {
  rule: RuleMode;
  isSwitch: boolean;
  colorBin: BinSpec;
  shapeBin: BinSpec;
  countBin: BinSpec;
}

function buildTrials(count: number, switchProb: number, trivalent: boolean): SwitchTrial[] {
  const availableRules: RuleMode[] = trivalent ? ['COLOR', 'SHAPE', 'COUNT'] : ['COLOR', 'SHAPE'];
  const trials: SwitchTrial[] = [];
  let currentRule: RuleMode = availableRules[Math.floor(Math.random() * availableRules.length)]!;

  for (let i = 0; i < count; i++) {
    let isSwitch = false;
    if (i > 0 && Math.random() < switchProb) {
      const otherRules = availableRules.filter((r) => r !== currentRule);
      currentRule = otherRules[Math.floor(Math.random() * otherRules.length)]!;
      isSwitch = true;
    }

    // Guarantee distinct bins for color, shape, and count so the active rule is truly required
    const shuffled = [...BINS].sort(() => Math.random() - 0.5);
    const colorBin = shuffled[0]!;
    const shapeBin = shuffled[1]!;
    const countBin = shuffled[2]!;

    trials.push({ rule: currentRule, isSwitch, colorBin, shapeBin, countBin });
  }
  return trials;
}

const ShapeSvg: React.FC<{ shape: ShapeId; hex: string; size?: number }> = ({
  shape,
  hex,
  size = 54,
}) => (
  <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
    {shape === 'circle' && <circle cx="40" cy="40" r="30" fill={hex} />}
    {shape === 'square' && <rect x="13" y="13" width="54" height="54" rx="10" fill={hex} />}
    {shape === 'triangle' && <polygon points="40,10 70,68 10,68" fill={hex} />}
    {shape === 'diamond' && <polygon points="40,8 72,40 40,72 8,40" fill={hex} />}
  </svg>
);

export const RuleSwitcherGame: React.FC<GameProps> = ({
  level,
  paused,
  colorBlindMode,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getRuleSwitcherConfig(level), [level]);
  const trialsRef = useRef<SwitchTrial[]>(
    buildTrials(cfg.totalTrials, cfg.switchProb, cfg.trivalent)
  );

  const [trialIdx, setTrialIdx] = useState(0);
  const [locked, setLocked] = useState(false);
  const [cueFaded, setCueFaded] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const commissionErrorsRef = useRef(0);
  const stayRtsRef = useRef<number[]>([]);
  const switchRtsRef = useRef<number[]>([]);
  const trialStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const finishedRef = useRef(false);

  const currentTrial = trialsRef.current[trialIdx]!;

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((trialIdx / cfg.totalTrials) * 100),
      progressLabel: `Card ${Math.min(trialIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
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

  // Cue fade-out timer at Level 4+ (forces working-memory rule maintenance!)
  useEffect(() => {
    if (cfg.cueFadeMs <= 0 || paused || locked) {
      setCueFaded(false);
      return;
    }
    setCueFaded(false);
    let rafId = 0;
    const tick = (now: number) => {
      if (now - trialStartRef.current >= cfg.cueFadeMs) {
        setCueFaded(true);
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg.cueFadeMs, locked, paused, trialIdx]);

  const handleBinSelect = useCallback(
    (bin: BinSpec) => {
      if (paused || locked || finishedRef.current) return;
      setLocked(true);

      const rt = Math.max(90, Math.round(performance.now() - trialStartRef.current));
      if (currentTrial.isSwitch) {
        switchRtsRef.current.push(rt);
      } else {
        stayRtsRef.current.push(rt);
      }

      const expectedBin =
        currentTrial.rule === 'COLOR'
          ? currentTrial.colorBin
          : currentTrial.rule === 'SHAPE'
            ? currentTrial.shapeBin
            : currentTrial.countBin;
      const isCorrect = bin.id === expectedBin.id;

      if (isCorrect) {
        audioService.play('correct');
        correctRef.current += 1;
        streakRef.current += 1;
        const speedBonus = Math.max(10, Math.round(95 - rt / 25));
        scoreRef.current +=
          105 +
          level * 14 +
          speedBonus +
          (currentTrial.isSwitch ? 30 : 0) +
          Math.min(50, streakRef.current * 4);
        setFeedback({ ok: true, msg: `${rt} ms${currentTrial.isSwitch ? ' · Clean switch!' : ''}` });
      } else {
        audioService.play('wrong');
        commissionErrorsRef.current += 1;
        streakRef.current = 0;
        const targetVal =
          currentTrial.rule === 'COLOR'
            ? expectedBin.colorName
            : currentTrial.rule === 'SHAPE'
              ? expectedBin.shapeName
              : `${expectedBin.countValue} items`;
        setFeedback({
          ok: false,
          msg: `Active rule was ${currentTrial.rule} (${targetVal})`,
        });
      }

      const nextIdx = trialIdx + 1;
      onHudUpdate({
        progress: Math.round((nextIdx / cfg.totalTrials) * 100),
        progressLabel: `Card ${Math.min(nextIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
        score: scoreRef.current,
        streak: streakRef.current,
      });

      const waitStart = performance.now();
      const wait = (now: number) => {
        if (now - waitStart >= 350) {
          if (nextIdx >= cfg.totalTrials) {
            finishedRef.current = true;
            const allRts = [...stayRtsRef.current, ...switchRtsRef.current];
            const avgReactionMs = Math.round(
              allRts.reduce((a, b) => a + b, 0) / Math.max(1, allRts.length)
            );
            const rtVariabilityMs = computeStdDev(allRts);
            const stayAvg =
              stayRtsRef.current.length > 0
                ? Math.round(
                    stayRtsRef.current.reduce((a, b) => a + b, 0) / stayRtsRef.current.length
                  )
                : avgReactionMs;
            const switchAvg =
              switchRtsRef.current.length > 0
                ? Math.round(
                    switchRtsRef.current.reduce((a, b) => a + b, 0) / switchRtsRef.current.length
                  )
                : avgReactionMs;
            const switchCostMs = switchAvg - stayAvg;

            onComplete({
              score: scoreRef.current,
              accuracy: Math.round((correctRef.current / cfg.totalTrials) * 100),
              avgReactionMs,
              rtVariabilityMs,
              omissionErrors: 0,
              commissionErrors: commissionErrorsRef.current,
              switchCostMs,
              trialsCompleted: cfg.totalTrials,
              correctCount: correctRef.current,
              meta: {
                'Switch Cost': `${switchCostMs >= 0 ? '+' : ''}${switchCostMs} ms`,
                'Stay RT': `${stayAvg} ms`,
                Rules: cfg.trivalent ? 'Color / Shape / Count' : 'Color / Shape',
              },
            });
            return;
          }
          setTrialIdx(nextIdx);
          setFeedback(null);
          setLocked(false);
          trialStartRef.current = performance.now();
          return;
        }
        window.requestAnimationFrame(wait);
      };
      window.requestAnimationFrame(wait);
    },
    [cfg.totalTrials, cfg.trivalent, currentTrial, level, locked, onComplete, onHudUpdate, paused, trialIdx]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused || locked) return;
      const bin = BINS.find((b) => b.hotkey === e.key);
      if (bin) {
        e.preventDefault();
        handleBinSelect(bin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBinSelect, locked, paused]);

  const itemCount = cfg.trivalent ? currentTrial.countBin.countValue : 1;

  return (
    <div className="flex flex-col items-center justify-center space-y-5">
      {/* Dynamic Rule Banner (with Cue Fade at L4+) */}
      <div
        className={`w-full max-w-md rounded-2xl border-2 px-5 py-3 text-center transition-opacity ${
          cueFaded
            ? 'border-slate-300 bg-slate-100 text-slate-500'
            : currentTrial.rule === 'COLOR'
              ? 'border-primary-500 bg-primary-50 text-primary-900'
              : currentTrial.rule === 'SHAPE'
                ? 'border-secondary-500 bg-secondary-50 text-secondary-900'
                : 'border-amber-500 bg-amber-50 text-amber-900'
        }`}
        aria-live="polite"
      >
        <p className="text-[11px] font-bold uppercase tracking-widest opacity-80">
          {cueFaded
            ? 'Cue Faded — Recall Active Rule'
            : currentTrial.isSwitch
              ? 'Rule Switched!'
              : 'Current Rule'}
        </p>
        <p className="text-xl font-black tracking-wide">
          {cueFaded ? 'MATCH BY •••' : `MATCH BY ${currentTrial.rule}`}
        </p>
      </div>

      {/* Stimulus Card (Trivalent at Level 7+: Color + Shape + Count 1..4) */}
      <div className="flex min-h-[176px] w-52 flex-col items-center justify-center rounded-3xl border-2 border-border bg-slate-50 p-4 shadow-inner">
        <div
          className={`grid items-center justify-items-center gap-2 ${
            itemCount === 1 ? 'grid-cols-1' : 'grid-cols-2'
          }`}
        >
          {Array.from({ length: itemCount }, (_, i) => (
            <ShapeSvg
              key={i}
              shape={currentTrial.shapeBin.shapeId}
              hex={currentTrial.colorBin.hex}
              size={itemCount === 1 ? 82 : 44}
            />
          ))}
        </div>
        <span className="mt-2 text-xs font-bold text-slate-700 text-center">
          {cfg.trivalent ? `${itemCount}× ` : ''}
          {colorBlindMode
            ? `${currentTrial.colorBin.colorName} [${currentTrial.colorBin.colorCode}] · ${currentTrial.shapeBin.shapeName}`
            : currentTrial.shapeBin.shapeName}
        </span>
      </div>

      <div className="h-5 text-center">
        {feedback && (
          <span className={`font-mono text-sm font-bold ${feedback.ok ? 'text-teal-700' : 'text-rose-600'}`}>
            {feedback.msg}
          </span>
        )}
      </div>

      {/* 4 Sorting Bins */}
      <div className="grid w-full max-w-xl grid-cols-2 sm:grid-cols-4 gap-2.5">
        {BINS.map((bin) => (
          <button
            key={bin.id}
            type="button"
            disabled={paused || locked}
            onClick={() => handleBinSelect(bin)}
            className="flex min-h-[112px] flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-slate-200 bg-white p-3 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-1">
              {cfg.trivalent && (
                <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-extrabold text-amber-900">
                  {bin.countValue}×
                </span>
              )}
              <ShapeSvg shape={bin.shapeId} hex={bin.hex} size={36} />
            </div>
            <span className="text-xs font-bold text-ink">
              {bin.colorName} {bin.shapeName}
            </span>
            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              {colorBlindMode ? `${bin.colorCode} · Key ${bin.hotkey}` : `Key ${bin.hotkey}`}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
