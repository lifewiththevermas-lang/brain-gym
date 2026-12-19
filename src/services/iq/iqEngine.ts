import type { GameId, LocaleCode, Profile } from '../../types/cognitive';
import type {
  IqAgeBand,
  IqMode,
  IqPillar,
  IqQuestion,
  IqQuestionAttempt,
  IqSessionRecord,
} from '../../types/iq';
import { computeStdDev } from '../adaptiveEngine';
import { generateMatrixQuestion } from './matrixGenerator';
import { generateNumberSeriesQuestion } from './numberSeriesGenerator';
import { generateVerbalQuestion } from './verbalLogicBank';
import { generateSpatialIqQuestion } from './spatialIqGenerator';
import { generateWorkingMemoryIqQuestion } from './workingMemoryIqGenerator';

export const IQ_PILLAR_ORDER: IqPillar[] = [
  'fluid',
  'numerical',
  'verbal',
  'spatial',
  'working-memory',
];

export const IQ_PILLAR_META: Record<
  IqPillar,
  {
    label: string;
    shortLabel: string;
    hex: string;
    badge: string;
    recommendedGameId: GameId;
    crossLinkReason: string;
  }
> = {
  fluid: {
    label: 'Fluid Reasoning',
    shortLabel: 'Fluid',
    hex: '#4F46E5',
    badge: 'bg-indigo-100 text-indigo-800',
    recommendedGameId: 'rule-switcher',
    crossLinkReason: 'Strengthens flexible rule induction and abstract pattern shifting.',
  },
  numerical: {
    label: 'Numerical Reasoning',
    shortLabel: 'Numerical',
    hex: '#0284C7',
    badge: 'bg-sky-100 text-sky-800',
    recommendedGameId: 'trail-making',
    crossLinkReason: 'Trains rapid alternating numeric-symbolic sequencing and mental tracking.',
  },
  verbal: {
    label: 'Verbal Logic',
    shortLabel: 'Verbal',
    hex: '#0D9488',
    badge: 'bg-teal-100 text-teal-800',
    recommendedGameId: 'stroop',
    crossLinkReason: 'Sharpens semantic inhibition and interference control under verbal conflict.',
  },
  spatial: {
    label: 'Spatial Visualization',
    shortLabel: 'Spatial',
    hex: '#7C3AED',
    badge: 'bg-violet-100 text-violet-800',
    recommendedGameId: 'mental-rotation',
    crossLinkReason: 'Directly drills 2D/3D mental rotation and mirror-fake elimination.',
  },
  'working-memory': {
    label: 'Working Memory & Speed',
    shortLabel: 'Memory & Speed',
    hex: '#D97706',
    badge: 'bg-amber-100 text-amber-800',
    recommendedGameId: 'n-back',
    crossLinkReason: 'Directly trains active working-memory updating and rapid recall.',
  },
};

const IQ_PILLAR_HI_LABELS: Record<
  IqPillar,
  { label: string; shortLabel: string; crossLinkReason: string }
> = {
  fluid: {
    label: 'पैटर्न और तर्क',
    shortLabel: 'पैटर्न',
    crossLinkReason: 'नियम पहचानने और पैटर्न बदलने की क्षमता मजबूत करता है।',
  },
  numerical: {
    label: 'संख्या तर्क',
    shortLabel: 'संख्या',
    crossLinkReason: 'अंकों और क्रम की तेज़ समझ व मानसिक गणना सुधारता है।',
  },
  verbal: {
    label: 'शब्द और तर्क',
    shortLabel: 'शब्द तर्क',
    crossLinkReason: 'शब्दों के बीच संबंध और ध्यान नियंत्रण को निखारता है।',
  },
  spatial: {
    label: 'आकार की समझ',
    shortLabel: 'आकार',
    crossLinkReason: '2D/3D आकार घुमाव और ज्यामितीय सोच को तेज़ करता है।',
  },
  'working-memory': {
    label: 'याददाश्त और रफ़्तार',
    shortLabel: 'याददाश्त',
    crossLinkReason: 'तुरंत जानकारी याद रखने और दोहराने की क्षमता बढ़ाता है।',
  },
};

export function getLocalizedIqPillarMeta(pillar: IqPillar, locale: LocaleCode = 'en') {
  const base = IQ_PILLAR_META[pillar];
  if (locale !== 'hi') return base;
  return { ...base, ...IQ_PILLAR_HI_LABELS[pillar] };
}

