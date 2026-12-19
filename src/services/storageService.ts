import type {
  AccessibilitySettings,
  ActiveAuthSession,
  AdminAccount,
  AdminOrgType,
  AdminRole,
  AdminStatus,
  AppStorageData,
  GameId,
  GrandmasterBadge,
  PasswordResetRequest,
  Pillar,
  Profile,
  SessionRecord,
  StorageResult,
  UserRoleLabel,
} from '../types/cognitive';
import type { IqAgeBand, IqMode, IqPillar, IqSessionRecord } from '../types/iq';
import { createDefaultLevels, GAME_MAP, PILLAR_ORDER } from './gameRegistry';
import {
  computeNextLevel,
  computeNormalizedCognitiveScore,
  evaluateAdaptiveProgression,
  evaluateBaselineUpdate,
} from './adaptiveEngine';
import {
  generateAdminRecoveryKey,
  hashLegacySecret,
  hashSecretSha256,
  normalizeRecoveryKey,
  verifySecretHash,
} from './cryptoService';
import { getOrgTypeMeta } from '../utils/formatters';

export const STORAGE_KEY = 'brain_gym_workspace_v4';
export const ADMIN_LOCKOUT_KEY = 'brain_gym_admin_lockout_v1';
export const ADMIN_DEFAULT_SEED_KEY = 'brain_gym_rbac_master_v2';
export const MASTER_ADMIN_ID = 'adm_master_sumsun';
export const LEGACY_V3_KEY = 'brain_gym_workspace_v3';
export const LEGACY_V2_KEY = 'brain_gym_workspace_v2';
export const LEGACY_V1_KEY = 'brain_gym_data_v1';
export const CURRENT_SCHEMA_VERSION = 4;

const JOIN_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const JOIN_CODE_PREFIX: Record<AdminOrgType, string> = {
  teacher: 'TCH',
  doctor: 'DOC',
  coach: 'CCH',
  family: 'FAM',
  other: 'ORG',
};

export function normalizeJoinCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

