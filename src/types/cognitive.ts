import type { IqAgeBand, IqPillar, IqSessionRecord } from './iq';

export type Pillar = 'memory' | 'attention' | 'speed' | 'flexibility' | 'spatial';

export type GameId =
  | 'sequence-grid'
  | 'n-back'
  | 'stroop'
  | 'flanker'
  | 'go-no-go'
  | 'symbol-pair'
  | 'trail-making'
  | 'rule-switcher'
  | 'mental-rotation'
  | 'pathfinder-maze';

export type FontScale = 'normal' | 'large' | 'xl';
export type LocaleCode = 'en' | 'hi';
export type NavTab = 'home' | 'cognitive' | 'iq' | 'analytics' | 'settings';
export type TimeRange = '7d' | '30d' | 'all';
export type PlanTier = 'free' | 'pro';

export interface AccessibilitySettings {
  soundEnabled: boolean;
  reducedMotion: boolean;
  fontScale: FontScale;
  colorBlindMode: boolean;
  locale: LocaleCode;
}

export interface SessionRecord {
  id: string;
  profileId: string;
  gameId: GameId;
  pillar: Pillar;
  score: number;
  normalizedScore: number; // 0-100 clinical-style weighted domain score
  accuracy: number; // 0-100
  avgReactionMs: number;
  rtVariabilityMs: number; // SD of valid trial RTs (lower = steadier focus)
  omissionErrors: number; // missed targets / timeouts
  commissionErrors: number; // impulsive wrong taps / false alarms
  switchCostMs?: number | null; // ms overhead on rule switches
  levelPlayed: number; // 1-10
  nextLevel: number; // 1-10
  levelReason?: string;
  timestamp: number; // epoch ms
  meta?: Record<string, number | string>;
}

export interface GrandmasterBadge {
  id: string;
  domain: 'iq' | 'cognitive';
  pillarOrGameName: string;
  unlockedAt: number;
}

export type AdminRole = 'master_admin' | 'sub_admin';
export type AdminOrgType = 'teacher' | 'doctor' | 'coach' | 'family' | 'other';
export type AdminStatus = 'approved' | 'pending' | 'suspended';
export type UserRoleLabel = 'student' | 'patient' | 'member' | 'guest';

export interface Profile {
  id: string;
  name: string;
  roleTag: string;
  email?: string;
  ageBand?: IqAgeBand;
  ownerAdminId?: string;
  userRoleLabel?: UserRoleLabel;
  plan: PlanTier;
  createdAt: number;
  levels: Record<GameId, number>;
  iqLevels: Record<IqPillar, number>;
  iqMasteredLevels?: Partial<Record<IqPillar, number[]>>;
  grandmasterBadges?: GrandmasterBadge[];
  baselineLockedAt: number | null;
  baselineScores: Partial<Record<Pillar, number>>;
  baselineSessionIds: string[];
  hasSeenOnboarding: boolean;
  isGuest?: boolean;
  pinHash?: string | null;
}

export interface AdminAccount {
  id: string;
  username: string;
  displayName: string;
  email?: string;
  role: AdminRole;
  orgType: AdminOrgType;
  orgName: string;
  status: AdminStatus;
  joinCode?: string;
  passcodeHash: string;
  recoveryKeyHash?: string;
  createdAt: number;
  updatedAt?: number;
  approvedAt?: number;
  approvedBy?: string;
}

export interface PasswordResetRequest {
  id: string;
  email: string;
  profileId?: string;
  profileName?: string;
  note?: string;
  requestedAt: number;
  status: 'pending' | 'resolved';
  resolvedAt?: number;
}

export interface ActiveAuthSession {
  role: 'user' | 'admin';
  profileId?: string;
  adminId?: string;
  signedInAt: number;
}

export interface AppStorageData {
  schemaVersion: 4;
  activeProfileId: string;
  profiles: Profile[];
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  passwordResetRequests: PasswordResetRequest[];
  settings: AccessibilitySettings;
  adminAccount: AdminAccount | null;
  adminAccounts: AdminAccount[];
  activeSession: ActiveAuthSession | null;
  updatedAt: number;
}

export interface StorageResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface GameHudUpdate {
  progress: number; // 0..100
  progressLabel: string;
  score: number;
  streak: number;
  timeRemainingSec?: number;
  statusHint?: string;
}

export interface GameRunResult {
  score: number;
  accuracy: number; // 0..100 rounded
  avgReactionMs: number; // ms rounded
  rtVariabilityMs: number; // SD of valid RTs in ms
  omissionErrors: number; // missed targets / timeouts
  commissionErrors: number; // impulsive false alarms / wrong taps
  switchCostMs?: number | null;
  trialsCompleted: number;
  correctCount: number;
  meta?: Record<string, number | string>;
}

export interface GameProps {
  level: number;
  paused: boolean;
  colorBlindMode: boolean;
  reducedMotion: boolean;
  onHudUpdate: (hud: GameHudUpdate) => void;
  onComplete: (result: GameRunResult) => void;
}

export interface GameDefinition {
  id: GameId;
  pillar: Pillar;
  name: string;
  shortDesc: string;
  targetSkill: string;
  estimatedSeconds: number;
  videoUrl?: string;
  rules: string[];
  controls: {
    keyboard: string;
    touch: string;
  };
  science: {
    mechanism: string;
    realWorldBenefit: string;
    measuredMetrics: string;
  };
}

export interface PillarRadarDatum {
  pillar: Pillar;
  label: string;
  current: number;
  baseline: number;
  driftPct: number | null;
  sessionCount: number;
}

export interface InsightItem {
  id: string;
  tone: 'positive' | 'focus' | 'neutral';
  title: string;
  body: string;
  recommendedGameId?: GameId;
  recommendedLevel?: number;
}

export interface ActiveMixState {
  queue: GameId[];
  currentIndex: number;
  completedSessionIds: string[];
}