export function generateIqQuestionForPillar(
  pillar: IqPillar,
  level: number,
  usedVerbalPrompts: Set<string>,
  matrixFamilyHint?: number,
  isKidsMode = false,
  locale: LocaleCode = 'en'
): IqQuestion {
  switch (pillar) {
    case 'fluid':
      return generateMatrixQuestion(level, matrixFamilyHint, locale);
    case 'numerical':
      return generateNumberSeriesQuestion(level, locale);
    case 'verbal':
      return generateVerbalQuestion(level, usedVerbalPrompts, isKidsMode, locale);
    case 'spatial':
      return generateSpatialIqQuestion(level, locale);
    case 'working-memory':
      return generateWorkingMemoryIqQuestion(level, locale);
  }
}

export function buildIqAssessmentDeck(params: {
  mode: IqMode;
  profile: Profile;
  practicePillar?: IqPillar;
  practiceLevel?: number;
  weakSpotPillar?: IqPillar;
  isKidsMode?: boolean;
  locale?: LocaleCode;
}): IqQuestion[] {
  const usedVerbal = new Set<string>();
  const deck: IqQuestion[] = [];
  const kids = Boolean(params.isKidsMode || params.profile.ageBand === '8-15');
  const loc = params.locale ?? 'en';

  if (params.mode === 'quick') {
    if (kids) {
      // Bite-sized, visual-friendly 8-question Kids Check (extra visual Fluid & Spatial)
      const kidsOrder: IqPillar[] = [
        'fluid',
        'spatial',
        'verbal',
        'numerical',
        'working-memory',
        'fluid',
        'spatial',
        'verbal',
      ];
      kidsOrder.forEach((pillar, idx) => {
        const baseLvl = Math.max(1, Math.min(5, params.profile.iqLevels[pillar] ?? 1));
        const lvl = idx >= 5 ? Math.min(6, baseLvl + 1) : baseLvl;
        deck.push(generateIqQuestionForPillar(pillar, lvl, usedVerbal, idx % 5, true, loc));
      });
      return deck;
    }

    // 10 questions: 2 per pillar (spanning user's adaptive level + step-up item)
    for (const pillar of IQ_PILLAR_ORDER) {
      const baseLvl = Math.max(1, Math.min(9, params.profile.iqLevels[pillar] ?? 2));
      deck.push(generateIqQuestionForPillar(pillar, baseLvl, usedVerbal, 0, false, loc));
      deck.push(generateIqQuestionForPillar(pillar, Math.min(10, baseLvl + 2), usedVerbal, 3, false, loc));
    }
    return deck;
  }

  if (params.mode === 'full') {
    // 30 questions: 6 per pillar (gentler curve for Kids Mode)
    const difficultyCurve = kids ? [1, 2, 3, 4, 5, 6] : [2, 3, 5, 6, 8, 9];
    for (let tier = 0; tier < 6; tier++) {
      const lvl = difficultyCurve[tier]!;
      for (const pillar of IQ_PILLAR_ORDER) {
        deck.push(generateIqQuestionForPillar(pillar, lvl, usedVerbal, tier % 5, kids, loc));
      }
    }
    return deck;
  }

  if (params.mode === 'weak-spot') {
    const targetPillar = params.weakSpotPillar ?? 'fluid';
    const baseLvl = kids
      ? Math.max(1, Math.min(6, params.profile.iqLevels[targetPillar] ?? 1))
      : params.profile.iqLevels[targetPillar] ?? 2;
    for (let i = 0; i < 6; i++) {
      const lvl = Math.max(1, Math.min(10, baseLvl + (i >= 4 ? 1 : 0)));
      deck.push(generateIqQuestionForPillar(targetPillar, lvl, usedVerbal, i % 5, kids, loc));
    }
    return deck;
  }

  // Practice & Learn Lab: 6 untimed targeted drills for chosen pillar & level
  const pillar = params.practicePillar ?? 'fluid';
  const lvl = Math.max(1, Math.min(10, params.practiceLevel ?? params.profile.iqLevels[pillar] ?? 1));
  for (let i = 0; i < 6; i++) {
    deck.push(generateIqQuestionForPillar(pillar, lvl, usedVerbal, i % 5, kids, loc));
  }
  return deck;
}

/** Standard normal CDF approximation (Abramowitz & Stegun) for IQ -> Percentile */
function iqToPercentile(iq: number): number {
  const z = (iq - 100) / 15;
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf =
    1 -
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t) *
      Math.exp(-x * x);
  const cdf = 0.5 * (1 + sign * erf);
  return Math.max(1, Math.min(99, Math.round(cdf * 100)));
}

/**
 * Computes honest estimated IQ band, margin of error, percentile, pillar scores,
 * and adaptive level progression (matching Cognitive Lab's flow-state rules).
 */