export function generateUniqueJoinCode(
  orgType: AdminOrgType,
  existingCodes: Set<string>,
  excludeCode?: string
): string {
  const prefix = JOIN_CODE_PREFIX[orgType] ?? 'ORG';
  const excluded = excludeCode ? normalizeJoinCode(excludeCode) : '';
  for (let attempt = 0; attempt < 60; attempt += 1) {
    let suffix = '';
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(4);
      crypto.getRandomValues(bytes);
      for (let i = 0; i < 4; i += 1) {
        suffix += JOIN_CODE_ALPHABET[bytes[i]! % JOIN_CODE_ALPHABET.length]!;
      }
    } else {
      for (let i = 0; i < 4; i += 1) {
        suffix += JOIN_CODE_ALPHABET[Math.floor(Math.random() * JOIN_CODE_ALPHABET.length)]!;
      }
    }
    const candidate = `${prefix}-${suffix}`;
    if (!existingCodes.has(candidate) && candidate !== excluded) {
      return candidate;
    }
  }
  return `${prefix}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
}

export function findActiveAdminByJoinCode(
  adminAccounts: AdminAccount[],
  rawCode: string
): AdminAccount | null {
  const norm = normalizeJoinCode(rawCode);
  if (!norm) return null;
  return (
    adminAccounts.find(
      (a) =>
        a.role === 'sub_admin' &&
        a.status === 'approved' &&
        Boolean(a.joinCode) &&
        normalizeJoinCode(a.joinCode!) === norm
    ) ?? null
  );
}

const ADMIN_MAX_FAILED_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 30_000;
const VALID_ORG_TYPES = new Set<string>(['teacher', 'doctor', 'coach', 'family', 'other']);
const VALID_ADMIN_STATUSES = new Set<string>(['approved', 'pending', 'suspended']);
const VALID_USER_ROLE_LABELS = new Set<string>(['student', 'patient', 'member', 'guest']);

const VALID_GAME_IDS = new Set<string>(Object.keys(GAME_MAP));
const VALID_PILLARS = new Set<string>(PILLAR_ORDER);
const IQ_PILLARS: IqPillar[] = ['fluid', 'numerical', 'verbal', 'spatial', 'working-memory'];
const VALID_IQ_MODES = new Set<string>(['quick', 'full', 'practice', 'weak-spot']);
const VALID_AGE_BANDS = new Set<string>(['8-15', '16-17', '18-50', '51-60', '61+']);

export function createDefaultIqLevels(): Record<IqPillar, number> {
  return {
    fluid: 1,
    numerical: 1,
    verbal: 1,
    spatial: 1,
    'working-memory': 1,
  };
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Deterministic salted local secret hash (works 100% offline & in all browser contexts).
 */
export function hashLocalSecret(secret: string, salt: string): string {
  return hashLegacySecret(secret, salt);
}

export function verifyLocalSecret(secret: string, salt: string, expectedHash: string): boolean {
  return hashLocalSecret(secret, salt) === expectedHash;
}

export function createDefaultSettings(): AccessibilitySettings {
  const prefersReduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  return {
    soundEnabled: true,
    reducedMotion: prefersReduced,
    fontScale: 'normal',
    colorBlindMode: false,
    locale: 'en',
  };
}

export function createProfile(
  name: string,
  roleTag = 'Personal',
  options?: {
    isGuest?: boolean;
    pin?: string;
    ageBand?: IqAgeBand;
    ownerAdminId?: string;
    userRoleLabel?: UserRoleLabel;
  }
): Profile {
  const id = generateId('prof');
  const trimmedPin = options?.pin?.trim() ?? '';
  return {
    id,
    name: name.trim().slice(0, 40) || 'Personal',
    roleTag: roleTag.trim().slice(0, 24) || 'Personal',
    ageBand:
      options?.ageBand && VALID_AGE_BANDS.has(options.ageBand) ? options.ageBand : undefined,
    ownerAdminId: options?.ownerAdminId || MASTER_ADMIN_ID,
    userRoleLabel:
      options?.userRoleLabel ?? (options?.isGuest ? 'guest' : 'member'),
    plan: 'free',
    createdAt: Date.now(),
    levels: createDefaultLevels(),
    iqLevels: createDefaultIqLevels(),
    baselineLockedAt: null,
    baselineScores: {},
    baselineSessionIds: [],
    hasSeenOnboarding: false,
    isGuest: Boolean(options?.isGuest),
    pinHash: trimmedPin.length >= 4 ? hashLocalSecret(trimmedPin, id) : null,
  };
}

export function createDefaultStorageData(): AppStorageData {
  const primary = createProfile('Personal', 'Primary');
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    activeProfileId: primary.id,
    profiles: [primary],
    sessions: [],
    iqSessions: [],
    passwordResetRequests: [],
    settings: createDefaultSettings(),
    adminAccount: null,
    adminAccounts: [],
    activeSession: null,
    updatedAt: Date.now(),
  };
}

function clampLevel(value: unknown): number {
  const num = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : 1;
  return Math.max(1, Math.min(10, num));
}

function sanitizeIqLevels(raw: unknown): Record<IqPillar, number> {
  const defaults = createDefaultIqLevels();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  for (const key of IQ_PILLARS) {
    if (key in obj) {
      defaults[key] = clampLevel(obj[key]);
    }
  }
  return defaults;
}

function sanitizeLevels(raw: unknown): Record<GameId, number> {
  const defaults = createDefaultLevels();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  for (const key of Object.keys(defaults) as GameId[]) {
    if (key in obj) {
      defaults[key] = clampLevel(obj[key]);
    }
  }
  return defaults;
}

function sanitizeSettings(raw: unknown): AccessibilitySettings {
  const defaults = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return defaults;
  const s = raw as Record<string, unknown>;
  return {
    soundEnabled: typeof s.soundEnabled === 'boolean' ? s.soundEnabled : defaults.soundEnabled,
    reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : defaults.reducedMotion,
    fontScale:
      s.fontScale === 'normal' || s.fontScale === 'large' || s.fontScale === 'xl'
        ? s.fontScale
        : defaults.fontScale,
    colorBlindMode:
      typeof s.colorBlindMode === 'boolean' ? s.colorBlindMode : defaults.colorBlindMode,
    locale: s.locale === 'hi' ? 'hi' : 'en',
  };
}

function sanitizeProfile(raw: unknown): Profile | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Record<string, unknown>;
  if (typeof p.id !== 'string' || p.id.trim().length === 0) return null;

  const baselineScores: Partial<Record<Pillar, number>> = {};
  if (p.baselineScores && typeof p.baselineScores === 'object') {
    const bs = p.baselineScores as Record<string, unknown>;
    for (const pillar of PILLAR_ORDER) {
      const val = bs[pillar];
      if (typeof val === 'number' && Number.isFinite(val)) {
        baselineScores[pillar] = Math.max(0, Math.min(100, Math.round(val)));
      }
    }
  }

  const roleTag =
    typeof p.roleTag === 'string' && p.roleTag.trim() ? p.roleTag.trim().slice(0, 24) : 'Personal';

  const iqMasteredLevels: Partial<Record<IqPillar, number[]>> = {};
  if (p.iqMasteredLevels && typeof p.iqMasteredLevels === 'object') {
    const rawM = p.iqMasteredLevels as Record<string, unknown>;
    for (const pillar of IQ_PILLARS) {
      if (Array.isArray(rawM[pillar])) {
        const cleaned = Array.from(
          new Set(
            (rawM[pillar] as unknown[])
              .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
              .map((v) => clampLevel(v))
          )
        ).sort((a, b) => a - b);
        if (cleaned.length > 0) iqMasteredLevels[pillar] = cleaned;
      }
    }
  }

  const grandmasterBadges: GrandmasterBadge[] = Array.isArray(p.grandmasterBadges)
    ? p.grandmasterBadges
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b) => ({
          id: typeof b.id === 'string' && b.id ? b.id.slice(0, 64) : generateId('gm'),
          domain: (b.domain === 'cognitive' ? 'cognitive' : 'iq') as 'iq' | 'cognitive',
          pillarOrGameName:
            typeof b.pillarOrGameName === 'string' && b.pillarOrGameName.trim()
              ? b.pillarOrGameName.trim().slice(0, 48)
              : 'Mastery',
          unlockedAt:
            typeof b.unlockedAt === 'number' && Number.isFinite(b.unlockedAt)
              ? b.unlockedAt
              : Date.now(),
        }))
        .slice(0, 30)
    : [];

  const isGuest = typeof p.isGuest === 'boolean' ? p.isGuest : roleTag.toLowerCase() === 'guest';
  const inferredRoleLabel: UserRoleLabel =
    typeof p.userRoleLabel === 'string' && VALID_USER_ROLE_LABELS.has(p.userRoleLabel)
      ? (p.userRoleLabel as UserRoleLabel)
      : isGuest
        ? 'guest'
        : roleTag.toLowerCase().includes('student')
          ? 'student'
          : roleTag.toLowerCase().includes('patient')
            ? 'patient'
            : 'member';

  return {
    id: p.id.slice(0, 64),
    name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 40) : 'Profile',
    roleTag,
    email: typeof p.email === 'string' && p.email.trim() ? p.email.trim().slice(0, 80) : undefined,
    ageBand:
      typeof p.ageBand === 'string' && VALID_AGE_BANDS.has(p.ageBand)
        ? (p.ageBand as IqAgeBand)
        : undefined,
    ownerAdminId:
      typeof p.ownerAdminId === 'string' && p.ownerAdminId.trim()
        ? p.ownerAdminId.trim().slice(0, 64)
        : MASTER_ADMIN_ID,
    userRoleLabel: inferredRoleLabel,
    plan: p.plan === 'pro' ? 'pro' : 'free',
    createdAt:
      typeof p.createdAt === 'number' && Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
    levels: sanitizeLevels(p.levels),
    iqLevels: sanitizeIqLevels(p.iqLevels),
    iqMasteredLevels,
    grandmasterBadges,
    baselineLockedAt:
      typeof p.baselineLockedAt === 'number' && Number.isFinite(p.baselineLockedAt)
        ? p.baselineLockedAt
        : null,
    baselineScores,
    baselineSessionIds: Array.isArray(p.baselineSessionIds)
      ? p.baselineSessionIds.filter((id): id is string => typeof id === 'string').slice(0, 10)
      : [],
    hasSeenOnboarding: typeof p.hasSeenOnboarding === 'boolean' ? p.hasSeenOnboarding : false,
    isGuest,
    pinHash: typeof p.pinHash === 'string' && p.pinHash.length > 0 ? p.pinHash : null,
  };
}

function sanitizeAdminAccount(raw: unknown): AdminAccount | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  if (
    typeof a.username !== 'string' ||
    !a.username.trim() ||
    typeof a.passcodeHash !== 'string' ||
    !a.passcodeHash.trim()
  ) {
    return null;
  }
  const cleanUser = a.username.trim().slice(0, 32);
  const isMaster =
    a.role === 'master_admin' ||
    a.id === MASTER_ADMIN_ID ||
    cleanUser.toLowerCase() === 'sum&sun';

  const role: AdminRole = isMaster ? 'master_admin' : 'sub_admin';
  const status: AdminStatus = isMaster
    ? 'approved'
    : typeof a.status === 'string' && VALID_ADMIN_STATUSES.has(a.status)
      ? (a.status as AdminStatus)
      : 'pending';
  const orgType: AdminOrgType =
    typeof a.orgType === 'string' && VALID_ORG_TYPES.has(a.orgType)
      ? (a.orgType as AdminOrgType)
      : 'other';

  return {
    id: isMaster
      ? MASTER_ADMIN_ID
      : typeof a.id === 'string' && a.id.trim()
        ? a.id.trim().slice(0, 64)
        : generateId('adm'),
    username: isMaster ? 'SUM&SUN' : cleanUser,
    displayName:
      typeof a.displayName === 'string' && a.displayName.trim()
        ? a.displayName.trim().slice(0, 40)
        : isMaster
          ? 'SUM & SAN Admin'
          : 'Organization Admin',
    email: typeof a.email === 'string' && a.email.trim() ? a.email.trim().slice(0, 80) : undefined,
    role,
    orgType,
    orgName:
      typeof a.orgName === 'string' && a.orgName.trim()
        ? a.orgName.trim().slice(0, 64)
        : isMaster
          ? 'SUM & SAN LAB (Master)'
          : 'Local Organization',
    status,
    joinCode:
      typeof a.joinCode === 'string' && /^[A-Z0-9-]{4,16}$/i.test(a.joinCode.trim())
        ? normalizeJoinCode(a.joinCode)
        : undefined,
    passcodeHash: a.passcodeHash,
    recoveryKeyHash:
      typeof a.recoveryKeyHash === 'string' && a.recoveryKeyHash.trim()
        ? a.recoveryKeyHash.trim()
        : undefined,
    createdAt:
      typeof a.createdAt === 'number' && Number.isFinite(a.createdAt) ? a.createdAt : Date.now(),
    updatedAt:
      typeof a.updatedAt === 'number' && Number.isFinite(a.updatedAt) ? a.updatedAt : undefined,
    approvedAt:
      typeof a.approvedAt === 'number' && Number.isFinite(a.approvedAt) ? a.approvedAt : undefined,
    approvedBy:
      typeof a.approvedBy === 'string' && a.approvedBy.trim()
        ? a.approvedBy.trim().slice(0, 40)
        : undefined,
  };
}

function sanitizeResetRequest(raw: unknown): PasswordResetRequest | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== 'string' || !r.id || typeof r.email !== 'string' || !r.email.trim()) {
    return null;
  }
  return {
    id: r.id.slice(0, 64),
    email: r.email.trim().slice(0, 80),
    profileId: typeof r.profileId === 'string' && r.profileId ? r.profileId.slice(0, 64) : undefined,
    profileName:
      typeof r.profileName === 'string' && r.profileName.trim()
        ? r.profileName.trim().slice(0, 40)
        : undefined,
    note: typeof r.note === 'string' && r.note.trim() ? r.note.trim().slice(0, 160) : undefined,
    requestedAt:
      typeof r.requestedAt === 'number' && Number.isFinite(r.requestedAt)
        ? r.requestedAt
        : Date.now(),
    status: r.status === 'resolved' ? 'resolved' : 'pending',
    resolvedAt:
      typeof r.resolvedAt === 'number' && Number.isFinite(r.resolvedAt) ? r.resolvedAt : undefined,
  };
}

function sanitizeActiveSession(
  raw: unknown,
  validProfileIds: Set<string>,
  approvedAdminIds: Set<string>,
  fallbackAdminId: string | null
): ActiveAuthSession | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (s.role === 'admin') {
    const chosenAdminId =
      typeof s.adminId === 'string' && approvedAdminIds.has(s.adminId)
        ? s.adminId
        : fallbackAdminId && approvedAdminIds.has(fallbackAdminId)
          ? fallbackAdminId
          : null;
    if (!chosenAdminId) return null;
    return {
      role: 'admin',
      adminId: chosenAdminId,
      signedInAt:
        typeof s.signedInAt === 'number' && Number.isFinite(s.signedInAt)
          ? s.signedInAt
          : Date.now(),
    };
  }
  if (s.role === 'user' && typeof s.profileId === 'string' && validProfileIds.has(s.profileId)) {
    return {
      role: 'user',
      profileId: s.profileId,
      signedInAt:
        typeof s.signedInAt === 'number' && Number.isFinite(s.signedInAt)
          ? s.signedInAt
          : Date.now(),
    };
  }
  return null;
}

function sanitizeSession(raw: unknown, validProfileIds: Set<string>): SessionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id) return null;
  if (typeof s.profileId !== 'string' || !validProfileIds.has(s.profileId)) return null;
  if (typeof s.gameId !== 'string' || !VALID_GAME_IDS.has(s.gameId)) return null;

  const gameId = s.gameId as GameId;
  const pillar =
    typeof s.pillar === 'string' && VALID_PILLARS.has(s.pillar)
      ? (s.pillar as Pillar)
      : GAME_MAP[gameId].pillar;

  const levelPlayed = clampLevel(s.levelPlayed);
  const accuracy =
    typeof s.accuracy === 'number' && Number.isFinite(s.accuracy)
      ? Math.max(0, Math.min(100, Math.round(s.accuracy)))
      : 0;
  const nextLevel =
    typeof s.nextLevel === 'number' && Number.isFinite(s.nextLevel)
      ? clampLevel(s.nextLevel)
      : computeNextLevel(levelPlayed, accuracy);

  const meta: Record<string, number | string> = {};
  if (s.meta && typeof s.meta === 'object') {
    for (const [k, v] of Object.entries(s.meta as Record<string, unknown>)) {
      if (typeof v === 'number' || typeof v === 'string') {
        meta[k] = v;
      }
    }
  }

  const avgReactionMs =
    typeof s.avgReactionMs === 'number' && Number.isFinite(s.avgReactionMs)
      ? Math.max(0, Math.round(s.avgReactionMs))
      : 0;

  const normalizedScore =
    typeof s.normalizedScore === 'number' && Number.isFinite(s.normalizedScore)
      ? Math.max(0, Math.min(100, Math.round(s.normalizedScore)))
      : computeNormalizedCognitiveScore({
          gameId,
          levelPlayed,
          accuracy,
          avgReactionMs,
        });

  const rtVariabilityMs =
    typeof s.rtVariabilityMs === 'number' && Number.isFinite(s.rtVariabilityMs)
      ? Math.max(0, Math.round(s.rtVariabilityMs))
      : 0;

  const omissionErrors =
    typeof s.omissionErrors === 'number' && Number.isFinite(s.omissionErrors)
      ? Math.max(0, Math.round(s.omissionErrors))
      : 0;

  const commissionErrors =
    typeof s.commissionErrors === 'number' && Number.isFinite(s.commissionErrors)
      ? Math.max(0, Math.round(s.commissionErrors))
      : 0;

  const switchCostMs =
    typeof s.switchCostMs === 'number' && Number.isFinite(s.switchCostMs)
      ? Math.round(s.switchCostMs)
      : null;

  return {
    id: s.id.slice(0, 64),
    profileId: s.profileId,
    gameId,
    pillar,
    score:
      typeof s.score === 'number' && Number.isFinite(s.score) ? Math.max(0, Math.round(s.score)) : 0,
    normalizedScore,
    accuracy,
    avgReactionMs,
    rtVariabilityMs,
    omissionErrors,
    commissionErrors,
    switchCostMs,
    levelPlayed,
    nextLevel,
    levelReason: typeof s.levelReason === 'string' ? s.levelReason.slice(0, 220) : undefined,
    timestamp:
      typeof s.timestamp === 'number' && Number.isFinite(s.timestamp) ? s.timestamp : Date.now(),
    meta: Object.keys(meta).length > 0 ? meta : undefined,
  };
}

function sanitizeIqSession(raw: unknown, validProfileIds: Set<string>): IqSessionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || !s.id.trim()) return null;
  if (typeof s.profileId !== 'string' || !validProfileIds.has(s.profileId)) return null;

  const mode: IqMode =
    typeof s.mode === 'string' && VALID_IQ_MODES.has(s.mode) ? (s.mode as IqMode) : 'quick';
  const ageBand: IqAgeBand =
    typeof s.ageBand === 'string' && VALID_AGE_BANDS.has(s.ageBand)
      ? (s.ageBand as IqAgeBand)
      : '18-50';

  const score =
    typeof s.score === 'number' && Number.isFinite(s.score)
      ? Math.max(0, Math.min(100, Math.round(s.score)))
      : 0;
  const accuracy =
    typeof s.accuracy === 'number' && Number.isFinite(s.accuracy)
      ? Math.max(0, Math.min(100, Math.round(s.accuracy)))
      : 0;
  const avgReactionMs =
    typeof s.avgReactionMs === 'number' && Number.isFinite(s.avgReactionMs)
      ? Math.max(0, Math.min(60000, Math.round(s.avgReactionMs)))
      : 0;
  const rtVariabilityMs =
    typeof s.rtVariabilityMs === 'number' && Number.isFinite(s.rtVariabilityMs)
      ? Math.max(0, Math.min(60000, Math.round(s.rtVariabilityMs)))
      : 0;
  const levelPlayed = clampLevel(s.levelPlayed);
  const nextLevel = clampLevel(s.nextLevel ?? levelPlayed);
  const estimatedIqCenter =
    typeof s.estimatedIqCenter === 'number' && Number.isFinite(s.estimatedIqCenter)
      ? Math.max(70, Math.min(145, Math.round(s.estimatedIqCenter)))
      : 100;
  const marginOfError =
    typeof s.marginOfError === 'number' && Number.isFinite(s.marginOfError)
      ? Math.max(4, Math.min(15, Math.round(s.marginOfError)))
      : mode === 'full'
        ? 7
        : 10;
  const iqBandLow =
    typeof s.iqBandLow === 'number' && Number.isFinite(s.iqBandLow)
      ? Math.max(65, Math.round(s.iqBandLow))
      : Math.max(65, estimatedIqCenter - marginOfError);
  const iqBandHigh =
    typeof s.iqBandHigh === 'number' && Number.isFinite(s.iqBandHigh)
      ? Math.min(155, Math.round(s.iqBandHigh))
      : Math.min(155, estimatedIqCenter + marginOfError);
  const percentile =
    typeof s.percentile === 'number' && Number.isFinite(s.percentile)
      ? Math.max(1, Math.min(99, Math.round(s.percentile)))
      : 50;

  const pillarScores: Partial<Record<IqPillar, number>> = {};
  if (s.pillarScores && typeof s.pillarScores === 'object') {
    const ps = s.pillarScores as Record<string, unknown>;
    for (const p of IQ_PILLARS) {
      const val = ps[p];
      if (typeof val === 'number' && Number.isFinite(val)) {
        pillarScores[p] = Math.max(0, Math.min(100, Math.round(val)));
      }
    }
  }

  const ts =
    typeof s.timestamp === 'number' && Number.isFinite(s.timestamp) && s.timestamp > 0
      ? s.timestamp
      : Date.now();
  const parsedIso =
    typeof s.isoTimestamp === 'string' && !Number.isNaN(Date.parse(s.isoTimestamp))
      ? s.isoTimestamp
      : new Date(ts).toISOString();

  return {
    id: s.id.slice(0, 64),
    profileId: s.profileId,
    mode,
    ageBand,
    score,
    estimatedIqCenter,
    iqBandLow,
    iqBandHigh,
    marginOfError,
    percentile,
    accuracy,
    avgReactionMs,
    rtVariabilityMs,
    levelPlayed,
    nextLevel,
    levelReason: typeof s.levelReason === 'string' ? s.levelReason.slice(0, 220) : undefined,
    pillarScores,
    totalQuestions:
      typeof s.totalQuestions === 'number' && Number.isFinite(s.totalQuestions)
        ? Math.max(1, Math.round(s.totalQuestions))
        : 10,
    correctCount:
      typeof s.correctCount === 'number' && Number.isFinite(s.correctCount)
        ? Math.max(0, Math.round(s.correctCount))
        : 0,
    timestamp: ts,
    isoTimestamp: parsedIso,
  };
}

/**
 * Validates and migrates any supported JSON payload (v1, v2, or v3) to AppStorageData (v3).
 */
export function validateAndMigrateData(raw: unknown): StorageResult<AppStorageData> {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload is not a valid JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.schemaVersion === 'number' ? obj.schemaVersion : 1;
  if (version > CURRENT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Unsupported schema version (${version}). Please update Brain Gym first.`,
    };
  }

  let rawProfiles: unknown[] = [];
  if (Array.isArray(obj.profiles) && obj.profiles.length > 0) {
    rawProfiles = obj.profiles;
  } else {
    const migratedProfile = createProfile('Personal', 'Migrated');
    if (obj.levels) {
      migratedProfile.levels = sanitizeLevels(obj.levels);
    }
    rawProfiles = [migratedProfile];
  }

  const profiles = rawProfiles
    .map((p) => sanitizeProfile(p))
    .filter((p): p is Profile => p !== null);

  if (profiles.length === 0) {
    return { ok: false, error: 'Backup contains no valid profiles.' };
  }

  const profileIds = new Set(profiles.map((p) => p.id));
  const activeProfileId =
    typeof obj.activeProfileId === 'string' && profileIds.has(obj.activeProfileId)
      ? obj.activeProfileId
      : profiles[0]!.id;

  const rawSessions = Array.isArray(obj.sessions) ? obj.sessions : [];
  const sessions = rawSessions
    .map((s) => {
      if (s && typeof s === 'object' && !('profileId' in s)) {
        return sanitizeSession(
          { ...(s as Record<string, unknown>), profileId: activeProfileId },
          profileIds
        );
      }
      return sanitizeSession(s, profileIds);
    })
    .filter((s): s is SessionRecord => s !== null);

  const seenSessionIds = new Set<string>();
  const uniqueSessions = sessions.filter((s) => {
    if (seenSessionIds.has(s.id)) return false;
    seenSessionIds.add(s.id);
    return true;
  });

  const rawIqSessions = Array.isArray(obj.iqSessions) ? obj.iqSessions : [];
  const iqSessions = rawIqSessions
    .map((s) => sanitizeIqSession(s, profileIds))
    .filter((s): s is IqSessionRecord => s !== null);

  const seenIqIds = new Set<string>();
  const uniqueIqSessions = iqSessions.filter((s) => {
    if (seenIqIds.has(s.id)) return false;
    seenIqIds.add(s.id);
    return true;
  });

  const normalizedProfiles = profiles.map((prof) => {
    const profSessions = uniqueSessions.filter((s) => s.profileId === prof.id);
    return evaluateBaselineUpdate(prof, profSessions).updatedProfile;
  });

  // Build sanitized RBAC adminAccounts (at most ONE master_admin: SUM&SUN)
  const rawAdminList: unknown[] = Array.isArray(obj.adminAccounts)
    ? obj.adminAccounts
    : obj.adminAccount
      ? [obj.adminAccount]
      : [];
  const parsedAdmins = rawAdminList
    .map((a) => sanitizeAdminAccount(a))
    .filter((a): a is AdminAccount => a !== null);

  let masterAdmin: AdminAccount | null =
    parsedAdmins.find((a) => a.role === 'master_admin' && a.username.toLowerCase() === 'sum&sun') ??
    null;

  const seenAdminUsers = new Set<string>(masterAdmin ? ['sum&sun'] : []);
  const subAdmins: AdminAccount[] = [];
  for (const adm of parsedAdmins) {
    if (adm.role === 'master_admin') continue;
    const key = adm.username.toLowerCase();
    // Skip legacy test admin names so only genuine Sub-Admins remain
    if (seenAdminUsers.has(key)) continue;
    seenAdminUsers.add(key);
    subAdmins.push(adm);
  }

  // Fallback to legacy single adminAccount if it was SUM&SUN
  if (!masterAdmin && obj.adminAccount) {
    const single = sanitizeAdminAccount(obj.adminAccount);
    if (single && single.role === 'master_admin') {
      masterAdmin = single;
    }
  }

  // Non-destructive backfill: ensure every approved sub_admin has a unique joinCode
  const usedJoinCodes = new Set<string>();
  const backfilledSubAdmins = subAdmins.map((sub) => {
    if (sub.status === 'approved') {
      if (sub.joinCode && !usedJoinCodes.has(sub.joinCode)) {
        usedJoinCodes.add(sub.joinCode);
        return sub;
      }
      const freshCode = generateUniqueJoinCode(sub.orgType, usedJoinCodes);
      usedJoinCodes.add(freshCode);
      return { ...sub, joinCode: freshCode };
    }
    if (sub.joinCode && !usedJoinCodes.has(sub.joinCode)) {
      usedJoinCodes.add(sub.joinCode);
    }
    return sub;
  });

  const adminAccounts: AdminAccount[] = masterAdmin
    ? [masterAdmin, ...backfilledSubAdmins]
    : backfilledSubAdmins;
  const validAdminIds = new Set(adminAccounts.map((a) => a.id));
  const approvedAdminIds = new Set(
    adminAccounts.filter((a) => a.status === 'approved').map((a) => a.id)
  );

  // Non-destructively ensure every profile has a valid ownerAdminId (defaults to MASTER_ADMIN_ID)
  const scopedProfiles = normalizedProfiles.map((prof) => ({
    ...prof,
    ownerAdminId:
      prof.ownerAdminId && validAdminIds.has(prof.ownerAdminId)
        ? prof.ownerAdminId
        : MASTER_ADMIN_ID,
  }));

  const activeSession =
    version >= 3
      ? sanitizeActiveSession(
          obj.activeSession,
          profileIds,
          approvedAdminIds,
          masterAdmin?.id ?? null
        )
      : null;

  const rawResetRequests = Array.isArray(obj.passwordResetRequests) ? obj.passwordResetRequests : [];
  const passwordResetRequests = rawResetRequests
    .map((r) => sanitizeResetRequest(r))
    .filter((r): r is PasswordResetRequest => r !== null)
    .slice(0, 50);

  return {
    ok: true,
    data: {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      activeProfileId,
      profiles: scopedProfiles,
      sessions: uniqueSessions,
      iqSessions: uniqueIqSessions,
      passwordResetRequests,
      settings: sanitizeSettings(obj.settings),
      adminAccount: masterAdmin,
      adminAccounts,
      activeSession,
      updatedAt: Date.now(),
    },
  };
}

