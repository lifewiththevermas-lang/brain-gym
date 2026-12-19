import type { GameId } from '../types/cognitive';

export interface SequenceGridConfig {
  level: number;
  gridSize: number; // 3..5
  startSpan: number; // 3..8
  maxSpan: number; // 4..9
  flashMs: number; // 900 -> 450
  gapMs: number; // 280 -> 140
  reverseMode: boolean; // true at Level 7+
  totalRounds: number;
  expectedRtMs: number;
}

export interface NBackConfig {
  level: number;
  n: 1 | 2 | 3;
  stimulusIntervalMs: number; // 2500 -> 1400
  lureRate: number; // 0.10 -> 0.35
  matchRate: number;
  scorableCount: number;
  expectedRtMs: number;
}

export interface StroopConfig {
  level: number;
  incongruentRatio: number; // 0.30 -> 0.85
  timeoutMs: number; // 3000 -> 1200
  distractorFlankers: boolean; // interference distractors at L5+
  totalTrials: number;
  expectedRtMs: number;
}

export interface FlankerConfig {
  level: number;
  incongruentRatio: number; // 0.25 -> 0.80
  neutralRatio: number; // neutral flankers (— — < — —) introduced at L4+
  flashMs: number; // 1200 -> 450
  responseWindowMs: number; // 2400 -> 1300
  verticalMode: boolean; // 4-way / vertical flanker layout at L6+
  totalTrials: number;
  expectedRtMs: number;
}

export interface GoNoGoConfig {
  level: number;
  noGoRatio: number; // 0.20 -> 0.45
  isiMinMs: number; // 800
  isiMaxMs: number; // 1800
  responseWindowMs: number; // 1250 -> 620
  totalTrials: number;
  expectedRtMs: number;
}

export interface SymbolPairConfig {
  level: number;
  activeSymbols: number; // 4 -> 9
  shuffleIntervalSec: number; // 0 for L1-5, 15s at L6-8, 12s at L9-10
  durationSec: number;
  expectedRtMs: number;
}

export interface TrailMakingConfig {
  level: number;
  pairCount: number; // 6 (1-6/A-F) -> 12 (1-12/A-L)
  clutterFactor: number; // 0.2 -> 0.44 spatial jitter/crossing density
  expectedRtMs: number;
}

export interface RuleSwitcherConfig {
  level: number;
  switchProb: number; // 0.15 -> 0.45
  cueFadeMs: number; // 0 at L1-3, fades down to 1050ms at L10
  trivalent: boolean; // COLOR + SHAPE + COUNT at L7+
  totalTrials: number;
  expectedRtMs: number;
}

export interface MentalRotationConfig {
  level: number;
  gridSize: number; // 4 -> 5
  blockCount: number; // 4 -> 8
  angles: number[]; // 90 deg increments -> 30/45/135 arbitrary angles
  mirrorDistractorCount: number; // 1 -> 3
  totalTrials: number;
  expectedRtMs: number;
}

export interface PathfinderMazeConfig {
  level: number;
  gridSize: number; // 4 -> 7
  targetTurns: number; // 3 -> 10
  pathLength: number;
  revealMs: number; // 3000 -> 1200
  totalRounds: number;
  expectedRtMs: number;
}

export function clampLevel(level: number): number {
  return Math.max(1, Math.min(10, Math.round(level)));
}

function interp(min: number, max: number, level: number): number {
  const t = (clampLevel(level) - 1) / 9;
  return min + (max - min) * t;
}

export function getSequenceGridConfig(level: number): SequenceGridConfig {
  const l = clampLevel(level);
  const gridSize = l <= 3 ? 3 : l <= 7 ? 4 : 5;
  const startSpan = Math.min(8, 3 + Math.floor((l - 1) * 0.55));
  const maxSpan = Math.min(9, startSpan + 2);
  return {
    level: l,
    gridSize,
    startSpan,
    maxSpan,
    flashMs: Math.round(interp(900, 450, l)),
    gapMs: Math.round(interp(280, 140, l)),
    reverseMode: l >= 7,
    totalRounds: 5,
    expectedRtMs: Math.round(interp(950, 580, l)),
  };
}

