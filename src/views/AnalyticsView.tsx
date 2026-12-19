import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Legend,
  Tooltip,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  Printer,
  Download,
  TrendingUp,
  Target,
  Lightbulb,
  ArrowUpRight,
  Gauge,
  CheckCircle2,
  Activity,
  AlertTriangle,
  Shuffle,
  Sparkles,
  Award,
  Crown,
} from 'lucide-react';
import type { GameId, Pillar, Profile, SessionRecord, TimeRange } from '../types/cognitive';
import type { IqSessionRecord } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';
import { getLocalizedGame, getLocalizedGames, PILLAR_COLORS, PILLAR_ORDER } from '../services/gameRegistry';
import {
  computePillarRadarData,
  computePsychometricSummary,
  computeReactionPercentile,
  computeSessionIndex,
  filterSessionsByRange,
  generateInsights,
} from '../services/adaptiveEngine';
import { getLatestIqBand, getLocalizedIqPillarMeta, IQ_PILLAR_ORDER } from '../services/iq/iqEngine';
import { CustomDropdown } from '../components/ui/CustomDropdown';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { formatOrdinal } from '../utils/formatters';
import { audioService } from '../services/audioService';

interface AnalyticsViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  onLaunchGame: (gameId: GameId) => void;
  onOpenIqLab: () => void;
  onOpenPrintReport: () => void;
  onDownloadPdf: () => void;
}