export function scoreIqAssessment(params: {
  mode: IqMode;
  ageBand: IqAgeBand;
  attempts: IqQuestionAttempt[];
  currentIqLevels: Record<IqPillar, number>;
}): {
  sessionPayload: Omit<IqSessionRecord, 'id' | 'profileId' | 'timestamp' | 'isoTimestamp'>;
  updatedIqLevels: Partial<Record<IqPillar, number>>;
} {
  const totalQuestions = Math.max(1, params.attempts.length);
  const correctCount = params.attempts.filter((a) => a.isCorrect).length;
  const accuracy = Math.round((correctCount / totalQuestions) * 100);

  const validRts = params.attempts
    .map((a) => Math.max(250, Math.min(60000, Math.round(a.reactionMs))))
    .filter((v) => Number.isFinite(v) && v > 0);
  const avgReactionMs =
    validRts.length > 0
      ? Math.round(validRts.reduce((a, b) => a + b, 0) / validRts.length)
      : 0;
  const rtVariabilityMs = computeStdDev(validRts);

  // Per-pillar 0-100 reasoning score
  const pillarScores: Partial<Record<IqPillar, number>> = {};
  const updatedIqLevels: Partial<Record<IqPillar, number>> = {};

  for (const pillar of IQ_PILLAR_ORDER) {
    const pAttempts = params.attempts.filter((a) => a.question.pillar === pillar);
    if (pAttempts.length === 0) continue;
    const pCorrect = pAttempts.filter((a) => a.isCorrect).length;
    const pAcc = Math.round((pCorrect / pAttempts.length) * 100);
    const pAvgLvl =
      pAttempts.reduce((sum, a) => sum + a.question.level, 0) / pAttempts.length;
    const pAvgRt =
      pAttempts.reduce((sum, a) => sum + Math.min(60000, a.reactionMs), 0) / pAttempts.length;

    // Speed bonus: <=18s -> high efficiency, >=45s -> modest
    const speedNorm = Math.max(30, Math.min(100, Math.round(115 - (pAvgRt / 1000) * 1.9)));
    const diffNorm = 40 + (pAvgLvl / 10) * 60;
    pillarScores[pillar] = Math.max(
      0,
      Math.min(100, Math.round(pAcc * 0.65 + speedNorm * 0.15 + diffNorm * 0.2))
    );

    // Adaptive level scaling per pillar (>=85% + steady pace -> +1; <60% -> -1)
    const curLvl = params.currentIqLevels[pillar] ?? 1;
    if (pAcc >= 85 && pAvgRt <= 38000) {
      updatedIqLevels[pillar] = Math.min(10, curLvl + 1);
    } else if (pAcc < 60) {
      updatedIqLevels[pillar] = Math.max(1, curLvl - 1);
    } else {
      updatedIqLevels[pillar] = curLvl;
    }
  }

  const avgLevelPlayed = Math.max(
    1,
    Math.min(
      10,
      Math.round(
        params.attempts.reduce((sum, a) => sum + a.question.level, 0) / totalQuestions
      )
    )
  );

  // Overall 0-100 reasoning score
  const speedEfficiency = Math.max(30, Math.min(100, Math.round(115 - (avgReactionMs / 1000) * 1.8)));
  const difficultyFactor = 40 + (avgLevelPlayed / 10) * 60;
  const normalizedScore = Math.max(
    0,
    Math.min(100, Math.round(accuracy * 0.65 + speedEfficiency * 0.15 + difficultyFactor * 0.2))
  );

  // Honest educational IQ band estimation calibrated gently by age band
  const ageAdjustment: Record<IqAgeBand, number> = {
    '8-15': 4,
    '16-17': 2,
    '18-50': 0,
    '51-60': 2,
    '61+': 4,
  };
  const difficultyBonus = (avgLevelPlayed - 3) * 1.4;
  const rawIq = 74 + (accuracy / 100) * 52 + difficultyBonus + ageAdjustment[params.ageBand];
  const estimatedIqCenter = Math.max(76, Math.min(138, Math.round(rawIq)));
  const marginOfError = params.mode === 'full' ? 7 : 10;
  const iqBandLow = Math.max(70, estimatedIqCenter - marginOfError);
  const iqBandHigh = Math.min(145, estimatedIqCenter + marginOfError);
  const percentile = iqToPercentile(estimatedIqCenter);

  // Overall adaptive level feedback (warm & encouraging in Kids Mode)
  const kids = params.ageBand === '8-15';
  let nextLevel = avgLevelPlayed;
  let levelReason = kids
    ? `Level ${avgLevelPlayed} Great Effort! You got ${accuracy}% right — reach 85% to unlock the next star level!`
    : `Level ${avgLevelPlayed} Maintained: Solid reasoning accuracy (${accuracy}%). Reach ≥85% with steady pacing to advance.`;
  if (accuracy >= 85 && (kids || avgReactionMs <= 38000)) {
    nextLevel = Math.min(10, avgLevelPlayed + 1);
    levelReason =
      nextLevel > avgLevelPlayed
        ? kids
          ? `Awesome Level Up → Level ${nextLevel}! Super star accuracy (${accuracy}%)!`
          : `Level Up → ${nextLevel}: Strong reasoning accuracy (${accuracy}%) and composed pacing.`
        : kids
          ? `Gold Champion (Level 10)! Amazing ${accuracy}% accuracy!`
          : `Peak Mastery (Level 10): Sustained excellence (${accuracy}% accuracy).`;
  } else if (accuracy < 60) {
    nextLevel = Math.max(1, avgLevelPlayed - 1);
    levelReason =
      nextLevel < avgLevelPlayed
        ? kids
          ? `Level Adjusted → Level ${nextLevel}: Let's practice fun visual steps together so it feels super clear!`
          : `Level Adjusted → ${nextLevel}: Easing complexity (${accuracy}% accuracy) to strengthen core rule recognition.`
        : kids
          ? `Level 1 Practice: Tap "Review Rule Breakdowns" to see the fun puzzle clues — every try builds your brain!`
          : `Level 1 Maintained: Focus on step-by-step rule breakdowns in Practice Lab to build foundations.`;
  }

  return {
    sessionPayload: {
      mode: params.mode,
      ageBand: params.ageBand,
      score: normalizedScore,
      estimatedIqCenter,
      iqBandLow,
      iqBandHigh,
      marginOfError,
      percentile,
      accuracy,
      avgReactionMs,
      rtVariabilityMs,
      levelPlayed: avgLevelPlayed,
      nextLevel,
      levelReason,
      pillarScores,
      totalQuestions,
      correctCount,
    },
    updatedIqLevels,
  };
}

