import type {
  GameId,
  InsightItem,
  LocaleCode,
  Pillar,
  PillarRadarDatum,
  Profile,
  SessionRecord,
  TimeRange,
} from '../types/cognitive';
import { GAME_MAP, GAMES, getLocalizedGame, PILLAR_ORDER } from './gameRegistry';
import { getExpectedReactionMs } from './difficultyConfig';
import { formatOrdinal } from '../utils/formatters';
import { en } from '../locales/en';
import { getLocale } from '../locales';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Standard deviation of valid trial reaction times in milliseconds.
 * Lower values indicate steadier sustained focus (zero NaN guarantee).
 */
export function computeStdDev(values: number[]): number {
  const valid = values.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length < 2) return 0;
  const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
  const variance = valid.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / valid.length;
  return Math.round(Math.sqrt(variance));
}

/**
 * Normalized Cognitive Score (0–100):
 * Weighted formula combining:
 * - Accuracy % (55%)
 * - Speed Factor relative to expected ms for that exact game & level (25%)
 * - Difficulty Multiplier across Levels 1–10 (20%)
 */
export function computeNormalizedCognitiveScore(params: {
  gameId: GameId;
  levelPlayed: number;
  accuracy: number;
  avgReactionMs: number;
}): number {
  const level = Math.max(1, Math.min(10, Math.round(params.levelPlayed || 1)));
  const acc = Number.isFinite(params.accuracy) ? Math.max(0, Math.min(100, params.accuracy)) : 0;
  const expectedRt = getExpectedReactionMs(params.gameId, level);

  let speedScore = 60;
  if (Number.isFinite(params.avgReactionMs) && params.avgReactionMs > 0) {
    // Ratio = expectedRt / actualRt; 1.0 -> 82 pts, >=1.35 -> 100 pts, 0.5 -> 35 pts
    const ratio = expectedRt / Math.max(150, params.avgReactionMs);
    speedScore = Math.max(15, Math.min(100, Math.round(25 + ratio * 57)));
  }

  // Difficulty multiplier: Level 1 -> 46/100 base, Level 10 -> 100/100
  const difficultyScore = 40 + (level / 10) * 60;

  const weighted = acc * 0.55 + speedScore * 0.25 + difficultyScore * 0.2;
  return Math.max(0, Math.min(100, Math.round(weighted)));
}

/**
 * Smarter Adaptive Algorithm (Flow-State Tuning):
 * - Level Up (+1, max 10): accuracy >= 85% AND steady reaction speed
 * - Hold Steady: 60%–84% (or >=85% with erratic/overly slow pacing)
 * - Ease Down (-1, min 1): accuracy < 60% OR omission/timeout rate > 35%
 */
export function evaluateAdaptiveProgression(params: {
  gameId: GameId;
  currentLevel: number;
  accuracy: number;
  avgReactionMs: number;
  rtVariabilityMs: number;
  omissionErrors: number;
  trialsCompleted: number;
}): { nextLevel: number; levelReason: string } {
  const clamped = Math.max(1, Math.min(10, Math.round(params.currentLevel || 1)));
  const acc = Math.max(0, Math.min(100, Math.round(params.accuracy || 0)));
  const rt = Math.max(0, Math.round(params.avgReactionMs || 0));
  const sd = Math.max(0, Math.round(params.rtVariabilityMs || 0));
  const trials = Math.max(1, params.trialsCompleted || 1);
  const omissionRate = Math.max(0, Math.min(1, (params.omissionErrors || 0) / trials));
  const omissionPct = Math.round(omissionRate * 100);
  const expectedRt = getExpectedReactionMs(params.gameId, clamped);

  // 1. Ease down if accuracy < 60% OR omission/timeout errors exceed 35%
  if (acc < 60 || omissionRate > 0.35) {
    const nextLevel = Math.max(1, clamped - 1);
    const reasonDetail =
      omissionRate > 0.35 && acc >= 60
        ? `high timeout/omission rate (${omissionPct}%)`
        : `accuracy (${acc}%) below 60% flow threshold`;
    return {
      nextLevel,
      levelReason:
        nextLevel < clamped
          ? `Level Adjusted → ${nextLevel}: Easing pace due to ${reasonDetail} to restore steady flow.`
          : `Level 1 Maintained: ${reasonDetail} — build rhythm at foundational pacing.`,
    };
  }

  // 2. Level up requires >= 85% accuracy AND steady reaction speed
  if (acc >= 85) {
    const rtWithinBand = rt === 0 || rt <= expectedRt * 1.48;
    const variabilitySteady = sd <= Math.max(460, expectedRt * 0.68);

    if (rtWithinBand && variabilitySteady) {
      const nextLevel = Math.min(10, clamped + 1);
      return {
        nextLevel,
        levelReason:
          nextLevel > clamped
            ? `Level Up → ${nextLevel}: Strong accuracy (${acc}%) and steady focus (±${sd}ms).`
            : `Peak Mastery (Level 10): Sustained excellence (${acc}% accuracy, ±${sd}ms focus consistency).`,
      };
    }

    return {
      nextLevel: clamped,
      levelReason: !variabilitySteady
        ? `Level ${clamped} Maintained: Strong accuracy (${acc}%), but focus variability (±${sd}ms) was wide — stabilize pacing to level up.`
        : `Level ${clamped} Maintained: Strong accuracy (${acc}%), but avg speed (${rt}ms) exceeded target cadence (${expectedRt}ms) — pick up pace to advance.`,
    };
  }

  // 3. 60%–84% hold steady
  return {
    nextLevel: clamped,
    levelReason: `Level ${clamped} Maintained: Solid progress (${acc}% accuracy, ±${sd}ms) — reach ≥85% with steady pacing to advance.`,
  };
}

