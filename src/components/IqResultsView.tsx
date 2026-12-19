import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  Tooltip,
} from 'recharts';
import {
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Download,
  Lightbulb,
  Sparkles,
  RotateCcw,
  TrendingUp,
  Gauge,
  BookOpen,
  Crown,
  Star,
  Smile,
} from 'lucide-react';
import type { GameId } from '../types/cognitive';
import type { IqPillar, IqQuestionAttempt, IqSessionRecord } from '../types/iq';
import { getLocalizedIqPillarMeta, IQ_PILLAR_ORDER } from '../services/iq/iqEngine';
import { getLocalizedGame } from '../services/gameRegistry';
import {
  formatOrdinal,
  getAgeBandLabel,
  getTierBadge,
  isKidsAgeBand,
} from '../utils/formatters';
import { MatrixGrid3x3, SpatialSpecSvg } from './IqVisuals';
import { WellnessDisclaimer } from './WellnessDisclaimer';
import { audioService } from '../services/audioService';
import { useLanguage } from '../context/LanguageContext';

interface IqResultsViewProps {
  session: IqSessionRecord;
  attempts: IqQuestionAttempt[];
  reducedMotion?: boolean;
  onLaunchCognitiveGame: (gameId: GameId) => void;
  onDownloadPdf: () => void;
  onNextLevel?: () => void;
  onRetryLevel?: () => void;
  onReturnToHub: () => void;
}