class StorageService {
  private memoryFallback: AppStorageData | null = null;

  public load(): StorageResult<AppStorageData> {
    try {
      const rawV4 = window.localStorage.getItem(STORAGE_KEY);
      if (rawV4) {
        const parsed = JSON.parse(rawV4) as unknown;
        const migrated = validateAndMigrateData(parsed);
        if (migrated.ok && migrated.data) {
          this.memoryFallback = migrated.data;
          return migrated;
        }
      }

      // Migrate seamlessly from v3, v2, or v1 without losing profiles/sessions/auth
      const rawLegacy =
        window.localStorage.getItem(LEGACY_V3_KEY) ??
        window.localStorage.getItem(LEGACY_V2_KEY) ??
        window.localStorage.getItem(LEGACY_V1_KEY);
      if (rawLegacy) {
        const parsed = JSON.parse(rawLegacy) as unknown;
        const migrated = validateAndMigrateData(parsed);
        if (migrated.ok && migrated.data) {
          this.save(migrated.data);
          return migrated;
        }
      }

      const fresh = createDefaultStorageData();
      this.save(fresh);
      return { ok: true, data: fresh };
    } catch (err) {
      const fresh = this.memoryFallback ?? createDefaultStorageData();
      this.memoryFallback = fresh;
      return {
        ok: false,
        data: fresh,
        error:
          err instanceof Error
            ? `Storage access limited (${err.message}). Running in session memory.`
            : 'Local storage unavailable. Running in session memory.',
      };
    }
  }