export function getNBackConfig(level: number): NBackConfig {
  const l = clampLevel(level);
  const n: 1 | 2 | 3 = l <= 3 ? 1 : l <= 7 ? 2 : 3;
  return {
    level: l,
    n,
    stimulusIntervalMs: Math.round(interp(2500, 1400, l)),
    lureRate: Number(interp(0.1, 0.35, l).toFixed(2)),
    matchRate: 0.35,
    scorableCount: 14 + Math.floor(l / 2),
    expectedRtMs: Math.round(interp(1100, 680, l)),
  };
}

export function getStroopConfig(level: number): StroopConfig {
  const l = clampLevel(level);
  return {
    level: l,
    incongruentRatio: Number(interp(0.3, 0.85, l).toFixed(2)),
    timeoutMs: Math.round(interp(3000, 1200, l)),
    distractorFlankers: l >= 5,
    totalTrials: 16 + Math.floor(l / 2),
    expectedRtMs: Math.round(interp(1150, 620, l)),
  };
}

export function getFlankerConfig(level: number): FlankerConfig {
  const l = clampLevel(level);
  return {
    level: l,
    incongruentRatio: Number(interp(0.25, 0.8, l).toFixed(2)),
    neutralRatio: l >= 4 ? 0.16 : 0,
    flashMs: Math.round(interp(1200, 450, l)),
    responseWindowMs: Math.round(interp(2500, 1300, l)),
    verticalMode: l >= 6,
    totalTrials: 18 + Math.floor(l / 2),
    expectedRtMs: Math.round(interp(920, 500, l)),
  };
}

export function getGoNoGoConfig(level: number): GoNoGoConfig {
  const l = clampLevel(level);
  return {
    level: l,
    noGoRatio: Number(interp(0.2, 0.45, l).toFixed(2)),
    isiMinMs: 800,
    isiMaxMs: 1800,
    responseWindowMs: Math.round(interp(1250, 620, l)),
    totalTrials: 20,
    expectedRtMs: Math.round(interp(560, 340, l)),
  };
}

export function getSymbolPairConfig(level: number): SymbolPairConfig {
  const l = clampLevel(level);
  const activeSymbols = Math.min(9, 4 + Math.floor(((l - 1) * 5) / 9 + 0.4));
  const shuffleIntervalSec = l < 6 ? 0 : l <= 8 ? 15 : 12;
  return {
    level: l,
    activeSymbols,
    shuffleIntervalSec,
    durationSec: 60,
    expectedRtMs: Math.round(interp(1450, 820, l)),
  };
}

export function getTrailMakingConfig(level: number): TrailMakingConfig {
  const l = clampLevel(level);
  const pairCount = Math.min(12, Math.round(interp(6, 12, l)));
  return {
    level: l,
    pairCount,
    clutterFactor: Number(interp(0.22, 0.42, l).toFixed(2)),
    expectedRtMs: Math.round(interp(1550, 920, l)),
  };
}

export function getRuleSwitcherConfig(level: number): RuleSwitcherConfig {
  const l = clampLevel(level);
  const cueFadeMs = l <= 3 ? 0 : Math.round(interp(2400, 1050, l));
  return {
    level: l,
    switchProb: Number(interp(0.15, 0.45, l).toFixed(2)),
    cueFadeMs,
    trivalent: l >= 7,
    totalTrials: 18 + Math.floor(l / 2),
    expectedRtMs: Math.round(interp(1350, 760, l)),
  };
}

export function getMentalRotationConfig(level: number): MentalRotationConfig {
  const l = clampLevel(level);
  const gridSize = l <= 5 ? 4 : 5;
  const blockCount = Math.min(8, Math.round(interp(4, 8, l)));
  const angles =
    l <= 3
      ? [90, 180, 270]
      : l <= 6
        ? [45, 90, 135, 180, 225, 270, 315]
        : [30, 45, 60, 120, 135, 150, 210, 225, 240, 300, 315, 330];
  return {
    level: l,
    gridSize,
    blockCount,
    angles,
    mirrorDistractorCount: l <= 3 ? 1 : l <= 6 ? 2 : 3,
    totalTrials: l <= 4 ? 10 : 12,
    expectedRtMs: Math.round(interp(2800, 1650, l)),
  };
}