/** Legacy fallback helper kept for schema migration compatibility */
export function computeNextLevel(currentLevel: number, accuracy: number): number {
  const clamped = Math.max(1, Math.min(10, Math.round(currentLevel)));
  if (accuracy >= 85) return Math.min(10, clamped + 1);
  if (accuracy < 60) return Math.max(1, clamped - 1);
  return clamped;
}

/**
 * Returns the canonical 0-100 Normalized Domain Score for a session.
 */
export function computeSessionIndex(session: SessionRecord): number {
  if (Number.isFinite(session.normalizedScore) && session.normalizedScore >= 0) {
    return Math.max(0, Math.min(100, Math.round(session.normalizedScore)));
  }
  return computeNormalizedCognitiveScore({
    gameId: session.gameId,
    levelPlayed: session.levelPlayed,
    accuracy: session.accuracy,
    avgReactionMs: session.avgReactionMs,
  });
}

/**
 * Apply baseline lock rule:
 * First 3 sessions across pillars automatically lock in the user's Baseline.
 */
export function evaluateBaselineUpdate(
  profile: Profile,
  profileSessions: SessionRecord[]
): { updatedProfile: Profile; justLockedBaseline: boolean } {
  const sorted = [...profileSessions].sort((a, b) => a.timestamp - b.timestamp);
  const baselineScores: Partial<Record<Pillar, number>> = { ...profile.baselineScores };
  let baselineLockedAt = profile.baselineLockedAt;
  let baselineSessionIds = [...profile.baselineSessionIds];
  let justLockedBaseline = false;

  if (!baselineLockedAt && sorted.length >= 3) {
    const firstThree = sorted.slice(0, 3);
    baselineSessionIds = firstThree.map((s) => s.id);
    baselineLockedAt = firstThree[2]?.timestamp ?? Date.now();
    justLockedBaseline = true;

    for (const pillar of PILLAR_ORDER) {
      const pSessions = firstThree.filter((s) => s.pillar === pillar);
      if (pSessions.length > 0) {
        const avg =
          pSessions.reduce((sum, s) => sum + computeSessionIndex(s), 0) / pSessions.length;
        baselineScores[pillar] = Math.round(avg);
      }
    }
  }

  if (baselineLockedAt) {
    for (const pillar of PILLAR_ORDER) {
      if (baselineScores[pillar] === undefined) {
        const firstForPillar = sorted.find((s) => s.pillar === pillar);
        if (firstForPillar) {
          baselineScores[pillar] = computeSessionIndex(firstForPillar);
        }
      }
    }
  }

  return {
    updatedProfile: {
      ...profile,
      baselineLockedAt,
      baselineScores,
      baselineSessionIds,
    },
    justLockedBaseline,
  };
}