  public save(data: AppStorageData): StorageResult {
    const payload: AppStorageData = {
      ...data,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      updatedAt: Date.now(),
    };
    this.memoryFallback = payload;

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return { ok: true };
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.code === 22 || err.code === 1014);
      return {
        ok: false,
        error: isQuota
          ? 'Browser storage quota reached. Export a JSON backup and clear older sessions in Settings.'
          : 'Unable to persist to localStorage. Check browser privacy settings.',
      };
    }
  }

  /**
   * Ensures ONLY ONE permanent Master Admin (`SUM&SUN`) exists (hashed via Web Crypto
   * SHA-256 + salt — never plaintext), purges any legacy/extra old admin accounts, and
   * non-destructively assigns existing users to `SUM&SUN` without losing any user data.
   */
  public async ensureDefaultAdminAsync(
    data: AppStorageData
  ): Promise<{ changed: boolean; nextData: AppStorageData }> {
    let alreadySeeded = false;
    if (typeof window !== 'undefined') {
      try {
        alreadySeeded = window.localStorage.getItem(ADMIN_DEFAULT_SEED_KEY) === '1';
      } catch {
        alreadySeeded = false;
      }
    }

    const existingMaster = data.adminAccounts.find(
      (a) => a.id === MASTER_ADMIN_ID && a.role === 'master_admin' && a.username === 'SUM&SUN'
    );

    if (alreadySeeded && existingMaster) {
      return { changed: false, nextData: data };
    }

    const passcodeHash = await hashSecretSha256('Peterpan');
    const recoveryKeyHash = await hashSecretSha256(generateAdminRecoveryKey());
    const now = Date.now();

    const masterAdmin: AdminAccount = {
      id: MASTER_ADMIN_ID,
      username: 'SUM&SUN',
      displayName: 'SUM & SAN Master Admin',
      email: existingMaster?.email ?? data.adminAccount?.email,
      role: 'master_admin',
      orgType: 'other',
      orgName: 'SUM & SAN LAB (Master)',
      status: 'approved',
      passcodeHash,
      recoveryKeyHash,
      createdAt: existingMaster?.createdAt ?? now,
      updatedAt: now,
      approvedAt: now,
      approvedBy: 'System',
    };

    // Purge any legacy/old test accounts; keep only genuine non-legacy sub_admins
    const LEGACY_TEST_NAMES = new Set(['admin', 'clinicadmin', 'secadmin', 'sum&sun']);
    const cleanSubAdmins = data.adminAccounts.filter(
      (a) => a.role === 'sub_admin' && !LEGACY_TEST_NAMES.has(a.username.toLowerCase())
    );
    const nextAdminAccounts = [masterAdmin, ...cleanSubAdmins];
    const validAdminIds = new Set(nextAdminAccounts.map((a) => a.id));

    // Non-destructive profile owner migration
    const migratedProfiles = data.profiles.map((p) => ({
      ...p,
      ownerAdminId:
        p.ownerAdminId && validAdminIds.has(p.ownerAdminId) ? p.ownerAdminId : MASTER_ADMIN_ID,
    }));

    this.writeAdminLockoutState(0, 0);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ADMIN_DEFAULT_SEED_KEY, '1');
      }
    } catch {
      // Ignore storage marker error
    }

    const nextData: AppStorageData = {
      ...data,
      profiles: migratedProfiles,
      adminAccount: masterAdmin,
      adminAccounts: nextAdminAccounts,
      updatedAt: now,
    };
    this.save(nextData);
    return { changed: true, nextData };
  }

  public async registerAdminAsync(
    data: AppStorageData,
    params: {
      username: string;
      displayName: string;
      email?: string;
      passcode: string;
      recoveryKey: string;
    }
  ): Promise<StorageResult<AppStorageData>> {
    const cleanPass = params.passcode.trim();
    const cleanRecovery = normalizeRecoveryKey(params.recoveryKey);
    const cleanEmail = params.email?.trim().slice(0, 80) || undefined;

    if (cleanPass.length < 6) {
      return { ok: false, error: 'Admin password must be at least 6 characters.' };
    }
    if (!cleanRecovery || cleanRecovery.length < 10) {
      return { ok: false, error: 'A valid Admin Recovery Key is required.' };
    }

    const passcodeHash = await hashSecretSha256(cleanPass);
    const recoveryKeyHash = await hashSecretSha256(cleanRecovery);
    const now = Date.now();

    const masterAdmin: AdminAccount = {
      id: MASTER_ADMIN_ID,
      username: 'SUM&SUN',
      displayName: params.displayName.trim().slice(0, 40) || 'SUM & SAN Master Admin',
      email: cleanEmail,
      role: 'master_admin',
      orgType: 'other',
      orgName: 'SUM & SAN LAB (Master)',
      status: 'approved',
      passcodeHash,
      recoveryKeyHash,
      createdAt: now,
      updatedAt: now,
      approvedAt: now,
      approvedBy: 'System',
    };

    const existingSubs = data.adminAccounts.filter((a) => a.role === 'sub_admin');
    this.writeAdminLockoutState(0, 0);

    const nextData: AppStorageData = {
      ...data,
      adminAccount: masterAdmin,
      adminAccounts: [masterAdmin, ...existingSubs],
      activeSession: { role: 'admin', adminId: masterAdmin.id, signedInAt: now },
      updatedAt: now,
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public async applySubAdminAsync(
    data: AppStorageData,
    params: {
      displayName: string;
      username: string;
      orgType: AdminOrgType;
      orgName: string;
      email?: string;
      passcode: string;
    }
  ): Promise<StorageResult<AppStorageData>> {
    const cleanName = params.displayName.trim().slice(0, 40);
    const cleanUser = params.username.trim().slice(0, 32);
    const cleanOrg = params.orgName.trim().slice(0, 64);
    const cleanPass = params.passcode.trim();
    const cleanEmail = params.email?.trim().slice(0, 80) || undefined;

    if (cleanName.length < 2) {
      return { ok: false, error: 'Display name must be at least 2 characters.' };
    }
    if (cleanUser.length < 3) {
      return { ok: false, error: 'Username must be at least 3 characters.' };
    }
    if (cleanOrg.length < 2) {
      return { ok: false, error: 'Organization or class name is required.' };
    }
    if (cleanPass.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }

    const lower = cleanUser.toLowerCase();
    if (
      lower === 'sum&sun' ||
      data.adminAccounts.some((a) => a.username.toLowerCase() === lower)
    ) {
      return {
        ok: false,
        error: 'That username is already registered. Choose a different username.',
      };
    }

    const passcodeHash = await hashSecretSha256(cleanPass);
    const now = Date.now();
    const subAdmin: AdminAccount = {
      id: generateId('adm'),
      username: cleanUser,
      displayName: cleanName,
      email: cleanEmail,
      role: 'sub_admin',
      orgType: VALID_ORG_TYPES.has(params.orgType) ? params.orgType : 'other',
      orgName: cleanOrg,
      status: 'pending',
      passcodeHash,
      createdAt: now,
      updatedAt: now,
    };

    const nextData: AppStorageData = {
      ...data,
      adminAccounts: [...data.adminAccounts, subAdmin],
      updatedAt: now,
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public getAdminLockoutState(): {
    failedCount: number;
    lockedUntil: number;
    remainingSec: number;
    attemptsRemaining: number;
  } {
    const now = Date.now();
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(ADMIN_LOCKOUT_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as { failedCount?: number; lockedUntil?: number };
        const lockedUntil =
          typeof parsed.lockedUntil === 'number' && Number.isFinite(parsed.lockedUntil)
            ? parsed.lockedUntil
            : 0;
        if (lockedUntil > now) {
          return {
            failedCount: ADMIN_MAX_FAILED_ATTEMPTS,
            lockedUntil,
            remainingSec: Math.ceil((lockedUntil - now) / 1000),
            attemptsRemaining: 0,
          };
        }
        if (lockedUntil > 0 && lockedUntil <= now) {
          window.localStorage.removeItem(ADMIN_LOCKOUT_KEY);
          return {
            failedCount: 0,
            lockedUntil: 0,
            remainingSec: 0,
            attemptsRemaining: ADMIN_MAX_FAILED_ATTEMPTS,
          };
        }
        const failedCount =
          typeof parsed.failedCount === 'number' && Number.isFinite(parsed.failedCount)
            ? Math.max(0, Math.min(ADMIN_MAX_FAILED_ATTEMPTS, Math.floor(parsed.failedCount)))
            : 0;
        return {
          failedCount,
          lockedUntil: 0,
          remainingSec: 0,
          attemptsRemaining: Math.max(0, ADMIN_MAX_FAILED_ATTEMPTS - failedCount),
        };
      }
    } catch {
      // Ignore storage read failures
    }
    return {
      failedCount: 0,
      lockedUntil: 0,
      remainingSec: 0,
      attemptsRemaining: ADMIN_MAX_FAILED_ATTEMPTS,
    };
  }

  private writeAdminLockoutState(failedCount: number, lockedUntil: number): void {
    try {
      if (typeof window === 'undefined') return;
      if (failedCount <= 0 && lockedUntil <= 0) {
        window.localStorage.removeItem(ADMIN_LOCKOUT_KEY);
      } else {
        window.localStorage.setItem(
          ADMIN_LOCKOUT_KEY,
          JSON.stringify({ failedCount, lockedUntil })
        );
      }
    } catch {
      // Ignore storage write failures
    }
  }

  public async authenticateAdminAsync(
    data: AppStorageData,
    username: string,
    passcode: string
  ): Promise<StorageResult<AppStorageData>> {
    const admins = data.adminAccounts.length > 0 ? data.adminAccounts : data.adminAccount ? [data.adminAccount] : [];
    if (admins.length === 0) {
      return { ok: false, error: 'No admin account exists yet. Complete first-run setup.' };
    }
    const lock = this.getAdminLockoutState();
    if (lock.remainingSec > 0) {
      return {
        ok: false,
        error: `Too many failed attempts. Admin sign-in locked for ${lock.remainingSec}s.`,
      };
    }

    const cleanUser = username.trim().toLowerCase();
    const targetAdmin =
      cleanUser === ''
        ? admins.find((a) => a.role === 'master_admin') ?? admins[0]
        : admins.find(
            (a) =>
              a.username.trim().toLowerCase() === cleanUser ||
              (a.email && a.email.trim().toLowerCase() === cleanUser)
          );

    const passwordOk =
      Boolean(targetAdmin) &&
      (await verifySecretHash(
        passcode,
        targetAdmin!.passcodeHash,
        `admin:${targetAdmin!.username.trim().toLowerCase()}`
      ));

    if (!targetAdmin || !passwordOk) {
      const nextFailed = lock.failedCount + 1;
      if (nextFailed >= ADMIN_MAX_FAILED_ATTEMPTS) {
        const lockedUntil = Date.now() + ADMIN_LOCKOUT_MS;
        this.writeAdminLockoutState(nextFailed, lockedUntil);
        return {
          ok: false,
          error: `Too many failed attempts (5/5). Admin sign-in locked for ${Math.round(
            ADMIN_LOCKOUT_MS / 1000
          )}s.`,
        };
      }
      this.writeAdminLockoutState(nextFailed, 0);
      const left = ADMIN_MAX_FAILED_ATTEMPTS - nextFailed;
      return {
        ok: false,
        error: `Invalid administrator username or password. ${left} ${
          left === 1 ? 'attempt' : 'attempts'
        } remaining before cooldown.`,
      };
    }

    // Block pending or suspended Sub-Admins with clear status message
    if (targetAdmin.status === 'pending') {
      return {
        ok: false,
        error:
          'Pending Master Admin approval — your application is awaiting approval from SUM&SUN.',
      };
    }
    if (targetAdmin.status === 'suspended') {
      return {
        ok: false,
        error: 'Account suspended by Master Admin. Contact SUM&SUN for reactivation.',
      };
    }

    this.writeAdminLockoutState(0, 0);

    const nextData: AppStorageData = {
      ...data,
      activeSession: { role: 'admin', adminId: targetAdmin.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public approveSubAdmin(
    data: AppStorageData,
    subAdminId: string,
    approverLabel = 'SUM&SUN'
  ): { nextData: AppStorageData; joinCode?: string; saveResult: StorageResult } {
    const now = Date.now();
    const existingCodes = new Set(
      data.adminAccounts
        .map((a) => (a.joinCode ? normalizeJoinCode(a.joinCode) : ''))
        .filter(Boolean)
    );
    let assignedCode: string | undefined;
    const nextAdmins = data.adminAccounts.map((a) => {
      if (a.id === subAdminId && a.role === 'sub_admin') {
        const code = a.joinCode || generateUniqueJoinCode(a.orgType, existingCodes);
        assignedCode = code;
        existingCodes.add(code);
        return {
          ...a,
          status: 'approved' as const,
          joinCode: code,
          approvedAt: now,
          approvedBy: approverLabel,
          updatedAt: now,
        };
      }
      return a;
    });
    const nextData: AppStorageData = { ...data, adminAccounts: nextAdmins, updatedAt: now };
    const saveResult = this.save(nextData);
    return { nextData, joinCode: assignedCode, saveResult };
  }

  public regenerateSubAdminJoinCode(
    data: AppStorageData,
    subAdminId: string
  ): { nextData: AppStorageData; newJoinCode?: string; saveResult: StorageResult } {
    const target = data.adminAccounts.find((a) => a.id === subAdminId && a.role === 'sub_admin');
    if (!target) {
      return { nextData: data, saveResult: { ok: false, error: 'Sub-Admin account not found.' } };
    }
    if (target.status !== 'approved') {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'Only approved Sub-Admins can regenerate a Join Code.' },
      };
    }
    const existingCodes = new Set(
      data.adminAccounts
        .map((a) => (a.joinCode ? normalizeJoinCode(a.joinCode) : ''))
        .filter(Boolean)
    );
    const newJoinCode = generateUniqueJoinCode(target.orgType, existingCodes, target.joinCode);
    const now = Date.now();
    const nextAdmins = data.adminAccounts.map((a) =>
      a.id === subAdminId ? { ...a, joinCode: newJoinCode, updatedAt: now } : a
    );
    // Note: existing profiles' ownerAdminId is untouched so already-joined users stay linked!
    const nextData: AppStorageData = { ...data, adminAccounts: nextAdmins, updatedAt: now };
    const saveResult = this.save(nextData);
    return { nextData, newJoinCode, saveResult };
  }

  public toggleSuspendSubAdmin(
    data: AppStorageData,
    subAdminId: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const target = data.adminAccounts.find((a) => a.id === subAdminId);
    if (!target || target.role === 'master_admin') {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'Master Admin cannot be suspended.' },
      };
    }
    const nextStatus: AdminStatus = target.status === 'suspended' ? 'approved' : 'suspended';
    const now = Date.now();
    const nextAdmins = data.adminAccounts.map((a) =>
      a.id === subAdminId ? { ...a, status: nextStatus, updatedAt: now } : a
    );
    const nextSession =
      nextStatus === 'suspended' &&
      data.activeSession?.role === 'admin' &&
      data.activeSession.adminId === subAdminId
        ? null
        : data.activeSession;
    const nextData: AppStorageData = {
      ...data,
      adminAccounts: nextAdmins,
      activeSession: nextSession,
      updatedAt: now,
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public deleteSubAdmin(
    data: AppStorageData,
    subAdminId: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const target = data.adminAccounts.find((a) => a.id === subAdminId);
    if (!target || target.role === 'master_admin') {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'Master Admin cannot be deleted.' },
      };
    }
    const now = Date.now();
    const nextAdmins = data.adminAccounts.filter((a) => a.id !== subAdminId);
    // Reassign managed users safely back to Master Admin so no learner progress is lost
    const nextProfiles = data.profiles.map((p) =>
      p.ownerAdminId === subAdminId ? { ...p, ownerAdminId: MASTER_ADMIN_ID } : p
    );
    const nextSession =
      data.activeSession?.role === 'admin' && data.activeSession.adminId === subAdminId
        ? null
        : data.activeSession;
    const nextData: AppStorageData = {
      ...data,
      adminAccounts: nextAdmins,
      profiles: nextProfiles,
      activeSession: nextSession,
      updatedAt: now,
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public async resetSubAdminPasswordAsync(
    data: AppStorageData,
    subAdminId: string,
    newPasscode: string
  ): Promise<{ nextData: AppStorageData; saveResult: StorageResult }> {
    const cleanNew = newPasscode.trim();
    if (cleanNew.length < 6) {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'Sub-Admin password must be at least 6 characters.' },
      };
    }
    const target = data.adminAccounts.find((a) => a.id === subAdminId && a.role === 'sub_admin');
    if (!target) {
      return { nextData: data, saveResult: { ok: false, error: 'Sub-Admin account not found.' } };
    }
    const nextHash = await hashSecretSha256(cleanNew);
    const now = Date.now();
    const nextAdmins = data.adminAccounts.map((a) =>
      a.id === subAdminId ? { ...a, passcodeHash: nextHash, updatedAt: now } : a
    );
    const nextData: AppStorageData = { ...data, adminAccounts: nextAdmins, updatedAt: now };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public async recoverAdminWithKeyAsync(
    data: AppStorageData,
    params: { recoveryKey: string; newPasscode: string; rotatedRecoveryKey: string }
  ): Promise<StorageResult<AppStorageData>> {
    const master =
      data.adminAccounts.find((a) => a.role === 'master_admin') ?? data.adminAccount;
    if (!master) {
      return { ok: false, error: 'No Master Admin account exists on this device.' };
    }
    if (!master.recoveryKeyHash) {
      return {
        ok: false,
        error:
          'No Recovery Key is stored for this Master Admin. Use Emergency Reset (after downloading a backup) to reset.',
      };
    }

    const normalizedInput = normalizeRecoveryKey(params.recoveryKey);
    const keyValid = await verifySecretHash(normalizedInput, master.recoveryKeyHash);
    if (!keyValid) {
      return {
        ok: false,
        error: 'Recovery Key did not match. Double-check the BG-XXXX-XXXX-XXXX code and try again.',
      };
    }

    const cleanNewPass = params.newPasscode.trim();
    if (cleanNewPass.length < 6) {
      return { ok: false, error: 'New Admin password must be at least 6 characters.' };
    }

    const nextPasscodeHash = await hashSecretSha256(cleanNewPass);
    const nextRecoveryKeyHash = await hashSecretSha256(
      normalizeRecoveryKey(params.rotatedRecoveryKey)
    );
    const now = Date.now();
    const updatedMaster: AdminAccount = {
      ...master,
      passcodeHash: nextPasscodeHash,
      recoveryKeyHash: nextRecoveryKeyHash,
      updatedAt: now,
    };

    this.writeAdminLockoutState(0, 0);

    const nextData: AppStorageData = {
      ...data,
      adminAccount: updatedMaster,
      adminAccounts: data.adminAccounts.map((a) => (a.id === master.id ? updatedMaster : a)),
      activeSession: null,
      updatedAt: now,
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public async changeAdminPasswordAsync(
    data: AppStorageData,
    params: { adminId?: string; currentPasscode: string; newPasscode: string }
  ): Promise<StorageResult<AppStorageData>> {
    const target =
      (params.adminId
        ? data.adminAccounts.find((a) => a.id === params.adminId)
        : data.adminAccounts.find((a) => a.role === 'master_admin')) ?? data.adminAccount;
    if (!target) {
      return { ok: false, error: 'No admin account is configured.' };
    }
    const currentOk = await verifySecretHash(
      params.currentPasscode,
      target.passcodeHash,
      `admin:${target.username.toLowerCase()}`
    );
    if (!currentOk) {
      return { ok: false, error: 'Current password is incorrect.' };
    }
    const cleanNew = params.newPasscode.trim();
    if (cleanNew.length < 6) {
      return { ok: false, error: 'New password must be at least 6 characters.' };
    }
    const nextHash = await hashSecretSha256(cleanNew);
    const now = Date.now();
    const updatedTarget: AdminAccount = { ...target, passcodeHash: nextHash, updatedAt: now };
    const nextAdmins = data.adminAccounts.map((a) => (a.id === target.id ? updatedTarget : a));
    const nextData: AppStorageData = {
      ...data,
      adminAccount: target.role === 'master_admin' ? updatedTarget : data.adminAccount,
      adminAccounts: nextAdmins,
      updatedAt: now,
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public async regenerateAdminRecoveryKeyAsync(
    data: AppStorageData,
    newRecoveryKey: string
  ): Promise<StorageResult<AppStorageData>> {
    const master =
      data.adminAccounts.find((a) => a.role === 'master_admin') ?? data.adminAccount;
    if (!master) {
      return { ok: false, error: 'No Master Admin account is configured.' };
    }
    const nextHash = await hashSecretSha256(normalizeRecoveryKey(newRecoveryKey));
    const now = Date.now();
    const updatedMaster: AdminAccount = {
      ...master,
      recoveryKeyHash: nextHash,
      updatedAt: now,
    };
    const nextData: AppStorageData = {
      ...data,
      adminAccount: updatedMaster,
      adminAccounts: data.adminAccounts.map((a) => (a.id === master.id ? updatedMaster : a)),
      updatedAt: now,
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public updateAdminContactEmail(
    data: AppStorageData,
    email: string,
    adminId?: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const target =
      (adminId
        ? data.adminAccounts.find((a) => a.id === adminId)
        : data.adminAccounts.find((a) => a.role === 'master_admin')) ?? data.adminAccount;
    if (!target) {
      return { nextData: data, saveResult: { ok: false, error: 'No admin account found.' } };
    }
    const cleanEmail = email.trim().slice(0, 80) || undefined;
    const updatedTarget: AdminAccount = { ...target, email: cleanEmail, updatedAt: Date.now() };
    const nextAdmins = data.adminAccounts.map((a) => (a.id === target.id ? updatedTarget : a));
    const nextData: AppStorageData = {
      ...data,
      adminAccount: target.role === 'master_admin' ? updatedTarget : data.adminAccount,
      adminAccounts: nextAdmins,
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public emergencyWipeWorkspace(): { nextData: AppStorageData; saveResult: StorageResult } {
    this.writeAdminLockoutState(0, 0);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ADMIN_DEFAULT_SEED_KEY, '1');
      }
    } catch {
      // Ignore storage error
    }
    const fresh = createDefaultStorageData();
    const saveResult = this.save(fresh);
    return { nextData: fresh, saveResult };
  }

  public async authenticateUserAsync(
    data: AppStorageData,
    profileId: string,
    pin = ''
  ): Promise<StorageResult<AppStorageData>> {
    const profile = data.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, error: 'Selected profile was not found.' };
    }
    if (profile.pinHash) {
      const ok =
        pin.trim().length > 0 && (await verifySecretHash(pin, profile.pinHash, profile.id));
      if (!ok) {
        return { ok: false, error: 'Incorrect password / PIN for this profile.' };
      }
    }
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: profile.id,
      activeSession: { role: 'user', profileId: profile.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public async resetUserPinAsync(
    data: AppStorageData,
    profileId: string,
    newPin: string | null
  ): Promise<{ nextData: AppStorageData; saveResult: StorageResult }> {
    const trimmed = newPin?.trim() ?? '';
    if (trimmed.length > 0 && trimmed.length < 4) {
      return {
        nextData: data,
        saveResult: {
          ok: false,
          error: 'New password / PIN must be at least 4 characters (or leave empty to remove).',
        },
      };
    }
    const nextHash = trimmed.length >= 4 ? await hashSecretSha256(trimmed) : null;
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId ? { ...p, pinHash: nextHash } : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public async registerUserAndSignInAsync(
    data: AppStorageData,
    name: string,
    roleTag: string,
    pin = '',
    email = '',
    joinCode = ''
  ): Promise<StorageResult<AppStorageData>> {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter a name of at least 2 characters.' };
    }
    const cleanPin = pin.trim();
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      return { ok: false, error: 'Optional PIN/password must be at least 4 characters.' };
    }

    let ownerAdminId = MASTER_ADMIN_ID;
    let userRoleLabel: UserRoleLabel = 'member';
    let resolvedRoleTag = roleTag.trim() || 'Personal';

    const cleanCode = normalizeJoinCode(joinCode);
    if (cleanCode) {
      const matchedAdmin = findActiveAdminByJoinCode(data.adminAccounts, cleanCode);
      if (!matchedAdmin) {
        return {
          ok: false,
          error: 'Code not found or inactive. Double-check with your admin or leave blank.',
        };
      }
      const orgMeta = getOrgTypeMeta(matchedAdmin.orgType);
      ownerAdminId = matchedAdmin.id;
      userRoleLabel = orgMeta.defaultUserRole;
      if (!roleTag.trim() || roleTag.trim().toLowerCase() === 'personal') {
        resolvedRoleTag = orgMeta.defaultUserTag;
      }
    }

    const created = createProfile(cleanName, resolvedRoleTag, {
      isGuest: false,
      ownerAdminId,
      userRoleLabel,
    });
    if (email.trim()) {
      created.email = email.trim().slice(0, 80);
    }
    if (cleanPin.length >= 4) {
      created.pinHash = await hashSecretSha256(cleanPin);
    }
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: created.id,
      profiles: [...data.profiles, created],
      activeSession: { role: 'user', profileId: created.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public joinGroupByCode(
    data: AppStorageData,
    profileId: string,
    rawCode: string
  ): {
    nextData: AppStorageData;
    matchedAdmin?: AdminAccount;
    saveResult: StorageResult;
  } {
    const matched = findActiveAdminByJoinCode(data.adminAccounts, rawCode);
    if (!matched) {
      return {
        nextData: data,
        saveResult: {
          ok: false,
          error: 'Code not found or inactive. Double-check with your admin.',
        },
      };
    }
    const orgMeta = getOrgTypeMeta(matched.orgType);
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              ownerAdminId: matched.id,
              userRoleLabel: orgMeta.defaultUserRole,
              roleTag:
                !p.roleTag || p.roleTag.toLowerCase() === 'personal'
                  ? orgMeta.defaultUserTag
                  : p.roleTag,
            }
          : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, matchedAdmin: matched, saveResult };
  }

  public leaveGroupToIndependent(
    data: AppStorageData,
    profileId: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              ownerAdminId: MASTER_ADMIN_ID,
              userRoleLabel: 'member',
            }
          : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public authenticateUser(
    data: AppStorageData,
    profileId: string,
    pin = ''
  ): StorageResult<AppStorageData> {
    const profile = data.profiles.find((p) => p.id === profileId);
    if (!profile) {
      return { ok: false, error: 'Selected profile was not found.' };
    }
    if (profile.pinHash) {
      if (!pin.trim() || !verifyLocalSecret(pin, profile.id, profile.pinHash)) {
        return { ok: false, error: 'Incorrect PIN / passcode for this profile.' };
      }
    }
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: profile.id,
      activeSession: { role: 'user', profileId: profile.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public registerUserAndSignIn(
    data: AppStorageData,
    name: string,
    roleTag: string,
    pin = ''
  ): StorageResult<AppStorageData> {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter a name of at least 2 characters.' };
    }
    const cleanPin = pin.trim();
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      return { ok: false, error: 'Optional PIN must be at least 4 characters.' };
    }
    const created = createProfile(cleanName, roleTag || 'Personal', {
      isGuest: false,
      pin: cleanPin || undefined,
    });
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: created.id,
      profiles: [...data.profiles, created],
      activeSession: { role: 'user', profileId: created.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public enterGuestSession(data: AppStorageData): StorageResult<AppStorageData> {
    const existingGuest = data.profiles.find((p) => p.isGuest && p.name === 'Guest');
    if (existingGuest) {
      const nextData: AppStorageData = {
        ...data,
        activeProfileId: existingGuest.id,
        activeSession: { role: 'user', profileId: existingGuest.id, signedInAt: Date.now() },
        updatedAt: Date.now(),
      };
      const res = this.save(nextData);
      return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
    }

    const guest = createProfile('Guest', 'Guest', { isGuest: true });
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: guest.id,
      profiles: [...data.profiles, guest],
      activeSession: { role: 'user', profileId: guest.id, signedInAt: Date.now() },
      updatedAt: Date.now(),
    };
    const res = this.save(nextData);
    return res.ok ? { ok: true, data: nextData } : { ok: false, error: res.error };
  }

  public signOut(data: AppStorageData): { nextData: AppStorageData; saveResult: StorageResult } {
    const nextData: AppStorageData = {
      ...data,
      activeSession: null,
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public updateProfileAgeBand(
    data: AppStorageData,
    profileId: string,
    ageBand: IqAgeBand
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    if (!VALID_AGE_BANDS.has(ageBand)) {
      return { nextData: data, saveResult: { ok: false, error: 'Invalid age band.' } };
    }
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) => (p.id === profileId ? { ...p, ageBand } : p)),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public resetUserPin(
    data: AppStorageData,
    profileId: string,
    newPin: string | null
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const trimmed = newPin?.trim() ?? '';
    if (trimmed.length > 0 && trimmed.length < 4) {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'New PIN must be at least 4 characters (or leave empty to remove PIN).' },
      };
    }
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId
          ? { ...p, pinHash: trimmed.length >= 4 ? hashLocalSecret(trimmed, p.id) : null }
          : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public recordSession(
    data: AppStorageData,
    params: {
      gameId: GameId;
      score: number;
      accuracy: number;
      avgReactionMs: number;
      rtVariabilityMs: number;
      omissionErrors: number;
      commissionErrors: number;
      switchCostMs?: number | null;
      trialsCompleted: number;
      levelPlayed: number;
      meta?: Record<string, number | string>;
    }
  ): {
    nextData: AppStorageData;
    session: SessionRecord;
    justLockedBaseline: boolean;
    earnedGrandmaster: boolean;
    saveResult: StorageResult;
  } {
    const activeProfile =
      data.profiles.find((p) => p.id === data.activeProfileId) ?? data.profiles[0]!;
    const pillar = GAME_MAP[params.gameId].pillar;
    const cleanLevel = clampLevel(params.levelPlayed);
    const cleanAccuracy = Math.max(0, Math.min(100, Math.round(params.accuracy || 0)));
    const cleanAvgRt = Math.max(0, Math.round(params.avgReactionMs || 0));
    const cleanSd = Math.max(0, Math.round(params.rtVariabilityMs || 0));
    const cleanOmissions = Math.max(0, Math.round(params.omissionErrors || 0));
    const cleanCommissions = Math.max(0, Math.round(params.commissionErrors || 0));
    const cleanSwitchCost =
      typeof params.switchCostMs === 'number' && Number.isFinite(params.switchCostMs)
        ? Math.round(params.switchCostMs)
        : null;

    const normalizedScore = computeNormalizedCognitiveScore({
      gameId: params.gameId,
      levelPlayed: cleanLevel,
      accuracy: cleanAccuracy,
      avgReactionMs: cleanAvgRt,
    });

    const { nextLevel, levelReason } = evaluateAdaptiveProgression({
      gameId: params.gameId,
      currentLevel: cleanLevel,
      accuracy: cleanAccuracy,
      avgReactionMs: cleanAvgRt,
      rtVariabilityMs: cleanSd,
      omissionErrors: cleanOmissions,
      trialsCompleted: Math.max(1, params.trialsCompleted || 1),
    });

    const session: SessionRecord = {
      id: generateId('sess'),
      profileId: activeProfile.id,
      gameId: params.gameId,
      pillar,
      score: Math.max(0, Math.round(params.score || 0)),
      normalizedScore,
      accuracy: cleanAccuracy,
      avgReactionMs: cleanAvgRt,
      rtVariabilityMs: cleanSd,
      omissionErrors: cleanOmissions,
      commissionErrors: cleanCommissions,
      switchCostMs: cleanSwitchCost,
      levelPlayed: cleanLevel,
      nextLevel,
      levelReason,
      timestamp: Date.now(),
      meta: params.meta,
    };

    const nextSessions = [...data.sessions, session];
    const profileSessions = nextSessions.filter((s) => s.profileId === activeProfile.id);

    const existingBadges = activeProfile.grandmasterBadges ?? [];
    const earnedGrandmaster = cleanLevel === 10 && cleanAccuracy === 100;
    const gameName = GAME_MAP[params.gameId].name;
    const badgeId = `gm_cog_${params.gameId}`;
    const nextBadges =
      earnedGrandmaster && !existingBadges.some((b) => b.id === badgeId)
        ? [
            ...existingBadges,
            {
              id: badgeId,
              domain: 'cognitive' as const,
              pillarOrGameName: gameName,
              unlockedAt: Date.now(),
            },
          ]
        : existingBadges;

    const updatedLevelProfile: Profile = {
      ...activeProfile,
      levels: {
        ...activeProfile.levels,
        [params.gameId]: nextLevel,
      },
      grandmasterBadges: nextBadges,
    };

    const { updatedProfile, justLockedBaseline } = evaluateBaselineUpdate(
      updatedLevelProfile,
      profileSessions
    );

    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) => (p.id === updatedProfile.id ? updatedProfile : p)),
      sessions: nextSessions,
      updatedAt: Date.now(),
    };

    const saveResult = this.save(nextData);
    return { nextData, session, justLockedBaseline, earnedGrandmaster, saveResult };
  }

  public recordIqSession(
    data: AppStorageData,
    params: {
      session: Omit<IqSessionRecord, 'id' | 'profileId' | 'timestamp' | 'isoTimestamp'>;
      updatedIqLevels?: Partial<Record<IqPillar, number>>;
      masteredPillar?: IqPillar;
      masteredPillarLabel?: string;
    }
  ): {
    nextData: AppStorageData;
    iqSession: IqSessionRecord;
    earnedGrandmaster: boolean;
    saveResult: StorageResult;
  } {
    const activeProfile =
      data.profiles.find((p) => p.id === data.activeProfileId) ?? data.profiles[0]!;
    const now = Date.now();
    const rawCandidate: IqSessionRecord = {
      ...params.session,
      id: generateId('iqs'),
      profileId: activeProfile.id,
      score: Math.max(0, Math.min(100, Math.round(Number.isFinite(params.session.score) ? params.session.score : 0))),
      accuracy: Math.max(0, Math.min(100, Math.round(Number.isFinite(params.session.accuracy) ? params.session.accuracy : 0))),
      avgReactionMs: Math.max(
        0,
        Math.min(60000, Math.round(Number.isFinite(params.session.avgReactionMs) ? params.session.avgReactionMs : 0))
      ),
      rtVariabilityMs: Math.max(
        0,
        Math.min(60000, Math.round(Number.isFinite(params.session.rtVariabilityMs) ? params.session.rtVariabilityMs : 0))
      ),
      levelPlayed: clampLevel(params.session.levelPlayed),
      nextLevel: clampLevel(params.session.nextLevel),
      timestamp: now,
      isoTimestamp: new Date(now).toISOString(),
    };

    const validated = sanitizeIqSession(rawCandidate, new Set([activeProfile.id])) ?? rawCandidate;

    const mergedIqLevels: Record<IqPillar, number> = { ...activeProfile.iqLevels };
    if (params.updatedIqLevels) {
      for (const p of IQ_PILLARS) {
        if (typeof params.updatedIqLevels[p] === 'number') {
          mergedIqLevels[p] = clampLevel(params.updatedIqLevels[p]);
        }
      }
    }

    // Track 100%-mastered IQ levels per pillar for Gold Star pills
    const nextMastered: Partial<Record<IqPillar, number[]>> = {
      ...(activeProfile.iqMasteredLevels ?? {}),
    };
    if (validated.accuracy === 100 && params.masteredPillar) {
      const currArr = nextMastered[params.masteredPillar] ?? [];
      if (!currArr.includes(validated.levelPlayed)) {
        nextMastered[params.masteredPillar] = [...currArr, validated.levelPlayed].sort(
          (a, b) => a - b
        );
      }
    }

    // Permanent Level 10 Grandmaster badge unlock when Level 10 completed with 100% accuracy!
    const earnedGrandmaster = validated.levelPlayed === 10 && validated.accuracy === 100;
    const existingBadges = activeProfile.grandmasterBadges ?? [];
    const targetName = params.masteredPillarLabel ?? 'IQ Lab Reasoning';
    const badgeId = `gm_iq_${params.masteredPillar ?? validated.mode}`;
    const nextBadges =
      earnedGrandmaster && !existingBadges.some((b) => b.id === badgeId)
        ? [
            ...existingBadges,
            {
              id: badgeId,
              domain: 'iq' as const,
              pillarOrGameName: targetName,
              unlockedAt: now,
            },
          ]
        : existingBadges;

    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === activeProfile.id
          ? {
              ...p,
              iqLevels: mergedIqLevels,
              iqMasteredLevels: nextMastered,
              grandmasterBadges: nextBadges,
            }
          : p
      ),
      iqSessions: [...data.iqSessions, validated],
      updatedAt: now,
    };
    const saveResult = this.save(nextData);
    return { nextData, iqSession: validated, earnedGrandmaster, saveResult };
  }

  public async addProfileAsync(
    data: AppStorageData,
    params: {
      name: string;
      roleTag: string;
      pin?: string;
      ageBand?: IqAgeBand;
      ownerAdminId?: string;
      userRoleLabel?: UserRoleLabel;
      email?: string;
    }
  ): Promise<{ nextData: AppStorageData; created: Profile; saveResult: StorageResult }> {
    const cleanPin = params.pin?.trim() ?? '';
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      return {
        nextData: data,
        created: data.profiles[0]!,
        saveResult: { ok: false, error: 'Optional PIN must be at least 4 characters.' },
      };
    }
    const created = createProfile(params.name, params.roleTag, {
      ageBand: params.ageBand,
      ownerAdminId: params.ownerAdminId ?? MASTER_ADMIN_ID,
      userRoleLabel: params.userRoleLabel,
    });
    if (params.email?.trim()) {
      created.email = params.email.trim().slice(0, 80);
    }
    if (cleanPin.length >= 4) {
      created.pinHash = await hashSecretSha256(cleanPin);
    }
    const nextData: AppStorageData = {
      ...data,
      profiles: [...data.profiles, created],
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, created, saveResult };
  }

  public addProfile(
    data: AppStorageData,
    name: string,
    roleTag: string,
    pin?: string,
    ageBand?: IqAgeBand,
    ownerAdminId?: string,
    userRoleLabel?: UserRoleLabel
  ): { nextData: AppStorageData; created: Profile; saveResult: StorageResult } {
    const cleanPin = pin?.trim() ?? '';
    if (cleanPin.length > 0 && cleanPin.length < 4) {
      return {
        nextData: data,
        created: data.profiles[0]!,
        saveResult: { ok: false, error: 'Optional PIN must be at least 4 characters.' },
      };
    }
    const created = createProfile(name, roleTag, {
      pin: cleanPin || undefined,
      ageBand,
      ownerAdminId: ownerAdminId ?? MASTER_ADMIN_ID,
      userRoleLabel,
    });
    const nextData: AppStorageData = {
      ...data,
      profiles: [...data.profiles, created],
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, created, saveResult };
  }

  public renameProfile(
    data: AppStorageData,
    profileId: string,
    name: string,
    roleTag?: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const trimmed = name.trim().slice(0, 40);
    if (!trimmed) {
      return { nextData: data, saveResult: { ok: false, error: 'Profile name cannot be empty.' } };
    }
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              name: trimmed,
              roleTag: roleTag !== undefined ? roleTag.trim().slice(0, 24) || p.roleTag : p.roleTag,
            }
          : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public deleteProfile(
    data: AppStorageData,
    profileId: string,
    actingAdmin?: AdminAccount
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const target = data.profiles.find((p) => p.id === profileId);
    if (!target) {
      return { nextData: data, saveResult: { ok: false, error: 'Profile not found.' } };
    }
    // Strict tenant isolation guard for Sub-Admins
    if (
      actingAdmin &&
      actingAdmin.role === 'sub_admin' &&
      (target.ownerAdminId ?? MASTER_ADMIN_ID) !== actingAdmin.id
    ) {
      return {
        nextData: data,
        saveResult: {
          ok: false,
          error: 'Access denied: you can only manage profiles within your own group.',
        },
      };
    }
    if (data.profiles.length <= 1) {
      return {
        nextData: data,
        saveResult: { ok: false, error: 'At least one profile must remain in the workspace.' },
      };
    }
    const remaining = data.profiles.filter((p) => p.id !== profileId);
    const nextActiveId =
      data.activeProfileId === profileId ? remaining[0]!.id : data.activeProfileId;
    const nextSession =
      data.activeSession?.role === 'user' && data.activeSession.profileId === profileId
        ? null
        : data.activeSession;
    const nextData: AppStorageData = {
      ...data,
      activeProfileId: nextActiveId,
      activeSession: nextSession,
      profiles: remaining,
      sessions: data.sessions.filter((s) => s.profileId !== profileId),
      iqSessions: data.iqSessions.filter((s) => s.profileId !== profileId),
      passwordResetRequests: (data.passwordResetRequests ?? []).filter(
        (r) => r.profileId !== profileId
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public markOnboardingSeen(
    data: AppStorageData,
    profileId: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId ? { ...p, hasSeenOnboarding: true } : p
      ),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public resetProfile(
    data: AppStorageData,
    profileId: string
  ): { nextData: AppStorageData; saveResult: StorageResult } {
    const nextData: AppStorageData = {
      ...data,
      profiles: data.profiles.map((p) =>
        p.id === profileId
          ? {
              ...p,
              levels: createDefaultLevels(),
              iqLevels: createDefaultIqLevels(),
              baselineLockedAt: null,
              baselineScores: {},
              baselineSessionIds: [],
            }
          : p
      ),
      sessions: data.sessions.filter((s) => s.profileId !== profileId),
      iqSessions: data.iqSessions.filter((s) => s.profileId !== profileId),
      updatedAt: Date.now(),
    };
    const saveResult = this.save(nextData);
    return { nextData, saveResult };
  }

  public resetWorkspace(): { nextData: AppStorageData; saveResult: StorageResult } {
    const fresh = createDefaultStorageData();
    const saveResult = this.save(fresh);
    return { nextData: fresh, saveResult };
  }

  public exportScopedJson(data: AppStorageData, currentAdmin: AdminAccount): string {
    if (currentAdmin.role === 'master_admin') {
      return this.exportJson(data);
    }
    const ownedProfiles = data.profiles.filter(
      (p) => (p.ownerAdminId ?? MASTER_ADMIN_ID) === currentAdmin.id
    );
    const ownedIds = new Set(ownedProfiles.map((p) => p.id));
    return JSON.stringify(
      {
        exportedBy: `Brain Gym PWA (${currentAdmin.orgName})`,
        exportedAt: new Date().toISOString(),
        schemaVersion: data.schemaVersion,
        orgName: currentAdmin.orgName,
        orgType: currentAdmin.orgType,
        profiles: ownedProfiles,
        sessions: data.sessions.filter((s) => ownedIds.has(s.profileId)),
        iqSessions: data.iqSessions.filter((s) => ownedIds.has(s.profileId)),
        passwordResetRequests: (data.passwordResetRequests ?? []).filter(
          (r) => r.profileId && ownedIds.has(r.profileId)
        ),
      },
      null,
      2
    );
  }

  public exportJson(data: AppStorageData): string {
    return JSON.stringify(
      {
        exportedBy: 'Brain Gym PWA',
        exportedAt: new Date().toISOString(),
        ...data,
      },
      null,
      2
    );
  }

  public importJson(
    jsonString: string,
    preserveAdmin?: { adminAccount: AdminAccount; activeSession: ActiveAuthSession }
  ): StorageResult<AppStorageData> {
    try {
      const parsed = JSON.parse(jsonString) as unknown;
      const validated = validateAndMigrateData(parsed);
      if (!validated.ok || !validated.data) {
        return validated;
      }
      const merged: AppStorageData = preserveAdmin
        ? {
            ...validated.data,
            adminAccount: validated.data.adminAccount ?? preserveAdmin.adminAccount,
            adminAccounts:
              validated.data.adminAccounts.length > 0
                ? validated.data.adminAccounts
                : [preserveAdmin.adminAccount],
            activeSession: preserveAdmin.activeSession,
          }
        : validated.data;
      const saveResult = this.save(merged);
      if (!saveResult.ok) {
        return { ok: false, error: saveResult.error };
      }
      return { ok: true, data: merged };
    } catch {
      return { ok: false, error: 'Selected file is not valid JSON.' };
    }
  }
}

export const storageService = new StorageService();