export function getPathfinderMazeConfig(level: number): PathfinderMazeConfig {
  const l = clampLevel(level);
  const gridSize = l <= 2 ? 4 : l <= 5 ? 5 : l <= 8 ? 6 : 7;
  const targetTurns = Math.round(interp(3, 10, l));
  const pathLength = Math.min(gridSize * 2 + 3, 5 + Math.round((l - 1) * 0.9));
  return {
    level: l,
    gridSize,
    targetTurns,
    pathLength,
    revealMs: Math.round(interp(3000, 1200, l)),
    totalRounds: 4,
    expectedRtMs: Math.round(interp(950, 560, l)),
  };
}

export function getExpectedReactionMs(gameId: GameId, level: number): number {
  switch (gameId) {
    case 'sequence-grid':
      return getSequenceGridConfig(level).expectedRtMs;
    case 'n-back':
      return getNBackConfig(level).expectedRtMs;
    case 'stroop':
      return getStroopConfig(level).expectedRtMs;
    case 'flanker':
      return getFlankerConfig(level).expectedRtMs;
    case 'go-no-go':
      return getGoNoGoConfig(level).expectedRtMs;
    case 'symbol-pair':
      return getSymbolPairConfig(level).expectedRtMs;
    case 'trail-making':
      return getTrailMakingConfig(level).expectedRtMs;
    case 'rule-switcher':
      return getRuleSwitcherConfig(level).expectedRtMs;
    case 'mental-rotation':
      return getMentalRotationConfig(level).expectedRtMs;
    case 'pathfinder-maze':
      return getPathfinderMazeConfig(level).expectedRtMs;
  }
}

/** Human-readable concise summary of active parameters for the Exercise Briefing HUD */
export function getDifficultyBadgeSummary(gameId: GameId, level: number): string {
  switch (gameId) {
    case 'sequence-grid': {
      const c = getSequenceGridConfig(level);
      return `${c.gridSize}×${c.gridSize} grid · ${c.startSpan}–${c.maxSpan} span · ${c.flashMs}ms flash${c.reverseMode ? ' · Reverse' : ''}`;
    }
    case 'n-back': {
      const c = getNBackConfig(level);
      return `${c.n}-Back · ${c.stimulusIntervalMs}ms ISI · ${Math.round(c.lureRate * 100)}% lures`;
    }
    case 'stroop': {
      const c = getStroopConfig(level);
      return `${Math.round(c.incongruentRatio * 100)}% conflict · ${c.timeoutMs}ms limit${c.distractorFlankers ? ' · Distractors' : ''}`;
    }
    case 'flanker': {
      const c = getFlankerConfig(level);
      return `${Math.round(c.incongruentRatio * 100)}% incongruent · ${c.flashMs}ms flash${c.verticalMode ? ' · 4-Way' : ''}`;
    }
    case 'go-no-go': {
      const c = getGoNoGoConfig(level);
      return `${Math.round(c.noGoRatio * 100)}% No-Go · ${c.isiMinMs}–${c.isiMaxMs}ms ISI · ${c.responseWindowMs}ms window`;
    }
    case 'symbol-pair': {
      const c = getSymbolPairConfig(level);
      return `${c.activeSymbols} symbols · ${c.shuffleIntervalSec > 0 ? `Shuffles every ${c.shuffleIntervalSec}s` : 'Static key'}`;
    }
    case 'trail-making': {
      const c = getTrailMakingConfig(level);
      return `${c.pairCount * 2} nodes (1–${c.pairCount} / A–${String.fromCharCode(64 + c.pairCount)})`;
    }
    case 'rule-switcher': {
      const c = getRuleSwitcherConfig(level);
      return `${Math.round(c.switchProb * 100)}% switch rate${c.cueFadeMs > 0 ? ` · ${c.cueFadeMs}ms cue` : ''}${c.trivalent ? ' · 3 Rules' : ''}`;
    }
    case 'mental-rotation': {
      const c = getMentalRotationConfig(level);
      return `${c.blockCount} blocks · ${c.angles.includes(30) ? '30°/45°/135°' : c.angles.includes(45) ? '45°/135°' : '90°'} angles`;
    }
    case 'pathfinder-maze': {
      const c = getPathfinderMazeConfig(level);
      return `${c.gridSize}×${c.gridSize} grid · ${c.pathLength - 1} steps · ${c.revealMs}ms preview`;
    }
  }
}