export function filterSessionsByRange(
  sessions: SessionRecord[],
  range: TimeRange,
  now = Date.now()
): SessionRecord[] {
  if (range === 'all') return sessions;
  const days = range === '7d' ? 7 : 30;
  const cutoff = now - days * DAY_MS;
  return sessions.filter((s) => s.timestamp >= cutoff);
}

/**
 * 5-pillar Radar Data: 7-day rolling average vs Personal Baseline (0-100 Normalized Cognitive Score)
 */
export function computePillarRadarData(
  profile: Profile,
  profileSessions: SessionRecord[],
  now = Date.now()
): PillarRadarDatum[] {
  const recent7d = filterSessionsByRange(profileSessions, '7d', now);

  return PILLAR_ORDER.map((pillar) => {
    const recentPillar = recent7d.filter((s) => s.pillar === pillar);
    const allPillar = profileSessions.filter((s) => s.pillar === pillar);
    const baselineRaw = profile.baselineScores[pillar];

    const currentAvg =
      recentPillar.length > 0
        ? Math.round(
            recentPillar.reduce((sum, s) => sum + computeSessionIndex(s), 0) / recentPillar.length
          )
        : allPillar.length > 0
          ? Math.round(
              allPillar.reduce((sum, s) => sum + computeSessionIndex(s), 0) / allPillar.length
            )
          : 0;

    const baseline =
      baselineRaw !== undefined
        ? baselineRaw
        : allPillar.length > 0
          ? computeSessionIndex([...allPillar].sort((a, b) => a.timestamp - b.timestamp)[0]!)
          : 0;

    const driftPct =
      baseline > 0 && currentAvg > 0
        ? Math.round(((currentAvg - baseline) / baseline) * 100)
        : null;

    return {
      pillar,
      label: en.pillars[pillar],
      current: currentAvg,
      baseline,
      driftPct,
      sessionCount: allPillar.length,
    };
  });
}

/**
 * Aggregate psychometric summary across a set of sessions (zero NaN guaranteed)
 */
export function computePsychometricSummary(sessions: SessionRecord[]): {
  avgNormalizedScore: number | null;
  avgAccuracy: number | null;
  avgReactionMs: number | null;
  avgRtVariabilityMs: number | null;
  totalOmissionErrors: number;
  totalCommissionErrors: number;
  avgSwitchCostMs: number | null;
} {
  if (sessions.length === 0) {
    return {
      avgNormalizedScore: null,
      avgAccuracy: null,
      avgReactionMs: null,
      avgRtVariabilityMs: null,
      totalOmissionErrors: 0,
      totalCommissionErrors: 0,
      avgSwitchCostMs: null,
    };
  }

  const avgNormalizedScore = Math.round(
    sessions.reduce((sum, s) => sum + computeSessionIndex(s), 0) / sessions.length
  );
  const avgAccuracy = Math.round(
    sessions.reduce((sum, s) => sum + (Number.isFinite(s.accuracy) ? s.accuracy : 0), 0) /
      sessions.length
  );

  const validRtSessions = sessions.filter((s) => Number.isFinite(s.avgReactionMs) && s.avgReactionMs > 0);
  const avgReactionMs =
    validRtSessions.length > 0
      ? Math.round(
          validRtSessions.reduce((sum, s) => sum + s.avgReactionMs, 0) / validRtSessions.length
        )
      : null;

  const validSdSessions = sessions.filter(
    (s) => Number.isFinite(s.rtVariabilityMs) && s.rtVariabilityMs >= 0
  );
  const avgRtVariabilityMs =
    validSdSessions.length > 0
      ? Math.round(
          validSdSessions.reduce((sum, s) => sum + s.rtVariabilityMs, 0) / validSdSessions.length
        )
      : null;

  const totalOmissionErrors = sessions.reduce(
    (sum, s) => sum + (Number.isFinite(s.omissionErrors) ? s.omissionErrors : 0),
    0
  );
  const totalCommissionErrors = sessions.reduce(
    (sum, s) => sum + (Number.isFinite(s.commissionErrors) ? s.commissionErrors : 0),
    0
  );

  const switchSessions = sessions.filter(
    (s) => typeof s.switchCostMs === 'number' && Number.isFinite(s.switchCostMs)
  );
  const avgSwitchCostMs =
    switchSessions.length > 0
      ? Math.round(
          switchSessions.reduce((sum, s) => sum + (s.switchCostMs ?? 0), 0) / switchSessions.length
        )
      : null;

  return {
    avgNormalizedScore,
    avgAccuracy,
    avgReactionMs,
    avgRtVariabilityMs,
    totalOmissionErrors,
    totalCommissionErrors,
    avgSwitchCostMs,
  };
}

