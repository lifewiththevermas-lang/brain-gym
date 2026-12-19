import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, OctagonAlert } from 'lucide-react';
import type { GameProps } from '../types/cognitive';
import { audioService } from '../services/audioService';
import { getGoNoGoConfig } from '../services/difficultyConfig';
import { computeStdDev } from '../services/adaptiveEngine';

type StimulusKind = 'wait' | 'go' | 'nogo' | 'feedback';

interface TrialSpec {
  isGo: boolean;
  waitMs: number;
}

function buildTrials(count: number, noGoRatio: number, isiMin: number, isiMax: number): TrialSpec[] {
  return Array.from({ length: count }, () => ({
    isGo: Math.random() >= noGoRatio,
    waitMs: isiMin + Math.floor(Math.random() * Math.max(100, isiMax - isiMin)),
  }));
}

export const GoNoGoGame: React.FC<GameProps> = ({
  level,
  paused,
  colorBlindMode,
  onHudUpdate,
  onComplete,
}) => {
  const cfg = useMemo(() => getGoNoGoConfig(level), [level]);
  const trialsRef = useRef<TrialSpec[]>(
    buildTrials(cfg.totalTrials, cfg.noGoRatio, cfg.isiMinMs, cfg.isiMaxMs)
  );

  const [trialIdx, setTrialIdx] = useState(0);
  const [stage, setStage] = useState<StimulusKind>('wait');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const correctRef = useRef(0);
  const commissionErrorsRef = useRef(0); // False alarms + premature taps
  const omissionErrorsRef = useRef(0); // Missed GO cues
  const goReactionsRef = useRef<number[]>([]);
  const stageStartRef = useRef<number>(performance.now());
  const pauseStartRef = useRef<number | null>(null);
  const handledCurrentRef = useRef(false);
  const finishedRef = useRef(false);

  const finishGame = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    const avgReactionMs =
      goReactionsRef.current.length > 0
        ? Math.round(
            goReactionsRef.current.reduce((a, b) => a + b, 0) / goReactionsRef.current.length
          )
        : 0;
    const rtVariabilityMs = computeStdDev(goReactionsRef.current);
    const accuracy = Math.round((correctRef.current / cfg.totalTrials) * 100);

    onHudUpdate({
      progress: 100,
      progressLabel: `Cue ${cfg.totalTrials}/${cfg.totalTrials}`,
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
      trialsCompleted: cfg.totalTrials,
      correctCount: correctRef.current,
      meta: {
        'No-Go Ratio': `${Math.round(cfg.noGoRatio * 100)}%`,
        Window: `${cfg.responseWindowMs} ms`,
        'False Alarms': commissionErrorsRef.current,
        Omissions: omissionErrorsRef.current,
      },
    });
  }, [cfg, onComplete, onHudUpdate]);

  const moveToNextTrial = useCallback(
    (nextIndex: number) => {
      if (nextIndex >= cfg.totalTrials) {
        finishGame();
        return;
      }
      handledCurrentRef.current = false;
      setTrialIdx(nextIndex);
      setFeedback(null);
      stageStartRef.current = performance.now();
      setStage('wait');
    },
    [cfg.totalTrials, finishGame]
  );

  useEffect(() => {
    onHudUpdate({
      progress: Math.round((trialIdx / cfg.totalTrials) * 100),
      progressLabel: `Cue ${Math.min(trialIdx + 1, cfg.totalTrials)}/${cfg.totalTrials}`,
      score: scoreRef.current,
      streak: streakRef.current,
    });
  }, [trialIdx, cfg.totalTrials, onHudUpdate]);

  useEffect(() => {
    if (paused) {
      pauseStartRef.current = performance.now();
    } else if (pauseStartRef.current !== null) {
      stageStartRef.current += performance.now() - pauseStartRef.current;
      pauseStartRef.current = null;
    }
  }, [paused]);

  useEffect(() => {
    if (paused || finishedRef.current) return;
    const spec = trialsRef.current[trialIdx]!;
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - stageStartRef.current;
      if (stage === 'wait') {
        if (elapsed >= spec.waitMs) {
          stageStartRef.current = performance.now();
          audioService.play('cue');
          setStage(spec.isGo ? 'go' : 'nogo');
          return;
        }
      } else if (stage === 'go' || stage === 'nogo') {
        if (elapsed >= cfg.responseWindowMs) {
          if (!handledCurrentRef.current) {
            handledCurrentRef.current = true;
            if (stage === 'nogo') {
              audioService.play('correct');
              correctRef.current += 1;
              streakRef.current += 1;
              scoreRef.current += 110 + level * 10;
              setFeedback({ ok: true, msg: 'Clean hold! (+No-Go control)' });
            } else {
              audioService.play('wrong');
              omissionErrorsRef.current += 1;
              streakRef.current = 0;
              setFeedback({ ok: false, msg: 'Missed GO cue (Omission)' });
            }
            stageStartRef.current = performance.now();
            setStage('feedback');
            return;
          }
        }
      } else if (stage === 'feedback') {
        if (elapsed >= 440) {
          moveToNextTrial(trialIdx + 1);
          return;
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [cfg.responseWindowMs, level, moveToNextTrial, paused, stage, trialIdx]);

  const handleAction = useCallback(() => {
    if (paused || finishedRef.current || stage === 'feedback') return;

    if (stage === 'wait') {
      audioService.play('wrong');
      commissionErrorsRef.current += 1;
      streakRef.current = 0;
      handledCurrentRef.current = true;
      setFeedback({ ok: false, msg: 'Premature tap — wait for cue!' });
      stageStartRef.current = performance.now();
      setStage('feedback');
      return;
    }

    if (handledCurrentRef.current) return;
    handledCurrentRef.current = true;
    const rt = Math.max(80, Math.round(performance.now() - stageStartRef.current));

    if (stage === 'go') {
      audioService.play('correct');
      goReactionsRef.current.push(rt);
      correctRef.current += 1;
      streakRef.current += 1;
      const speedBonus = Math.max(15, Math.round((cfg.responseWindowMs - rt) / 10));
      scoreRef.current += 120 + level * 15 + speedBonus + Math.min(50, streakRef.current * 5);
      setFeedback({ ok: true, msg: `GO: ${rt} ms` });
    } else if (stage === 'nogo') {
      audioService.play('wrong');
      commissionErrorsRef.current += 1;
      streakRef.current = 0;
      setFeedback({ ok: false, msg: `Commission Error (${rt} ms) — Hold on NO-GO!` });
    }

    stageStartRef.current = performance.now();
    setStage('feedback');
  }, [cfg.responseWindowMs, level, paused, stage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleAction();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleAction, paused]);

  return (
    <div className="flex flex-col items-center justify-center space-y-6">
      <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs font-semibold text-slate-600">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-teal-800">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          GO Circle = Tap / Space
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-amber-800">
          <OctagonAlert className="h-3.5 w-3.5" aria-hidden="true" />
          HOLD Diamond = Do Not Tap
        </span>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-600">
          {cfg.responseWindowMs}ms window
        </span>
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          handleAction();
        }}
        disabled={paused}
        aria-label={
          stage === 'go'
            ? 'GO cue active, press now'
            : stage === 'nogo'
              ? 'NO-GO decoy active, do not press'
              : 'Wait for cue'
        }
        className={`flex h-60 w-full max-w-md flex-col items-center justify-center rounded-3xl border-4 transition-colors select-none cursor-pointer ${
          stage === 'go'
            ? 'bg-primary-600 border-primary-800 text-white shadow-elevated'
            : stage === 'nogo'
              ? 'bg-amber-500 border-amber-700 text-slate-950 shadow-elevated'
              : 'bg-slate-50 border-dashed border-slate-300 text-slate-500'
        }`}
      >
        {stage === 'wait' && (
          <div className="space-y-2 text-center">
            <div className="mx-auto h-4 w-4 rounded-full bg-slate-300" />
            <p className="text-sm font-semibold uppercase tracking-widest">Focus &amp; Wait...</p>
          </div>
        )}

        {stage === 'go' && (
          <div className="flex flex-col items-center space-y-2">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white bg-white/15">
              <CheckCircle2 className="h-11 w-11 text-white" aria-hidden="true" />
            </div>
            <span className="text-3xl font-black tracking-wider">GO!</span>
            <span className="text-xs font-semibold uppercase tracking-wider opacity-95">
              {colorBlindMode ? '[CIRCLE · TARGET · TAP NOW]' : 'TAP / PRESS SPACE'}
            </span>
          </div>
        )}

        {stage === 'nogo' && (
          <div className="flex flex-col items-center space-y-2">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-slate-900 bg-white/30 rotate-45">
              <OctagonAlert className="h-11 w-11 -rotate-45 text-slate-950" aria-hidden="true" />
            </div>
            <span className="text-3xl font-black tracking-wider">HOLD</span>
            <span className="text-xs font-bold uppercase tracking-wider">
              {colorBlindMode ? '[DIAMOND · DECOY · DO NOT TAP]' : 'DO NOT PRESS'}
            </span>
          </div>
        )}

        {stage === 'feedback' && feedback && (
          <div className="px-4 text-center">
            <p
              className={`font-mono text-xl font-extrabold ${
                feedback.ok ? 'text-teal-700' : 'text-rose-600'
              }`}
            >
              {feedback.msg}
            </p>
          </div>
        )}
      </button>

      <p className="text-xs text-slate-500">
        Randomized {cfg.isiMinMs}–{cfg.isiMaxMs}ms ISI · Latency measured with{' '}
        <code className="font-mono">performance.now()</code>.
      </p>
    </div>
  );
};
