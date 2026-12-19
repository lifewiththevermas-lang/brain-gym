import React, { useMemo } from 'react';
import { Printer, Download, ArrowLeft, Brain } from 'lucide-react';
import type { Profile, SessionRecord } from '../types/cognitive';
import type { IqSessionRecord } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';
import {
  computeDailyStreak,
  computePillarRadarData,
  computePsychometricSummary,
  computeReactionPercentile,
  computeSessionIndex,
  filterSessionsByRange,
  generateInsights,
} from '../services/adaptiveEngine';
import { getLatestIqBand, getLocalizedIqPillarMeta, IQ_PILLAR_ORDER } from '../services/iq/iqEngine';
import { getLocalizedGame } from '../services/gameRegistry';
import { downloadUnifiedPdfReport } from '../services/pdfReportService';
import { formatOrdinal } from '../utils/formatters';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';

interface PrintReportViewProps {
  profile: Profile;
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  onClose: () => void;
}

export const PrintReportView: React.FC<PrintReportViewProps> = ({
  profile,
  sessions,
  iqSessions,
  onClose,
}) => {
  const { locale, isHindi, t } = useLanguage();
  const radarData = useMemo(
    () =>
      computePillarRadarData(profile, sessions).map((row) => ({
        ...row,
        label: t.pillars[row.pillar],
      })),
    [profile, sessions, t.pillars]
  );
  const recent7d = useMemo(() => filterSessionsByRange(sessions, '7d'), [sessions]);
  const psych7d = useMemo(() => computePsychometricSummary(recent7d), [recent7d]);
  const insights = useMemo(
    () => generateInsights(profile, sessions, Date.now(), locale),
    [locale, profile, sessions]
  );
  const streak = useMemo(() => computeDailyStreak(sessions), [sessions]);
  const latestIq = useMemo(() => getLatestIqBand(iqSessions), [iqSessions]);

  const rtPercentile = psych7d.avgReactionMs
    ? computeReactionPercentile(psych7d.avgReactionMs)
    : null;

  const recentLog = [...sessions].sort((a, b) => b.timestamp - a.timestamp).slice(0, 8);

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden print:block print:overflow-visible">
      {/* Screen-only Pinned Action Bar (shrink-0) */}
      <div className="no-print shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 bg-canvas/95 px-3 sm:px-4 py-2.5">
        <button type="button" onClick={onClose} className="btn-secondary min-h-[40px] px-3 py-1.5 text-xs">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.printReport.backAction}
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => downloadUnifiedPdfReport({ profile, sessions, iqSessions, locale })}
            className="btn-primary min-h-[40px] px-3.5 py-1.5 text-xs"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t.iqLab.downloadPdf}
          </button>
          <button type="button" onClick={() => window.print()} className="btn-secondary min-h-[40px] px-3.5 py-1.5 text-xs">
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t.printReport.printAction}
          </button>
        </div>
      </div>

      {/* Printable Document Sheet (Scrolls internally on screen, prints full length) */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 py-3 print:overflow-visible print:p-0">
      <article className="mx-auto max-w-4xl rounded-2xl border border-border bg-white p-6 sm:p-10 shadow-card space-y-6">
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b-2 border-primary-600 pb-5">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary-600 text-white">
              <Brain className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-ink">{t.printReport.title}</h1>
              <p className="text-sm text-slate-600">
                {t.app.name} · {isHindi ? 'दिमागी लैब और IQ लैब सारांश' : 'Cognitive Lab & IQ Lab Summary'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs sm:text-right">
            <span className="text-slate-500">{t.printReport.profileLabel}:</span>
            <span className="font-bold text-ink">
              {profile.name} ({profile.roleTag})
            </span>
            <span className="text-slate-500">{t.printReport.generatedOn}:</span>
            <span className="font-mono font-semibold text-ink">
              {new Date().toLocaleDateString()}{' '}
              {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="text-slate-500">{t.printReport.periodLabel}:</span>
            <span className="font-semibold text-ink">{t.printReport.periodValue}</span>
          </div>
        </header>

        {/* Key Psychometric Telemetry Strip */}
        <section className="print-break-avoid space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isHindi ? 'दिमागी लैब — मुख्य संकेतक' : 'Cognitive Lab — Key Telemetry Indicators'}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">
                {isHindi ? 'दिमागी स्कोर' : 'Cognitive Score'}
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold text-primary-700">
                {psych7d.avgNormalizedScore !== null
                  ? `${psych7d.avgNormalizedScore}/100`
                  : t.printReport.noDataDash}
              </p>
              <p className="text-[10px] text-slate-500">
                {isHindi ? `${sessions.length} कुल सत्र` : `${sessions.length} total sessions`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">
                {isHindi ? '7-दिन सटीकता' : '7-Day Accuracy'}
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                {psych7d.avgAccuracy !== null ? `${psych7d.avgAccuracy}%` : t.printReport.noDataDash}
              </p>
              <p className="text-[10px] text-slate-500">
                {isHindi ? `स्ट्रीक: ${streak} दिन` : `Streak: ${streak}d`}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">
                {isHindi ? 'प्रतिक्रिया गति' : 'Reaction Pace'}
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold text-secondary-700">
                {psych7d.avgReactionMs !== null
                  ? `${psych7d.avgReactionMs} ms`
                  : t.printReport.noDataDash}
              </p>
              <p className="text-[10px] text-slate-500">
                {rtPercentile !== null
                  ? formatOrdinal(rtPercentile, locale)
                  : isHindi
                    ? 'अभी डेटा नहीं'
                    : 'No 7d RT yet'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] text-slate-500">
                {isHindi ? 'प्रतिक्रिया स्थिरता (SD)' : 'RT Variability (SD)'}
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                {psych7d.avgRtVariabilityMs !== null
                  ? `±${psych7d.avgRtVariabilityMs}ms`
                  : t.printReport.noDataDash}
              </p>
              <p className="text-[10px] text-slate-500">
                {isHindi ? 'ध्यान स्थिरता' : 'Sustained focus SD'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 col-span-2 sm:col-span-1">
              <p className="text-[11px] text-slate-500">
                {isHindi ? 'त्रुटियाँ (C / O)' : 'Errors (C / O)'}
              </p>
              <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                {psych7d.totalCommissionErrors}C / {psych7d.totalOmissionErrors}O
              </p>
              <p className="text-[10px] text-slate-500">
                {psych7d.avgSwitchCostMs !== null
                  ? `${isHindi ? 'स्विच:' : 'Switch:'} ${psych7d.avgSwitchCostMs >= 0 ? '+' : ''}${psych7d.avgSwitchCostMs}ms`
                  : isHindi
                    ? 'गलत / छूटे'
                    : 'Comm. / Omiss.'}
              </p>
            </div>
          </div>
        </section>

        {/* Cognitive Lab 5-Pillar Domain Table */}
        <section className="print-break-avoid space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {t.printReport.domainTableTitle}
          </h2>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">{t.printReport.colPillar}</th>
                  <th className="px-4 py-3 text-right">{t.printReport.colBaseline}</th>
                  <th className="px-4 py-3 text-right">{t.printReport.colCurrent}</th>
                  <th className="px-4 py-3 text-right">{t.printReport.colDrift}</th>
                  <th className="px-4 py-3 text-right">{t.printReport.colSessions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {radarData.map((row) => (
                  <tr key={row.pillar}>
                    <td className="px-4 py-3 font-bold text-ink">{row.label}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">
                      {row.baseline > 0 ? `${row.baseline}/100` : t.printReport.noDataDash}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-ink">
                      {row.current > 0 ? `${row.current}/100` : t.printReport.noDataDash}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      {row.driftPct === null ? (
                        <span className="text-slate-400">{t.printReport.noDataDash}</span>
                      ) : row.driftPct > 0 ? (
                        <span className="text-teal-700">+{row.driftPct}%</span>
                      ) : row.driftPct < 0 ? (
                        <span className="text-rose-600">{row.driftPct}%</span>
                      ) : (
                        <span className="text-slate-600">0%</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-600">
                      {row.sessionCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* IQ Lab Reasoning Profile Section */}
        <section className="print-break-avoid space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-secondary-700">
            {isHindi ? 'IQ लैब — तर्क प्रोफ़ाइल और अनुमानित बैंड' : 'IQ Lab — Reasoning Profile & Estimated Band'}
          </h2>
          {!latestIq ? (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs text-secondary-800">
              {isHindi
                ? 'अभी कोई IQ लैब मूल्यांकन पूरा नहीं हुआ है। अपनी तर्क प्रोफ़ाइल दर्ज करने के लिए IQ लैब में तेज़ 5-मिनट जांच या पूर्ण बेसलाइन पूरा करें।'
                : 'No IQ Lab assessments completed yet. Take the Quick 5-Min Check or Full Baseline Assessment inside IQ Lab to record your reasoning profile.'}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                  <p className="text-[11px] text-secondary-700">
                    {isHindi ? 'अनुमानित IQ बैंड' : 'Estimated IQ Band'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-secondary-800">
                    {latestIq.iqBandLow}–{latestIq.iqBandHigh}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">
                    {isHindi ? 'पर्सेंटाइल अनुमान' : 'Percentile Est.'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                    {formatOrdinal(latestIq.percentile, locale)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">
                    {isHindi ? 'त्रुटि सीमा' : 'Margin of Error'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                    ±{latestIq.marginOfError} {isHindi ? 'अंक' : 'pts'}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] text-slate-500">
                    {isHindi ? 'IQ सत्र' : 'IQ Sessions'}
                  </p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                    {iqSessions.length}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 font-bold uppercase text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">{isHindi ? 'IQ तर्क स्तंभ' : 'IQ Reasoning Pillar'}</th>
                      <th className="px-3 py-2 text-right">{isHindi ? 'नवीनतम स्कोर' : 'Latest Score'}</th>
                      <th className="px-3 py-2 text-right">{isHindi ? 'स्मार्ट स्तर' : 'Adaptive Level'}</th>
                      <th className="px-3 py-2 text-right">
                        {isHindi ? 'अनुशंसित दिमागी अभ्यास' : 'Matched Cognitive Lab Exercise'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {IQ_PILLAR_ORDER.map((p) => {
                      const meta = getLocalizedIqPillarMeta(p, locale);
                      const val = latestIq.pillarScores[p];
                      return (
                        <tr key={p}>
                          <td className="px-3 py-2 font-bold text-ink">{meta.label}</td>
                          <td className="px-3 py-2 text-right font-mono font-bold text-secondary-700">
                            {typeof val === 'number' ? `${val}/100` : t.printReport.noDataDash}
                          </td>
                          <td className="px-3 py-2 text-right font-mono">
                            L{profile.iqLevels[p] ?? 1}/10
                          </td>
                          <td className="px-3 py-2 text-right text-slate-600">
                            {getLocalizedGame(meta.recommendedGameId, locale).name}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Daily Focus Recommendations */}
        <section className="print-break-avoid space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {t.printReport.focusTitle}
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {insights.map((ins) => (
              <div
                key={ins.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5"
              >
                <p className="text-sm font-bold text-ink">{ins.title}</p>
                <p className="text-xs text-slate-600 leading-relaxed">{ins.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Recent Telemetry Log */}
        {recentLog.length > 0 && (
          <section className="print-break-avoid space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {isHindi ? 'हाल के दिमागी लैब सत्र' : 'Recent Cognitive Lab Sessions'}
            </h2>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 font-bold uppercase text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">{isHindi ? 'दिनांक' : 'Date'}</th>
                    <th className="px-3 py-2">{isHindi ? 'अभ्यास' : 'Exercise'}</th>
                    <th className="px-3 py-2 text-right">{isHindi ? 'स्तर' : 'Lvl'}</th>
                    <th className="px-3 py-2 text-right">{isHindi ? 'स्कोर' : 'Score'}</th>
                    <th className="px-3 py-2 text-right">{isHindi ? 'सटीकता' : 'Acc'}</th>
                    <th className="px-3 py-2 text-right">RT ± SD</th>
                    <th className="px-3 py-2 text-right">{isHindi ? 'त्रुटियाँ (C/O)' : 'Errors (C/O)'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentLog.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {new Date(s.timestamp).toLocaleDateString()}
                      </td>
                      <td className="px-3 py-2 font-semibold text-ink">
                        {getLocalizedGame(s.gameId, locale).name}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">L{s.levelPlayed}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-primary-700">
                        {computeSessionIndex(s)}/100
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold">{s.accuracy}%</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {s.avgReactionMs}ms ±{s.rtVariabilityMs ?? 0}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">
                        {s.commissionErrors ?? 0}C / {s.omissionErrors ?? 0}O
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Grandmaster Distinctions */}
        {(profile.grandmasterBadges?.length ?? 0) > 0 && (
          <section className="print-break-avoid rounded-xl border border-amber-300 bg-amber-50/70 p-4 space-y-1.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-900">
              {isHindi
                ? 'स्तर 10 गोल्ड ग्रैंडमास्टर सम्मान (100% सटीकता)'
                : 'Level 10 Grandmaster Distinctions (100% Accuracy)'}
            </h2>
            <p className="text-xs font-semibold text-amber-900">
              {profile.grandmasterBadges!
                .map(
                  (b) =>
                    `${b.pillarOrGameName} (${b.domain === 'iq' ? t.nav.iq : t.nav.cognitive})`
                )
                .join('  •  ')}
            </p>
          </section>
        )}

        <WellnessDisclaimer
          variant="print"
          extraNote={
            isHindi
              ? 'इस रिपोर्ट का डेटा पूरी तरह से आपके डिवाइस पर स्थानीय रूप से सहेजा गया है।'
              : "Data shown in this snapshot was stored strictly locally on the user's device with zero cloud transmission."
          }
        />
      </article>
      </div>
    </div>
  );
};