type TrendMetric = 'normalizedScore' | 'accuracy' | 'avgReactionMs' | 'rtVariabilityMs' | 'score';

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  profile,
  sessions,
  iqSessions,
  onLaunchGame,
  onOpenIqLab,
  onOpenPrintReport,
  onDownloadPdf,
}) => {
  const { locale, isHindi, t } = useLanguage();
  const [range, setRange] = useState<TimeRange>('7d');
  const [pillarFilter, setPillarFilter] = useState<Pillar | 'all'>('all');
  const [gameFilter, setGameFilter] = useState<GameId | 'all'>('all');
  const [metric, setMetric] = useState<TrendMetric>('normalizedScore');
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleDownloadPdfClick = () => {
    audioService.play('click');
    setExportingPdf(true);
    window.setTimeout(() => {
      try {
        onDownloadPdf();
      } finally {
        window.setTimeout(() => setExportingPdf(false), 450);
      }
    }, 30);
  };

  const radarData = useMemo(
    () =>
      computePillarRadarData(profile, sessions).map((row) => ({
        ...row,
        label: t.pillars[row.pillar],
      })),
    [profile, sessions, t.pillars]
  );
  const insights = useMemo(
    () => generateInsights(profile, sessions, Date.now(), locale),
    [locale, profile, sessions]
  );
  const recent7d = useMemo(() => filterSessionsByRange(sessions, '7d'), [sessions]);
  const psych7d = useMemo(() => computePsychometricSummary(recent7d), [recent7d]);
  const rtPct = psych7d.avgReactionMs ? computeReactionPercentile(psych7d.avgReactionMs) : null;

  const latestIq = useMemo(() => getLatestIqBand(iqSessions), [iqSessions]);

  const iqBandSeries = useMemo(() => {
    const sorted = [...iqSessions].sort((a, b) => a.timestamp - b.timestamp);
    return sorted.map((s, idx) => {
      const d = new Date(s.timestamp);
      return {
        label: `${d.getMonth() + 1}/${d.getDate()} #${idx + 1}`,
        iqCenter: s.estimatedIqCenter,
        iqLow: s.iqBandLow,
        iqHigh: s.iqBandHigh,
        accuracy: s.accuracy,
        mode: s.mode,
      };
    });
  }, [iqSessions]);

  const localizedGames = useMemo(() => getLocalizedGames(locale), [locale]);
  const availableGames = useMemo(
    () =>
      pillarFilter === 'all'
        ? localizedGames
        : localizedGames.filter((g) => g.pillar === pillarFilter),
    [localizedGames, pillarFilter]
  );

  const trendSeries = useMemo(() => {
    const inRange = filterSessionsByRange(sessions, range);
    const filtered = inRange
      .filter((s) => (pillarFilter === 'all' ? true : s.pillar === pillarFilter))
      .filter((s) => (gameFilter === 'all' ? true : s.gameId === gameFilter))
      .sort((a, b) => a.timestamp - b.timestamp);

    return filtered.map((s, idx) => {
      const d = new Date(s.timestamp);
      return {
        index: idx + 1,
        label: `${d.getMonth() + 1}/${d.getDate()} #${idx + 1}`,
        gameName: getLocalizedGame(s.gameId, locale).name,
        normalizedScore: computeSessionIndex(s),
        score: s.score,
        accuracy: s.accuracy,
        avgReactionMs: s.avgReactionMs,
        rtVariabilityMs: s.rtVariabilityMs ?? 0,
        level: s.levelPlayed,
      };
    });
  }, [gameFilter, locale, pillarFilter, range, sessions]);

  const recentHistory = useMemo(
    () => [...sessions].sort((a, b) => b.timestamp - a.timestamp).slice(0, 12),
    [sessions]
  );

  const metricMeta: Record<TrendMetric, { label: string; color: string; unit: string }> = {
    normalizedScore: {
      label: isHindi ? 'दिमागी स्कोर (0–100)' : 'Cognitive Score (0–100)',
      color: '#0D9488',
      unit: '/100',
    },
    accuracy: { label: t.analytics.metricAccuracy, color: '#4F46E5', unit: '%' },
    avgReactionMs: { label: t.analytics.metricReaction, color: '#0284C7', unit: 'ms' },
    rtVariabilityMs: {
      label: isHindi ? 'प्रतिक्रिया स्थिरता (±ms SD)' : 'RT Variability (±ms SD)',
      color: '#D97706',
      unit: 'ms',
    },
    score: { label: isHindi ? 'कच्चे अंक' : 'Raw Points', color: '#7C3AED', unit: 'pts' },
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Pinned Analytics Header + Direct jsPDF Download & Print Preview (shrink-0) */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-canvas/95 px-3 sm:px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-ink truncate">
            {t.analytics.title}
          </h1>
          <p className="hidden sm:block text-xs text-slate-600 truncate">
            {isHindi
              ? 'दिमागी लैब तत्परता और IQ लैब स्कोर ट्रेंड का एकीकृत विश्लेषण।'
              : 'Unified Cognitive Lab readiness psychometrics and IQ Lab score band trends.'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleDownloadPdfClick}
            className="inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-primary-500 to-primary-600 px-3 text-xs font-bold text-white shadow-xs hover:from-primary-600 hover:to-primary-700 active:scale-[0.98] disabled:opacity-60"
          >
            <Download className={`h-3.5 w-3.5 ${exportingPdf ? 'animate-bounce' : ''}`} aria-hidden="true" />
            <span>
              {exportingPdf
                ? isHindi
                  ? 'PDF…'
                  : 'PDF…'
                : isHindi
                  ? 'PDF रिपोर्ट'
                  : 'Download PDF'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onOpenPrintReport();
            }}
            aria-label={isHindi ? 'प्रिंट दृश्य' : 'Print View'}
            className="inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-ink shadow-xs hover:bg-slate-50 active:scale-[0.98]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden xs:inline">{isHindi ? 'प्रिंट' : 'Print'}</span>
          </button>
        </div>
      </div>

      {/* Internal Scrollable Analytics Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 pt-3 pb-3 space-y-5">

      {/* Clinical Psychometric KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Activity className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
            {isHindi ? 'दिमागी स्कोर (7 दिन)' : 'Cognitive Score (7d)'}
          </p>
          <p className="mt-1.5 font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-primary-700">
            {psych7d.avgNormalizedScore !== null ? `${psych7d.avgNormalizedScore}` : '—'}
            {psych7d.avgNormalizedScore !== null && (
              <span className="text-sm font-semibold text-slate-400">/100</span>
            )}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isHindi ? `${sessions.length} दिमागी सत्र` : `${sessions.length} Cognitive sessions`}
          </p>
        </div>

        <div className="bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Award className="h-3.5 w-3.5 text-secondary-600" aria-hidden="true" />
            {isHindi ? 'IQ लैब बैंड' : 'IQ Lab Band'}
          </p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold text-secondary-700">
            {latestIq ? `${latestIq.iqBandLow}–${latestIq.iqBandHigh}` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {latestIq
              ? isHindi
                ? `${formatOrdinal(latestIq.percentile, locale)} · ${iqSessions.length} सत्र`
                : `${formatOrdinal(latestIq.percentile, locale)} pct · ${iqSessions.length} runs`
              : isHindi
                ? 'IQ बेसलाइन लें'
                : 'Take IQ Baseline'}
          </p>
        </div>

        <div className="bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <CheckCircle2 className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
            {t.analytics.avgAccuracy}
          </p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold text-ink">
            {psych7d.avgAccuracy !== null ? `${psych7d.avgAccuracy}%` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {psych7d.avgReactionMs !== null
              ? `${psych7d.avgReactionMs} ms (${rtPct !== null ? formatOrdinal(rtPct, locale) : '—'})`
              : isHindi
                ? 'अभी डेटा नहीं'
                : 'No RT yet'}
          </p>
        </div>

        <div className="bg-card p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <Gauge className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            {isHindi ? 'ध्यान स्थिरता' : 'Focus Consistency'}
          </p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold text-ink">
            {psych7d.avgRtVariabilityMs !== null ? `±${psych7d.avgRtVariabilityMs}` : '—'}
            {psych7d.avgRtVariabilityMs !== null && (
              <span className="text-xs font-semibold text-slate-500"> ms</span>
            )}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isHindi ? 'RT विचलन (कम = बेहतर)' : 'RT Std Dev (lower = steadier)'}
          </p>
        </div>

        <div className="bg-card p-4 col-span-2 lg:col-span-1">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
            {isHindi ? 'त्रुटियाँ (7 दिन)' : 'Errors (7d)'}
          </p>
          <p className="mt-1.5 font-mono text-2xl font-extrabold text-ink">
            {psych7d.totalCommissionErrors}C / {psych7d.totalOmissionErrors}O
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
            {psych7d.avgSwitchCostMs !== null ? (
              <>
                <Shuffle className="h-3 w-3 text-amber-600" aria-hidden="true" />
                {isHindi ? 'स्विच:' : 'Switch:'} {psych7d.avgSwitchCostMs >= 0 ? '+' : ''}
                {psych7d.avgSwitchCostMs}ms
              </>
            ) : isHindi ? (
              'गलत टैप / छूटे हुए'
            ) : (
              'Commission / Omission'
            )}
          </p>
        </div>
      </div>

      {/* Unlocked Level 10 Grandmaster Badges Strip */}
      {(profile.grandmasterBadges?.length ?? 0) > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-900">
            <Crown className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-extrabold">
              {isHindi
                ? 'स्तर 10 गोल्ड ग्रैंडमास्टर सम्मान (100% सटीकता)'
                : 'Level 10 Grandmaster Distinctions (100% Accuracy)'}
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {profile.grandmasterBadges!.map((badge) => (
              <span
                key={badge.id}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 shadow-xs"
              >
                <Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span>{badge.pillarOrGameName}</span>
                <span className="text-[10px] font-semibold text-amber-700 uppercase">
                  · {badge.domain === 'iq' ? t.nav.iq : t.nav.cognitive}
                </span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* IQ Lab Score Band Trend Section */}
      <section className="bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <Sparkles className="h-5 w-5 text-secondary-600" aria-hidden="true" />
              {isHindi ? 'IQ लैब स्कोर बैंड ट्रेंड' : 'IQ Lab Score Band Trends'}
            </h2>
            <p className="text-xs text-slate-500">
              {isHindi
                ? 'तेज़ जांच, पूर्ण बेसलाइन और अभ्यास सत्रों में अनुमानित IQ रेंज ट्रैक करता है।'
                : 'Tracks estimated IQ band range (low / midpoint / high) across Quick Checks, Full Baselines, and Practice drills.'}
            </p>
          </div>
          {latestIq && (
            <div className="flex flex-wrap gap-2">
              {IQ_PILLAR_ORDER.map((p) => {
                const val = latestIq.pillarScores[p];
                return (
                  <span
                    key={p}
                    className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                  >
                    {getLocalizedIqPillarMeta(p, locale).shortLabel}:{' '}
                    <strong className="font-mono text-secondary-700">
                      {typeof val === 'number' ? `${val}` : '—'}
                    </strong>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {iqBandSeries.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-secondary-200 bg-secondary-50/40 px-6 py-10 text-center">
            <p className="text-sm font-semibold text-secondary-900">
              {isHindi
                ? 'अभी कोई IQ लैब सत्र दर्ज नहीं है — अपना IQ बैंड देखने के लिए तेज़ 5-मिनट जांच या पूर्ण बेसलाइन पूरा करें।'
                : 'No IQ Lab sessions logged yet — complete a Quick 5-Min Check or Full Baseline to chart your IQ Band.'}
            </p>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onOpenIqLab();
              }}
              className="btn-indigo min-h-[44px] px-5 text-sm"
            >
              {isHindi ? 'IQ लैब खोलें' : 'Open IQ Lab'}
            </button>
          </div>
        ) : (
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={iqBandSeries} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis domain={[65, 150]} tick={{ fill: '#64748B', fontSize: 11 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="iqHigh"
                  name={isHindi ? 'उच्च रेंज' : 'Upper Band'}
                  stroke="#A5B4FC"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="iqCenter"
                  name={isHindi ? 'अनुमानित मध्यमान' : 'Estimated Midpoint'}
                  stroke="#4F46E5"
                  strokeWidth={3}
                  dot={{ r: 4, fill: '#4F46E5' }}
                />
                <Line
                  type="monotone"
                  dataKey="iqLow"
                  name={isHindi ? 'न्यूनतम रेंज' : 'Lower Band'}
                  stroke="#A5B4FC"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Radar + Insights Row (Cognitive Lab) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="bg-card p-5 lg:col-span-7 flex flex-col justify-between space-y-4">
          <div>
            <h2 className="text-lg font-bold text-ink">{t.analytics.radarTitle}</h2>
            <p className="text-xs text-slate-500">
              {isHindi
                ? 'दिमागी लैब स्कोर (सटीकता + गति + स्तर) बनाम व्यक्तिगत बेसलाइन'
                : 'Cognitive Lab Normalized 0–100 Score (Accuracy + Speed + Level Multiplier) vs. Baseline'}
            </p>
          </div>

          {!profile.baselineLockedAt && (
            <div className="rounded-xl border border-secondary-200 bg-secondary-50 px-3.5 py-2.5 text-xs font-medium text-secondary-800">
              {t.analytics.baselineNotice} ({sessions.length}/3)
            </div>
          )}

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                <PolarGrid stroke="#CBD5E1" />
                <PolarAngleAxis
                  dataKey="label"
                  tick={{ fill: '#0F172A', fontSize: 12, fontWeight: 600 }}
                />
                <PolarRadiusAxis
                  angle={54}
                  domain={[0, 100]}
                  tick={{ fill: '#64748B', fontSize: 10 }}
                />
                <Radar
                  name={isHindi ? 'व्यक्तिगत बेसलाइन' : 'Personal Baseline'}
                  dataKey="baseline"
                  stroke="#4F46E5"
                  fill="#4F46E5"
                  fillOpacity={0.14}
                  strokeWidth={2}
                  strokeDasharray="4 4"
                />
                <Radar
                  name={isHindi ? '7-दिन औसत' : 'Current 7-Day Avg'}
                  dataKey="current"
                  stroke="#0D9488"
                  fill="#0D9488"
                  fillOpacity={0.32}
                  strokeWidth={2.5}
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-slate-100">
            {radarData.map((r) => (
              <div key={r.pillar} className="rounded-xl bg-slate-50 p-2 text-center">
                <p className="text-[11px] font-semibold text-slate-500 truncate">{r.label}</p>
                <p className="font-mono text-sm font-extrabold text-ink">
                  {r.current > 0 ? r.current : '—'}
                </p>
                <p
                  className={`font-mono text-[10px] font-bold ${
                    r.driftPct === null
                      ? 'text-slate-400'
                      : r.driftPct > 0
                        ? 'text-teal-700'
                        : r.driftPct < 0
                          ? 'text-rose-600'
                          : 'text-slate-500'
                  }`}
                >
                  {r.driftPct === null ? '—' : `${r.driftPct > 0 ? '+' : ''}${r.driftPct}%`}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Actionable Insight Cards */}
        <section className="bg-card p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center gap-2">
            <Lightbulb className="h-5 w-5 text-amber-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-ink">{t.analytics.insightsTitle}</h2>
          </div>

          <div className="space-y-3">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className={`rounded-2xl border p-4 space-y-2.5 ${
                  ins.tone === 'positive'
                    ? 'border-teal-200 bg-teal-50/60'
                    : ins.tone === 'focus'
                      ? 'border-indigo-200 bg-indigo-50/50'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-bold text-ink leading-snug">{ins.title}</p>
                  {ins.tone === 'positive' ? (
                    <TrendingUp className="h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
                  ) : (
                    <Target className="h-4 w-4 shrink-0 text-secondary-600" aria-hidden="true" />
                  )}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{ins.body}</p>
                {ins.recommendedGameId && (
                  <button
                    type="button"
                    onClick={() => {
                      audioService.play('click');
                      onLaunchGame(ins.recommendedGameId!);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white border border-slate-300 px-3 py-1.5 text-xs font-bold text-ink hover:bg-slate-50"
                  >
                    <span>
                      {t.analytics.tryNext}: {getLocalizedGame(ins.recommendedGameId, locale).name}
                      {ins.recommendedLevel ? ` (L${ins.recommendedLevel})` : ''}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Cognitive Lab Performance Trajectory */}
      <section className="bg-card p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">
              {isHindi ? 'दिमागी लैब प्रगति ग्राफ' : 'Cognitive Lab Readiness Trajectory'}
            </h2>
            <p className="text-xs text-slate-500">{t.analytics.trendSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border bg-slate-50 p-1">
              {(['7d', '30d', 'all'] as TimeRange[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold transition-all ${
                    range === r ? 'bg-white text-ink shadow-xs' : 'text-slate-600 hover:text-ink'
                  }`}
                >
                  {r === '7d'
                    ? t.analytics.range7d
                    : r === '30d'
                      ? t.analytics.range30d
                      : t.analytics.rangeAll}
                </button>
              ))}
            </div>

            <CustomDropdown
              ariaLabel={isHindi ? 'स्तंभ के अनुसार फ़िल्टर करें' : 'Filter trend by pillar'}
              value={pillarFilter}
              options={[
                { value: 'all' as Pillar | 'all', label: t.gamesHub.allPillars },
                ...PILLAR_ORDER.map((p) => ({ value: p as Pillar | 'all', label: t.pillars[p] })),
              ]}
              onChange={(next) => {
                setPillarFilter(next);
                setGameFilter('all');
              }}
              className="w-full sm:w-44"
              accent="teal"
            />

            <CustomDropdown
              ariaLabel={isHindi ? 'अभ्यास के अनुसार फ़िल्टर करें' : 'Filter trend by exercise'}
              value={gameFilter}
              options={[
                { value: 'all' as GameId | 'all', label: t.analytics.allGames },
                ...availableGames.map((g) => ({ value: g.id as GameId | 'all', label: g.name })),
              ]}
              onChange={(next) => setGameFilter(next)}
              className="w-full sm:w-48"
              accent="teal"
            />

            <CustomDropdown
              ariaLabel={isHindi ? 'मापदंड चुनें' : 'Select chart metric'}
              value={metric}
              options={[
                {
                  value: 'normalizedScore' as TrendMetric,
                  label: isHindi ? 'दिमागी स्कोर (0–100)' : 'Cognitive Score (0–100)',
                },
                { value: 'accuracy' as TrendMetric, label: t.analytics.metricAccuracy },
                { value: 'avgReactionMs' as TrendMetric, label: t.analytics.metricReaction },
                {
                  value: 'rtVariabilityMs' as TrendMetric,
                  label: isHindi ? 'प्रतिक्रिया स्थिरता (±ms SD)' : 'RT Variability (±ms SD)',
                },
                { value: 'score' as TrendMetric, label: isHindi ? 'कच्चे अंक' : 'Raw Points' },
              ]}
              onChange={(next) => setMetric(next)}
              className="w-full sm:w-52"
              accent="indigo"
            />
          </div>
        </div>

        {trendSeries.length === 0 ? (
          <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 text-center text-sm text-slate-500">
            {t.analytics.noTrendData}
          </div>
        ) : (
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 11 }} />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  domain={
                    metric === 'accuracy' || metric === 'normalizedScore' ? [0, 100] : ['auto', 'auto']
                  }
                />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                  formatter={(val: number) => [
                    `${val} ${metricMeta[metric].unit}`,
                    metricMeta[metric].label,
                  ]}
                />
                <Line
                  type="monotone"
                  dataKey={metric}
                  stroke={metricMeta[metric].color}
                  strokeWidth={3}
                  dot={{ r: 4, fill: metricMeta[metric].color }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Recent Cognitive Telemetry Table */}
      {recentHistory.length > 0 && (
        <section className="bg-card p-5 space-y-3">
          <h2 className="text-base font-bold text-ink">{t.analytics.historyTitle}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-border text-[11px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-3">{isHindi ? 'दिनांक' : 'Date'}</th>
                  <th className="py-2.5 pr-3">{isHindi ? 'अभ्यास' : 'Exercise'}</th>
                  <th className="py-2.5 pr-3">{isHindi ? 'स्तंभ' : 'Pillar'}</th>
                  <th className="py-2.5 pr-3 text-right">{isHindi ? 'स्तर' : 'Level'}</th>
                  <th className="py-2.5 pr-3 text-right">{isHindi ? 'स्कोर (0–100)' : 'Score (0–100)'}</th>
                  <th className="py-2.5 pr-3 text-right">{isHindi ? 'सटीकता' : 'Acc'}</th>
                  <th className="py-2.5 pr-3 text-right">RT ± SD</th>
                  <th className="py-2.5 text-right">{isHindi ? 'त्रुटियाँ (C/O)' : 'Errors (C/O)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentHistory.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {new Date(s.timestamp).toLocaleDateString()}
                    </td>
                    <td className="py-2.5 pr-3 font-semibold text-ink whitespace-nowrap">
                      {getLocalizedGame(s.gameId, locale).name}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${PILLAR_COLORS[s.pillar].badge}`}
                      >
                        {t.pillars[s.pillar]}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-xs whitespace-nowrap">
                      L{s.levelPlayed} → L{s.nextLevel}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-extrabold text-primary-700">
                      {computeSessionIndex(s)}/100
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-bold text-ink">
                      {s.accuracy}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono text-slate-700 whitespace-nowrap">
                      {s.avgReactionMs}ms ±{s.rtVariabilityMs ?? 0}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs text-slate-600 whitespace-nowrap">
                      {s.commissionErrors ?? 0}C / {s.omissionErrors ?? 0}O
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <WellnessDisclaimer variant="footer" />
      </div>
    </div>
  );
};
