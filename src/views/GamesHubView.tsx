import React, { useEffect, useMemo, useState } from 'react';
import { Play, Info, Trophy, Gauge, Clock, Sparkles, Crown } from 'lucide-react';
import type { GameDefinition, GameId, Pillar, Profile, SessionRecord } from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { getLocalizedGame, getLocalizedGames, PILLAR_COLORS, PILLAR_ORDER } from '../services/gameRegistry';
import { formatRelativeDate, getGameStats, selectDailyMixGames } from '../services/adaptiveEngine';
import { getDifficultyBadgeSummary } from '../services/difficultyConfig';
import { ScienceModal } from '../components/ScienceModal';
import { audioService } from '../services/audioService';

interface GamesHubViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  initialPillarFilter: Pillar | 'all';
  onLaunchGame: (gameId: GameId) => void;
  onStartDailyMix: (queue: GameId[]) => void;
}

export const GamesHubView: React.FC<GamesHubViewProps> = ({
  profile,
  sessions,
  initialPillarFilter,
  onLaunchGame,
  onStartDailyMix,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const [selectedPillar, setSelectedPillar] = useState<Pillar | 'all'>(initialPillarFilter);
  const [scienceGame, setScienceGame] = useState<GameDefinition | null>(null);
  const [barsReady, setBarsReady] = useState(false);

  useEffect(() => {
    setSelectedPillar(initialPillarFilter);
  }, [initialPillarFilter]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setBarsReady(true));
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const dailyMixQueue = useMemo(() => selectDailyMixGames(profile, sessions), [profile, sessions]);
  const allGames = useMemo(() => getLocalizedGames(locale), [locale]);
  const visibleGames =
    selectedPillar === 'all' ? allGames : allGames.filter((g) => g.pillar === selectedPillar);

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-50 border border-primary-200/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-800">
          {isHindi ? 'दिमागी लैब · 10 स्मार्ट अभ्यास' : 'Cognitive Lab · 10 Adaptive Exercises'}
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
          {t.homeHub.cognitiveTileTitle}
        </h1>
        <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">{t.gamesHub.subtitle}</p>
      </div>

      {/* Upgraded Layered-Gradient Daily 5-Min Mix Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-700 via-teal-600 to-emerald-600 p-5 sm:p-7 text-white shadow-elevated ring-1 ring-inset ring-white/20">
        {/* Subtle Ambient Radial Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -right-20 h-64 w-64 rounded-full bg-emerald-300/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-teal-300/20 blur-3xl"
        />

        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3 min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 backdrop-blur-sm px-3 py-1 text-xs font-bold tracking-wide text-teal-50">
              <Sparkles className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
              {t.home.mixTimeBadge}
            </span>
            <div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight text-white">
                {t.home.mixTitle}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-teal-50/90">
                {t.home.mixSubtitle}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {dailyMixQueue.map((gameId, idx) => {
                const g = getLocalizedGame(gameId, locale);
                return (
                  <span
                    key={gameId}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/15 backdrop-blur-sm px-3 py-1.5 text-xs font-bold text-white border border-white/20 shadow-xs"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white/25 font-mono text-[11px] font-black tabular-nums">
                      {idx + 1}
                    </span>
                    <span className="truncate">{g.name}</span>
                  </span>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onStartDailyMix(dailyMixQueue);
            }}
            className="inline-flex min-h-[48px] w-full md:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-black text-teal-900 shadow-lg ring-1 ring-white/40 hover:bg-teal-50 hover:shadow-xl active:scale-[0.98] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-700"
          >
            <span>{isHindi ? 'रोज़ का मिक्स शुरू करें ▶' : 'Start Daily Mix ▶'}</span>
          </button>
        </div>
      </section>

      {/* Upgraded Cohesive Filter Pill Bar (Momentum Scroll on Mobile, Deep-Teal Active) */}
      <div
        role="tablist"
        aria-label="Filter exercises by cognitive pillar"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 sm:flex-wrap sm:overflow-visible -mx-1 px-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedPillar === 'all'}
          onClick={() => {
            audioService.play('click');
            setSelectedPillar('all');
          }}
          className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all duration-150 active:scale-[0.98] ${
            selectedPillar === 'all'
              ? 'bg-gradient-to-b from-primary-600 to-primary-700 text-white shadow-sm ring-1 ring-primary-700/20'
              : 'bg-white border border-slate-200/90 text-slate-700 hover:border-primary-300 hover:bg-primary-50/40 hover:text-primary-800'
          }`}
        >
          <span>{t.gamesHub.allPillars}</span>
          <span
            className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
              selectedPillar === 'all'
                ? 'bg-white/20 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            10
          </span>
        </button>

        {PILLAR_ORDER.map((pillar) => {
          const isActive = selectedPillar === pillar;
          return (
            <button
              key={pillar}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                audioService.play('click');
                setSelectedPillar(pillar);
              }}
              className={`inline-flex min-h-[48px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all duration-150 active:scale-[0.98] ${
                isActive
                  ? 'bg-gradient-to-b from-primary-600 to-primary-700 text-white shadow-sm ring-1 ring-primary-700/20'
                  : 'bg-white border border-slate-200/90 text-slate-700 hover:border-primary-300 hover:bg-primary-50/40 hover:text-primary-800'
              }`}
            >
              <span>{t.pillars[pillar]}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
                  isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                2
              </span>
            </button>
          );
        })}
      </div>

      {/* Games Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {visibleGames.map((game) => {
          const colors = PILLAR_COLORS[game.pillar];
          const level = profile.levels[game.id];
          const stats = getGameStats(sessions, game.id);
          const isMasteredL10 = sessions.some(
            (s) => s.gameId === game.id && s.levelPlayed === 10 && s.accuracy === 100
          );

          return (
            <article
              key={game.id}
              className="bg-card-interactive p-5 sm:p-6 flex flex-col justify-between gap-5"
            >
              <div className="space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${colors.badge}`}>
                        {t.pillars[game.pillar]}
                      </span>
                      <span className="rounded-full bg-slate-100 border border-slate-200/70 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-slate-700">
                        {t.gamesHub.levelPrefix} {level}/10
                      </span>
                      {isMasteredL10 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[11px] font-extrabold text-amber-900">
                          <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                          L10
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-extrabold tracking-tight text-ink">{game.name}</h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      audioService.play('click');
                      setScienceGame(game);
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:border-slate-300 active:scale-[0.98] transition-all"
                    aria-label={`${t.gamesHub.scienceBtn} for ${game.name}`}
                  >
                    <Info className="h-3.5 w-3.5 text-secondary-600" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.gamesHub.scienceBtn}</span>
                  </button>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{game.shortDesc}</p>

                <p className="rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-600">
                  {getDifficultyBadgeSummary(game.id, level)}
                </p>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                    <span>{isHindi ? 'लेवल प्रगति' : 'Adaptive Mastery'}</span>
                    <span className="font-mono font-bold tabular-nums text-slate-700">
                      {t.gamesHub.levelPrefix} {level}/10
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-primary-600 to-emerald-500 transition-all duration-500"
                      style={{ width: barsReady ? `${level * 10}%` : '0%' }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4 pt-3.5 border-t border-slate-100">
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Trophy className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.gamesHub.bestScore}</span>
                    </p>
                    <p className="mt-1 font-mono font-extrabold tabular-nums text-ink">
                      {stats.bestScore !== null ? stats.bestScore.toLocaleString() : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Gauge className="h-3.5 w-3.5 text-secondary-600 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.gamesHub.avgSpeed}</span>
                    </p>
                    <p className="mt-1 font-mono font-extrabold tabular-nums text-ink">
                      {stats.avgReactionMs !== null ? `${stats.avgReactionMs} ms` : '—'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-2.5">
                    <p className="flex items-center gap-1 text-[11px] font-medium text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-primary-600 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t.gamesHub.lastPlayed}</span>
                    </p>
                    <p className="mt-1 font-bold text-ink truncate">
                      {formatRelativeDate(stats.lastPlayedTs, locale)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      audioService.play('click');
                      onLaunchGame(game.id);
                    }}
                    className="btn-primary w-full sm:w-auto sm:min-w-[180px]"
                  >
                    <Play className="h-4 w-4 fill-white" aria-hidden="true" />
                    <span>
                      {isHindi ? `${game.name} खेलें` : `${t.gamesHub.play} ${game.name}`}
                    </span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <ScienceModal
        game={scienceGame}
        onClose={() => setScienceGame(null)}
        onPlay={
          scienceGame
            ? () => {
                const id = scienceGame.id;
                setScienceGame(null);
                onLaunchGame(id);
              }
            : undefined
        }
      />
    </div>
  );
};
