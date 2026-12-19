import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Play,
  Pause,
  RotateCcw,
  LogOut,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  Minus,
  Keyboard,
  Smartphone,
  Clock,
  Flame,
  Award,
  Sparkles,
  ArrowRight,
} from 'lucide-react';
import type {
  ActiveMixState,
  GameDefinition,
  GameHudUpdate,
  GameProps,
  GameRunResult,
  SessionRecord,
} from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { getLocalizedGame, PILLAR_COLORS } from '../services/gameRegistry';
import { getDifficultyBadgeSummary } from '../services/difficultyConfig';
import { audioService } from '../services/audioService';
import { ErrorBoundary } from './ErrorBoundary';
import { WellnessDisclaimer } from './WellnessDisclaimer';
import { GameIntroDemo } from './GameIntroDemo';

type ShellPhase = 'briefing' | 'countdown' | 'playing' | 'paused' | 'summary';

interface GameShellProps {
  game: GameDefinition;
  level: number;
  colorBlindMode: boolean;
  reducedMotion: boolean;
  mixState: ActiveMixState | null;
  onSessionComplete: (result: GameRunResult, levelPlayed: number) => {
    session: SessionRecord;
    justLockedBaseline: boolean;
  };
  onExit: () => void;
  onNextMixGame?: () => void;
  renderGame: (props: GameProps) => React.ReactNode;
}

