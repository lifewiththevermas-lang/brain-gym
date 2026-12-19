import React, { useMemo } from 'react';
import {
  Brain,
  Sparkles,
  Flame,
  Play,
  ArrowRight,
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
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { StudioCreditBadge } from '../components/StudioCreditBadge';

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
  onOpenAdmin: () => void;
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
  onOpenAdmin,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const isKidsMode = isKidsAgeBand(profile.ageBand);
  const firstName = profile.name.trim().split(/\s+/)[0] || profile.name;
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
    <div className="flex-1 min-h-0 flex flex-col justify-between gap-1.5 sm:gap-2.5 p-2 sm:p-4 lg:p-6 overflow-hidden">
      {/* 1. Compact 1-Row Greeting + Streak (No duplicate Guide / Log Out buttons) */}
      <header className="shrink-0 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <h1 className="text-sm sm:text-xl font-extrabold tracking-tight text-ink truncate">
            {isHindi ? `नमस्ते, ${firstName}` : `Welcome, ${firstName}`}
          </h1>
          {isKidsMode && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
              <Smile className="h-3 w-3 text-amber-600" aria-hidden="true" />
              <span className="hidden xs:inline">{isHindi ? 'बच्चे 8–15' : 'Kids 8–15'}</span>
            </span>
          )}
          {(profile.grandmasterBadges?.length ?? 0) > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
              <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
              <span className="tabular-nums">{profile.grandmasterBadges!.length}</span>
            </span>
          )}
        </div>

        <div className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-0.5 sm:px-2.5 sm:py-1 shadow-xs">
          <Flame className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
          <span className="font-mono text-xs font-extrabold tabular-nums text-ink">
            {isHindi ? `${streak} दिन` : `${streak}d`}
          </span>
          <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500">
            {isHindi ? 'स्ट्रीक' : 'streak'}
          </span>
        </div>
      </header>

      {/* 2. Two Compact, Equal-Sized Hero Lab Cards (Both visible together above bottom nav) */}
      <section
        aria-label="Primary Training Labs"
        className="grid gap-2 sm:gap-3 md:grid-cols-2 md:flex-1 md:min-h-0 md:items-stretch"
      >
        {/* Tile 1: Cognitive Lab (Teal #0D9488) */}
        <article className="relative overflow-hidden rounded-2xl border border-slate-200/90 ring-1 ring-primary-200/50 bg-white p-3 sm:p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary-600 to-teal-400" />
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-xs">
                  <Brain className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-xl font-extrabold tracking-tight text-ink leading-tight truncate">
                    {t.homeHub.cognitiveTileTitle}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-600 truncate">
                    {isHindi
                      ? '10 स्मार्ट खेल · याददाश्त, ध्यान और गति'
                      : '10 adaptive games · memory, focus & speed'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${cognitiveTier.badgeCls}`}
                >
                  {cognitiveTier.tone === 'gold' ? (
                    <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  ) : (
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                  )}
                  {cognitiveTier.label}
                </span>
                <span className="rounded-full bg-teal-50 border border-teal-200 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-teal-800">
                  L{highestCognitiveLevel}/10
                </span>
              </div>
            </div>

            {/* Compact Inline Micro-Stats Strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[11px]">
              <span className="font-semibold text-slate-600 truncate">
                {t.home.readinessLabel}:{' '}
                <strong className="font-mono font-extrabold tabular-nums text-primary-700">
                  {readiness.score}/100
                </strong>
                {' · '}
                {isHindi ? 'बेसलाइन' : 'Base'}:{' '}
                <strong className="font-mono font-bold tabular-nums text-ink">
                  {profile.baselineLockedAt ? (isHindi ? 'सेट' : 'Set') : `${baselineCount}/3`}
                </strong>
              </span>
              {cognitiveChampion && (
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-700">
                  {cognitiveChampion.isGoldChampion ? (
                    <Crown
                      className={`h-3 w-3 text-amber-600 ${reducedMotion ? '' : 'animate-pulse'}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Trophy className="h-3 w-3 text-primary-600" aria-hidden="true" />
                  )}
                  <span className="max-w-[78px] truncate">{cognitiveChampion.profileName}</span>
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onEnterCognitiveLab();
              }}
              className="inline-flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 px-3 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-[0.98] transition-all"
            >
              <span className="truncate">{isHindi ? 'लैब खोलें' : 'Enter Lab'}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onStartDailyMix(dailyMixQueue);
              }}
              className="inline-flex h-10 sm:h-11 items-center justify-center gap-1.5 rounded-xl border border-primary-200 bg-primary-50/80 hover:bg-primary-100 px-3 text-xs sm:text-sm font-bold text-primary-800 active:scale-[0.98] transition-all"
            >
              <Play className="h-3.5 w-3.5 fill-primary-700 shrink-0" aria-hidden="true" />
              <span className="truncate">{isHindi ? '5-मिनट मिक्स' : '5-Min Mix'}</span>
            </button>
          </div>
        </article>

        {/* Tile 2: IQ Lab (Indigo #4F46E5) */}
        <article className="relative overflow-hidden rounded-2xl border border-slate-200/90 ring-1 ring-secondary-200/50 bg-white p-3 sm:p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-2">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-secondary-600 to-violet-500" />
          <div className="space-y-1.5 sm:space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary-600 text-white shadow-xs">
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-xl font-extrabold tracking-tight text-ink leading-tight truncate">
                    {t.homeHub.iqTileTitle}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-600 truncate">
                    {isKidsMode
                      ? isHindi
                        ? 'मज़ेदार चित्र पहेलियाँ और स्टार बैज'
                        : 'Fun visual pattern puzzles & star tiers'
                      : isHindi
                        ? 'IQ टेस्ट, मैट्रिक्स तर्क और नियम व्याख्या'
                        : 'IQ checks, matrix logic & rule breakdowns'}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${iqTier.badgeCls}`}
                >
                  {iqTier.tone === 'gold' ? (
                    <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  ) : (
                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                  )}
                  {iqTier.label}
                </span>
                <span className="rounded-full bg-secondary-50 border border-secondary-200 px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums text-secondary-800">
                  L{highestIqLevel}/10
                </span>
              </div>
            </div>

            {/* Compact Inline Micro-Stats Strip */}
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/90 px-2.5 py-1 text-[11px]">
              <span className="font-semibold text-slate-600 truncate">
                {isKidsMode ? (
                  <>
                    {isHindi ? 'स्टार:' : 'Stars:'}{' '}
                    <strong className="font-mono font-extrabold text-amber-600">
                      {'★'.repeat(iqTier.stars)}
                    </strong>
                    {' · '}
                    <strong className="text-secondary-700">{iqTier.label}</strong>
                  </>
                ) : (
                  <>
                    {isHindi ? 'IQ बैंड:' : 'Band:'}{' '}
                    <strong className="font-mono font-extrabold tabular-nums text-secondary-700">
                      {latestIq ? `${latestIq.iqBandLow}–${latestIq.iqBandHigh}` : isHindi ? 'तैयार' : 'Ready'}
                    </strong>
                    {latestIq && (
                      <>
                        {' · '}
                        <strong className="font-mono font-bold tabular-nums text-ink">
                          {formatOrdinal(latestIq.percentile, locale)}
                        </strong>
                      </>
                    )}
                  </>
                )}
              </span>
              {iqChampion && (
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-slate-700">
                  {iqChampion.isGoldChampion ? (
                    <Crown
                      className={`h-3 w-3 text-amber-600 ${reducedMotion ? '' : 'animate-pulse'}`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Trophy className="h-3 w-3 text-secondary-600" aria-hidden="true" />
                  )}
                  <span className="max-w-[78px] truncate">{iqChampion.profileName}</span>
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onEnterIqLab();
            }}
            className="inline-flex h-10 sm:h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-secondary-500 to-secondary-600 hover:from-secondary-600 hover:to-secondary-700 px-4 text-xs sm:text-sm font-bold text-white shadow-xs active:scale-[0.98] transition-all"
          >
            <span>{t.homeHub.iqCta}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          </button>
        </article>
      </section>

      {/* 3. Slim 1-Row Analytics Bar */}
      <button
        type="button"
        onClick={() => {
          audioService.play('click');
          onOpenAnalytics();
        }}
        className="shrink-0 flex h-9 sm:h-11 w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white px-3 text-left shadow-xs hover:border-primary-300 hover:bg-slate-50 active:scale-[0.99] transition-all"
      >
        <span className="flex items-center gap-2 text-xs font-semibold text-slate-600 truncate">
          <LineChart className="h-4 w-4 shrink-0 text-primary-600" aria-hidden="true" />
          <span className="font-mono font-bold tabular-nums text-ink">
            {sessions.length} {isHindi ? 'दिमागी' : 'Cognitive'} • {iqSessions.length}{' '}
            {isHindi ? 'IQ' : 'IQ'}
          </span>
        </span>
        <span className="shrink-0 text-xs font-extrabold text-primary-700">
          {isHindi ? 'रिपोर्ट →' : 'Report →'}
        </span>
      </button>

      {/* 4. Compact Visible Footer Line (SUM & SAN LAB + WellnessDisclaimer + subtle Admin link) */}
      <footer className="no-print shrink-0 flex flex-col items-center gap-0 text-center">
        <StudioCreditBadge compact className="py-0 text-[11px]" />
        <WellnessDisclaimer variant="footer" onOpenAdmin={onOpenAdmin} className="mt-0 pt-0 border-t-0 text-[10px]" />
      </footer>
    </div>
  );
};