/** Finds weakest IQ pillar across recent sessions (or defaults to Fluid Reasoning) */
export function getWeakestIqPillar(iqSessions: IqSessionRecord[]): {
  pillar: IqPillar;
  score: number | null;
} {
  if (iqSessions.length === 0) {
    return { pillar: 'fluid', score: null };
  }
  const totals: Record<IqPillar, { sum: number; count: number }> = {
    fluid: { sum: 0, count: 0 },
    numerical: { sum: 0, count: 0 },
    verbal: { sum: 0, count: 0 },
    spatial: { sum: 0, count: 0 },
    'working-memory': { sum: 0, count: 0 },
  };
  for (const s of iqSessions) {
    for (const p of IQ_PILLAR_ORDER) {
      const val = s.pillarScores[p];
      if (typeof val === 'number' && Number.isFinite(val)) {
        totals[p].sum += val;
        totals[p].count += 1;
      }
    }
  }

  const ranked = IQ_PILLAR_ORDER.map((p) => ({
    pillar: p,
    avg: totals[p].count > 0 ? Math.round(totals[p].sum / totals[p].count) : null,
  })).sort((a, b) => (a.avg ?? -1) - (b.avg ?? -1));

  return { pillar: ranked[0]!.pillar, score: ranked[0]!.avg };
}

/** 7-day Retake Guard check for Full Baseline Assessment */
export function checkFullBaselineRetakeGuard(iqSessions: IqSessionRecord[]): {
  blockedByGuard: boolean;
  daysRemaining: number;
  lastFullDate: string | null;
} {
  const fullSessions = iqSessions
    .filter((s) => s.mode === 'full')
    .sort((a, b) => b.timestamp - a.timestamp);
  const latest = fullSessions[0];
  if (!latest) {
    return { blockedByGuard: false, daysRemaining: 0, lastFullDate: null };
  }
  const elapsedDays = (Date.now() - latest.timestamp) / (24 * 60 * 60 * 1000);
  if (elapsedDays < 7) {
    return {
      blockedByGuard: true,
      daysRemaining: Math.max(1, Math.ceil(7 - elapsedDays)),
      lastFullDate: new Date(latest.timestamp).toLocaleDateString(),
    };
  }
  return {
    blockedByGuard: false,
    daysRemaining: 0,
    lastFullDate: new Date(latest.timestamp).toLocaleDateString(),
  };
}

/** Latest formal (Quick or Full) IQ band for a profile */
export function getLatestIqBand(iqSessions: IqSessionRecord[]): IqSessionRecord | null {
  const formal = iqSessions
    .filter((s) => s.mode === 'full' || s.mode === 'quick')
    .sort((a, b) => b.timestamp - a.timestamp);
  if (formal[0]) return formal[0];
  const anySession = [...iqSessions].sort((a, b) => b.timestamp - a.timestamp);
  return anySession[0] ?? null;
}