export const GameShell: React.FC<GameShellProps> = ({
  game: rawGame,
  level,
  colorBlindMode,
  reducedMotion,
  mixState,
  onSessionComplete,
  onExit,
  onNextMixGame,
  renderGame,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const game = getLocalizedGame(rawGame.id, locale);
  const [phase, setPhase] = useState<ShellPhase>('briefing');
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const [roundKey, setRoundKey] = useState<number>(1);
  const [playedLevel, setPlayedLevel] = useState<number>(level);
  const [hud, setHud] = useState<GameHudUpdate>({
    progress: 0,
    progressLabel: '0%',
    score: 0,
    streak: 0,
  });
  const [tapFeedback, setTapFeedback] = useState<'none' | 'good' | 'wrong'>('none');
  const prevHudRef = useRef<{ score: number; streak: number }>({ score: 0, streak: 0 });
  const feedbackTimerRef = useRef<number | null>(null);
  const [summaryData, setSummaryData] = useState<{
    result: GameRunResult;
    session: SessionRecord;
    justLockedBaseline: boolean;
  } | null>(null);

  const completedGuardRef = useRef<boolean>(false);
  const colors = PILLAR_COLORS[game.pillar];

  // Reset shell if switching games (e.g., advancing in Daily Mix)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    setPhase('briefing');
    setCountdownNum(3);
    setRoundKey((k) => k + 1);
    setPlayedLevel(level);
    setSummaryData(null);
    completedGuardRef.current = false;
    prevHudRef.current = { score: 0, streak: 0 };
    setTapFeedback('none');
    setHud({
      progress: 0,
      progressLabel: '0%',
      score: 0,
      streak: 0,
    });
  }, [game.id]);

  // Countdown timer driven by performance.now()
  useEffect(() => {
    if (phase !== 'countdown') return;
    const totalMs = reducedMotion ? 900 : 2400;
    const stepMs = totalMs / 3;
    const startTs = performance.now();
    let lastBeep = 3;
    setCountdownNum(3);
    audioService.play('countdown');

    let rafId = 0;
    const tick = (now: number) => {
      const elapsed = now - startTs;
      if (elapsed >= totalMs) {
        audioService.play('start');
        setPhase('playing');
        return;
      }
      const remainingStep = Math.max(1, 3 - Math.floor(elapsed / stepMs));
      if (remainingStep !== lastBeep) {
        lastBeep = remainingStep;
        setCountdownNum(remainingStep);
        audioService.play('countdown');
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [phase, reducedMotion]);

  // Global Escape key to toggle pause while playing/paused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (phase === 'playing') {
          e.preventDefault();
          audioService.play('click');
          setPhase('paused');
        } else if (phase === 'paused') {
          e.preventDefault();
          audioService.play('click');
          setPhase('playing');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  const startRound = useCallback(
    (targetLevel: number) => {
      completedGuardRef.current = false;
      setPlayedLevel(targetLevel);
      setSummaryData(null);
      prevHudRef.current = { score: 0, streak: 0 };
      setTapFeedback('none');
      setHud({
        progress: 0,
        progressLabel: '0%',
        score: 0,
        streak: 0,
      });
      setRoundKey((k) => k + 1);
      setPhase('countdown');
    },
    []
  );

  const handleHudUpdate = useCallback(
    (nextHud: GameHudUpdate) => {
      const prev = prevHudRef.current;
      if (!reducedMotion) {
        if (nextHud.score > prev.score || nextHud.streak > prev.streak) {
          setTapFeedback('good');
          if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = window.setTimeout(() => setTapFeedback('none'), 340);
        } else if (prev.streak > 0 && nextHud.streak === 0 && nextHud.progress > 0) {
          setTapFeedback('wrong');
          if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
          feedbackTimerRef.current = window.setTimeout(() => setTapFeedback('none'), 280);
        }
      }
      prevHudRef.current = { score: nextHud.score, streak: nextHud.streak };
      setHud(nextHud);
    },
    [reducedMotion]
  );

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const handleComplete = useCallback(
    (result: GameRunResult) => {
      if (completedGuardRef.current) return;
      completedGuardRef.current = true;
      const saved = onSessionComplete(result, playedLevel);
      if (saved.session.nextLevel > saved.session.levelPlayed) {
        audioService.play('levelUp');
      } else {
        audioService.play('complete');
      }
      setSummaryData({
        result,
        session: saved.session,
        justLockedBaseline: saved.justLockedBaseline,
      });
      setPhase('summary');
    },
    [onSessionComplete, playedLevel]
  );

  const isMixActive = mixState !== null;
  const hasMoreMixGames =
    mixState !== null && mixState.currentIndex < mixState.queue.length - 1;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden mx-auto w-full max-w-4xl px-3 py-2.5 sm:px-6 sm:py-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.625rem,env(safe-area-inset-bottom))]">
      {/* Pinned Top Bar (shrink-0) */}
      <div className="shrink-0 mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {phase === 'briefing' || phase === 'summary' ? (
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onExit();
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-white text-slate-700 hover:bg-slate-50"
              aria-label={t.gameShell.backBtn}
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : null}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${colors.badge}`}>
                {t.pillars[game.pillar]}
              </span>
              {isMixActive && mixState && (
                <span className="inline-flex items-center rounded-full bg-secondary-50 px-2 py-0.5 text-[11px] font-semibold text-secondary-700 border border-secondary-100">
                  {t.gameShell.mixStepLabel} {mixState.currentIndex + 1}/{mixState.queue.length}
                </span>
              )}
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                {t.gameShell.levelLabel} {phase === 'briefing' ? level : playedLevel}
              </span>
            </div>
            <h1 className="text-base sm:text-lg font-bold text-ink truncate leading-tight mt-0.5">
              {game.name}
            </h1>
          </div>
        </div>

        {(phase === 'playing' || phase === 'paused') && (
          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              setPhase((p) => (p === 'playing' ? 'paused' : 'playing'));
            }}
            className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs shrink-0"
            aria-label={t.gameShell.pauseBtn}
          >
            <Pause className="h-4 w-4" aria-hidden="true" />
            <span>{t.gameShell.pauseBtn}</span>
          </button>
        )}
      </div>

      {/* BRIEFING VIEW — Pinned Start Exercise footer guarantees zero-scroll CTA visibility at 375x667 & 667x375 */}
      {phase === 'briefing' && (
        <div className="flex-1 min-h-0 bg-card flex flex-col overflow-hidden animate-page-enter">
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-primary-700">
                  {t.gameShell.briefingTitle}
                </p>
                <p className="text-xs sm:text-sm text-slate-600">{game.shortDesc}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
                  <Clock className="h-3 w-3 text-primary-600" aria-hidden="true" />
                  ~{Math.max(1, Math.round(game.estimatedSeconds / 60))} {isHindi ? 'मिनट' : 'min'}
                </span>
                <span className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1 font-mono text-[11px] font-semibold tabular-nums text-primary-800 border border-primary-100">
                  <Award className="h-3 w-3" aria-hidden="true" />
                  L{level}/10
                </span>
                <span className="inline-flex items-center rounded-lg bg-indigo-50 px-2.5 py-1 text-[10px] font-mono font-semibold tabular-nums text-secondary-800 border border-indigo-100">
                  {getDifficultyBadgeSummary(game.id, level)}
                </span>
              </div>
            </div>

            {/* Capped Visual Intro Demo + How to Play */}
            <div className="grid gap-3.5 lg:grid-cols-12 items-start">
              <div className="lg:col-span-6">
                <GameIntroDemo
                  gameId={game.id}
                  videoUrl={game.videoUrl}
                  reducedMotion={reducedMotion}
                />
              </div>

              <div className="lg:col-span-6 space-y-3">
                <div className="rounded-xl border border-border bg-slate-50/70 p-3 space-y-1.5">
                  <h3 className="text-xs font-bold text-ink">{t.gameShell.rulesHeading}</h3>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {game.rules.map((rule, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary-100 text-[10px] font-bold text-primary-800">
                          {idx + 1}
                        </span>
                        <span className="leading-relaxed">{rule}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-border bg-slate-50/70 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold text-ink">{t.gameShell.controlsHeading}</h3>
                    <span className="text-[10px] font-semibold text-primary-700">
                      {game.targetSkill}
                    </span>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-slate-700">
                    <Keyboard className="mt-0.5 h-3.5 w-3.5 shrink-0 text-secondary-600" aria-hidden="true" />
                    <div>
                      <span className="font-semibold text-ink">{t.gameShell.keyboardLabel}: </span>
                      {game.controls.keyboard}
                    </div>
                  </div>
                  <div className="flex items-start gap-2 text-xs text-slate-700">
                    <Smartphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-600" aria-hidden="true" />
                    <div>
                      <span className="font-semibold text-ink">{t.gameShell.touchLabel}: </span>
                      {game.controls.touch}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Pinned Briefing CTA Footer (Always visible without scrolling) */}
          <div className="shrink-0 border-t border-slate-200/80 bg-white px-3.5 py-2.5 sm:px-5 sm:py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  onExit();
                }}
                className="btn-secondary min-h-[44px] px-4 py-2 text-xs sm:text-sm"
              >
                {t.gameShell.backBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  startRound(level);
                }}
                className="btn-primary min-h-[44px] flex-1 sm:flex-none px-6 py-2 text-sm sm:text-base"
                autoFocus
              >
                <Play className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                {t.gameShell.startBtn}
              </button>
            </div>
            <WellnessDisclaimer variant="inline" />
          </div>
        </div>
      )}

      {/* COUNTDOWN VIEW */}
      {phase === 'countdown' && (
        <div className="flex-1 min-h-0 bg-card flex flex-col items-center justify-center p-6 text-center">
          <p className="text-sm font-semibold uppercase tracking-widest text-primary-700">
            {t.gameShell.getReady}
          </p>
          <div
            className="mt-4 flex h-28 w-28 items-center justify-center rounded-3xl bg-primary-50 border-2 border-primary-200 text-6xl font-extrabold text-primary-700 font-mono tabular-nums"
            aria-live="assertive"
          >
            {countdownNum}
          </div>
          <p className="mt-5 text-sm text-slate-600">{game.targetSkill}</p>
        </div>
      )}

      {/* ACTIVE GAMEPLAY + HUD + PAUSE OVERLAY */}
      {(phase === 'playing' || phase === 'paused') && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden gap-2.5 animate-page-enter">
          {/* Crisp High-Contrast Real-Time HUD (shrink-0) */}
          <div className="shrink-0 rounded-2xl border border-slate-200/90 bg-white/95 p-2.5 sm:p-3.5 shadow-sm backdrop-blur-sm">
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 sm:gap-3 items-center">
              <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {isHindi ? 'प्रगति' : 'Progress'}
                </p>
                <p className="mt-0.5 font-mono text-sm sm:text-base font-extrabold tabular-nums text-ink">
                  {hud.progressLabel}
                </p>
              </div>
              <div
                className={`rounded-xl border px-3 py-2 transition-colors duration-200 ${
                  tapFeedback === 'good'
                    ? 'border-emerald-300 bg-emerald-50/80'
                    : 'border-primary-100 bg-primary-50/40'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-primary-800">
                  {t.gameShell.scoreLabel}
                </p>
                <p className="mt-0.5 font-mono text-sm sm:text-base font-extrabold tabular-nums text-primary-700">
                  {hud.score.toLocaleString()}
                </p>
              </div>
              <div
                className={`rounded-xl border px-3 py-2 transition-colors duration-200 ${
                  hud.streak >= 3
                    ? 'border-amber-300 bg-amber-50'
                    : 'border-slate-200/70 bg-slate-50'
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {t.gameShell.streakLabel}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 font-mono text-sm sm:text-base font-extrabold tabular-nums text-amber-600">
                  <Flame
                    className={`h-4 w-4 ${hud.streak >= 3 ? 'fill-amber-500 text-amber-600' : ''}`}
                    aria-hidden="true"
                  />
                  {hud.streak}
                </p>
              </div>
              {hud.timeRemainingSec !== undefined ? (
                <div
                  className={`col-span-3 sm:col-span-1 rounded-xl border px-3 py-2 sm:text-right ${
                    hud.timeRemainingSec <= 10
                      ? 'border-rose-300 bg-rose-50'
                      : 'border-slate-200/70 bg-slate-50'
                  }`}
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {isHindi ? 'बचा समय' : 'Time Left'}
                  </p>
                  <p
                    className={`mt-0.5 font-mono text-sm sm:text-base font-extrabold tabular-nums ${
                      hud.timeRemainingSec <= 10 ? 'text-rose-600' : 'text-ink'
                    }`}
                  >
                    {Math.max(0, Math.ceil(hud.timeRemainingSec))}s
                  </p>
                </div>
              ) : (
                <div className="hidden sm:block rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-right">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    {t.gameShell.levelLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-sm sm:text-base font-extrabold tabular-nums text-indigo-800">
                    L{playedLevel}/10
                  </p>
                </div>
              )}
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary-600 to-emerald-500 transition-all duration-200"
                style={{ width: `${Math.max(0, Math.min(100, hud.progress))}%` }}
              />
            </div>
          </div>

          {/* Game Canvas Container with Subtle Tap Feedback */}
          <div
            className={`relative flex-1 min-h-0 overflow-y-auto bg-card p-3.5 sm:p-6 flex flex-col justify-center ${
              tapFeedback === 'good'
                ? 'animate-tap-good border-emerald-300/80'
                : tapFeedback === 'wrong'
                  ? 'animate-tap-wrong border-rose-300/80'
                  : ''
            }`}
          >
            <ErrorBoundary
              scope="game"
              onReset={() => startRound(playedLevel)}
              onExit={onExit}
            >
              <React.Fragment key={`${game.id}-${roundKey}`}>
                {renderGame({
                  level: playedLevel,
                  paused: phase === 'paused',
                  colorBlindMode,
                  reducedMotion,
                  onHudUpdate: handleHudUpdate,
                  onComplete: handleComplete,
                })}
              </React.Fragment>
            </ErrorBoundary>

            {/* Pause Confirmation Overlay */}
            {phase === 'paused' && (
              <div
                className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-slate-900/65 p-4 backdrop-blur-xs"
                role="dialog"
                aria-modal="true"
                aria-labelledby="pause-overlay-title"
              >
                <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-elevated space-y-4">
                  <h2 id="pause-overlay-title" className="text-xl font-bold text-ink">
                    {t.gameShell.pauseTitle}
                  </h2>
                  <p className="text-sm text-slate-600">{t.gameShell.pauseSubtitle}</p>
                  <div className="flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        setPhase('playing');
                      }}
                      className="btn-primary w-full"
                      autoFocus
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {t.gameShell.resumeBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        startRound(playedLevel);
                      }}
                      className="btn-secondary w-full"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      {t.gameShell.restartBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        onExit();
                      }}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      {t.gameShell.quitBtn}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* END-OF-ROUND SUMMARY */}
      {phase === 'summary' && summaryData && (
        <div className="flex-1 min-h-0 overflow-y-auto bg-card p-5 sm:p-7 space-y-5 animate-page-enter">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-700 border border-primary-200">
              <CheckCircle2 className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="text-2xl font-bold text-ink">{t.gameShell.summaryTitle}</h2>
            <p className="text-sm text-slate-600">
              {game.name} · {t.gameShell.levelLabel} {summaryData.session.levelPlayed}
            </p>
          </div>

          {summaryData.justLockedBaseline && (
            <div className="flex items-center gap-3 rounded-xl border border-secondary-200 bg-secondary-50 p-4 text-sm font-medium text-secondary-800">
              <Sparkles className="h-5 w-5 shrink-0 text-secondary-600" aria-hidden="true" />
              <span>{t.gameShell.baselineUnlockedToast}</span>
            </div>
          )}

          {/* Primary Psychometric Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-primary-200 bg-primary-50/50 p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary-800">
                {isHindi ? 'दिमागी स्कोर' : 'Cognitive Score'}
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold text-primary-800">
                {summaryData.session.normalizedScore}
                <span className="text-sm font-semibold text-primary-700">/100</span>
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 font-mono">
                {summaryData.session.score.toLocaleString()} {isHindi ? 'अंक' : 'pts'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-slate-50 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.gameShell.accuracyLabel}
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold text-ink">
                {summaryData.session.accuracy}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summaryData.result.correctCount} / {summaryData.result.trialsCompleted}{' '}
                {isHindi ? 'सही' : 'correct'}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-slate-50 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {t.gameShell.avgReactionLabel}
              </p>
              <p className="mt-1 font-mono text-3xl font-extrabold text-secondary-700">
                {summaryData.session.avgReactionMs}{' '}
                <span className="text-sm font-semibold">ms</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                {isHindi ? 'स्थिरता:' : 'Focus SD:'} ±{summaryData.session.rtVariabilityMs} ms
              </p>
            </div>
            <div className="rounded-xl border border-border bg-slate-50 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {isHindi ? 'त्रुटि विवरण' : 'Error Breakdown'}
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-ink">
                {summaryData.session.commissionErrors}C / {summaryData.session.omissionErrors}O
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summaryData.session.switchCostMs !== null &&
                summaryData.session.switchCostMs !== undefined
                  ? `${isHindi ? 'स्विच समय:' : 'Switch Cost:'} ${summaryData.session.switchCostMs >= 0 ? '+' : ''}${summaryData.session.switchCostMs}ms`
                  : isHindi
                    ? 'गलत टैप / छूटे लक्ष्य'
                    : 'Commission / Omission'}
              </p>
            </div>
          </div>

          {/* Adaptive Level Feedback + Why Your Level Changed */}
          <div
            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 ${
              summaryData.session.nextLevel > summaryData.session.levelPlayed
                ? 'border-teal-200 bg-teal-50 text-teal-900'
                : summaryData.session.nextLevel < summaryData.session.levelPlayed
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-slate-50 text-slate-800'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3">
              {summaryData.session.nextLevel > summaryData.session.levelPlayed ? (
                <TrendingUp className="mt-0.5 sm:mt-0 h-6 w-6 shrink-0 text-teal-700" aria-hidden="true" />
              ) : summaryData.session.nextLevel < summaryData.session.levelPlayed ? (
                <TrendingDown className="mt-0.5 sm:mt-0 h-6 w-6 shrink-0 text-amber-700" aria-hidden="true" />
              ) : (
                <Minus className="mt-0.5 sm:mt-0 h-6 w-6 shrink-0 text-slate-600" aria-hidden="true" />
              )}
              <div>
                <p className="text-sm font-bold">
                  {summaryData.session.nextLevel > summaryData.session.levelPlayed
                    ? t.gameShell.levelUpMsg
                    : summaryData.session.nextLevel < summaryData.session.levelPlayed
                      ? t.gameShell.levelDownMsg
                      : t.gameShell.levelSteadyMsg}
                </p>
                <p className="text-xs opacity-90 leading-relaxed mt-0.5">
                  {isHindi
                    ? `अगला अभ्यास लेवल: ${summaryData.session.nextLevel} / 10 (सटीकता ${summaryData.session.accuracy}%)`
                    : summaryData.session.levelReason ??
                      `Next session adaptive difficulty: Level ${summaryData.session.nextLevel} / 10`}
                </p>
              </div>
            </div>
            <span className="self-start sm:self-center shrink-0 rounded-xl bg-white/85 px-3 py-1.5 font-mono text-sm font-bold shadow-xs">
              L{summaryData.session.levelPlayed} → L{summaryData.session.nextLevel}
            </span>
          </div>

          {/* Optional extra game telemetry */}
          {summaryData.result.meta && Object.keys(summaryData.result.meta).length > 0 && (
            <div className="flex flex-wrap gap-2">
              {Object.entries(summaryData.result.meta).map(([k, v]) => (
                <span
                  key={k}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white px-3 py-1 text-xs font-medium text-slate-700"
                >
                  <span className="text-slate-500">{k}:</span>
                  <span className="font-mono font-semibold text-ink">{v}</span>
                </span>
              ))}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onExit();
              }}
              className="btn-secondary"
            >
              {t.gameShell.doneBtn}
            </button>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  startRound(summaryData.session.nextLevel);
                }}
                className="btn-secondary"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {t.gameShell.replayBtn} (L{summaryData.session.nextLevel})
              </button>

              {isMixActive && hasMoreMixGames && onNextMixGame && (
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    onNextMixGame();
                  }}
                  className="btn-indigo px-6"
                  autoFocus
                >
                  <span>{t.gameShell.nextInMix}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}

              {isMixActive && !hasMoreMixGames && (
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    onExit();
                  }}
                  className="btn-primary px-6"
                  autoFocus
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  {t.gameShell.finishMix}
                </button>
              )}
            </div>
          </div>

          <WellnessDisclaimer variant="inline" />
        </div>
      )}
    </div>
  );
};
