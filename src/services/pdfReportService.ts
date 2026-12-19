import { jsPDF } from 'jspdf';
import type { LocaleCode, Profile, SessionRecord } from '../types/cognitive';
import type { IqSessionRecord } from '../types/iq';
import {
  computeDailyStreak,
  computePillarRadarData,
  computePsychometricSummary,
  computeReactionPercentile,
  filterSessionsByRange,
  generateInsights,
} from './adaptiveEngine';
import {
  getLatestIqBand,
  getWeakestIqPillar,
  IQ_PILLAR_META,
  IQ_PILLAR_ORDER,
} from './iq/iqEngine';
import { GAME_MAP } from './gameRegistry';
import { formatOrdinal } from '../utils/formatters';
import { en } from '../locales/en';
import { readStoredDeviceLocale } from '../context/LanguageContext';

/**
 * jsPDF built-in Helvetica supports WinAnsi/Latin-1 only.
 * Strip/transliterate non-Latin-1 glyphs safely so generated PDFs never display garbled boxes,
 * while PrintReportView (browser Print -> Save as PDF) renders native Devanagari cleanly.
 */
function pdfSafeText(value: string, fallback = 'Profile'): string {
  const cleaned = value.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

/**
 * Generates and downloads a direct, offline multi-section PDF report via jsPDF
 * containing BOTH the Cognitive Lab 5-Pillar profile and IQ Lab Reasoning profile.
 */
export function downloadUnifiedPdfReport(params: {
  profile: Profile;
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  locale?: LocaleCode;
}): void {
  const { profile, sessions, iqSessions } = params;
  const activeLocale = params.locale ?? readStoredDeviceLocale();
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - 24) {
      doc.addPage();
      y = 16;
    }
  };

  // Header Banner
  doc.setFillColor(13, 148, 136); // Primary Teal #0D9488
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Brain Gym - Cognitive & IQ Wellness Report', margin + 5, y + 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const langTag = activeLocale === 'hi' ? 'Mode: Hindi (HI) / EN PDF' : 'Mode: English (EN)';
  doc.text(
    `Profile: ${pdfSafeText(profile.name)} (${pdfSafeText(profile.roleTag, 'Member')})  |  ${new Date().toLocaleDateString()}  |  ${langTag}`,
    margin + 5,
    y + 18
  );
  y += 31;

  // SECTION 1: COGNITIVE LAB SUMMARY
  const radarData = computePillarRadarData(profile, sessions);
  const recent7d = filterSessionsByRange(sessions, '7d');
  const psych7d = computePsychometricSummary(recent7d);
  const streak = computeDailyStreak(sessions);
  const rtPct = psych7d.avgReactionMs ? computeReactionPercentile(psych7d.avgReactionMs) : null;

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Cognitive Lab — 5-Pillar Readiness & Psychometrics', margin, y);
  y += 6;

  // KPI Box Strip
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const kpiCols = [
    { label: '7-Day Score', val: psych7d.avgNormalizedScore !== null ? `${psych7d.avgNormalizedScore}/100` : '—' },
    { label: '7-Day Accuracy', val: psych7d.avgAccuracy !== null ? `${psych7d.avgAccuracy}%` : '—' },
    { label: 'Avg RT (Pct)', val: psych7d.avgReactionMs !== null ? `${psych7d.avgReactionMs}ms (${rtPct !== null ? formatOrdinal(rtPct) : '—'})` : '—' },
    { label: 'Focus SD', val: psych7d.avgRtVariabilityMs !== null ? `+/-${psych7d.avgRtVariabilityMs}ms` : '—' },
    { label: 'Errors (C/O)', val: `${psych7d.totalCommissionErrors}C / ${psych7d.totalOmissionErrors}O (${streak}d)` },
  ];
  const colW = contentWidth / kpiCols.length;
  kpiCols.forEach((k, i) => {
    const x = margin + i * colW + 3;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(k.label, x, y + 5.5);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(k.val, x, y + 12);
  });
  y += 22;

  // Cognitive Lab 5-Pillar Table
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, contentWidth, 7.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('Cognitive Pillar', margin + 3, y + 5);
  doc.text('Baseline', margin + 62, y + 5);
  doc.text('7-Day Avg', margin + 96, y + 5);
  doc.text('Drift', margin + 130, y + 5);
  doc.text('Sessions', margin + 158, y + 5);
  y += 7.5;

  doc.setFont('helvetica', 'normal');
  radarData.forEach((row) => {
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 6.5, margin + contentWidth, y + 6.5);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.text(row.label, margin + 3, y + 4.8);
    doc.setFont('helvetica', 'normal');
    doc.text(row.baseline > 0 ? `${row.baseline}/100` : '—', margin + 62, y + 4.8);
    doc.text(row.current > 0 ? `${row.current}/100` : '—', margin + 96, y + 4.8);
    doc.text(
      row.driftPct === null ? '—' : `${row.driftPct > 0 ? '+' : ''}${row.driftPct}%`,
      margin + 130,
      y + 4.8
    );
    doc.text(String(row.sessionCount), margin + 158, y + 4.8);
    y += 7;
  });
  y += 8;

  // SECTION 2: IQ LAB REASONING PROFILE
  ensureSpace(64);
  const latestIq = getLatestIqBand(iqSessions);
  const weakestIq = getWeakestIqPillar(iqSessions);

  doc.setTextColor(79, 70, 229); // Secondary Indigo #4F46E5
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. IQ Lab — Reasoning Profile & Band Estimate', margin, y);
  y += 6;

  if (!latestIq) {
    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(199, 210, 254);
    doc.roundedRect(margin, y, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(55, 48, 163);
    doc.text(
      'No IQ Lab assessments completed yet. Complete the Quick 5-Min Check or Full Baseline Assessment to populate your IQ Band.',
      margin + 4,
      y + 8.5
    );
    y += 20;
  } else {
    doc.setFillColor(238, 242, 255);
    doc.setDrawColor(199, 210, 254);
    doc.roundedRect(margin, y, contentWidth, 18, 2, 2, 'FD');

    const iqKpis = [
      { label: 'Estimated IQ Band', val: `${latestIq.iqBandLow}–${latestIq.iqBandHigh}` },
      { label: 'Percentile Est.', val: formatOrdinal(latestIq.percentile) },
      { label: 'Margin of Error', val: `+/-${latestIq.marginOfError} pts (${latestIq.mode})` },
      { label: 'Avg Time / Q', val: `${(latestIq.avgReactionMs / 1000).toFixed(1)}s` },
      { label: 'IQ Sessions', val: String(iqSessions.length) },
    ];
    const iqColW = contentWidth / iqKpis.length;
    iqKpis.forEach((k, i) => {
      const x = margin + i * iqColW + 3;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(79, 70, 229);
      doc.text(k.label, x, y + 6);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(k.val, x, y + 13);
    });
    y += 24;

    // 5-Pillar IQ Breakdown Table
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('IQ Reasoning Pillar', margin + 3, y + 5);
    doc.text('Latest Score', margin + 78, y + 5);
    doc.text('Adaptive Level', margin + 115, y + 5);
    doc.text('Matched Cognitive Game', margin + 145, y + 5);
    y += 7.5;

    IQ_PILLAR_ORDER.forEach((p) => {
      const meta = IQ_PILLAR_META[p];
      const val = latestIq.pillarScores[p];
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y + 6.5, margin + contentWidth, y + 6.5);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(meta.label, margin + 3, y + 4.8);
      doc.setFont('helvetica', 'normal');
      doc.text(typeof val === 'number' ? `${val}/100` : '—', margin + 78, y + 4.8);
      doc.text(`Level ${profile.iqLevels[p] ?? 1}/10`, margin + 115, y + 4.8);
      doc.text(GAME_MAP[meta.recommendedGameId].name, margin + 145, y + 4.8);
      y += 7;
    });
    y += 8;
  }

  // SECTION 3: DAILY FOCUS RECOMMENDATIONS
  ensureSpace(44);
  const insights = generateInsights(profile, sessions);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('3. Actionable Focus Recommendations', margin, y);
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  insights.slice(0, 3).forEach((ins) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`• ${ins.title}`, margin + 2, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(ins.body, contentWidth - 6) as string[];
    doc.text(wrapped, margin + 5, y);
    y += wrapped.length * 4.2 + 2.5;
  });

  if (latestIq) {
    ensureSpace(12);
    const wMeta = IQ_PILLAR_META[weakestIq.pillar];
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(79, 70, 229);
    doc.text(
      `• IQ Lab Cross-Training: Strengthen ${wMeta.label} via ${GAME_MAP[wMeta.recommendedGameId].name}.`,
      margin + 2,
      y
    );
    y += 6;
  }

  // GRANDMASTER BADGES (if any unlocked)
  const badges = profile.grandmasterBadges ?? [];
  if (badges.length > 0) {
    ensureSpace(22);
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.roundedRect(margin, y, contentWidth, 16, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(146, 64, 14);
    doc.text('Level 10 Grandmaster Distinctions (100% Accuracy at Maximum Difficulty):', margin + 4, y + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const badgeLine = badges.map((b) => `${b.pillarOrGameName} (${b.domain === 'iq' ? 'IQ Lab' : 'Cognitive Lab'})`).join('  •  ');
    const wrappedBadges = doc.splitTextToSize(badgeLine, contentWidth - 8) as string[];
    doc.text(wrappedBadges[0] ?? badgeLine, margin + 4, y + 12);
    y += 22;
  }

  // MANDATORY WELLNESS DISCLAIMER + STUDIO SIGNATURE FOOTER
  const footerY = pageHeight - 21;
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(margin, footerY - 3, contentWidth, 17, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const disclaimerLines = doc.splitTextToSize(
    `Disclaimer: ${en.app.disclaimer} Data was generated strictly locally on your device.`,
    contentWidth - 6
  ) as string[];
  doc.text(disclaimerLines, margin + 3, footerY + 1.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'A product of SUM & SAN LAB • A Suman & Sandeep creation',
    margin + contentWidth / 2,
    footerY + 11.5,
    { align: 'center' }
  );

  const safeName = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'user';
  doc.save(`brain-gym-report-${safeName}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

/**
 * Generates and downloads a dedicated Landscape A4 Level 10 Grandmaster Certificate PDF.
 */
export function downloadMasteryCertificatePdf(params: {
  profileName: string;
  pillarOrGameName: string;
  domain: 'iq' | 'cognitive';
}): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const w = doc.internal.pageSize.getWidth();
  const h = doc.internal.pageSize.getHeight();

  // Deep Slate-Indigo Background Frame
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, w, h, 'F');

  // Double Golden Certificate Border
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(2.2);
  doc.roundedRect(12, 12, w - 24, h - 24, 5, 5, 'S');
  doc.setDrawColor(251, 191, 36);
  doc.setLineWidth(0.7);
  doc.roundedRect(16, 16, w - 32, h - 32, 3, 3, 'S');

  // Top Crest Badge
  doc.setFillColor(245, 158, 11);
  doc.roundedRect(w / 2 - 42, 26, 84, 11, 5.5, 5.5, 'F');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BRAIN GYM · LEVEL 10 GRANDMASTER', w / 2, 33, { align: 'center' });

  // Main Headline
  doc.setTextColor(253, 224, 71);
  doc.setFontSize(28);
  doc.text('CERTIFICATE OF COGNITIVE MASTERY', w / 2, 56, { align: 'center' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.text('This distinction is proudly awarded to', w / 2, 72, { align: 'center' });

  // Recipient Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(30);
  doc.text(pdfSafeText(params.profileName, 'Brain Gym Champion'), w / 2, 90, { align: 'center' });

  // Gold Divider
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.8);
  doc.line(w / 2 - 65, 97, w / 2 + 65, 97);

  // Achievement Description
  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(13);
  doc.text(
    `For achieving 100% Accuracy at Maximum Difficulty (Level 10 / 10) in`,
    w / 2,
    112,
    { align: 'center' }
  );

  doc.setTextColor(94, 234, 212);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(
    `${pdfSafeText(params.pillarOrGameName, 'Level 10 Mastery')} (${params.domain === 'iq' ? 'IQ Lab' : 'Cognitive Lab'})`,
    w / 2,
    126,
    { align: 'center' }
  );

  // Date & Seal Row
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Awarded on ${new Date().toLocaleDateString()}   |   100% Local Self-Assessment Record`, w / 2, 148, {
    align: 'center',
  });

  // Wellness Disclaimer & Studio Signature Footer
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(8.5);
  doc.text(en.app.disclaimer, w / 2, h - 25, { align: 'center' });
  doc.setTextColor(148, 163, 184);
  doc.setFontSize(8);
  doc.text('A product of SUM & SAN LAB • A Suman & Sandeep creation', w / 2, h - 19.5, {
    align: 'center',
  });

  const safeName = params.profileName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'user';
  doc.save(`brain-gym-grandmaster-certificate-${safeName}.pdf`);
}