export const IqResultsView: React.FC<IqResultsViewProps> = ({
  session,
  attempts,
  reducedMotion = false,
  onLaunchCognitiveGame,
  onDownloadPdf,
  onNextLevel,
  onRetryLevel,
  onReturnToHub,
}) => {
  const { locale, isHindi, t } = useLanguage();
  const [expandedReviewIds, setExpandedReviewIds] = useState<Record<string, boolean>>({});
  const [activeRowByQ, setActiveRowByQ] = useState<Record<string, number>>({});
  const [gaugePct, setGaugePct] = useState<number>(reducedMotion ? session.accuracy : 0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const reviewRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (reducedMotion) {
      setGaugePct(session.accuracy);
      return;
    }
    const id = window.requestAnimationFrame(() => setGaugePct(session.accuracy));
    return () => window.cancelAnimationFrame(id);
  }, [reducedMotion, session.accuracy]);

  const radarData = useMemo(
    () =>
      IQ_PILLAR_ORDER.map((pillar) => ({
        pillar,
        label: getLocalizedIqPillarMeta(pillar, locale).shortLabel,
        score: session.pillarScores[pillar] ?? 0,
      })),
    [locale, session.pillarScores]
  );

  const weakestPillar = useMemo<IqPillar>(() => {
    const scored = IQ_PILLAR_ORDER.filter((p) => typeof session.pillarScores[p] === 'number').sort(
      (a, b) => (session.pillarScores[a] ?? 100) - (session.pillarScores[b] ?? 100)
    );
    return scored[0] ?? 'fluid';
  }, [session.pillarScores]);

  const strongestPillar = useMemo<IqPillar>(() => {
    const scored = IQ_PILLAR_ORDER.filter((p) => typeof session.pillarScores[p] === 'number').sort(
      (a, b) => (session.pillarScores[b] ?? 0) - (session.pillarScores[a] ?? 0)
    );
    return scored[0] ?? 'fluid';
  }, [session.pillarScores]);

  const weakestMeta = getLocalizedIqPillarMeta(weakestPillar, locale);
  const strongestMeta = getLocalizedIqPillarMeta(strongestPillar, locale);
  const recommendedGame = getLocalizedGame(weakestMeta.recommendedGameId, locale);
  const totalSec = Math.max(
    1,
    Math.round(attempts.reduce((sum, a) => sum + a.reactionMs, 0) / 1000)
  );
  const avgSecPerQ = (session.avgReactionMs / 1000).toFixed(1);
  const xpEarned = Math.round(session.correctCount * 25 + session.levelPlayed * 12 + (session.accuracy === 100 ? 60 : 0));

  const kidsMode = isKidsAgeBand(session.ageBand);
  const isGrandmasterRun = session.levelPlayed === 10 && session.accuracy === 100;
  const tierBadge = getTierBadge({
    score: session.score,
    hasGrandmaster: isGrandmasterRun,
    isKidsMode: kidsMode,
    locale,
  });

  // Verdict badge & personalized conclusion
  const verdict =
    session.accuracy >= 85
      ? {
          label: isGrandmasterRun
            ? isHindi
              ? 'गोल्ड ग्रैंडमास्टर!'
              : 'Gold Grandmaster!'
            : kidsMode
              ? isHindi
                ? 'सुपर स्टार!'
                : 'Super Star!'
              : isHindi
                ? 'माहिर!'
                : 'Mastered!',
          badgeCls: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
          strokeHex: '#10B981',
        }
      : session.accuracy >= 60
        ? {
            label: kidsMode
              ? isHindi
                ? 'शानदार प्रगति!'
                : 'Awesome Progress!'
              : isHindi
                ? 'मजबूत प्रगति'
                : 'Strong Progress',
            badgeCls: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
            strokeHex: '#38BDF8',
          }
        : {
            label: kidsMode
              ? isHindi
                ? 'दिमाग बिल्डर!'
                : 'Brain Builder!'
              : isHindi
                ? 'अभ्यास जारी रखें'
                : 'Keep Building',
            badgeCls: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
            strokeHex: '#F59E0B',
          };

  const personalizedConclusion = kidsMode
    ? session.accuracy >= 85
      ? isHindi
        ? `शाबाश! आपने ${session.accuracy}% सटीकता के साथ ${tierBadge.stars} स्टार (${tierBadge.label}) जीते! आपकी सबसे मजबूत शक्ति ${strongestMeta.label} रही। ${
            session.levelPlayed < 10
              ? `आप स्तर ${session.nextLevel} के लिए तैयार हैं!`
              : `आपने सबसे कठिन स्तर 10 में महारत हासिल कर ली!`
          }`
        : `Way to go! You earned ${tierBadge.stars} stars (${tierBadge.label}) with ${session.accuracy}% accuracy! Your super-power skill was ${strongestMeta.label}. ${
            session.levelPlayed < 10
              ? `You're ready to explore Level ${session.nextLevel}!`
              : `You mastered the top Level 10 challenge!`
          }`
      : session.accuracy >= 60
        ? isHindi
          ? `बढ़िया दिमागी कसरत! आपने ${session.totalQuestions} में से ${session.correctCount} पहेलियाँ हल कीं और ${tierBadge.stars} स्टार (${tierBadge.label}) जीते। ${weakestMeta.label} को और मजबूत करने के लिए नीचे संकेत देखें!`
          : `Great brain workout! You solved ${session.correctCount} out of ${session.totalQuestions} puzzles and earned ${tierBadge.stars} stars (${tierBadge.label}). Check out the visual clues below to power up ${weakestMeta.label}!`
        : isHindi
          ? `नई पहेलियाँ आजमाने की शानदार कोशिश! हर कोशिश आपका दिमाग तेज करती है। नीचे "नियम व्याख्या देखें" पर टैप करके आसान चरण देखें!`
          : `Awesome effort trying new puzzles! Every single try makes your thinking muscles stronger. Tap "Review Rule Breakdowns" below to see the picture clues step by step!`
    : session.accuracy >= 85
      ? isHindi
        ? `स्तर ${session.levelPlayed} पर उत्कृष्ट सटीकता (${session.accuracy}%)! आपका सबसे मजबूत क्षेत्र ${strongestMeta.label} रहा। ${
            session.levelPlayed < 10
              ? `आप स्तर ${session.nextLevel} के लिए तैयार हैं या ${weakestMeta.label} का अभ्यास कर सकते हैं।`
              : `आप शीर्ष स्तर 10 की कठिनाई पर बेहतरीन प्रदर्शन कर रहे हैं!`
          }`
        : `Excellent precision (${session.accuracy}%) at Level ${session.levelPlayed}! Your sharpest domain was ${strongestMeta.label}. ${
            session.levelPlayed < 10
              ? `You're ready to push into Level ${session.nextLevel} or reinforce ${weakestMeta.label}.`
              : `You are operating at peak Level 10 reasoning difficulty!`
          }`
      : session.accuracy >= 60
        ? isHindi
          ? `अच्छी तर्क निरंतरता (${session.accuracy}% सटीकता, ${avgSecPerQ}s/प्रश्न)। स्तर ${Math.min(10, session.levelPlayed + 1)} खोलने के लिए नीचे छूटे हुए प्रश्नों के नियम देखें और ${weakestMeta.label} का अभ्यास करें।`
          : `Solid reasoning consistency (${session.accuracy}% accuracy, ${avgSecPerQ}s/Q). Review the missed rule breakdowns below and target ${weakestMeta.label} to unlock Level ${Math.min(10, session.levelPlayed + 1)}.`
        : isHindi
          ? `आधारभूत अभ्यास दौर (${session.accuracy}% सटीकता)। पंक्ति 1 → पंक्ति 2 → पंक्ति 3 चरण समझने के लिए नीचे "नियम व्याख्या देखें" पर टैप करें।`
          : `Foundational calibration round (${session.accuracy}% accuracy). Tap "Review Rule Breakdowns" below to study the Row 1 → Row 2 → Row 3 visual steps, then retry at your own pace.`;

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.max(0, Math.min(100, gaugePct)) / 100) * circumference;

  const toggleExplain = (qId: string) => {
    audioService.play('click');
    setExpandedReviewIds((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  const handleJumpToReview = () => {
    audioService.play('click');
    const firstId = attempts[0]?.question.id;
    if (firstId) {
      setExpandedReviewIds((prev) => ({ ...prev, [firstId]: true }));
    }
    reviewRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  };

  const marginCopy =
    session.mode === 'full'
      ? t.iqLab.marginNoteFull
      : session.mode === 'quick'
        ? t.iqLab.marginNoteQuick
        : t.iqLab.marginNotePractice;

  const canAdvanceNextLevel =
    Boolean(onNextLevel) && session.accuracy >= 60 && session.levelPlayed < 10;

  return (
    <div className="space-y-6 animate-page-enter">
      {/* RICH END-OF-LEVEL CONCLUSION CARD */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-800/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 p-6 sm:p-8 text-white shadow-elevated ring-1 ring-inset ring-white/15 space-y-6">
        <div className="flex flex-col md:flex-row items-center gap-6">
          {/* Animated Circular Accuracy Gauge */}
          <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 128 128" aria-hidden="true">
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="11"
              />
              <circle
                cx="64"
                cy="64"
                r={radius}
                fill="none"
                stroke={verdict.strokeHex}
                strokeWidth="11"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{
                  transition: reducedMotion ? 'none' : 'stroke-dashoffset 750ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="font-mono text-3xl font-black text-white">{session.accuracy}%</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-200">
                {isHindi ? 'सटीकता' : 'Accuracy'}
              </span>
            </div>
          </div>

          {/* Verdict & Personalized Conclusion */}
          <div className="flex-1 text-center md:text-left space-y-3">
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${verdict.badgeCls}`}
              >
                {session.levelPlayed === 10 && session.accuracy === 100 ? (
                  <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {verdict.label}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-extrabold ${tierBadge.darkBadgeCls}`}
              >
                {tierBadge.tone === 'gold' ? (
                  <Crown className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                ) : (
                  <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
                {tierBadge.label}
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 font-mono text-xs font-bold text-indigo-100">
                {isHindi ? `स्तर ${session.levelPlayed} → L${session.nextLevel}` : `Level ${session.levelPlayed} → L${session.nextLevel}`}
              </span>
              <span className="rounded-full bg-amber-400/15 border border-amber-400/30 px-3 py-1 font-mono text-xs font-bold text-amber-200">
                +{xpEarned} XP
              </span>
            </div>

            <div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {kidsMode
                  ? isHindi
                    ? `तर्क शक्ति: ${tierBadge.label} (${'★'.repeat(tierBadge.stars)})`
                    : `Reasoning Strength: ${tierBadge.label} (${'★'.repeat(tierBadge.stars)})`
                  : session.mode === 'practice' || session.mode === 'weak-spot'
                    ? isHindi
                      ? `स्तर ${session.levelPlayed} अभ्यास पूर्ण`
                      : `Level ${session.levelPlayed} Drill Complete`
                    : isHindi
                      ? `अनुमानित IQ बैंड: ${session.iqBandLow}–${session.iqBandHigh}`
                      : `Estimated IQ Band: ${session.iqBandLow}–${session.iqBandHigh}`}
              </h1>
              <p className="mt-1.5 text-sm text-indigo-100/95 leading-relaxed">
                {personalizedConclusion}
              </p>
              {kidsMode && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-amber-200">
                  <Smile className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {isHindi
                      ? 'ऑनलाइन स्कोर मजेदार सीखने और कौशल विकास के लिए हैं — हर पहेली आपका दिमाग तेज करती है!'
                      : 'Online scores are for fun learning and skill building — every puzzle helps grow your thinking muscles!'}
                  </span>
                </p>
              )}
            </div>

            {/* Mastery XP Progress toward Next Level */}
            <div className="space-y-1 max-w-md mx-auto md:mx-0">
              <div className="flex justify-between text-[11px] font-semibold text-indigo-200">
                <span>{isHindi ? 'स्तर महारत प्रगति' : 'Level Mastery Progress'}</span>
                <span className="font-mono">
                  {session.correctCount}/{session.totalQuestions} {isHindi ? 'सही' : 'correct'} · L{session.nextLevel}/10
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${Math.max(8, session.nextLevel * 10)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Side-by-Side Metric Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
            {kidsMode ? (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  {isHindi ? 'स्टार स्तर' : 'Star Tier'}
                </p>
                <p className="mt-1 text-lg font-extrabold text-amber-300 truncate">
                  {tierBadge.label}
                </p>
                <p className="text-xs text-amber-200" aria-label={`${tierBadge.stars} / 5`}>
                  {'★'.repeat(tierBadge.stars)}
                  <span className="opacity-35">{'★'.repeat(5 - tierBadge.stars)}</span>
                </p>
              </>
            ) : (
              <>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
                  {isHindi
                    ? `IQ बैंड (${formatOrdinal(session.percentile, locale)})`
                    : `IQ Band (${formatOrdinal(session.percentile, locale)})`}
                </p>
                <p className="mt-1 font-mono text-xl font-extrabold text-white">
                  {session.iqBandLow}–{session.iqBandHigh}
                </p>
                <p className="text-[10px] text-indigo-200 truncate">{marginCopy}</p>
              </>
            )}
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {isHindi ? 'कुल समय' : 'Time Taken'}
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-white">{totalSec}s</p>
            <p className="text-[10px] text-indigo-200">
              {isHindi ? `औसत ${avgSecPerQ}s / प्रश्न` : `${avgSecPerQ}s avg / question`}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              <Gauge className="h-3 w-3" aria-hidden="true" />
              {isHindi ? 'औसत गति' : 'Avg Speed'}
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-white">
              {session.avgReactionMs.toLocaleString()} ms
            </p>
            <p className="text-[10px] text-indigo-200">
              {isHindi ? `ध्यान SD: ±${session.rtVariabilityMs}ms` : `Focus SD: ±${session.rtVariabilityMs}ms`}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/10 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              {kidsMode
                ? isHindi
                  ? 'प्रगति सूचकांक'
                  : 'Growth Trend Index'
                : isHindi
                  ? 'तर्क सूचकांक'
                  : 'Reasoning Index'}
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-teal-300">
              {session.score}/100
            </p>
            <p className="text-[10px] text-indigo-200 truncate">
              {getAgeBandLabel(session.ageBand, locale)}
            </p>
          </div>
        </div>

        {/* Clear Conclusion Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleJumpToReview}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>{isHindi ? 'नियम व्याख्या देखें' : 'Review Rule Breakdowns'}</span>
            </button>

            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => {
                audioService.play('click');
                setExportingPdf(true);
                window.setTimeout(() => {
                  try {
                    onDownloadPdf();
                  } finally {
                    window.setTimeout(() => setExportingPdf(false), 450);
                  }
                }, 30);
              }}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-extrabold text-indigo-900 shadow-sm hover:bg-indigo-50 active:scale-[0.98] transition-all disabled:opacity-70"
            >
              <Download
                className={`h-4 w-4 text-indigo-700 ${exportingPdf ? 'animate-bounce' : ''}`}
                aria-hidden="true"
              />
              <span>
                {exportingPdf
                  ? isHindi
                    ? 'PDF बन रहा है…'
                    : 'Generating PDF…'
                  : t.iqLab.downloadPdf}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onRetryLevel && (
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  onRetryLevel();
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>{isHindi ? 'फिर से प्रयास करें' : 'Retry Level'}</span>
              </button>
            )}

            {canAdvanceNextLevel && onNextLevel && (
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  onNextLevel();
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl bg-teal-400 px-5 py-2 text-sm font-black text-slate-950 shadow-md hover:bg-teal-300"
              >
                <span>{isHindi ? 'अगला स्तर →' : 'Next Level →'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onReturnToHub();
              }}
              className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl border border-white/20 bg-slate-900/40 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-white/15"
            >
              <span>{isHindi ? 'IQ लैब होम' : 'IQ Lab Hub'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Adaptive Progression Explanation Strip */}
      {session.levelReason && (
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-teal-200 bg-teal-50 px-5 py-4 text-teal-900">
          <div className="flex items-start gap-3">
            <TrendingUp className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">
                {isHindi ? 'स्मार्ट स्तर प्रगति' : 'Adaptive Progression'}
              </p>
              <p className="text-xs leading-relaxed">{session.levelReason}</p>
            </div>
          </div>
          <span className="shrink-0 rounded-xl bg-white px-3 py-1.5 font-mono text-xs font-extrabold text-teal-900 shadow-xs">
            L{session.levelPlayed} → L{session.nextLevel}
          </span>
        </div>
      )}

      {/* 5-Pillar Radar + Smart Cross-Link to Cognitive Lab */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="bg-card p-5 lg:col-span-7 space-y-3">
          <div>
            <h2 className="text-lg font-bold text-ink">
              {isHindi ? '5-स्तंभ तर्क प्रोफ़ाइल' : '5-Pillar Reasoning Profile'}
            </h2>
            <p className="text-xs text-slate-500">
              {isHindi ? 'क्षेत्र सटीकता और कठिनाई सूचकांक (0–100)' : 'Domain accuracy & difficulty index (0–100)'}
            </p>
          </div>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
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
                  name={isHindi ? 'IQ लैब स्कोर' : 'IQ Lab Score'}
                  dataKey="score"
                  stroke="#4F46E5"
                  fill="#4F46E5"
                  fillOpacity={0.3}
                  strokeWidth={2.5}
                />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-card p-5 lg:col-span-5 flex flex-col justify-between gap-4 border-primary-200 bg-primary-50/30">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-100 px-3 py-1 text-xs font-bold text-primary-900">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {isHindi ? 'दिमागी लैब से स्मार्ट लिंक' : 'Smart Cross-Link to Cognitive Lab'}
            </span>
            <h2 className="text-lg font-extrabold text-ink">
              {isHindi ? `${weakestMeta.label} मजबूत करें` : `Strengthen ${weakestMeta.label}`}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {isHindi ? (
                <>
                  इस सत्र से सुधार का सबसे बड़ा अवसर <strong>{weakestMeta.label}</strong> (
                  {session.pillarScores[weakestPillar] ?? 0}/100) है। {weakestMeta.crossLinkReason}
                </>
              ) : (
                <>
                  Your biggest growth opportunity from this session is{' '}
                  <strong>{weakestMeta.label}</strong> (
                  {session.pillarScores[weakestPillar] ?? 0}/100). {weakestMeta.crossLinkReason}
                </>
              )}
            </p>
            <div className="rounded-xl border border-primary-200 bg-white p-3.5 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wider text-primary-700">
                {isHindi ? 'अनुशंसित दिमागी लैब अभ्यास' : 'Matched Cognitive Lab Exercise'}
              </p>
              <p className="text-base font-extrabold text-ink">{recommendedGame.name}</p>
              <p className="text-xs text-slate-600">{recommendedGame.shortDesc}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onLaunchCognitiveGame(recommendedGame.id);
            }}
            className="btn-primary w-full"
          >
            <span>
              {isHindi ? `अभी ${recommendedGame.name} खेलें` : `Train ${recommendedGame.name} Now`}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </section>
      </div>

      {/* Interactive Question-by-Question Rule Review */}
      <section ref={reviewRef} className="bg-card p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-ink">
            {isHindi ? 'प्रश्न समीक्षा और नियम व्याख्या' : 'Question Review & Rule Breakdowns'}
          </h2>
          <p className="text-xs text-slate-500">
            {isHindi
              ? 'तर्क और पंक्ति 1 → पंक्ति 2 → पंक्ति 3 चित्र संकेत देखने के लिए किसी भी प्रश्न पर "नियम समझें" पर टैप करें।'
              : 'Tap “Explain the Rule” on any item to step through the logic and visual Row 1 → Row 2 → Row 3 matrix highlights.'}
          </p>
        </div>

        <div className="space-y-3">
          {attempts.map((att, idx) => {
            const q = att.question;
            const meta = getLocalizedIqPillarMeta(q.pillar, locale);
            const isExpanded = Boolean(expandedReviewIds[q.id]);
            const rowHi = activeRowByQ[q.id] ?? 0;

            return (
              <div
                key={q.id}
                className="rounded-2xl border border-border bg-slate-50/70 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 flex-1 min-w-[200px]">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">#{idx + 1}</span>
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                        {meta.shortLabel}
                      </span>
                      {att.isCorrect ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-teal-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {isHindi ? 'सही' : 'Correct'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600">
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          {att.selectedIndex === null
                            ? isHindi
                              ? 'छोड़ा गया'
                              : 'Skipped'
                            : isHindi
                              ? `चुना ${q.options[att.selectedIndex]?.id} · सही उत्तर ${q.options[q.correctIndex]?.id}`
                              : `Picked ${q.options[att.selectedIndex]?.id} · Answer ${q.options[q.correctIndex]?.id}`}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {(att.reactionMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                    <p className="text-sm font-bold text-ink">{q.prompt}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleExplain(q.id)}
                    className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50"
                  >
                    <Lightbulb className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                    <span>{isExpanded ? t.iqLab.hideRule : t.iqLab.explainRule}</span>
                  </button>
                </div>

                {isExpanded && (
                  <div className="rounded-xl border border-indigo-200 bg-white p-4 space-y-4">
                    {q.visual?.kind === 'matrix' && (
                      <div className="space-y-2.5">
                        {q.explanation.rowHighlights && (
                          <div className="flex flex-wrap items-center justify-center gap-1.5">
                            {[0, 1, 2].map((r) => (
                              <button
                                key={r}
                                type="button"
                                onClick={() => setActiveRowByQ((prev) => ({ ...prev, [q.id]: r }))}
                                className={`min-h-[34px] rounded-lg px-3 text-xs font-bold ${
                                  rowHi === r
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                }`}
                              >
                                {isHindi ? `पंक्ति ${r + 1} देखें` : `Highlight Row ${r + 1}`}
                              </button>
                            ))}
                          </div>
                        )}
                        <MatrixGrid3x3
                          cells={q.visual.cells}
                          highlightRow={rowHi}
                          rowNotes={q.explanation.rowHighlights}
                          filledAnswer={q.options[q.correctIndex]?.matrixCell ?? null}
                        />
                      </div>
                    )}

                    {q.visual?.kind === 'spatial-reference' && q.options[q.correctIndex]?.spatialSpec && (
                      <div className="flex flex-wrap items-center justify-center gap-6">
                        <div className="text-center">
                          <p className="text-[11px] font-bold text-slate-500 mb-1">
                            {isHindi ? 'संदर्भ' : 'Reference'}
                          </p>
                          <SpatialSpecSvg spec={q.visual.spec} size={92} />
                        </div>
                        <div className="text-center">
                          <p className="text-[11px] font-bold text-teal-700 mb-1">
                            {isHindi
                              ? `सही विकल्प (${q.options[q.correctIndex]?.id})`
                              : `Correct Option (${q.options[q.correctIndex]?.id})`}
                          </p>
                          <SpatialSpecSvg spec={q.options[q.correctIndex]!.spatialSpec!} size={92} />
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <span className="inline-flex rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                        {q.explanation.ruleFamily}
                      </span>
                      <p className="text-sm font-bold text-ink">{q.explanation.summary}</p>
                      <ol className="space-y-1 text-xs text-slate-700 list-decimal list-inside">
                        {q.explanation.steps.map((st, sIdx) => (
                          <li key={sIdx} className="leading-relaxed">
                            {st}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <WellnessDisclaimer variant="card" />
    </div>
  );
};
