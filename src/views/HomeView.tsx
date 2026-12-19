import React, { useMemo } from 'react';
import {
  Brain,
  Sparkles,
  Flame,
  Activity,
  Play,
  ArrowRight,
  HelpCircle,
  LogOut,
  CheckCircle2,
  LineChart,
  Crown,
  Star,
  Trophy,
  Smile,
} from 'lucide-react';
import type { GameId, Profile, SessionRecord } from '../types/cognitive';
import type { IqSessionRecord } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';
import {
  computeDailyStreak,
  getReadinessStatus,
  selectDailyMixGames,
} from '../services/adaptiveEngine';
import { getLatestIqBand, IQ_PILLAR_ORDER } from '../services/iq/iqEngine';
import {
  formatOrdinal,
  getTierBadge,
  isKidsAgeBand,
} from '../utils/formatters';
import { audioService } from '../services/audioService';

interface DeviceChampionInfo {
  profileName: string;
  topScore: number;
  highestLevel: number;
  isGoldChampion: boolean;
}

interface HomeViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  allProfiles: Profile[];
  allSessions: SessionRecord[];
  allIqSessions: IqSessionRecord[];
  reducedMotion: boolean;
  onEnterCognitiveLab: () => void;
  onStartDailyMix: (queue: GameId[]) => void;
  onEnterIqLab: () => void;
  onOpenAnalytics: () => void;
  onOpenGuide: () => void;
  onLogout: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  sessions,
  iqSessions,
  allProfiles,
  allSessions,
  allIqSessions,
  reducedMotion,
  onEnterCognitiveLab,
  onStartDailyMix,
  onEnterIqLab,
  onOpenAnalytics,
  onOpenGuide,
  onLogout,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const isKidsMode = isKidsAgeBand(profile.ageBand);
  const streak = useMemo(() => computeDailyStreak(sessions), [sessions]);
  const readiness = useMemo(
    () => getReadinessStatus(profile, sessions, streak),
    [profile, sessions, streak]
  );
  const dailyMixQueue = useMemo(() => selectDailyMixGames(profile, sessions), [profile, sessions]);
  const latestIq = useMemo(() => getLatestIqBand(iqSessions), [iqSessions]);

  const highestCognitiveLevel = useMemo(
    () => Math.max(1, ...Object.values(profile.levels)),
    [profile.levels]
  );
  const highestIqLevel = useMemo(
    () => Math.max(1, ...IQ_PILLAR_ORDER.map((p) => profile.iqLevels[p] ?? 1)),
    [profile.iqLevels]
  );

  const hasCognitiveGrandmaster = useMemo(
    () =>
      (profile.grandmasterBadges ?? []).some((b) => b.domain === 'cognitive') ||
      sessions.some((s) => s.levelPlayed === 10 && s.accuracy === 100),
    [profile.grandmasterBadges, sessions]
  );
  const hasIqGrandmaster = useMemo(
    () =>
      (profile.grandmasterBadges ?? []).some((b) => b.domain === 'iq') ||
      iqSessions.some((s) => s.levelPlayed === 10 && s.accuracy === 100),
    [iqSessions, profile.grandmasterBadges]
  );

  const cognitiveAvgScore = useMemo(() => {
    if (sessions.length === 0) return null;
    const recent = [...sessions].sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);
    return Math.round(recent.reduce((sum, s) => sum + s.normalizedScore, 0) / recent.length);
  }, [sessions]);

  const cognitiveTier = getTierBadge({
    score: cognitiveAvgScore,
    hasGrandmaster: hasCognitiveGrandmaster,
    isKidsMode,
    locale,
  });
  const iqTier = getTierBadge({
    score: latestIq?.score ?? null,
    hasGrandmaster: hasIqGrandmaster,
    isKidsMode,
    locale,
  });

  // Top Record / Device Champion per lab across all local profiles
  const cognitiveChampion = useMemo<DeviceChampionInfo | null>(() => {
    let best: DeviceChampionInfo | null = null;
    for (const p of allProfiles) {
      const pSessions = allSessions.filter((s) => s.profileId === p.id);
      const isGold =
        (p.grandmasterBadges ?? []).some((b) => b.domain === 'cognitive') ||
        pSessions.some((s) => s.levelPlayed === 10 && s.accuracy === 100);
      if (pSessions.length === 0 && !isGold) continue;
      const topScore =
        pSessions.length > 0 ? Math.max(...pSessions.map((s) => s.normalizedScore)) : 100;
      const highestLevel = Math.max(1, ...Object.values(p.levels));
      if (
        !best ||
        (isGold && !best.isGoldChampion) ||
        (isGold === best.isGoldChampion &&
          (topScore > best.topScore ||
            (topScore === best.topScore && highestLevel > best.highestLevel)))
      ) {
        best = { profileName: p.name, topScore, highestLevel, isGoldChampion: isGold };
      }
    }
    return best;
  }, [allProfiles, allSessions]);

  const iqChampion = useMemo<DeviceChampionInfo | null>(() => {
    let best: DeviceChampionInfo | null = null;
    for (const p of allProfiles) {
      const pIq = allIqSessions.filter((s) => s.profileId === p.id);
      const isGold =
        (p.grandmasterBadges ?? []).some((b) => b.domain === 'iq') ||
        pIq.some((s) => s.levelPlayed === 10 && s.accuracy === 100);
      if (pIq.length === 0 && !isGold) continue;
      const topScore = pIq.length > 0 ? Math.max(...pIq.map((s) => s.score)) : 100;
      const highestLevel = Math.max(1, ...IQ_PILLAR_ORDER.map((k) => p.iqLevels[k] ?? 1));
      if (
        !best ||
        (isGold && !best.isGoldChampion) ||
        (isGold === best.isGoldChampion &&
          (topScore > best.topScore ||
            (topScore === best.topScore && highestLevel > best.highestLevel)))
      ) {
        best = { profileName: p.name, topScore, highestLevel, isGoldChampion: isGold };
      }
    }
    return best;
  }, [allIqSessions, allProfiles]);

  const baselineCount = Math.min(3, sessions.length);

  return (
    <div className="space-y-6">
      {/* Calm, Uncluttered Post-Login Home Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-bold uppercase tracking-widest text-primary-700">
              {isHindi ? 'Brain Gym अभ्यास केंद्र' : 'Brain Gym Workspace'}
            </p>
            {isKidsMode && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                <Smile className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                {isHindi ? 'बच्चों का मोड (8–15 वर्ष)' : 'Kids Mode (8–15 yrs)'}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
            {isHindi ? `नमस्ते, ${profile.name}` : `Welcome back, ${profile.name}`}
          </h1>
          <p className="mt-0.5 text-sm text-slate-600">
            {isKidsMode
              ? isHindi
                ? 'नीचे कोई भी मज़ेदार खेल चुनें, सितारे जीतें और आगे बढ़ें!'
                : 'Pick a brain adventure below to earn stars and level up!'
              : isHindi
                ? 'आज का अभ्यास शुरू करने के लिए नीचे कोई लैब चुनें।'
                : 'Choose your training lab below to begin today\u2019s session.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(profile.grandmasterBadges?.length ?? 0) > 0 && (
            <div className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-yellow-50 px-3 py-2 text-xs font-extrabold text-amber-900 shadow-xs">
              <Crown className="h-4 w-4 text-amber-600" aria-hidden="true" />
              <span>
                {isHindi
                  ? `गोल्ड ग्रैंडमास्टर (${profile.grandmasterBadges!.length})`
                  : `Gold Grandmaster (${profile.grandmasterBadges!.length})`}
              </span>
            </div>
          )}
          <div className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border border-border bg-white px-3.5 py-2 shadow-card">
            <Flame className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <span className="font-mono text-sm font-extrabold text-ink">
              {streak} {streak === 1 ? t.home.dayUnit : t.home.daysUnit}
            </span>
            <span className="text-xs text-slate-500">{isHindi ? 'लगातार' : 'streak'}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onOpenGuide();
            }}
            aria-label={t.onboarding.helpButtonLabel}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <HelpCircle className="h-4 w-4 text-primary-600" aria-hidden="true" />
            <span className="hidden sm:inline">{isHindi ? 'गाइड' : 'Guide'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onLogout();
            }}
            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-4 w-4 text-slate-500" aria-hidden="true" />
            <span>{isHindi ? 'लॉग आउट' : 'Log Out'}</span>
          </button>
        </div>
      </header>

      {/* TWO PROMINENT EQUAL-SIZED HERO TILES: Cognitive Lab | IQ Lab */}
      <section aria-label="Primary Training Labs" className="grid gap-5 md:grid-cols-2">
        {/* Tile 1: Cognitive Lab (Teal #0D9488) */}
        <article className="relative overflow-hidden rounded-3xl border border-slate-200/80 ring-1 ring-primary-200/60 bg-white p-6 sm:p-8 shadow-sm hover:shadow-elevated hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-5">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary-600 to-teal-400" />
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-600 text-white shadow-sm">
                <Brain className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${cognitiveTier.badgeCls}`}
                >
                  {cognitiveTier.tone === 'gold' ? (
                    <Crown className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  ) : (
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  )}
                  {cognitiveTier.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-1 font-mono text-xs font-bold text-teal-800">
                  <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                  L{highestCognitiveLevel}/10
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {t.homeHub.cognitiveTileTitle}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {t.homeHub.cognitiveTileSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {t.home.readinessLabel}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-primary-700">
                  {readiness.score}/100
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {isHindi ? 'शीर्ष लेवल' : 'Top Level'}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-ink">
                  L{highestCognitiveLevel}/10
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {isHindi ? 'बेसलाइन' : 'Baseline'}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-ink">
                  {profile.baselineLockedAt ? (isHindi ? 'सेट' : 'Locked') : `${baselineCount}/3`}
                </p>
              </div>
            </div>

            {/* Top Record / Device Champion Highlight Strip */}
            <div
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                cognitiveChampion?.isGoldChampion
                  ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 text-amber-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {cognitiveChampion?.isGoldChampion ? (
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm ${
                      reducedMotion ? '' : 'animate-pulse'
                    }`}
                  >
                    <Crown className="h-4 w-4" aria-hidden="true" />
                  </span>
                ) : (
                  <Trophy className="h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
                )}
                <span className="truncate font-semibold">
                  {cognitiveChampion ? (
                    <>
                      {isHindi ? 'डिवाइस चैंपियन:' : 'Device Champion:'}{' '}
                      <strong className="font-extrabold text-ink">
                        {cognitiveChampion.profileName}
                      </strong>
                    </>
                  ) : isHindi ? (
                    'डिवाइस चैंपियन: पहला रिकॉर्ड बनाने के लिए खेलें!'
                  ) : (
                    'Device Champion: Play to claim the top record!'
                  )}
                </span>
              </div>
              {cognitiveChampion && (
                <span className="shrink-0 font-mono text-[11px] font-extrabold text-primary-800">
                  {cognitiveChampion.topScore}/100 · L{cognitiveChampion.highestLevel}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onEnterCognitiveLab();
              }}
              className="btn-primary w-full text-base min-h-[52px]"
            >
              <span>{t.homeHub.cognitiveCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onStartDailyMix(dailyMixQueue);
              }}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-primary-200 bg-primary-50/70 px-4 text-sm font-bold text-primary-800 hover:bg-primary-100 transition-colors"
            >
              <Play className="h-4 w-4 fill-primary-700" aria-hidden="true" />
              <span>
                {t.homeHub.cognitiveQuickCta} ({isHindi ? '~5 मिनट' : '~5 min'})
              </span>
            </button>
          </div>
        </article>

        {/* Tile 2: IQ Lab (Indigo #4F46E5) */}
        <article className="relative overflow-hidden rounded-3xl border border-slate-200/80 ring-1 ring-secondary-200/60 bg-white p-6 sm:p-8 shadow-sm hover:shadow-elevated hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between gap-5">
          <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-secondary-600 to-violet-500" />
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-secondary-600 text-white shadow-sm">
                <Sparkles className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="flex flex-wrap justify-end gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-extrabold ${iqTier.badgeCls}`}
                >
                  {iqTier.tone === 'gold' ? (
                    <Crown className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                  ) : (
                    <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  )}
                  {iqTier.label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-secondary-50 border border-secondary-200 px-2.5 py-1 font-mono text-xs font-bold text-secondary-800">
                  L{highestIqLevel}/10
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                {t.homeHub.iqTileTitle}
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {isKidsMode
                  ? isHindi
                    ? '8–15 वर्ष के बच्चों के लिए मज़ेदार चित्र पहेलियाँ, स्टार बैज और आसान संकेत।'
                    : 'Fun visual pattern puzzles, star tiers & step-by-step picture clues built for ages 8–15.'
                  : t.homeHub.iqTileSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {isKidsMode ? (isHindi ? 'स्टार रेटिंग' : 'Star Rating') : isHindi ? 'IQ स्तर' : 'IQ Band'}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-secondary-700 whitespace-nowrap">
                  {isKidsMode
                    ? `${'★'.repeat(iqTier.stars)}`
                    : latestIq
                      ? `${latestIq.iqBandLow}–${latestIq.iqBandHigh}`
                      : isHindi
                        ? 'तैयार'
                        : 'Ready'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {isKidsMode ? (isHindi ? 'मज़बूती' : 'Strength') : isHindi ? 'रैंक' : 'Percentile'}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-ink whitespace-nowrap">
                  {isKidsMode
                    ? iqTier.label
                    : latestIq
                      ? formatOrdinal(latestIq.percentile, locale)
                      : '—'}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-2.5 sm:p-3">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase text-slate-500">
                  {isHindi ? 'शीर्ष लेवल' : 'Top Level'}
                </p>
                <p className="mt-0.5 font-mono text-base sm:text-lg font-extrabold text-ink">
                  L{highestIqLevel}/10
                </p>
              </div>
            </div>

            {/* Top Record / Device Champion Highlight Strip */}
            <div
              className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                iqChampion?.isGoldChampion
                  ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 text-amber-950'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {iqChampion?.isGoldChampion ? (
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow-sm ${
                      reducedMotion ? '' : 'animate-pulse'
                    }`}
                  >
                    <Crown className="h-4 w-4" aria-hidden="true" />
                  </span>
                ) : (
                  <Trophy className="h-4 w-4 shrink-0 text-secondary-600" aria-hidden="true" />
                )}
                <span className="truncate font-semibold">
                  {iqChampion ? (
                    <>
                      {isHindi ? 'डिवाइस चैंपियन:' : 'Device Champion:'}{' '}
                      <strong className="font-extrabold text-ink">
                        {iqChampion.profileName}
                      </strong>
                    </>
                  ) : isHindi ? (
                    'डिवाइस चैंपियन: रिकॉर्ड बनाने के लिए अभ्यास करें!'
                  ) : (
                    'Device Champion: Complete a drill to claim the record!'
                  )}
                </span>
              </div>
              {iqChampion && (
                <span className="shrink-0 font-mono text-[11px] font-extrabold text-secondary-800">
                  {iqChampion.topScore}/100 · L{iqChampion.highestLevel}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onEnterIqLab();
              }}
              className="btn-indigo w-full text-base min-h-[52px]"
            >
              <span>{t.homeHub.iqCta}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <div className="flex min-h-[48px] items-center justify-center rounded-xl border border-secondary-100 bg-secondary-50/50 px-3 text-xs font-semibold text-secondary-800 text-center">
              {isKidsMode
                ? isHindi
                  ? 'मज़ेदार सीख और अभ्यास के लिए · बिना टाइमर के पहेलियाँ'
                  : 'For fun learning & skill building · Untimed visual puzzles'
                : isHindi
                  ? '5 हिस्से · पैटर्न मैट्रिक्स · संख्या · शब्द तर्क · आकार · याददाश्त'
                  : '5 Pillars · Fluid Matrices · Numerical · Verbal · Spatial · Memory'}
            </div>
          </div>
        </article>
      </section>

      {/* Compact Unified Progress & Analytics Bar */}
      <section className="bg-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-primary-700">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-ink">
              {isHindi ? 'संयुक्त दिमागी और IQ प्रगति रिपोर्ट' : 'Unified Cognitive & IQ Analytics'}
            </p>
            <p className="text-xs text-slate-600">
              {isHindi
                ? `इस डिवाइस पर ${sessions.length} दिमागी लैब और ${iqSessions.length} IQ लैब अभ्यास दर्ज हैं।`
                : `${sessions.length} Cognitive Lab sessions · ${iqSessions.length} IQ Lab sessions logged on this device.`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            audioService.play('click');
            onOpenAnalytics();
          }}
          className="btn-secondary min-h-[48px] px-4 py-2 text-xs sm:text-sm shrink-0"
        >
          <LineChart className="h-4 w-4 text-primary-600" aria-hidden="true" />
          <span>
            {isHindi ? 'रिपोर्ट और PDF देखें' : 'View Unified Analytics & PDF Report'}
          </span>
        </button>
      </section>
    </div>
  );
};
