import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Zap,
  Award,
  BookOpen,
  Sparkles,
  Clock,
  ShieldAlert,
  ArrowRight,
  Star,
  Brain,
  Hash,
  MessageSquare,
  Box,
  Gauge,
  Crown,
  Flame,
  Smile,
} from 'lucide-react';
import type { GameId, Profile, SessionRecord } from '../types/cognitive';
import type {
  IqAgeBand,
  IqMode,
  IqPillar,
  IqQuestion,
  IqQuestionAttempt,
  IqSessionRecord,
} from '../types/iq';
import {
  buildIqAssessmentDeck,
  checkFullBaselineRetakeGuard,
  getLatestIqBand,
  getLocalizedIqPillarMeta,
  getWeakestIqPillar,
  IQ_PILLAR_META,
  IQ_PILLAR_ORDER,
  scoreIqAssessment,
} from '../services/iq/iqEngine';
import { computeDailyStreak } from '../services/adaptiveEngine';
import {
  formatOrdinal,
  getAgeBandOptions,
  getTierBadge,
  isKidsAgeBand,
} from '../utils/formatters';
import { CustomDropdown } from '../components/ui/CustomDropdown';
import { IqTestEngine } from '../components/IqTestEngine';
import { IqResultsView } from '../components/IqResultsView';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

interface IqLabViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  reducedMotion: boolean;
  onUpdateAgeBand: (ageBand: IqAgeBand) => void;
  onSaveIqSession: (params: {
    session: Omit<IqSessionRecord, 'id' | 'profileId' | 'timestamp' | 'isoTimestamp'>;
    updatedIqLevels: Partial<Record<IqPillar, number>>;
    masteredPillar?: IqPillar;
    masteredPillarLabel?: string;
  }) => { iqSession: IqSessionRecord; earnedGrandmaster: boolean };
  onGrandmasterTriggered: (info: {
    pillarOrGameName: string;
    domain: 'iq' | 'cognitive';
    onReplay: () => void;
  }) => void;
  onLaunchCognitiveGame: (gameId: GameId) => void;
  onDownloadPdf: () => void;
}

type IqSubView = 'hub' | 'testing' | 'results';

const PILLAR_ICONS: Record<IqPillar, React.ComponentType<{ className?: string }>> = {
  fluid: Brain,
  numerical: Hash,
  verbal: MessageSquare,
  spatial: Box,
  'working-memory': Gauge,
};

const PILLAR_STYLES: Record<
  IqPillar,
  { ring: string; bg: string; iconBg: string; bar: string }
> = {
  fluid: {
    ring: 'border-indigo-500 bg-indigo-50/70',
    bg: 'hover:border-indigo-300',
    iconBg: 'bg-indigo-100 text-indigo-700',
    bar: 'bg-indigo-600',
  },
  numerical: {
    ring: 'border-sky-500 bg-sky-50/70',
    bg: 'hover:border-sky-300',
    iconBg: 'bg-sky-100 text-sky-700',
    bar: 'bg-sky-600',
  },
  verbal: {
    ring: 'border-teal-500 bg-teal-50/70',
    bg: 'hover:border-teal-300',
    iconBg: 'bg-teal-100 text-teal-700',
    bar: 'bg-teal-600',
  },
  spatial: {
    ring: 'border-violet-500 bg-violet-50/70',
    bg: 'hover:border-violet-300',
    iconBg: 'bg-violet-100 text-violet-700',
    bar: 'bg-violet-600',
  },
  'working-memory': {
    ring: 'border-amber-500 bg-amber-50/70',
    bg: 'hover:border-amber-300',
    iconBg: 'bg-amber-100 text-amber-700',
    bar: 'bg-amber-500',
  },
};