export function computeDailyStreak(profileSessions: SessionRecord[]): number {
  if (profileSessions.length === 0) return 0;

  const dayKey = (ts: number): string => {
    const d = new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  const uniqueDays = new Set(profileSessions.map((s) => dayKey(s.timestamp)));
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  let streak = 0;
  const cursor = new Date(today);

  if (!uniqueDays.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(dayKey(cursor.getTime()))) {
      return 0;
    }
  }

  while (uniqueDays.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function computeReactionPercentile(avgReactionMs: number): number | null {
  if (!Number.isFinite(avgReactionMs) || avgReactionMs <= 0) return null;
  const normalized = Math.max(0, Math.min(1, (2200 - avgReactionMs) / (2200 - 320)));
  return Math.max(5, Math.min(99, Math.round(10 + normalized * 89)));
}

export function selectDailyMixGames(
  profile: Profile,
  profileSessions: SessionRecord[],
  now = Date.now()
): GameId[] {
  const radar = computePillarRadarData(profile, profileSessions, now);

  const pillarPriority = PILLAR_ORDER.map((pillar) => {
    const pSessions = profileSessions
      .filter((s) => s.pillar === pillar)
      .sort((a, b) => b.timestamp - a.timestamp);
    const lastPlayedTs = pSessions[0]?.timestamp ?? 0;
    const daysSincePlayed = lastPlayedTs === 0 ? 999 : (now - lastPlayedTs) / DAY_MS;
    const score = radar.find((r) => r.pillar === pillar)?.current ?? 0;

    const recencyWeight = Math.min(30, daysSincePlayed) * 2.2;
    const weaknessWeight = score === 0 ? 55 : (100 - score) * 0.9;
    return {
      pillar,
      priority: recencyWeight + weaknessWeight,
    };
  }).sort((a, b) => b.priority - a.priority);

  const topThreePillars = pillarPriority.slice(0, 3).map((p) => p.pillar);

  return topThreePillars.map((pillar) => {
    const candidates = GAMES.filter((g) => g.pillar === pillar);
    const sortedCandidates = [...candidates].sort((a, b) => {
      const aLast =
        profileSessions
          .filter((s) => s.gameId === a.id)
          .sort((x, y) => y.timestamp - x.timestamp)[0]?.timestamp ?? 0;
      const bLast =
        profileSessions
          .filter((s) => s.gameId === b.id)
          .sort((x, y) => y.timestamp - x.timestamp)[0]?.timestamp ?? 0;
      return aLast - bLast;
    });
    return sortedCandidates[0]!.id;
  });
}

export function generateInsights(
  profile: Profile,
  profileSessions: SessionRecord[],
  now = Date.now(),
  locale: LocaleCode = 'en'
): InsightItem[] {
  const isHindi = locale === 'hi';
  const dict = getLocale(locale);
  const insights: InsightItem[] = [];
  const radar = computePillarRadarData(profile, profileSessions, now).map((r) => ({
    ...r,
    label: dict.pillars[r.pillar],
  }));

  if (profileSessions.length < 3) {
    const remaining = 3 - profileSessions.length;
    const mix = selectDailyMixGames(profile, profileSessions, now);
    const nextGame = mix[0]!;
    insights.push({
      id: 'baseline-onboarding',
      tone: 'focus',
      title: isHindi
        ? `अपना बेसलाइन तय करने के लिए ${remaining} और अभ्यास पूरे करें`
        : `Complete ${remaining} more ${remaining === 1 ? 'session' : 'sessions'} to lock your Baseline`,
      body: isHindi
        ? 'शुरुआती 3 अभ्यास पूरे करने से आपका व्यक्तिगत बेसलाइन तय हो जाता है, जिससे हर सप्ताह की प्रगति और ध्यान स्थिरता सटीक दिखती है।'
        : `Finishing your initial 3 sessions establishes your personal cognitive baseline so Brain Gym can accurately quantify weekly drift and focus consistency.`,
      recommendedGameId: nextGame,
      recommendedLevel: profile.levels[nextGame],
    });
    return insights;
  }

  const positiveDrifts = radar
    .filter((r) => r.driftPct !== null && r.driftPct > 0)
    .sort((a, b) => (b.driftPct ?? 0) - (a.driftPct ?? 0));

  if (positiveDrifts[0]) {
    const top = positiveDrifts[0];
    const pillarGames = GAMES.filter((g) => g.pillar === top.pillar);
    const targetGame = getLocalizedGame(pillarGames[0]!.id, locale);
    const lvl = profile.levels[targetGame.id];
    insights.push({
      id: `positive-${top.pillar}`,
      tone: 'positive',
      title: isHindi
        ? `${top.label} में बेसलाइन से +${top.driftPct}% सुधार हुआ`
        : `${top.label} improved +${top.driftPct}% vs. baseline`,
      body: isHindi
        ? `आपका ${top.label} स्कोर ${top.current}/100 है। अब स्तर ${lvl} पर ${targetGame.name} खेलकर खुद को चुनौती दें।`
        : `Your normalized ${top.label.toLowerCase()} score is ${top.current}/100. Challenge your adaptive ceiling with ${targetGame.name} at Level ${lvl}.`,
      recommendedGameId: targetGame.id,
      recommendedLevel: lvl,
    });
  }

  const unplayedPillars = radar.filter((r) => r.sessionCount === 0);
  if (unplayedPillars[0]) {
    const target = unplayedPillars[0];
    const game = getLocalizedGame(GAMES.filter((g) => g.pillar === target.pillar)[0]!.id, locale);
    insights.push({
      id: `unplayed-${target.pillar}`,
      tone: 'focus',
      title: isHindi ? `${target.label} का अभ्यास शुरू करें` : `Expand coverage into ${target.label}`,
      body: isHindi
        ? `आपने अभी तक ${target.label} का अभ्यास नहीं किया है। अपनी 5-हिस्सों की प्रोफ़ाइल संतुलित करने के लिए ${game.name} आज़माएं।`
        : `You haven't logged a ${target.label.toLowerCase()} baseline yet. Try ${game.name} to balance your 5-pillar profile.`,
      recommendedGameId: game.id,
      recommendedLevel: profile.levels[game.id],
    });
  } else {
    const weakest = [...radar]
      .filter((r) => r.current > 0)
      .sort((a, b) => a.current - b.current)[0];
    if (weakest) {
      const candidates = GAMES.filter((g) => g.pillar === weakest.pillar);
      const chosenRaw = candidates[candidates.length - 1] ?? candidates[0]!;
      const chosen = getLocalizedGame(chosenRaw.id, locale);
      const lvl = profile.levels[chosen.id];
      insights.push({
        id: `focus-${weakest.pillar}`,
        tone: 'focus',
        title: isHindi
          ? `ध्यान देने का क्षेत्र: ${weakest.label} (${weakest.current}/100)`
          : `Focus opportunity: ${weakest.label} (${weakest.current}/100)`,
        body: isHindi
          ? `${weakest.label} में सबसे अधिक सुधार की गुंजाइश है। अगला अभ्यास स्तर ${lvl} पर ${chosen.name} करें।`
          : `${weakest.label} is currently your highest-leverage growth domain. Schedule ${chosen.name} at Level ${lvl} next.`,
        recommendedGameId: chosen.id,
        recommendedLevel: lvl,
      });
    }
  }

  const recent7d = filterSessionsByRange(profileSessions, '7d', now);
  if (recent7d.length > 0) {
    const psych = computePsychometricSummary(recent7d);
    const rt = psych.avgReactionMs ?? 0;
    const sd = psych.avgRtVariabilityMs ?? 0;
    const pct = computeReactionPercentile(rt);

    if (psych.totalCommissionErrors > psych.totalOmissionErrors + 3) {
      insights.push({
        id: 'impulse-control',
        tone: 'neutral',
        title: isHindi
          ? `नियंत्रण संकेत: ${psych.totalCommissionErrors} गलत टैप बनाम ${psych.totalOmissionErrors} छूटे हुए`
          : `Impulse profile: ${psych.totalCommissionErrors} commission vs. ${psych.totalOmissionErrors} omission errors`,
        body: isHindi
          ? 'अधिकतर गलतियाँ जल्दबाज़ी में टैप करने से हुईं। "हां / ना प्रतिक्रिया" अभ्यास से आत्म-नियंत्रण मजबूत होता है।'
          : `Most misses were fast impulsive taps rather than lapses. Practicing Go / No-Go Reaction strengthens response restraint.`,
        recommendedGameId: 'go-no-go',
        recommendedLevel: profile.levels['go-no-go'],
      });
    } else {
      insights.push({
        id: 'rt-consistency',
        tone: 'neutral',
        title: isHindi
          ? `7-दिन गति: ${rt} ms (${pct !== null ? formatOrdinal(pct, locale) : '—'} · ±${sd} ms स्थिरता)`
          : `7-day pace: ${rt} ms (${pct !== null ? formatOrdinal(pct, locale) : '—'} pct · ±${sd} ms focus SD)`,
        body: isHindi
          ? sd <= 220
            ? `आपकी प्रतिक्रिया स्थिरता (±${sd} ms) लगातार अच्छे ध्यान और कम थकान को दर्शाती है।`
            : `प्रतिक्रिया में उतार-चढ़ाव (±${sd} ms) दिख रहा है। छोटे और शांत अभ्यास से ध्यान और स्थिर होगा।`
          : sd <= 220
            ? `Your reaction consistency (±${sd} ms) shows steady sustained attention with minimal fatigue drift.`
            : `Reaction variability (±${sd} ms) suggests occasional pacing dips. Short, calm focus blocks will tighten consistency.`,
        recommendedGameId: sd > 260 ? 'flanker' : 'symbol-pair',
        recommendedLevel: profile.levels[sd > 260 ? 'flanker' : 'symbol-pair'],
      });
    }
  }

  return insights.slice(0, 3);
}

export function getGameStats(
  sessions: SessionRecord[],
  gameId: GameId
): {
  bestScore: number | null;
  avgReactionMs: number | null;
  lastPlayedTs: number | null;
  playCount: number;
} {
  const matched = sessions
    .filter((s) => s.gameId === gameId)
    .sort((a, b) => b.timestamp - a.timestamp);
  if (matched.length === 0) {
    return { bestScore: null, avgReactionMs: null, lastPlayedTs: null, playCount: 0 };
  }
  const bestScore = Math.max(...matched.map((s) => s.score));
  const avgReactionMs = Math.round(
    matched.reduce((sum, s) => sum + s.avgReactionMs, 0) / matched.length
  );
  return {
    bestScore,
    avgReactionMs,
    lastPlayedTs: matched[0]?.timestamp ?? null,
    playCount: matched.length,
  };
}

export function formatRelativeDate(ts: number | null, locale: LocaleCode = 'en'): string {
  const isHindi = locale === 'hi';
  if (!ts) return getLocale(locale).gamesHub.neverPlayed;
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return isHindi ? 'अभी-अभी' : 'Just now';
  if (mins < 60) return isHindi ? `${mins} मिनट पहले` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isHindi ? `${hrs} घंटे पहले` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return isHindi ? 'कल' : 'Yesterday';
  if (days < 7) return isHindi ? `${days} दिन पहले` : `${days}d ago`;
  return new Date(ts).toLocaleDateString();
}

export function getReadinessStatus(
  profile: Profile,
  profileSessions: SessionRecord[],
  streak: number
): { label: string; score: number } {
  if (!profile.baselineLockedAt) {
    return {
      label: en.home.readinessStates.building,
      score: Math.min(75, 40 + profileSessions.length * 12),
    };
  }
  const todayStr = new Date().toDateString();
  const playedToday = profileSessions.some(
    (s) => new Date(s.timestamp).toDateString() === todayStr
  );
  if (streak >= 3 && playedToday) {
    return { label: en.home.readinessStates.peak, score: 94 };
  }
  if (playedToday) {
    return { label: en.home.readinessStates.calibrated, score: 88 };
  }
  return { label: en.home.readinessStates.ready, score: 80 };
}

export function getGameName(gameId: GameId): string {
  return GAME_MAP[gameId]?.name ?? gameId;
}