export const IqLabView: React.FC<IqLabViewProps> = ({
  profile,
  sessions,
  iqSessions,
  reducedMotion,
  onUpdateAgeBand,
  onSaveIqSession,
  onGrandmasterTriggered,
  onLaunchCognitiveGame,
  onDownloadPdf,
}) => {
  const { locale, isHindi, t } = useLanguage();
  const [subView, setSubView] = useState<IqSubView>('hub');
  const [ageBand, setAgeBand] = useState<IqAgeBand>(profile.ageBand ?? '18-50');
  const isKidsMode = isKidsAgeBand(ageBand);
  const [fullStrictTimer, setFullStrictTimer] = useState<boolean>(
    !isKidsAgeBand(profile.ageBand)
  );
  const [practicePillar, setPracticePillar] = useState<IqPillar>('fluid');
  const [practiceLevel, setPracticeLevel] = useState<number>(profile.iqLevels.fluid ?? 1);
  const [showRetakeModal, setShowRetakeModal] = useState(false);

  useEffect(() => {
    const next = profile.ageBand ?? '18-50';
    setAgeBand(next);
    if (isKidsAgeBand(next)) {
      setFullStrictTimer(false);
    }
  }, [profile.ageBand, profile.id]);

  const handleAgeBandChange = (nextBand: IqAgeBand) => {
    setAgeBand(nextBand);
    onUpdateAgeBand(nextBand);
    setFullStrictTimer(!isKidsAgeBand(nextBand));
  };

  const [activeRun, setActiveRun] = useState<{
    mode: IqMode;
    questions: IqQuestion[];
    strictTimerSec: number | null;
    targetPillar?: IqPillar;
    targetLevel?: number;
  } | null>(null);

  const [latestResult, setLatestResult] = useState<{
    session: IqSessionRecord;
    attempts: IqQuestionAttempt[];
    targetPillar?: IqPillar;
    targetLevel?: number;
  } | null>(null);

  const latestBand = useMemo(() => getLatestIqBand(iqSessions), [iqSessions]);
  const weakest = useMemo(() => getWeakestIqPillar(iqSessions), [iqSessions]);
  const retakeGuard = useMemo(() => checkFullBaselineRetakeGuard(iqSessions), [iqSessions]);
  const streak = useMemo(() => computeDailyStreak(sessions), [sessions]);
  const bestIqLevel = useMemo(
    () => Math.max(...IQ_PILLAR_ORDER.map((p) => profile.iqLevels[p] ?? 1)),
    [profile.iqLevels]
  );

  const startSession = (
    mode: IqMode,
    options?: { overrideRetake?: boolean; pillar?: IqPillar; level?: number }
  ) => {
    if (mode === 'full' && retakeGuard.blockedByGuard && !options?.overrideRetake) {
      setShowRetakeModal(true);
      return;
    }

    audioService.play('click');
    const chosenPillar =
      options?.pillar ?? (mode === 'weak-spot' ? weakest.pillar : practicePillar);
    const chosenLevel =
      options?.level ?? (mode === 'practice' ? practiceLevel : profile.iqLevels[chosenPillar] ?? 1);

    const questions = buildIqAssessmentDeck({
      mode,
      profile,
      practicePillar: chosenPillar,
      practiceLevel: chosenLevel,
      weakSpotPillar: chosenPillar,
      isKidsMode,
      locale,
    });
    const strictTimerSec =
      mode === 'full' && fullStrictTimer
        ? 25 * 60
        : mode === 'quick' && !isKidsMode
          ? 6 * 60
          : null;

    setShowRetakeModal(false);
    setActiveRun({
      mode,
      questions,
      strictTimerSec,
      targetPillar: mode === 'practice' || mode === 'weak-spot' ? chosenPillar : undefined,
      targetLevel: chosenLevel,
    });
    setSubView('testing');
  };

  const handleTestComplete = (attempts: IqQuestionAttempt[]) => {
    if (!activeRun) return;
    const { sessionPayload, updatedIqLevels } = scoreIqAssessment({
      mode: activeRun.mode,
      ageBand,
      attempts,
      currentIqLevels: profile.iqLevels,
    });

    // Preserve explicit practice level when user picked a specific level pill (e.g. Level 10!)
    const effectiveLevel =
      activeRun.mode === 'practice' && activeRun.targetLevel
        ? activeRun.targetLevel
        : sessionPayload.levelPlayed;

    const finalPayload = {
      ...sessionPayload,
      levelPlayed: effectiveLevel,
    };

    const pillarLabel = activeRun.targetPillar
      ? IQ_PILLAR_META[activeRun.targetPillar].label
      : 'IQ Lab Reasoning';
    const localizedPillarLabel = activeRun.targetPillar
      ? getLocalizedIqPillarMeta(activeRun.targetPillar, locale).label
      : isHindi
        ? 'IQ लैब तर्क'
        : 'IQ Lab Reasoning';

    const { iqSession, earnedGrandmaster } = onSaveIqSession({
      session: finalPayload,
      updatedIqLevels,
      masteredPillar: activeRun.targetPillar,
      masteredPillarLabel: pillarLabel,
    });

    const capturedPillar = activeRun.targetPillar;
    const capturedMode = activeRun.mode;

    setLatestResult({
      session: iqSession,
      attempts,
      targetPillar: capturedPillar,
      targetLevel: effectiveLevel,
    });
    setActiveRun(null);
    setSubView('results');

    if (earnedGrandmaster) {
      onGrandmasterTriggered({
        pillarOrGameName: localizedPillarLabel,
        domain: 'iq',
        onReplay: () =>
          startSession(capturedMode, {
            pillar: capturedPillar,
            level: 10,
            overrideRetake: true,
          }),
      });
    }
  };

  if (subView === 'testing' && activeRun) {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 py-2">
        <IqTestEngine
          mode={activeRun.mode}
          ageBand={ageBand}
          questions={activeRun.questions}
          strictTimerSec={activeRun.strictTimerSec}
          onComplete={handleTestComplete}
          onExit={() => {
            setActiveRun(null);
            setSubView('hub');
          }}
        />
      </div>
    );
  }

  if (subView === 'results' && latestResult) {
    const mode = latestResult.session.mode;
    const pillar = latestResult.targetPillar;
    const lvl = latestResult.targetLevel ?? latestResult.session.levelPlayed;
    return (
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 py-3">
        <IqResultsView
          session={latestResult.session}
          attempts={latestResult.attempts}
          reducedMotion={reducedMotion}
          onLaunchCognitiveGame={onLaunchCognitiveGame}
          onDownloadPdf={onDownloadPdf}
          onNextLevel={
            lvl < 10
              ? () =>
                  startSession(mode === 'full' || mode === 'quick' ? 'practice' : mode, {
                    pillar: pillar ?? weakest.pillar,
                    level: Math.min(10, lvl + 1),
                  })
              : undefined
          }
          onRetryLevel={() =>
            startSession(mode, {
              pillar,
              level: lvl,
              overrideRetake: true,
            })
          }
          onReturnToHub={() => setSubView('hub')}
        />
      </div>
    );
  }

  const weakestMeta = getLocalizedIqPillarMeta(weakest.pillar, locale);
  const weakestLvl = profile.iqLevels[weakest.pillar] ?? 1;
  const weakestRingPct = Math.min(100, Math.max(12, weakestLvl * 10));
  const ringRadius = 22;
  const ringCirc = 2 * Math.PI * ringRadius;
  const ringOffset = ringCirc - (weakestRingPct / 100) * ringCirc;
  const selectedMasteredSet = new Set(profile.iqMasteredLevels?.[practicePillar] ?? []);
  const hasIqGrandmaster = (profile.grandmasterBadges ?? []).some((b) => b.domain === 'iq');
  const iqTier = getTierBadge({
    score: latestBand?.score ?? null,
    hasGrandmaster: hasIqGrandmaster,
    isKidsMode,
    locale,
  });
  const ageBandOptions = getAgeBandOptions(locale);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Pinned Compact IQ Lab Sub-Header (shrink-0) */}
      <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-200/70 bg-canvas/95 px-2.5 sm:px-4 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-ink truncate">
            {t.iqLab.title}
          </h1>
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${iqTier.badgeCls}`}
          >
            {iqTier.tone === 'gold' ? (
              <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
            ) : (
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
            )}
            {iqTier.label}
          </span>
        </div>
        <button
          type="button"
          onClick={() => startSession('weak-spot')}
          className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-secondary-600 to-indigo-700 px-3 text-xs font-extrabold text-white shadow-xs hover:from-secondary-700 hover:to-indigo-800 active:scale-[0.98] transition-all"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
          <span>{isHindi ? '6-प्रश्न अभ्यास ▶' : '6-Q Drill ▶'}</span>
        </button>
      </div>

      {/* Internal Scrollable IQ Lab Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 sm:px-4 pt-3 pb-3 space-y-5">
      {/* 1. MODERN DARK-INDIGO-TO-SLATE HERO SCORECARD */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 p-5 sm:p-7 text-white shadow-elevated ring-1 ring-inset ring-white/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-teal-400/15 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                {isKidsMode
                  ? isHindi
                    ? 'बच्चों का एडवेंचर मोड (8–15 वर्ष)'
                    : 'Kids Adventure Mode (8–15 yrs)'
                  : isHindi
                    ? '5-स्तंभ तर्क और मैट्रिक्स इंजन'
                    : '5-Pillar Reasoning & Matrix Engine'}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-extrabold ${iqTier.darkBadgeCls}`}
              >
                {iqTier.tone === 'gold' ? (
                  <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
                {iqTier.label}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {t.iqLab.title}
            </h1>
            <p className="text-xs sm:text-sm text-indigo-200/90 leading-relaxed">
              {isKidsMode
                ? isHindi
                  ? '8–15 वर्ष के बच्चों के लिए मजेदार चित्र पहेलियाँ, पैटर्न और स्टार बैज — बिना टाइमर के अपनी गति से सोचें!'
                  : 'Fun visual puzzles, pattern adventures, and star badges designed for ages 8–15 — untimed by default so you can think at your own pace!'
                : t.iqLab.subtitle}
            </p>
            {isKidsMode && (
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/95">
                <Smile className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isHindi
                    ? 'ऑनलाइन स्कोर मजेदार सीखने और कौशल बढ़ाने के लिए हैं — हर कोशिश आपका दिमाग तेज करती है!'
                    : 'Online scores are for fun learning and skill building — every try builds your brain!'}
                </span>
              </p>
            )}
          </div>

          {/* Side-by-Side Glassmorphic Metric Cards (Never Awkwardly Stacked) */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3 lg:min-w-[380px]">
            {isKidsMode ? (
              <>
                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'स्तर बैज' : 'Strength Tier'}
                  </p>
                  <p className="mt-1 text-sm sm:text-lg font-black text-amber-300 truncate">
                    {iqTier.label}
                  </p>
                  <p className="text-[11px] text-amber-200 tracking-tight" aria-label={`${iqTier.stars} / 5`}>
                    {'★'.repeat(iqTier.stars)}
                    <span className="opacity-35">{'★'.repeat(5 - iqTier.stars)}</span>
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'सर्वश्रेष्ठ स्तर' : 'Best Level'}
                  </p>
                  <p className="mt-1 font-mono text-sm sm:text-xl font-black text-teal-300 whitespace-nowrap">
                    L{bestIqLevel}/10
                  </p>
                  <p className="text-[10px] text-indigo-200/80 truncate">
                    {isHindi ? `${iqSessions.length} अभ्यास` : `${iqSessions.length} adventures`}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'लगातार दिन' : 'Daily Streak'}
                  </p>
                  <p className="mt-1 font-mono text-sm sm:text-xl font-black text-white whitespace-nowrap">
                    {isHindi ? `${streak} दिन` : `${streak}d`}
                  </p>
                  <p className="inline-flex items-center gap-1 text-[10px] text-indigo-200/80 truncate">
                    <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                    {isHindi ? 'बढ़िया!' : 'Keep going!'}
                  </p>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'IQ बैंड' : 'IQ Band'}
                  </p>
                  <p className="mt-1 font-mono tabular-nums text-sm sm:text-xl font-black text-white whitespace-nowrap">
                    {latestBand ? `${latestBand.iqBandLow}–${latestBand.iqBandHigh}` : isHindi ? 'बेसलाइन' : 'Baseline'}
                  </p>
                  <p className="text-[10px] text-indigo-200/80 truncate">
                    {latestBand
                      ? isHindi
                        ? `±${latestBand.marginOfError} अंक`
                        : `±${latestBand.marginOfError} pts`
                      : isHindi
                        ? 'अभी नहीं'
                        : 'Not taken'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'पर्सेंटाइल' : 'Percentile'}
                  </p>
                  <p className="mt-1 font-mono text-sm sm:text-xl font-black text-teal-300 whitespace-nowrap">
                    {latestBand ? formatOrdinal(latestBand.percentile, locale) : '—'}
                  </p>
                  <p className="text-[10px] text-indigo-200/80 truncate">
                    {latestBand
                      ? isHindi
                        ? `${iqSessions.length} सत्र`
                        : `${iqSessions.length} runs`
                      : isHindi
                        ? 'सामान्य रेंज'
                        : 'Normative'}
                  </p>
                </div>

                <div className="rounded-2xl border border-white/15 bg-white/10 p-2.5 sm:p-3.5 backdrop-blur-sm">
                  <p className="text-[9px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider text-indigo-200">
                    {isHindi ? 'सर्वश्रेष्ठ स्तर' : 'Best Level'}
                  </p>
                  <p className="mt-1 font-mono text-sm sm:text-xl font-black text-amber-300 whitespace-nowrap">
                    L{bestIqLevel}/10
                  </p>
                  <p className="inline-flex items-center gap-1 text-[10px] text-indigo-200/80 truncate">
                    <Flame className="h-3 w-3 text-amber-400" aria-hidden="true" />
                    {isHindi ? `${streak} दिन स्ट्रीक` : `${streak}d streak`}
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* 2. COMPACT, VIBRANT DAILY WEAK-SPOT DRILL BANNER */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-500/30 bg-gradient-to-r from-indigo-600 via-violet-600 to-teal-600 p-5 sm:p-6 text-white shadow-elevated">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {/* Circular Progress Ring */}
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
              <svg className="h-14 w-14 -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="5"
                />
                <circle
                  cx="28"
                  cy="28"
                  r={ringRadius}
                  fill="none"
                  stroke="#5EEAD4"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCirc}
                  strokeDashoffset={ringOffset}
                />
              </svg>
              <span className="absolute font-mono text-xs font-black text-white">
                L{weakestLvl}
              </span>
            </div>

            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                <Sparkles
                  className={`h-3.5 w-3.5 text-amber-300 ${reducedMotion ? '' : 'animate-pulse'}`}
                  aria-hidden="true"
                />
                <span>
                  {isHindi ? `लक्ष्य क्षेत्र · ${weakestMeta.label}` : `Weak-Spot Target · ${weakestMeta.label}`}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold leading-tight">
                {t.iqLab.weakSpotTitle}
              </h2>
              <p className="text-xs text-indigo-100 leading-relaxed max-w-lg">
                {isHindi
                  ? `${weakestMeta.label} को मजबूत करने के लिए 6 स्मार्ट प्रश्न और आसान नियम व्याख्या।`
                  : `6 targeted adaptive questions focused on sharpening ${weakestMeta.label.toLowerCase()} with step-by-step rule breakdowns.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => startSession('weak-spot')}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-6 py-3 text-sm font-black text-indigo-900 shadow-lg hover:bg-indigo-50 active:scale-[0.99] transition-all"
          >
            <span>{isHindi ? '6-प्रश्न अभ्यास शुरू करें ▶' : 'Start 6-Q Drill ▶'}</span>
          </button>
        </div>
      </section>

      {/* 3. CRISP 2-COLUMN ASSESSMENT CARDS */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Quick 5-Min Check */}
        <article className="bg-card p-6 flex flex-col justify-between gap-5 hover:-translate-y-0.5 hover:shadow-elevated transition-all">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm">
                <Zap className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 font-mono text-xs font-bold text-teal-800">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {isKidsMode
                  ? isHindi
                    ? '8 चित्र प्रश्न · बिना टाइमर'
                    : '8 Visual Qs · Untimed'
                  : isHindi
                    ? '10 प्रश्न · ~5 मिनट'
                    : '10 Qs · ~5 min'}
              </span>
            </div>

            <div>
              <h2 className="text-xl font-extrabold text-ink">
                {isKidsMode ? (isHindi ? 'तेज़ दिमागी एडवेंचर' : 'Quick Brain Adventure') : t.iqLab.quickTitle}
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                {isKidsMode
                  ? isHindi
                    ? 'आसान चित्र पहेलियाँ, आकार और बच्चों के लिए शब्द संकेत — बिना टाइमर के दबाव के स्टार कमाएं!'
                    : 'Bite-sized visual puzzles, shapes, and kid-friendly word clues with zero timer pressure. Earn stars and build your thinking skills!'
                  : t.iqLab.quickDesc}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-[11px] font-semibold">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-slate-700">
                {isKidsMode ? (isHindi ? 'चित्र आधारित' : 'Visual-First') : isHindi ? 'हर स्तंभ से 2' : '2 per Pillar'}
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-slate-700">
                {isKidsMode ? (isHindi ? 'आरामदायक गति' : 'Gentle Pace') : isHindi ? '±10 अंक मार्जिन' : '±10 pt Margin'}
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 text-slate-700">
                {isKidsMode ? (isHindi ? 'स्टार बैज' : 'Star Tier Badge') : isHindi ? 'तुरंत बैंड' : 'Instant Band'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => startSession('quick')}
            className="btn-primary w-full text-sm font-extrabold"
          >
            <span>{t.iqLab.quickCta}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </article>

        {/* Full Baseline Assessment */}
        <article className="bg-card p-6 flex flex-col justify-between gap-5 border-indigo-200 hover:-translate-y-0.5 hover:shadow-elevated transition-all">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-sm">
                <Award className="h-6 w-6" aria-hidden="true" />
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 font-mono text-xs font-bold text-indigo-800">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {isHindi ? '30 प्रश्न · 25 मिनट' : '30 Qs · 25 min'}
              </span>
            </div>

            <div>
              <h2 className="text-xl font-extrabold text-ink">{t.iqLab.fullTitle}</h2>
              <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                {t.iqLab.fullDesc}
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <label
                  htmlFor="iq-age-band"
                  className="text-xs font-bold uppercase tracking-wider text-slate-600 shrink-0"
                >
                  {isHindi ? 'आयु वर्ग' : 'Age Band'}
                </label>
                <CustomDropdown<IqAgeBand>
                  id="iq-age-band"
                  ariaLabel={isHindi ? 'आयु वर्ग' : 'Age Band'}
                  value={ageBand}
                  options={ageBandOptions.map((opt) => ({
                    value: opt.value,
                    label: opt.label,
                    description: opt.description,
                  }))}
                  onChange={handleAgeBandChange}
                  className="w-full sm:w-56"
                  accent="indigo"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5">
                <label className="flex min-h-[44px] items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fullStrictTimer}
                    onChange={(e) => setFullStrictTimer(e.target.checked)}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                  <span>
                    {isKidsMode
                      ? isHindi
                        ? 'वैकल्पिक आरामदायक टाइमर (बच्चों के लिए बंद)'
                        : 'Optional Gentle Timer (Off by default for Kids)'
                      : isHindi
                        ? '25-मिनट सख्त टाइमर'
                        : '25-Min Strict Timer'}
                  </span>
                </label>
                {isKidsMode && (
                  <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-900">
                    {isHindi ? 'बच्चों के अनुकूल' : 'Kids-Friendly'}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => startSession('full')}
            className="btn-indigo w-full text-sm font-extrabold"
          >
            <span>{t.iqLab.fullCta}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </article>
      </div>

      {/* 4. REDESIGNED PRACTICE & LEARN LAB (Interactive Pillar Cards + Tactile 1–10 Level Grid) */}
      <section className="bg-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-ink">{t.iqLab.practiceTitle}</h2>
              <p className="text-xs sm:text-sm text-slate-600">
                {isHindi
                  ? 'कोई भी तर्क स्तंभ चुनें और बिना टाइमर के अभ्यास व नियम व्याख्या के लिए स्तर (1–10) चुनें।'
                  : 'Select any reasoning pillar and tap any level pill (1–10) for untimed drills with interactive rule breakdowns.'}
              </p>
            </div>
          </div>
          <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-800">
            {isHindi ? 'बिना टाइमर · पंक्ति 1→3 संकेत' : 'Untimed · Visual Row 1→3 Hints'}
          </span>
        </div>

        {/* Interactive Color-Coded Pillar Selection Cards */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isHindi ? '1. तर्क स्तंभ चुनें' : '1. Choose Reasoning Pillar'}
          </p>
          <div
            role="radiogroup"
            aria-label={isHindi ? 'IQ तर्क स्तंभ चुनें' : 'Choose IQ reasoning pillar'}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5"
          >
            {IQ_PILLAR_ORDER.map((pillar) => {
              const Icon = PILLAR_ICONS[pillar];
              const meta = getLocalizedIqPillarMeta(pillar, locale);
              const style = PILLAR_STYLES[pillar];
              const isSelected = practicePillar === pillar;
              const lvl = profile.iqLevels[pillar] ?? 1;
              const masteredCount = (profile.iqMasteredLevels?.[pillar] ?? []).length;

              return (
                <button
                  key={pillar}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => {
                    audioService.play('click');
                    setPracticePillar(pillar);
                    setPracticeLevel(lvl);
                  }}
                  className={`flex flex-col justify-between gap-2.5 rounded-2xl border-2 p-3 text-left transition-all ${
                    isSelected
                      ? `${style.ring} shadow-sm`
                      : `border-slate-200 bg-white ${style.bg}`
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-xl ${style.iconBg}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="rounded-md bg-white/90 border border-slate-200 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-ink">
                      L{lvl}
                    </span>
                  </div>
                  <div>
                    <p className="text-xs font-extrabold text-ink leading-tight">
                      {meta.shortLabel}
                    </p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {masteredCount > 0
                        ? isHindi
                          ? `${masteredCount}★ पूर्ण`
                          : `${masteredCount}★ mastered`
                        : isHindi
                          ? 'अभ्यास चुनें'
                          : 'Tap to drill'}
                    </p>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                    <div
                      className={`h-full rounded-full ${style.bar} transition-all duration-300`}
                      style={{ width: `${lvl * 10}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tactile 1–10 Level Selector Grid */}
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isHindi
                ? `2. कठिनाई स्तर चुनें (${getLocalizedIqPillarMeta(practicePillar, locale).label})`
                : `2. Select Difficulty Level (${getLocalizedIqPillarMeta(practicePillar, locale).label})`}
            </p>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1 text-amber-700">
                <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-hidden="true" />
                {isHindi ? '100% माहिर' : '100% Mastered'}
              </span>
              <span>{isHindi ? 'स्तर 10 (100%) = ग्रैंडमास्टर!' : 'Level 10 (100%) = Grandmaster!'}</span>
            </div>
          </div>

          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {Array.from({ length: 10 }, (_, idx) => {
              const num = idx + 1;
              const isSelected = practiceLevel === num;
              const isMastered = selectedMasteredSet.has(num);
              const isCurrentAdaptive = (profile.iqLevels[practicePillar] ?? 1) === num;

              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setPracticeLevel(num);
                  }}
                  aria-pressed={isSelected}
                  aria-label={isHindi ? `स्तर ${num}${isMastered ? ', 100% पूर्ण' : ''}` : `Level ${num}${isMastered ? ', 100% mastered' : ''}`}
                  className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 font-mono text-sm font-extrabold transition-all ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-md ring-2 ring-indigo-200'
                      : isMastered
                        ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50 text-ink hover:border-indigo-300 hover:bg-white'
                  }`}
                >
                  <span>{num}</span>
                  {isMastered && (
                    <Star
                      className={`h-3 w-3 mt-0.5 ${
                        isSelected ? 'fill-amber-300 text-amber-200' : 'fill-amber-400 text-amber-500'
                      }`}
                      aria-hidden="true"
                    />
                  )}
                  {!isMastered && isCurrentAdaptive && (
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-teal-300' : 'bg-indigo-500'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <p className="text-xs text-slate-600">
            {isHindi ? 'चयनित:' : 'Selected:'}{' '}
            <strong className="text-ink">
              {getLocalizedIqPillarMeta(practicePillar, locale).label} · {isHindi ? `स्तर ${practiceLevel}` : `Level ${practiceLevel}`}
            </strong>
            {practiceLevel === 10 &&
              (isHindi
                ? ' (स्तर 10 ग्रैंडमास्टर अनलॉक करने के लिए 100% लाएं!)'
                : ' (Achieve 100% to unlock Level 10 Grandmaster!)')}
          </p>
          <button
            type="button"
            onClick={() =>
              startSession('practice', { pillar: practicePillar, level: practiceLevel })
            }
            className="btn-indigo px-6"
          >
            <span>
              {isHindi ? `स्तर ${practiceLevel} अभ्यास शुरू करें` : `Start Level ${practiceLevel} Practice`}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      {/* 5. UPGRADED 5-PILLAR ADAPTIVE REASONING LEVELS ROW */}
      <section className="bg-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-ink">
              {isHindi ? 'स्मार्ट तर्क स्तर (1–10)' : 'Adaptive Reasoning Mastery (1–10)'}
            </h2>
            <p className="text-xs text-slate-500">
              {isHindi
                ? 'सभी 5 स्तंभों में अभ्यास पूरा करने पर स्तर अपने आप समायोजित होते हैं।'
                : 'Automatically adapts as you complete checks and practice drills across all 5 pillars.'}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {IQ_PILLAR_ORDER.map((p) => {
            const meta = getLocalizedIqPillarMeta(p, locale);
            const style = PILLAR_STYLES[p];
            const lvl = profile.iqLevels[p] ?? 1;
            const masteredLevels = profile.iqMasteredLevels?.[p] ?? [];
            const isGrandmaster = masteredLevels.includes(10);

            return (
              <div
                key={p}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 hover:border-indigo-200 hover:bg-white hover:shadow-card transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold ${meta.badge}`}>
                    {meta.shortLabel}
                  </span>
                  {isGrandmaster ? (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                      <Crown className="h-3 w-3" aria-hidden="true" />
                      GM
                    </span>
                  ) : lvl >= 8 ? (
                    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[10px] font-bold text-teal-800">
                      {isHindi ? 'उन्नत' : 'Advanced'}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-baseline justify-between">
                  <p className="font-mono text-xl font-black text-ink">
                    {isHindi ? `स्तर ${lvl}` : `Lvl ${lvl}`}
                  </p>
                  <span className="font-mono text-xs text-slate-500">{lvl * 10}%</span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className={`h-full rounded-full ${style.bar} transition-all duration-500`}
                    style={{ width: `${lvl * 10}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <WellnessDisclaimer variant="footer" />
      </div>

      {/* 7-Day Retake Guard Modal (Portaled to document.body so scroll never clips) */}
      {showRetakeModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-start sm:items-center justify-center bg-slate-900/55 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-4 backdrop-blur-xs overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="retake-guard-title"
            onClick={() => setShowRetakeModal(false)}
          >
            <div
              className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-amber-200 bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="retake-guard-title" className="text-lg font-bold text-ink">
                    {t.iqLab.retakeGuardTitle}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {isHindi
                      ? `अंतिम पूर्ण बेसलाइन: ${retakeGuard.lastFullDate} · सुझाई गई प्रतीक्षा: ${retakeGuard.daysRemaining} दिन`
                      : `Last Full Baseline: ${retakeGuard.lastFullDate} · Recommended wait: ${retakeGuard.daysRemaining}d`}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{t.iqLab.retakeGuardBody}</p>
              <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowRetakeModal(false);
                    startSession('practice');
                  }}
                  className="btn-primary"
                >
                  {t.iqLab.retakeUsePractice}
                </button>
                <button
                  type="button"
                  onClick={() => startSession('full', { overrideRetake: true })}
                  className="btn-secondary text-xs"
                >
                  {t.iqLab.retakeOverride}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
