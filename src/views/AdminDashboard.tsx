import React, { useMemo, useRef, useState } from 'react';
import {
  Users,
  Activity,
  BarChart3,
  CheckCircle2,
  UserPlus,
  KeyRound,
  FileText,
  Trash2,
  Download,
  Upload,
  LogOut,
  Shield,
  BookOpen,
  HelpCircle,
  X,
  Lock,
  Crown,
  Trophy,
  Search,
  Star,
  Brain,
  Sparkles,
  Smile,
  Copy,
  Check,
  RefreshCw,
  Mail,
  BellRing,
  Building2,
  UserCheck,
  Ban,
  Eye,
  Clock,
  Share2,
} from 'lucide-react';
import type {
  AdminAccount,
  PasswordResetRequest,
  Profile,
  SessionRecord,
  UserRoleLabel,
} from '../types/cognitive';
import type { IqAgeBand, IqSessionRecord } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';
import { formatRelativeDate } from '../services/adaptiveEngine';
import { getLatestIqBand, IQ_PILLAR_ORDER } from '../services/iq/iqEngine';
import { downloadUnifiedPdfReport } from '../services/pdfReportService';
import { MASTER_ADMIN_ID } from '../services/storageService';
import {
  downloadTextFile,
  generateAdminRecoveryKey,
} from '../services/cryptoService';
import {
  formatOrdinal,
  getAgeBandLabel,
  getAgeBandOptions,
  getOrgTypeMeta,
  getTierBadge,
  isKidsAgeBand,
} from '../utils/formatters';
import { BrainGymLogo } from '../components/BrainGymLogo';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { StudioCreditBadge } from '../components/StudioCreditBadge';
import { LanguageToggle } from '../components/LanguageToggle';
import { CustomDropdown } from '../components/ui/CustomDropdown';
import { PrintReportView } from './PrintReportView';
import { audioService } from '../services/audioService';

type AdminTab = 'overview' | 'subadmins' | 'security' | 'system';
type DirectoryFilter = 'all' | 'registered' | 'guest' | 'kids' | 'grandmaster';
type DirectorySort = 'recent' | 'cog-score' | 'iq-score' | 'sessions' | 'name';

interface ChampionSummary {
  names: string[];
  topScore: number;
  topLevel: number;
  isGoldGrandmaster: boolean;
  extraLabel: string;
}

interface AdminDashboardProps {
  adminAccount: AdminAccount;
  adminAccounts: AdminAccount[];
  profiles: Profile[];
  sessions: SessionRecord[];
  iqSessions: IqSessionRecord[];
  passwordResetRequests: PasswordResetRequest[];
  onCreateProfile: (params: {
    name: string;
    roleTag: string;
    pin?: string;
    ageBand?: IqAgeBand;
    ownerAdminId: string;
    userRoleLabel?: UserRoleLabel;
    email?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onResetUserPin: (
    profileId: string,
    newPin: string | null
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteProfile: (profileId: string) => { ok: boolean; error?: string };
  onApproveSubAdmin: (subAdminId: string) => { ok: boolean; joinCode?: string; error?: string };
  onRegenerateSubAdminJoinCode: (
    subAdminId: string
  ) => { ok: boolean; newJoinCode?: string; error?: string };
  onToggleSuspendSubAdmin: (subAdminId: string) => { ok: boolean; error?: string };
  onDeleteSubAdmin: (subAdminId: string) => { ok: boolean; error?: string };
  onResetSubAdminPassword: (
    subAdminId: string,
    newPasscode: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onResolveResetRequest: (
    requestId: string,
    targetProfileId: string
  ) => Promise<{ ok: boolean; error?: string; tempPassword?: string; profileName?: string }>;
  onDismissResetRequest: (requestId: string) => { ok: boolean; error?: string };
  onChangeAdminPassword: (params: {
    currentPasscode: string;
    newPasscode: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onRegenerateRecoveryKey: (newRecoveryKey: string) => Promise<{ ok: boolean; error?: string }>;
  onUpdateAdminEmail: (email: string) => { ok: boolean; error?: string };
  onExportBulkJson: () => void;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
  onOpenGuide: () => void;
  onSignOut: () => void;
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminAccount,
  adminAccounts,
  profiles,
  sessions,
  iqSessions,
  passwordResetRequests,
  onCreateProfile,
  onResetUserPin,
  onDeleteProfile,
  onApproveSubAdmin,
  onRegenerateSubAdminJoinCode,
  onToggleSuspendSubAdmin,
  onDeleteSubAdmin,
  onResetSubAdminPassword,
  onResolveResetRequest,
  onDismissResetRequest,
  onChangeAdminPassword,
  onRegenerateRecoveryKey,
  onUpdateAdminEmail,
  onExportBulkJson,
  onImportJson,
  onOpenGuide,
  onSignOut,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const isMasterAdmin = adminAccount.role === 'master_admin';
  const orgMeta = getOrgTypeMeta(adminAccount.orgType, locale);

  const [tab, setTab] = useState<AdminTab>('overview');
  const [reportProfileId, setReportProfileId] = useState<string | null>(null);

  // Master Admin sub-admin directory states
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [subAdminResetTarget, setSubAdminResetTarget] = useState<AdminAccount | null>(null);
  const [subAdminResetPass, setSubAdminResetPass] = useState('');
  const [subAdminDeleteTarget, setSubAdminDeleteTarget] = useState<AdminAccount | null>(null);
  const [regenCodeTarget, setRegenCodeTarget] = useState<AdminAccount | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  // Security tab states
  const [currAdminPass, setCurrAdminPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState(adminAccount.email ?? '');
  const [regeneratedKey, setRegeneratedKey] = useState<string | null>(null);
  const [copiedRegenKey, setCopiedRegenKey] = useState(false);

  // Password Reset Request states
  const [selectedProfileByReq, setSelectedProfileByReq] = useState<Record<string, string>>({});
  const [issuedTempPass, setIssuedTempPass] = useState<{
    profileName: string;
    tempPassword: string;
  } | null>(null);
  const [copiedTempPass, setCopiedTempPass] = useState(false);

  // Directory Search / Filter / Sort
  const [searchQuery, setSearchQuery] = useState('');
  const [dirFilter, setDirFilter] = useState<DirectoryFilter>('all');
  const [dirSort, setDirSort] = useState<DirectorySort>('recent');

  // Create User modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createName, setCreateName] = useState('');
  const [createEmail, setCreateEmail] = useState('');
  const [createTag, setCreateTag] = useState(isMasterAdmin ? 'Patient' : orgMeta.defaultUserTag);
  const [createAgeBand, setCreateAgeBand] = useState<IqAgeBand>(
    !isMasterAdmin && adminAccount.orgType === 'teacher' ? '8-15' : '18-50'
  );
  const [createOwnerId, setCreateOwnerId] = useState<string>(adminAccount.id);
  const [createPin, setCreatePin] = useState('');

  // Reset PIN modal
  const [pinTarget, setPinTarget] = useState<Profile | null>(null);
  const [newPinValue, setNewPinValue] = useState('');

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Profile | null>(null);

  // Status banner
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin lookup map & Sub-Admin lists (for Master Admin governance)
  const adminLookup = useMemo(() => {
    const map: Record<string, AdminAccount> = {};
    for (const a of adminAccounts) {
      map[a.id] = a;
    }
    return map;
  }, [adminAccounts]);

  const subAdmins = useMemo(() => {
    const statusRank: Record<AdminAccount['status'], number> = {
      pending: 0,
      approved: 1,
      suspended: 2,
    };
    return adminAccounts
      .filter((a) => a.role === 'sub_admin')
      .sort((a, b) => {
        const diff = statusRank[a.status] - statusRank[b.status];
        return diff !== 0 ? diff : b.createdAt - a.createdAt;
      });
  }, [adminAccounts]);

  const pendingSubAdmins = useMemo(
    () => subAdmins.filter((a) => a.status === 'pending'),
    [subAdmins]
  );

  const approvedSubAdmins = useMemo(
    () => subAdmins.filter((a) => a.status === 'approved'),
    [subAdmins]
  );

  // STRICT TENANT ISOLATION: Sub-Admins can ONLY access their own owned users, sessions, and reset requests
  const scopedProfiles = useMemo(
    () =>
      isMasterAdmin
        ? profiles
        : profiles.filter((p) => (p.ownerAdminId ?? MASTER_ADMIN_ID) === adminAccount.id),
    [adminAccount.id, isMasterAdmin, profiles]
  );

  const scopedProfileIds = useMemo(
    () => new Set(scopedProfiles.map((p) => p.id)),
    [scopedProfiles]
  );

  const scopedSessions = useMemo(
    () => (isMasterAdmin ? sessions : sessions.filter((s) => scopedProfileIds.has(s.profileId))),
    [isMasterAdmin, scopedProfileIds, sessions]
  );

  const scopedIqSessions = useMemo(
    () => (isMasterAdmin ? iqSessions : iqSessions.filter((s) => scopedProfileIds.has(s.profileId))),
    [iqSessions, isMasterAdmin, scopedProfileIds]
  );

  const scopedResetRequests = useMemo(() => {
    if (isMasterAdmin) return passwordResetRequests;
    return passwordResetRequests.filter((r) => {
      if (r.profileId && scopedProfileIds.has(r.profileId)) return true;
      const lower = r.email.trim().toLowerCase();
      return scopedProfiles.some(
        (p) =>
          (p.email && p.email.trim().toLowerCase() === lower) ||
          p.name.trim().toLowerCase() === lower
      );
    });
  }, [isMasterAdmin, passwordResetRequests, scopedProfileIds, scopedProfiles]);

  const pendingResetRequests = useMemo(
    () => scopedResetRequests.filter((r) => r.status === 'pending'),
    [scopedResetRequests]
  );

  // Accurate Dual-Lab Overview KPIs (scoped to group for Sub-Admin, global for Master Admin)
  const stats = useMemo(() => {
    const cutoff = Date.now() - SEVEN_DAYS_MS;
    const activeIds = new Set<string>();

    for (const s of scopedSessions) {
      if (s.timestamp >= cutoff && scopedProfileIds.has(s.profileId)) {
        activeIds.add(s.profileId);
      }
    }
    for (const iq of scopedIqSessions) {
      if (iq.timestamp >= cutoff && scopedProfileIds.has(iq.profileId)) {
        activeIds.add(iq.profileId);
      }
    }

    const totalCombinedSessions = scopedSessions.length + scopedIqSessions.length;
    const totalAccuracySum =
      scopedSessions.reduce((sum, s) => sum + (Number.isFinite(s.accuracy) ? s.accuracy : 0), 0) +
      scopedIqSessions.reduce((sum, s) => sum + (Number.isFinite(s.accuracy) ? s.accuracy : 0), 0);

    const avgAccuracy =
      totalCombinedSessions > 0 ? Math.round(totalAccuracySum / totalCombinedSessions) : null;

    const guestCount = scopedProfiles.filter((p) => p.isGuest).length;
    const kidsCount = scopedProfiles.filter((p) => isKidsAgeBand(p.ageBand)).length;

    return {
      totalUsers: scopedProfiles.length,
      registeredCount: scopedProfiles.length - guestCount,
      guestCount,
      kidsCount,
      activeThisWeek: activeIds.size,
      totalSessions: totalCombinedSessions,
      cogSessionsCount: scopedSessions.length,
      iqSessionsCount: scopedIqSessions.length,
      avgAccuracy,
    };
  }, [scopedIqSessions, scopedProfileIds, scopedProfiles, scopedSessions]);

  // Per-Profile Enriched Directory Rows (strictly scoped)
  const profileRows = useMemo(() => {
    return scopedProfiles.map((prof) => {
      const pSessions = scopedSessions
        .filter((s) => s.profileId === prof.id)
        .sort((a, b) => b.timestamp - a.timestamp);
      const pIqSessions = scopedIqSessions
        .filter((s) => s.profileId === prof.id)
        .sort((a, b) => b.timestamp - a.timestamp);
      const latestIq = getLatestIqBand(pIqSessions);

      const lastActive =
        Math.max(pSessions[0]?.timestamp ?? 0, pIqSessions[0]?.timestamp ?? 0) || null;

      const cogTopLevel = Math.max(1, ...Object.values(prof.levels));
      const iqTopLevel = Math.max(1, ...IQ_PILLAR_ORDER.map((k) => prof.iqLevels[k] ?? 1));

      const cogTopScore =
        pSessions.length > 0 ? Math.max(...pSessions.map((s) => s.normalizedScore)) : null;
      const cogAvgScore =
        pSessions.length > 0
          ? Math.round(pSessions.reduce((sum, s) => sum + s.normalizedScore, 0) / pSessions.length)
          : null;
      const iqTopScore =
        pIqSessions.length > 0 ? Math.max(...pIqSessions.map((s) => s.score)) : null;

      const totalRuns = pSessions.length + pIqSessions.length;
      const combinedAvgAcc =
        totalRuns > 0
          ? Math.round(
              (pSessions.reduce((sum, s) => sum + s.accuracy, 0) +
                pIqSessions.reduce((sum, s) => sum + s.accuracy, 0)) /
                totalRuns
            )
          : null;

      const isCogGold =
        (prof.grandmasterBadges ?? []).some((b) => b.domain === 'cognitive') ||
        pSessions.some((s) => s.levelPlayed === 10 && s.accuracy === 100);
      const isIqGold =
        (prof.grandmasterBadges ?? []).some((b) => b.domain === 'iq') ||
        pIqSessions.some((s) => s.levelPlayed === 10 && s.accuracy === 100);
      const isAnyGold = isCogGold || isIqGold;

      const bestCompositeScore = Math.max(cogAvgScore ?? -1, latestIq?.score ?? -1);
      const tierBadge = getTierBadge({
        score: bestCompositeScore >= 0 ? bestCompositeScore : null,
        hasGrandmaster: isAnyGold,
        isKidsMode: isKidsAgeBand(prof.ageBand),
        locale,
      });

      const ownerId = prof.ownerAdminId ?? MASTER_ADMIN_ID;
      const ownerAdmin = adminLookup[ownerId];
      const ownerLabel =
        ownerId === MASTER_ADMIN_ID || !ownerAdmin
          ? 'SUM&SUN (Direct)'
          : ownerAdmin.orgName;

      return {
        profile: prof,
        ownerId,
        ownerLabel,
        sessionCount: pSessions.length,
        iqSessionCount: pIqSessions.length,
        totalRuns,
        latestIq,
        latestIqBand: latestIq ? `${latestIq.iqBandLow}–${latestIq.iqBandHigh}` : null,
        lastActive,
        cogTopLevel,
        iqTopLevel,
        cogTopScore,
        cogAvgScore,
        iqTopScore,
        combinedAvgAcc,
        isCogGold,
        isIqGold,
        isAnyGold,
        tierBadge,
      };
    });
  }, [adminLookup, locale, scopedIqSessions, scopedProfiles, scopedSessions]);

  // Top Champions Highlight Calculation (Global for Master Admin, Group-scoped for Sub-Admin)
  const topChampions = useMemo<{
    cognitive: ChampionSummary | null;
    iq: ChampionSummary | null;
  }>(() => {
    const cogEligible = profileRows.filter((r) => r.sessionCount > 0 || r.isCogGold);
    let cogChamp: ChampionSummary | null = null;
    if (cogEligible.length > 0) {
      const sorted = [...cogEligible].sort((a, b) => {
        if (a.isCogGold !== b.isCogGold) return a.isCogGold ? -1 : 1;
        if (b.cogTopLevel !== a.cogTopLevel) return b.cogTopLevel - a.cogTopLevel;
        return (b.cogTopScore ?? 0) - (a.cogTopScore ?? 0);
      });
      const top = sorted[0]!;
      const topScore = top.cogTopScore ?? 100;
      const tied = sorted.filter(
        (r) =>
          r.isCogGold === top.isCogGold &&
          r.cogTopLevel === top.cogTopLevel &&
          (r.cogTopScore ?? 100) === topScore
      );
      cogChamp = {
        names: tied.map((t) => t.profile.name),
        topScore,
        topLevel: top.cogTopLevel,
        isGoldGrandmaster: top.isCogGold,
        extraLabel: `${topScore}/100 · L${top.cogTopLevel}/10`,
      };
    }

    const iqEligible = profileRows.filter((r) => r.iqSessionCount > 0 || r.isIqGold);
    let iqChamp: ChampionSummary | null = null;
    if (iqEligible.length > 0) {
      const sorted = [...iqEligible].sort((a, b) => {
        if (a.isIqGold !== b.isIqGold) return a.isIqGold ? -1 : 1;
        if (b.iqTopLevel !== a.iqTopLevel) return b.iqTopLevel - a.iqTopLevel;
        return (b.iqTopScore ?? 0) - (a.iqTopScore ?? 0);
      });
      const top = sorted[0]!;
      const topScore = top.iqTopScore ?? 100;
      const tied = sorted.filter(
        (r) =>
          r.isIqGold === top.isIqGold &&
          r.iqTopLevel === top.iqTopLevel &&
          (r.iqTopScore ?? 100) === topScore
      );
      const bandLabel = top.latestIq
        ? ` · ${isHindi ? 'बैंड' : 'Band'} ${top.latestIq.iqBandLow}–${top.latestIq.iqBandHigh} (${formatOrdinal(
            top.latestIq.percentile,
            locale
          )})`
        : '';
      iqChamp = {
        names: tied.map((t) => t.profile.name),
        topScore,
        topLevel: top.iqTopLevel,
        isGoldGrandmaster: top.isIqGold,
        extraLabel: `${topScore}/100 · L${top.iqTopLevel}/10${bandLabel}`,
      };
    }

    return { cognitive: cogChamp, iq: iqChamp };
  }, [profileRows]);

  // Filtered & Sorted Directory Rows
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = profileRows.filter((row) => {
      if (isMasterAdmin && orgFilter !== 'all' && row.ownerId !== orgFilter) {
        return false;
      }
      if (q) {
        const hay = `${row.profile.name} ${row.profile.roleTag} ${row.profile.email ?? ''} ${row.ownerLabel} ${getAgeBandLabel(row.profile.ageBand)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (dirFilter === 'registered' && row.profile.isGuest) return false;
      if (dirFilter === 'guest' && !row.profile.isGuest) return false;
      if (dirFilter === 'kids' && !isKidsAgeBand(row.profile.ageBand)) return false;
      if (dirFilter === 'grandmaster' && !row.isAnyGold) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (dirSort) {
        case 'cog-score':
          return (b.cogTopScore ?? -1) - (a.cogTopScore ?? -1);
        case 'iq-score':
          return (b.iqTopScore ?? -1) - (a.iqTopScore ?? -1);
        case 'sessions':
          return b.totalRuns - a.totalRuns;
        case 'name':
          return a.profile.name.localeCompare(b.profile.name);
        case 'recent':
        default:
          return (b.lastActive ?? 0) - (a.lastActive ?? 0);
      }
    });
  }, [dirFilter, dirSort, isMasterAdmin, orgFilter, profileRows, searchQuery]);

  // Strictly scoped read-only report lookup
  const reportProfile = reportProfileId
    ? scopedProfiles.find((p) => p.id === reportProfileId) ?? null
    : null;

  const orgFilterOptions = useMemo(() => {
    const base = [
      { value: 'all', label: isHindi ? 'सभी संस्थाएं और समूह' : 'All Organizations & Groups' },
      {
        value: MASTER_ADMIN_ID,
        label: isHindi ? 'SUM&SUN (सीधे / व्यक्तिगत)' : 'SUM&SUN (Direct / Independent)',
      },
    ];
    for (const sub of subAdmins) {
      base.push({
        value: sub.id,
        label: `${sub.orgName} (${sub.displayName})`,
      });
    }
    return base;
  }, [isHindi, subAdmins]);

  const ownerAssignOptions = useMemo(() => {
    const opts = [{ value: MASTER_ADMIN_ID, label: 'SUM&SUN (Direct / Independent)' }];
    for (const sub of approvedSubAdmins) {
      opts.push({
        value: sub.id,
        label: `${sub.orgName} — ${sub.displayName}`,
      });
    }
    return opts;
  }, [approvedSubAdmins]);

  const openCreateModal = () => {
    audioService.play('click');
    setCreateName('');
    setCreateEmail('');
    setCreateTag(isMasterAdmin ? 'Member' : orgMeta.defaultUserTag);
    setCreateAgeBand(!isMasterAdmin && adminAccount.orgType === 'teacher' ? '8-15' : '18-50');
    setCreateOwnerId(adminAccount.id);
    setCreatePin('');
    setShowCreateModal(true);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createName.trim()) return;
    const assignedOwnerId = isMasterAdmin ? createOwnerId : adminAccount.id;
    const ownerObj = adminLookup[assignedOwnerId];
    const resolvedRoleLabel: UserRoleLabel =
      ownerObj && ownerObj.role === 'sub_admin'
        ? getOrgTypeMeta(ownerObj.orgType).defaultUserRole
        : 'member';

    const res = await onCreateProfile({
      name: createName.trim(),
      roleTag: createTag.trim() || (isMasterAdmin ? 'Member' : orgMeta.defaultUserTag),
      pin: createPin.trim() || undefined,
      ageBand: createAgeBand,
      ownerAdminId: assignedOwnerId,
      userRoleLabel: resolvedRoleLabel,
      email: createEmail.trim() || undefined,
    });
    if (res.ok) {
      audioService.play('correct');
      setStatusBanner({
        ok: true,
        text: `Created profile "${createName.trim()}" (${getAgeBandLabel(createAgeBand)}) under ${
          assignedOwnerId === MASTER_ADMIN_ID ? 'SUM&SUN' : ownerObj?.orgName ?? adminAccount.orgName
        }.`,
      });
      setShowCreateModal(false);
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to create profile.' });
    }
  };

  const handleResetPinSubmit = async (clearPin: boolean) => {
    if (!pinTarget) return;
    const res = await onResetUserPin(pinTarget.id, clearPin ? null : newPinValue.trim());
    if (res.ok) {
      audioService.play('correct');
      setStatusBanner({
        ok: true,
        text: clearPin
          ? `Removed PIN protection for "${pinTarget.name}".`
          : `Updated PIN for "${pinTarget.name}".`,
      });
      setPinTarget(null);
      setNewPinValue('');
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Failed to update PIN.' });
    }
  };

  const handleSubAdminResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subAdminResetTarget) return;
    const res = await onResetSubAdminPassword(subAdminResetTarget.id, subAdminResetPass);
    if (res.ok) {
      audioService.play('correct');
      setStatusBanner({
        ok: true,
        text: `Updated password for Sub-Admin "${subAdminResetTarget.displayName}" (@${subAdminResetTarget.username}).`,
      });
      setSubAdminResetTarget(null);
      setSubAdminResetPass('');
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to reset Sub-Admin password.' });
    }
  };

  const handleConfirmDeleteSubAdmin = () => {
    if (!subAdminDeleteTarget) return;
    const res = onDeleteSubAdmin(subAdminDeleteTarget.id);
    if (res.ok) {
      audioService.play('click');
      if (orgFilter === subAdminDeleteTarget.id) setOrgFilter('all');
      setStatusBanner({
        ok: true,
        text: `Removed Sub-Admin "${subAdminDeleteTarget.displayName}". Any managed learners were reassigned to SUM&SUN.`,
      });
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to delete Sub-Admin.' });
    }
    setSubAdminDeleteTarget(null);
  };

  const handleCopyHelper = async (text: string, onCopied: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    audioService.play('correct');
    onCopied();
  };

  const handleChangeAdminPassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newAdminPass.trim().length < 6) {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newAdminPass !== confirmAdminPass) {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    const res = await onChangeAdminPassword({
      currentPasscode: currAdminPass,
      newPasscode: newAdminPass,
    });
    if (res.ok) {
      audioService.play('correct');
      setCurrAdminPass('');
      setNewAdminPass('');
      setConfirmAdminPass('');
      setStatusBanner({ ok: true, text: 'Admin password updated securely (SHA-256).' });
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to update Admin password.' });
    }
  };

  const handleRegenerateRecoveryKeyClick = async () => {
    const freshKey = generateAdminRecoveryKey();
    const res = await onRegenerateRecoveryKey(freshKey);
    if (res.ok) {
      audioService.play('correct');
      setRegeneratedKey(freshKey);
      setCopiedRegenKey(false);
      setStatusBanner({
        ok: true,
        text: 'Generated a fresh Master Admin Recovery Key. Copy or download it now — previous keys are invalid.',
      });
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to regenerate Recovery Key.' });
    }
  };

  const handleSaveAdminEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onUpdateAdminEmail(adminEmailInput);
    if (res.ok) {
      audioService.play('correct');
      setStatusBanner({ ok: true, text: 'Contact email updated.' });
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to save contact email.' });
    }
  };

  const handleResolveRequestClick = async (req: PasswordResetRequest) => {
    const targetId =
      selectedProfileByReq[req.id] ??
      (req.profileId && scopedProfileIds.has(req.profileId) ? req.profileId : undefined) ??
      scopedProfiles.find((p) => !p.isGuest)?.id ??
      scopedProfiles[0]?.id;
    if (!targetId) {
      setStatusBanner({ ok: false, text: 'No matching profile available in your group.' });
      return;
    }
    const res = await onResolveResetRequest(req.id, targetId);
    if (res.ok && res.tempPassword && res.profileName) {
      audioService.play('correct');
      setIssuedTempPass({ profileName: res.profileName, tempPassword: res.tempPassword });
      setCopiedTempPass(false);
      setStatusBanner({
        ok: true,
        text: `Issued a temporary password for "${res.profileName}". Copy and share it with the user.`,
      });
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to resolve reset request.' });
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const res = onDeleteProfile(deleteTarget.id);
    if (res.ok) {
      audioService.play('click');
      setStatusBanner({
        ok: true,
        text: `Deleted profile "${deleteTarget.name}" and its session records.`,
      });
      if (reportProfileId === deleteTarget.id) setReportProfileId(null);
      setDeleteTarget(null);
    } else {
      audioService.play('wrong');
      setStatusBanner({ ok: false, text: res.error ?? 'Unable to delete profile.' });
      setDeleteTarget(null);
    }
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = onImportJson(content);
      if (res.ok) {
        audioService.play('correct');
        setStatusBanner({ ok: true, text: t.settings.importSuccess });
      } else {
        audioService.play('wrong');
        setStatusBanner({
          ok: false,
          text: `${t.settings.importErrorPrefix} ${res.error ?? 'Invalid JSON backup.'}`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-canvas text-ink flex flex-col">
      {/* Pinned Admin Top Header (shrink-0) */}
      <header className="no-print shrink-0 z-30 border-b border-indigo-200/80 bg-white/95 backdrop-blur-md pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <BrainGymLogo size="sm" showText />
            {isMasterAdmin ? (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary-700 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white">
                <Crown className="h-3 w-3 text-amber-300" aria-hidden="true" />
                MASTER ADMIN
              </span>
            ) : (
              <span className="inline-flex max-w-[230px] sm:max-w-xs items-center gap-1 rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-white truncate">
                <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {orgMeta.badge} • {adminAccount.orgName}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle compact />
            <span className="hidden md:inline-block rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">
              {adminAccount.displayName} (@{adminAccount.username})
            </span>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onOpenGuide();
              }}
              aria-label={t.onboarding.helpButtonLabel}
              title={t.onboarding.helpButtonLabel}
              className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-slate-50 text-slate-700 hover:text-primary-700"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onSignOut();
              }}
              className="btn-secondary min-h-[48px] px-3.5 py-2 text-xs sm:text-sm"
            >
              <LogOut className="h-4 w-4 text-slate-600" aria-hidden="true" />
              <span className="hidden sm:inline">{t.admin.signOutBtn}</span>
              <span className="sm:hidden">{isHindi ? 'बाहर' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace (Internal Scroll — Zero Outer Window Scroll, Zero Inner Horizontal Overflow) */}
      <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6 lg:px-8 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 animate-page-enter">
        {/* Read-Only Individual Report Drill-In */}
        {reportProfile ? (
          <div className="space-y-4">
            <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 text-xs font-semibold text-indigo-900">
              <span>Read-Only Individual Snapshot · Viewing {reportProfile.name}</span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    downloadUnifiedPdfReport({
                      profile: reportProfile,
                      sessions: scopedSessions.filter((s) => s.profileId === reportProfile.id),
                      iqSessions: scopedIqSessions.filter((s) => s.profileId === reportProfile.id),
                    });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-bold text-white hover:bg-indigo-700 shadow-xs"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download PDF Report</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReportProfileId(null)}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-indigo-300 bg-white px-3.5 text-xs font-bold text-indigo-900 hover:bg-indigo-100"
                >
                  Return to Directory
                </button>
              </div>
            </div>
            <PrintReportView
              profile={reportProfile}
              sessions={scopedSessions.filter((s) => s.profileId === reportProfile.id)}
              iqSessions={scopedIqSessions.filter((s) => s.profileId === reportProfile.id)}
              onClose={() => setReportProfileId(null)}
            />
          </div>
        ) : (
          <>
            {/* Admin Title & Nav Tabs */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end justify-between">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
                  {isMasterAdmin
                    ? isHindi
                      ? 'मास्टर एडमिन कंसोल'
                      : 'Master Admin Console'
                    : isHindi
                      ? `${adminAccount.orgName} कंसोल`
                      : `${adminAccount.orgName} Console`}
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  {isMasterAdmin
                    ? isHindi
                      ? 'सभी शिक्षकों, डॉक्टरों, समूहों और स्वतंत्र छात्रों की संपूर्ण निगरानी।'
                      : 'Global oversight across all Sub-Admins, classes, clinics, and independent learners.'
                    : isHindi
                      ? `${orgMeta.label} डैशबोर्ड · केवल आपके समूह के ${orgMeta.defaultUserTag} यहाँ दिखते हैं।`
                      : `${orgMeta.label} workspace · Strictly isolated to your assigned ${orgMeta.defaultUserTag.toLowerCase()}s.`}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Admin Console sections"
                className="inline-flex flex-wrap rounded-xl border border-border bg-white p-1 shadow-xs"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'overview'}
                  onClick={() => {
                    audioService.play('click');
                    setTab('overview');
                  }}
                  className={`min-h-[48px] rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-bold transition-all ${
                    tab === 'overview'
                      ? 'bg-secondary-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-ink'
                  }`}
                >
                  {isMasterAdmin ? t.admin.tabOverview : isHindi ? 'मेरा समूह और छात्र' : 'My Group & Users'}
                </button>

                {isMasterAdmin && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'subadmins'}
                    onClick={() => {
                      audioService.play('click');
                      setTab('subadmins');
                    }}
                    className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-bold transition-all ${
                      tab === 'subadmins'
                        ? 'bg-secondary-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-ink'
                    }`}
                  >
                    <span>{isHindi ? 'उप-एडमिन' : 'Sub-Admins'}</span>
                    {pendingSubAdmins.length > 0 && (
                      <span
                        data-testid="pending-subadmin-badge"
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-black ${
                          tab === 'subadmins'
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-rose-600 text-white'
                        }`}
                      >
                        {pendingSubAdmins.length}
                      </span>
                    )}
                  </button>
                )}

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'security'}
                  onClick={() => {
                    audioService.play('click');
                    setTab('security');
                  }}
                  className={`inline-flex min-h-[48px] items-center gap-1.5 rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-bold transition-all ${
                    tab === 'security'
                      ? 'bg-secondary-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-ink'
                  }`}
                >
                  <span>{isHindi ? 'सुरक्षा' : 'Security'}</span>
                  {pendingResetRequests.length > 0 && (
                    <span
                      data-testid="pending-reset-badge"
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-black ${
                        tab === 'security'
                          ? 'bg-amber-300 text-slate-950'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {pendingResetRequests.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'system'}
                  onClick={() => {
                    audioService.play('click');
                    setTab('system');
                  }}
                  className={`min-h-[48px] rounded-lg px-3.5 sm:px-4 text-xs sm:text-sm font-bold transition-all ${
                    tab === 'system'
                      ? 'bg-secondary-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-ink'
                  }`}
                >
                  {isMasterAdmin ? t.admin.tabSystem : isHindi ? 'समूह एक्सपोर्ट' : 'Group Export'}
                </button>
              </div>
            </div>

            {/* Master Admin Pending Sub-Admin Approval Banner */}
            {isMasterAdmin && pendingSubAdmins.length > 0 && tab !== 'subadmins' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-indigo-300 bg-indigo-50/90 px-4 py-3.5 text-indigo-950 shadow-xs">
                <div className="flex items-start sm:items-center gap-2.5">
                  <UserCheck
                    className="h-5 w-5 shrink-0 text-indigo-700 mt-0.5 sm:mt-0"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-sm font-extrabold">
                      {isHindi
                        ? `लंबित उप-एडमिन आवेदन (${pendingSubAdmins.length})`
                        : `Sub-Admin Applications Pending (${pendingSubAdmins.length})`}
                    </p>
                    <p className="text-xs text-indigo-900/90">
                      <strong>{pendingSubAdmins[0]!.displayName}</strong> ({pendingSubAdmins[0]!.orgName}){' '}
                      {isHindi
                        ? 'मास्टर एडमिन की मंज़ूरी की प्रतीक्षा में हैं।'
                        : 'is awaiting Master Admin approval.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setTab('subadmins');
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-indigo-600 px-4 text-xs font-extrabold text-white hover:bg-indigo-700"
                >
                  {isHindi ? 'आवेदन देखें →' : 'Review Applications →'}
                </button>
              </div>
            )}

            {/* Prominent Pending Password Reset Requests Alert Banner */}
            {pendingResetRequests.length > 0 && tab !== 'security' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50/90 px-4 py-3.5 text-amber-950 shadow-xs">
                <div className="flex items-start sm:items-center gap-2.5">
                  <BellRing className="h-5 w-5 shrink-0 text-amber-700 mt-0.5 sm:mt-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-extrabold">
                      {isHindi
                        ? `पासवर्ड रीसेट अनुरोध (${pendingResetRequests.length} लंबित)`
                        : `Password Reset Requests (${pendingResetRequests.length} pending)`}
                    </p>
                    <p className="text-xs text-amber-900/90">
                      {isHindi ? (
                        <>
                          नया अनुरोध <strong>{pendingResetRequests[0]!.email}</strong> से। सुरक्षा टैब में अस्थायी पासवर्ड दें।
                        </>
                      ) : (
                        <>
                          Latest request from <strong>{pendingResetRequests[0]!.email}</strong>. Issue a one-time temporary password in Security.
                        </>
                      )}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setTab('security');
                  }}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-amber-600 px-4 text-xs font-extrabold text-white hover:bg-amber-700"
                >
                  {isHindi ? 'अनुरोध देखें →' : 'Review Requests →'}
                </button>
              </div>
            )}

            {statusBanner && (
              <div
                role="status"
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold ${
                  statusBanner.ok
                    ? 'border-teal-200 bg-teal-50 text-teal-800'
                    : 'border-rose-200 bg-rose-50 text-rose-700'
                }`}
              >
                <span>{statusBanner.text}</span>
                <button
                  type="button"
                  onClick={() => setStatusBanner(null)}
                  aria-label="Dismiss notification"
                  className="p-2 hover:opacity-70"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}

            {tab === 'overview' && (
              <>
                {/* Sub-Admin Shareable Join Code Card */}
                {!isMasterAdmin && adminAccount.joinCode && (
                  <section
                    aria-label="Group Join Code"
                    className="rounded-3xl border border-teal-200/90 bg-gradient-to-r from-teal-50/90 via-white to-indigo-50/80 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <p className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-teal-800">
                        <Share2 className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                        <span>
                          {isHindi
                            ? `${orgMeta.defaultUserTag} जॉइन कोड · स्वयं पंजीकरण`
                            : `${orgMeta.defaultUserTag} Join Code · Self-Registration`}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <code
                          data-testid="subadmin-join-code"
                          className="rounded-2xl border-2 border-teal-300 bg-white px-4 py-2 font-mono text-xl sm:text-2xl font-black tracking-[0.18em] tabular-nums text-ink shadow-xs select-all"
                        >
                          {adminAccount.joinCode}
                        </code>
                        <p className="text-xs text-slate-600 max-w-md leading-relaxed">
                          {isHindi ? (
                            <>
                              यह कोड छात्रों को दें ताकि वे नया खाता बनाते समय सीधे{' '}
                              <strong>{adminAccount.orgName}</strong> से जुड़ सकें।
                            </>
                          ) : (
                            <>
                              Share this code so {orgMeta.defaultUserTag.toLowerCase()}s can self-register directly into{' '}
                              <strong>{adminAccount.orgName}</strong> when creating an account or from Settings.
                            </>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyHelper(adminAccount.joinCode!, () => {
                            setCopiedCodeId(adminAccount.id);
                            setStatusBanner({
                              ok: true,
                              text: isHindi
                                ? `जॉइन कोड "${adminAccount.joinCode}" कॉपी हो गया!`
                                : `Copied Join Code "${adminAccount.joinCode}" to clipboard!`,
                            });
                            window.setTimeout(() => setCopiedCodeId(null), 2200);
                          })
                        }
                        className="btn-primary min-h-[48px] px-4 text-xs"
                      >
                        {copiedCodeId === adminAccount.id ? (
                          <Check className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                        <span>
                          {copiedCodeId === adminAccount.id
                            ? isHindi
                              ? 'कॉपी हुआ!'
                              : 'Copied!'
                            : isHindi
                              ? 'कोड कॉपी करें'
                              : 'Copy Code'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const msg = isHindi
                            ? `Brain Gym से जुड़ने के लिए साइन अप करते समय कोड ${adminAccount.joinCode} दर्ज करें`
                            : `Join my Brain Gym group using code ${adminAccount.joinCode} when creating your account.`;
                          void handleCopyHelper(msg, () => {
                            setCopiedInvite(true);
                            setStatusBanner({
                              ok: true,
                              text: isHindi
                                ? 'आमंत्रण संदेश कॉपी हो गया!'
                                : 'Copied ready-to-share invite message to clipboard!',
                            });
                            window.setTimeout(() => setCopiedInvite(false), 2200);
                          });
                        }}
                        className="btn-secondary min-h-[48px] px-4 text-xs"
                      >
                        {copiedInvite ? (
                          <Check className="h-4 w-4 text-teal-700" aria-hidden="true" />
                        ) : (
                          <Share2 className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                        )}
                        <span>
                          {copiedInvite
                            ? isHindi
                              ? 'संदेश कॉपी हुआ!'
                              : 'Invite Copied!'
                            : isHindi
                              ? 'आमंत्रण संदेश कॉपी करें'
                              : 'Copy Invite Message'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          audioService.play('click');
                          setRegenCodeTarget(adminAccount);
                        }}
                        className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-950 hover:bg-amber-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isHindi ? 'नया कोड बनाएं' : 'Regenerate Code'}</span>
                      </button>
                    </div>
                  </section>
                )}

                {/* 1. Accurate Dual-Lab Overview KPI Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                  {isMasterAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        setTab('subadmins');
                      }}
                      className="bg-card p-4 text-left hover:border-indigo-300 transition-colors"
                    >
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                        <Building2 className="h-3.5 w-3.5 text-secondary-600" aria-hidden="true" />
                        {isHindi ? 'उप-एडमिन और संस्थाएं' : 'Sub-Admins & Orgs'}
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-ink">
                        {subAdmins.length}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {isHindi
                          ? `${approvedSubAdmins.length} स्वीकृत · `
                          : `${approvedSubAdmins.length} approved · `}
                        <span
                          className={
                            pendingSubAdmins.length > 0 ? 'font-bold text-rose-600' : ''
                          }
                        >
                          {isHindi ? `${pendingSubAdmins.length} लंबित` : `${pendingSubAdmins.length} pending`}
                        </span>
                      </p>
                    </button>
                  ) : (
                    <div className="bg-card p-4">
                      <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                        <Users className="h-3.5 w-3.5 text-secondary-600" aria-hidden="true" />
                        {isHindi ? 'समूह के उपयोगकर्ता' : 'Group Users'}
                      </p>
                      <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-ink">
                        {stats.totalUsers}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {adminAccount.orgName}
                        {stats.kidsCount > 0 ? (isHindi ? ` · ${stats.kidsCount} बच्चे` : ` · ${stats.kidsCount} kids`) : ''}
                      </p>
                    </div>
                  )}

                  <div className="bg-card p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      {isMasterAdmin ? (
                        <Users className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                      ) : (
                        <Activity className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                      )}
                      {isMasterAdmin ? (isHindi ? 'कुल उपयोगकर्ता' : 'Total Users (All Groups)') : t.admin.kpiActiveWeek}
                    </p>
                    <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-primary-700">
                      {isMasterAdmin ? stats.totalUsers : stats.activeThisWeek}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isMasterAdmin
                        ? isHindi
                          ? `${stats.registeredCount} पंजीकृत · ${stats.guestCount} मेहमान · ${stats.activeThisWeek} सक्रिय`
                          : `${stats.registeredCount} registered · ${stats.guestCount} guest · ${stats.activeThisWeek} active 7d`
                        : isHindi
                          ? 'पिछले 7 दिनों में सक्रिय'
                          : 'Cognitive or IQ in last 7d'}
                    </p>
                  </div>

                  <div className="bg-card p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <BarChart3 className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />
                      {isMasterAdmin ? t.admin.kpiSessions : isHindi ? 'समूह अभ्यास' : 'Group Sessions'}
                    </p>
                    <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-ink">
                      {stats.totalSessions}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {stats.cogSessionsCount} {t.homeHub.cognitiveTileTitle} · {stats.iqSessionsCount} {t.homeHub.iqTileTitle}
                    </p>
                  </div>

                  <div className="bg-card p-4">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                      <CheckCircle2 className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
                      {isMasterAdmin ? t.admin.kpiAvgAccuracy : isHindi ? 'समूह औसत सटीकता' : 'Group Avg Accuracy'}
                    </p>
                    <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-secondary-700">
                      {stats.avgAccuracy !== null ? `${stats.avgAccuracy}%` : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isHindi
                        ? isMasterAdmin
                          ? 'सभी समूहों का संयुक्त औसत'
                          : 'दोनों लैब का संयुक्त औसत'
                        : isMasterAdmin
                          ? 'Combined across all groups'
                          : 'Combined across both labs'}
                    </p>
                  </div>
                </div>

                {/* 2. Top Champions Highlight Bar (Global for Master Admin / Group-Scoped for Sub-Admin) */}
                <section
                  aria-label={isMasterAdmin ? 'Global Top Champions' : 'Group Top Champions'}
                  className="grid gap-3.5 md:grid-cols-2 min-w-0"
                >
                  {/* Cognitive Lab Champion */}
                  <div
                    className={`min-w-0 overflow-hidden rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-3 ${
                      topChampions.cognitive?.isGoldGrandmaster
                        ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50/90 to-amber-50'
                        : 'border-primary-200/80 bg-white shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                          topChampions.cognitive?.isGoldGrandmaster
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'bg-primary-100 text-primary-700'
                        }`}
                      >
                        {topChampions.cognitive?.isGoldGrandmaster ? (
                          <Crown className="h-6 w-6" aria-hidden="true" />
                        ) : (
                          <Brain className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-primary-800">
                          <Trophy className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                          <span>
                            {isHindi
                              ? isMasterAdmin
                                ? '#1 शीर्ष दिमागी लैब चैंपियन'
                                : '#1 समूह दिमागी लैब चैंपियन'
                              : topChampions.cognitive && topChampions.cognitive.names.length > 1
                                ? `Tied ${isMasterAdmin ? 'Global' : 'Group'} Cognitive Champions (${topChampions.cognitive.names.length})`
                                : `#1 ${isMasterAdmin ? 'Global' : 'Group'} Cognitive Champion`}
                          </span>
                        </p>
                        <p className="mt-0.5 text-sm sm:text-base font-extrabold text-ink truncate">
                          {topChampions.cognitive
                            ? topChampions.cognitive.names.join(' & ')
                            : isHindi
                              ? 'अभी तक दिमागी लैब सत्र नहीं'
                              : 'No Cognitive Lab sessions yet'}
                        </p>
                        {topChampions.cognitive && (
                          <p className="font-mono text-xs font-semibold tabular-nums text-slate-600">
                            {topChampions.cognitive.extraLabel}
                          </p>
                        )}
                      </div>
                    </div>
                    {topChampions.cognitive?.isGoldGrandmaster && (
                      <span className="shrink-0 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-950">
                        {isHindi ? 'गोल्ड L10' : 'Gold L10'}
                      </span>
                    )}
                  </div>

                  {/* IQ Lab Champion */}
                  <div
                    className={`min-w-0 overflow-hidden rounded-2xl border p-4 sm:p-5 flex items-center justify-between gap-3 ${
                      topChampions.iq?.isGoldGrandmaster
                        ? 'border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50/90 to-amber-50'
                        : 'border-secondary-200/80 bg-white shadow-xs'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                          topChampions.iq?.isGoldGrandmaster
                            ? 'bg-amber-400 text-slate-950 shadow-sm'
                            : 'bg-secondary-100 text-secondary-700'
                        }`}
                      >
                        {topChampions.iq?.isGoldGrandmaster ? (
                          <Crown className="h-6 w-6" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-5 w-5" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-secondary-800">
                          <Trophy className="h-3.5 w-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                          <span>
                            {isHindi
                              ? isMasterAdmin
                                ? '#1 शीर्ष IQ लैब चैंपियन'
                                : '#1 समूह IQ लैब चैंपियन'
                              : topChampions.iq && topChampions.iq.names.length > 1
                                ? `Tied ${isMasterAdmin ? 'Global' : 'Group'} IQ Champions (${topChampions.iq.names.length})`
                                : `#1 ${isMasterAdmin ? 'Global' : 'Group'} IQ Lab Champion`}
                          </span>
                        </p>
                        <p className="mt-0.5 text-sm sm:text-base font-extrabold text-ink truncate">
                          {topChampions.iq
                            ? topChampions.iq.names.join(' & ')
                            : isHindi
                              ? 'अभी तक IQ लैब सत्र नहीं'
                              : 'No IQ Lab sessions yet'}
                        </p>
                        {topChampions.iq && (
                          <p className="font-mono text-xs font-semibold tabular-nums text-slate-600 truncate">
                            {topChampions.iq.extraLabel}
                          </p>
                        )}
                      </div>
                    </div>
                    {topChampions.iq?.isGoldGrandmaster && (
                      <span className="shrink-0 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-950">
                        {isHindi ? 'गोल्ड L10' : 'Gold L10'}
                      </span>
                    )}
                  </div>
                </section>

                {/* 3. User Directory with Search / Org Filter / Type Filter / Sort */}
                <section className="bg-card p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-ink">
                        {isMasterAdmin
                          ? t.admin.directoryTitle
                          : isHindi
                            ? `${adminAccount.orgName} — ${orgMeta.defaultUserTag} सूची`
                            : `${adminAccount.orgName} — ${orgMeta.defaultUserTag} Directory`}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isHindi
                          ? `${scopedProfiles.length} में से ${visibleRows.length} प्रोफ़ाइल दिख रही हैं।`
                          : `Showing ${visibleRows.length} of ${scopedProfiles.length} ${
                              isMasterAdmin ? 'total local profiles' : 'profiles assigned to your group'
                            }.`}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="btn-primary min-h-[48px] px-4 py-2 text-sm"
                    >
                      <UserPlus className="h-4 w-4" aria-hidden="true" />
                      {isMasterAdmin
                        ? t.admin.createUserBtn
                        : isHindi
                          ? `${orgMeta.defaultUserTag} जोड़ें`
                          : `Add ${orgMeta.defaultUserTag}`}
                    </button>
                  </div>

                  {/* Search / Org / Filter / Sort Toolbar (Zero Native <select>) */}
                  <div className="grid gap-2.5 sm:grid-cols-12">
                    <div className={`relative ${isMasterAdmin ? 'sm:col-span-4' : 'sm:col-span-5'}`}>
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={isHindi ? 'नाम, ईमेल या आयु वर्ग से खोजें…' : 'Search by name, email, or age band…'}
                        aria-label={isHindi ? 'प्रोफ़ाइल खोजें' : 'Search profiles'}
                        className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-ink placeholder:text-slate-400 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
                      />
                    </div>

                    {isMasterAdmin && (
                      <div className="sm:col-span-3">
                        <CustomDropdown<string>
                          ariaLabel={isHindi ? 'संस्था या उप-एडमिन से फ़िल्टर करें' : 'Filter profiles by organization or sub-admin'}
                          value={orgFilter}
                          options={orgFilterOptions}
                          onChange={(v) => setOrgFilter(v)}
                          accent="indigo"
                        />
                      </div>
                    )}

                    <div className={isMasterAdmin ? 'sm:col-span-2' : 'sm:col-span-3'}>
                      <CustomDropdown<DirectoryFilter>
                        ariaLabel={isHindi ? 'प्रकार से फ़िल्टर करें' : 'Filter profiles by type'}
                        value={dirFilter}
                        options={[
                          { value: 'all', label: isHindi ? 'सभी प्रकार' : 'All Types' },
                          { value: 'registered', label: isHindi ? 'पंजीकृत' : 'Registered' },
                          { value: 'guest', label: isHindi ? 'मेहमान' : 'Guests' },
                          { value: 'kids', label: isHindi ? 'बच्चे (8–15)' : 'Kids (8–15)' },
                          { value: 'grandmaster', label: isHindi ? 'गोल्ड L10' : 'Gold L10' },
                        ]}
                        onChange={(v) => setDirFilter(v)}
                        accent="indigo"
                      />
                    </div>

                    <div className={isMasterAdmin ? 'sm:col-span-3' : 'sm:col-span-4'}>
                      <CustomDropdown<DirectorySort>
                        ariaLabel={isHindi ? 'क्रमबद्ध करें' : 'Sort profiles'}
                        value={dirSort}
                        options={[
                          { value: 'recent', label: isHindi ? 'क्रम: नवीनतम' : 'Sort: Most Recent' },
                          { value: 'cog-score', label: isHindi ? 'क्रम: शीर्ष दिमागी स्कोर' : 'Sort: Top Cog. Score' },
                          { value: 'iq-score', label: isHindi ? 'क्रम: शीर्ष IQ स्कोर' : 'Sort: Top IQ Score' },
                          { value: 'sessions', label: isHindi ? 'क्रम: सर्वाधिक सत्र' : 'Sort: Most Sessions' },
                          { value: 'name', label: isHindi ? 'क्रम: नाम (A–Z)' : 'Sort: Name (A–Z)' },
                        ]}
                        onChange={(v) => setDirSort(v)}
                        accent="teal"
                      />
                    </div>
                  </div>

                  {visibleRows.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center space-y-2">
                      <p className="text-sm font-semibold text-slate-600">
                        {scopedProfiles.length === 0
                          ? `No ${orgMeta.defaultUserTag.toLowerCase()}s added to ${adminAccount.orgName} yet.`
                          : 'No profiles match the current search or filter criteria.'}
                      </p>
                      {scopedProfiles.length === 0 && (
                        <button
                          type="button"
                          onClick={openCreateModal}
                          className="btn-primary inline-flex min-h-[44px] text-xs"
                        >
                          <UserPlus className="h-4 w-4" aria-hidden="true" />
                          Create Your First {orgMeta.defaultUserTag}
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      {/* Mobile Stacked Card Layout (< md) */}
                      <div className="space-y-3 md:hidden">
                        {visibleRows.map((row) => {
                          const {
                            profile,
                            ownerLabel,
                            sessionCount,
                            iqSessionCount,
                            latestIqBand,
                            lastActive,
                            combinedAvgAcc,
                            cogTopLevel,
                            tierBadge,
                          } = row;
                          const kids = isKidsAgeBand(profile.ageBand);
                          return (
                            <article
                              key={profile.id}
                              className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-4 space-y-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-200 font-bold text-xs text-slate-700 uppercase">
                                    {profile.name.slice(0, 2)}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="font-bold text-ink truncate">{profile.name}</p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                          profile.isGuest
                                            ? 'bg-amber-100 text-amber-800'
                                            : 'bg-slate-200/70 text-slate-700'
                                        }`}
                                      >
                                        {profile.isGuest ? 'Guest' : profile.roleTag}
                                      </span>
                                      {isMasterAdmin && (
                                        <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-800 truncate max-w-[160px]">
                                          {ownerLabel}
                                        </span>
                                      )}
                                      {kids && (
                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                          <Smile className="h-2.5 w-2.5" aria-hidden="true" />
                                          Kids 8–15
                                        </span>
                                      )}
                                      {profile.pinHash && (
                                        <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                          PIN
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                <span
                                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${tierBadge.badgeCls}`}
                                >
                                  {tierBadge.tone === 'gold' ? (
                                    <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                                  ) : (
                                    <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                                  )}
                                  {tierBadge.label}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                                    Age Band · Active
                                  </p>
                                  <p className="mt-0.5 font-semibold text-ink truncate">
                                    {getAgeBandLabel(profile.ageBand)}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {formatRelativeDate(lastActive, locale)}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                                    Baseline · Acc
                                  </p>
                                  <p className="mt-0.5 font-mono font-bold text-primary-700">
                                    {profile.baselineLockedAt ? 'Locked' : `${Math.min(3, sessionCount)}/3`}
                                  </p>
                                  <p className="text-[11px] text-slate-500 tabular-nums">
                                    {combinedAvgAcc !== null ? `Avg Acc: ${combinedAvgAcc}%` : 'No telemetry'}
                                  </p>
                                </div>
                                <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                                    Cognitive Lab
                                  </p>
                                  <p className="mt-0.5 font-mono font-bold text-ink tabular-nums">
                                    {sessionCount} runs · L{cogTopLevel}/10
                                  </p>
                                </div>
                                <div className="rounded-xl bg-white border border-slate-200/70 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase text-slate-500">
                                    IQ Lab
                                  </p>
                                  <p className="mt-0.5 font-mono font-bold text-secondary-800 tabular-nums">
                                    {latestIqBand ? `${latestIqBand} (${iqSessionCount})` : `— (${iqSessionCount})`}
                                  </p>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    audioService.play('click');
                                    setReportProfileId(profile.id);
                                  }}
                                  className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-primary-200 bg-primary-50 px-2 text-xs font-bold text-primary-800 hover:bg-primary-100"
                                >
                                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>Report</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    audioService.play('click');
                                    setPinTarget(profile);
                                    setNewPinValue('');
                                  }}
                                  className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                  <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>PIN</span>
                                </button>
                                {profiles.length > 1 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audioService.play('click');
                                      setDeleteTarget(profile);
                                    }}
                                    className="inline-flex min-h-[48px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>Delete</span>
                                  </button>
                                ) : (
                                  <div />
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>

                      {/* Desktop Table Layout (>= md) */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="border-b border-border text-xs font-bold uppercase text-slate-500">
                            <tr>
                              <th className="py-2.5 pr-4">{isHindi ? 'प्रोफ़ाइल और आयु वर्ग' : 'Profile & Age Band'}</th>
                              <th className="py-2.5 pr-4">{isHindi ? 'स्तर बैज' : 'Tier'}</th>
                              <th className="py-2.5 pr-4">{isHindi ? 'आखिरी गतिविधि' : 'Last Active'}</th>
                              <th className="py-2.5 pr-4">{isHindi ? 'बेसलाइन' : 'Baseline'}</th>
                              <th className="py-2.5 pr-4">{isHindi ? 'IQ बैंड (सत्र)' : 'IQ Band (Runs)'}</th>
                              <th className="py-2.5 pr-4 text-right">{isHindi ? 'दिमागी लैब' : 'Cog. Lab'}</th>
                              <th className="py-2.5 text-right">{isHindi ? 'कार्रवाई' : 'Actions'}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {visibleRows.map((row) => {
                              const {
                                profile,
                                ownerLabel,
                                sessionCount,
                                iqSessionCount,
                                latestIqBand,
                                lastActive,
                                combinedAvgAcc,
                                cogTopLevel,
                                tierBadge,
                              } = row;
                              const kids = isKidsAgeBand(profile.ageBand);
                              return (
                                <tr key={profile.id} className="hover:bg-slate-50/70">
                                  <td className="py-3 pr-4">
                                    <div className="flex items-center gap-2.5">
                                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 font-bold text-xs text-slate-700 uppercase">
                                        {profile.name.slice(0, 2)}
                                      </span>
                                      <div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-bold text-ink">{profile.name}</span>
                                          <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                              profile.isGuest
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'bg-slate-100 text-slate-700'
                                            }`}
                                          >
                                            {profile.isGuest ? (isHindi ? 'मेहमान' : 'Guest') : profile.roleTag}
                                          </span>
                                          {isMasterAdmin && (
                                            <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                                              {ownerLabel}
                                            </span>
                                          )}
                                          {kids ? (
                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-extrabold text-amber-900">
                                              <Smile className="h-2.5 w-2.5" aria-hidden="true" />
                                              {isHindi ? 'बच्चे (8–15)' : 'Kids (8–15)'}
                                            </span>
                                          ) : (
                                            <span className="rounded-full bg-slate-50 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                              {profile.ageBand ?? '18-50'}
                                            </span>
                                          )}
                                          {profile.pinHash && (
                                            <span
                                              title="PIN Protected"
                                              className="inline-flex items-center gap-0.5 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700"
                                            >
                                              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                              {isHindi ? 'पिन' : 'PIN'}
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                          {profile.email ? `${profile.email} · ` : ''}
                                          {combinedAvgAcc !== null
                                            ? isHindi
                                              ? `औसत सटीकता: ${combinedAvgAcc}%`
                                              : `Mean Acc: ${combinedAvgAcc}%`
                                            : isHindi
                                              ? 'अभी कोई सत्र नहीं'
                                              : 'No telemetry yet'}
                                        </p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3 pr-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-extrabold ${tierBadge.badgeCls}`}
                                    >
                                      {tierBadge.tone === 'gold' ? (
                                        <Crown className="h-3 w-3 text-amber-600" aria-hidden="true" />
                                      ) : (
                                        <Star className="h-3 w-3 fill-current" aria-hidden="true" />
                                      )}
                                      {tierBadge.label}
                                    </span>
                                  </td>
                                  <td className="py-3 pr-4 text-xs text-slate-600 whitespace-nowrap">
                                    {formatRelativeDate(lastActive, locale)}
                                  </td>
                                  <td className="py-3 pr-4 whitespace-nowrap">
                                    <span
                                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                        profile.baselineLockedAt
                                          ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {profile.baselineLockedAt
                                        ? isHindi
                                          ? 'तय'
                                          : 'Locked'
                                        : `${Math.min(3, sessionCount)}/3`}
                                    </span>
                                  </td>
                                  <td className="py-3 pr-4 whitespace-nowrap">
                                    {latestIqBand ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary-50 border border-secondary-200 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-secondary-800">
                                        {latestIqBand} ({iqSessionCount})
                                      </span>
                                    ) : (
                                      <span className="font-mono text-xs text-slate-400">
                                        — ({iqSessionCount})
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-3 pr-4 text-right font-mono text-xs font-bold tabular-nums text-ink whitespace-nowrap">
                                    {sessionCount} · L{cogTopLevel}
                                  </td>
                                  <td className="py-3 text-right whitespace-nowrap">
                                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioService.play('click');
                                          setReportProfileId(profile.id);
                                        }}
                                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-primary-200 bg-primary-50 px-3 text-xs font-bold text-primary-800 hover:bg-primary-100"
                                      >
                                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t.admin.viewReportBtn}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audioService.play('click');
                                          setPinTarget(profile);
                                          setNewPinValue('');
                                        }}
                                        className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                      >
                                        <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t.admin.resetPinBtn}
                                      </button>
                                      {profiles.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            audioService.play('click');
                                            setDeleteTarget(profile);
                                          }}
                                          className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                        >
                                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                          {t.admin.deleteBtn}
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </section>
              </>
            )}

            {/* MASTER ADMIN ONLY: Sub-Admin Approvals & Directory Tab */}
            {tab === 'subadmins' && isMasterAdmin && (
              <section className="bg-card p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-ink">
                      {isHindi ? 'उप-एडमिन स्वीकृति और निर्देशिका' : 'Sub-Admin Approvals & Directory'}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {isHindi
                        ? 'शिक्षकों, डॉक्टरों, कोच और संस्था एडमिन को स्वीकृत, निलंबित या पासवर्ड रीसेट करें।'
                        : 'Approve, suspend, reset passwords, or inspect managed users for Teachers, Doctors, Coaches, and Organization Admins.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-3 py-1 text-amber-900">
                      {pendingSubAdmins.length} {isHindi ? 'लंबित' : 'Pending'}
                    </span>
                    <span className="rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-teal-800">
                      {approvedSubAdmins.length} {isHindi ? 'स्वीकृत' : 'Approved'}
                    </span>
                  </div>
                </div>

                {/* Permanent Master Admin Anchor Card */}
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary-700 text-amber-300">
                      <Crown className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-ink">{adminAccount.displayName}</span>
                        <span className="rounded-full bg-secondary-700 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          {isHindi ? 'स्थायी मास्टर एडमिन' : 'Permanent Master Admin'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        @{adminAccount.username} ·{' '}
                        {isHindi
                          ? 'इसे हटाया या निलंबित नहीं किया जा सकता'
                          : 'Cannot be deleted, suspended, or demoted'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-indigo-800 tabular-nums">
                    {
                      profiles.filter((p) => (p.ownerAdminId ?? MASTER_ADMIN_ID) === MASTER_ADMIN_ID)
                        .length
                    }{' '}
                    {isHindi ? 'सीधे उपयोगकर्ता' : 'direct users'}
                  </span>
                </div>

                {subAdmins.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center space-y-1.5">
                    <p className="text-sm font-bold text-slate-700">
                      {isHindi ? 'अभी कोई उप-एडमिन आवेदन नहीं है' : 'No Sub-Admin applications yet'}
                    </p>
                    <p className="text-xs text-slate-500">
                      {isHindi
                        ? 'शिक्षक, डॉक्टर या कोच #admin स्क्रीन से आवेदन कर सकते हैं।'
                        : 'Teachers, Doctors, or Coaches can apply from the “Apply as Teacher / Org” tab on the #admin screen.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {subAdmins.map((sub) => {
                      const meta = getOrgTypeMeta(sub.orgType, locale);
                      const managedCount = profiles.filter((p) => p.ownerAdminId === sub.id).length;
                      return (
                        <article
                          key={sub.id}
                          className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
                            sub.status === 'pending'
                              ? 'border-amber-300 bg-amber-50/40'
                              : sub.status === 'suspended'
                              ? 'border-rose-200 bg-rose-50/30'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-ink">
                                  {sub.displayName}
                                </h3>
                                <span className="font-mono text-xs text-slate-500">
                                  @{sub.username}
                                </span>
                                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-800">
                                  {meta.badge}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                                    sub.status === 'approved'
                                      ? 'bg-teal-100 text-teal-800'
                                      : sub.status === 'pending'
                                      ? 'bg-amber-200 text-amber-950'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {sub.status === 'pending' && (
                                    <Clock className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  {sub.status === 'approved'
                                    ? isHindi
                                      ? 'स्वीकृत'
                                      : 'Approved'
                                    : sub.status === 'pending'
                                    ? isHindi
                                      ? 'स्वीकृति लंबित'
                                      : 'Pending Approval'
                                    : isHindi
                                      ? 'निलंबित'
                                      : 'Suspended'}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-slate-700">
                                {sub.orgName}
                                {sub.email ? ` · ${sub.email}` : ''}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {isHindi ? 'आवेदन:' : 'Applied'} {formatRelativeDate(sub.createdAt, locale)} ·{' '}
                                <strong className="text-slate-700 tabular-nums">
                                  {isHindi
                                    ? `${managedCount} जुड़े उपयोगकर्ता`
                                    : `${managedCount} managed ${managedCount === 1 ? 'user' : 'users'}`}
                                </strong>
                              </p>
                              {sub.joinCode && (
                                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                  <span
                                    data-testid={`master-subadmin-code-${sub.username}`}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-black tracking-wider tabular-nums ${
                                      sub.status === 'approved'
                                        ? 'border-teal-300 bg-teal-50 text-teal-900'
                                        : 'border-slate-200 bg-slate-100 text-slate-500 line-through'
                                    }`}
                                  >
                                    {isHindi ? 'जुड़ने का कोड:' : 'Join Code:'} {sub.joinCode}
                                  </span>
                                  {sub.status === 'approved' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleCopyHelper(sub.joinCode!, () => {
                                          setCopiedCodeId(sub.id);
                                          setStatusBanner({
                                            ok: true,
                                            text: isHindi
                                              ? `${sub.displayName} का कोड "${sub.joinCode}" कॉपी हो गया!`
                                              : `Copied ${sub.displayName}'s Join Code "${sub.joinCode}"!`,
                                          });
                                          window.setTimeout(() => setCopiedCodeId(null), 2000);
                                        })
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                                    >
                                      {copiedCodeId === sub.id ? (
                                        <Check className="h-3 w-3 text-teal-700" aria-hidden="true" />
                                      ) : (
                                        <Copy className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      <span>
                                        {copiedCodeId === sub.id
                                          ? isHindi
                                            ? 'कॉपी हुआ!'
                                            : 'Copied!'
                                          : isHindi
                                            ? 'कॉपी'
                                            : 'Copy'}
                                      </span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] font-semibold text-rose-700">
                                      {isHindi ? 'निलंबित होने के कारण बंद' : 'Inactive while suspended'}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {sub.status === 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onApproveSubAdmin(sub.id);
                                    if (res.ok) {
                                      audioService.play('correct');
                                      setStatusBanner({
                                        ok: true,
                                        text: isHindi
                                          ? `उप-एडमिन "${sub.displayName}" (${sub.orgName}) स्वीकृत।${
                                              res.joinCode ? ` कोड: ${res.joinCode}` : ''
                                            }`
                                          : `Approved Sub-Admin "${sub.displayName}" (${sub.orgName}).${
                                              res.joinCode ? ` Join Code: ${res.joinCode}` : ''
                                            }`,
                                      });
                                    } else {
                                      audioService.play('wrong');
                                      setStatusBanner({
                                        ok: false,
                                        text: res.error ?? (isHindi ? 'स्वीकृत करने में त्रुटि।' : 'Failed to approve Sub-Admin.'),
                                      });
                                    }
                                  }}
                                  className="btn-primary min-h-[44px] px-4 text-xs"
                                >
                                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                                  {isHindi ? 'स्वीकृत करें' : 'Approve'}
                                </button>
                              )}

                              {sub.status !== 'pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audioService.play('click');
                                      setOrgFilter(sub.id);
                                      setTab('overview');
                                    }}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 text-xs font-bold text-indigo-800 hover:bg-indigo-100"
                                  >
                                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                    {isHindi ? `उपयोगकर्ता देखें (${managedCount})` : `View Managed Users (${managedCount})`}
                                  </button>

                                  {sub.status === 'approved' && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        audioService.play('click');
                                        setRegenCodeTarget(sub);
                                      }}
                                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 text-xs font-bold text-teal-800 hover:bg-teal-100"
                                    >
                                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                      {isHindi ? 'नया कोड बनाएं' : 'Regenerate Code'}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      audioService.play('click');
                                      setSubAdminResetTarget(sub);
                                      setSubAdminResetPass('');
                                    }}
                                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                  >
                                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                                    {isHindi ? 'पासवर्ड रीसेट' : 'Reset Password'}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      const res = onToggleSuspendSubAdmin(sub.id);
                                      if (res.ok) {
                                        audioService.play('click');
                                        setStatusBanner({
                                          ok: true,
                                          text:
                                            sub.status === 'suspended'
                                              ? isHindi
                                                ? `उप-एडमिन "${sub.displayName}" पुनः सक्रिय हो गए।`
                                                : `Reactivated Sub-Admin "${sub.displayName}".`
                                              : isHindi
                                                ? `उप-एडमिन "${sub.displayName}" निलंबित। लॉग इन तुरंत बंद हो गया।`
                                                : `Suspended Sub-Admin "${sub.displayName}". Login access is blocked immediately.`,
                                        });
                                      } else {
                                        audioService.play('wrong');
                                        setStatusBanner({
                                          ok: false,
                                          text: res.error ?? (isHindi ? 'स्थिति अपडेट करने में त्रुटि।' : 'Failed to update status.'),
                                        });
                                      }
                                    }}
                                    className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${
                                      sub.status === 'suspended'
                                        ? 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                                        : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                    }`}
                                  >
                                    <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                    {sub.status === 'suspended'
                                      ? isHindi
                                        ? 'पुनः सक्रिय करें'
                                        : 'Reactivate'
                                      : isHindi
                                        ? 'निलंबित करें'
                                        : 'Suspend'}
                                  </button>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  audioService.play('click');
                                  setSubAdminDeleteTarget(sub);
                                }}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                {sub.status === 'pending'
                                  ? isHindi
                                    ? 'अस्वीकार / हटाएं'
                                    : 'Reject / Delete'
                                  : t.admin.deleteBtn}
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {tab === 'security' && (
              <div className="space-y-6">
                {/* 1. User Password Reset Requests Panel (Scoped for Sub-Admin, Global for Master Admin) */}
                <section className="bg-card p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                        <BellRing className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-ink">
                          Password Reset Requests
                        </h2>
                        <p className="text-xs text-slate-500">
                          {isMasterAdmin
                            ? 'Offline user reset requests logged across all organizations.'
                            : `Offline reset requests from ${orgMeta.defaultUserTag.toLowerCase()}s assigned to ${adminAccount.orgName}.`}
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full bg-amber-100 border border-amber-300 px-3 py-1 font-mono text-xs font-extrabold text-amber-900">
                      {pendingResetRequests.length} Pending
                    </span>
                  </div>

                  {/* One-Time Temporary Password Display Callout */}
                  {issuedTempPass && (
                    <div
                      role="status"
                      className="rounded-2xl border-2 border-teal-300 bg-teal-50/80 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-teal-900">
                          Temporary Password Issued for {issuedTempPass.profileName}
                        </p>
                        <button
                          type="button"
                          onClick={() => setIssuedTempPass(null)}
                          aria-label="Dismiss temporary password"
                          className="text-teal-800 hover:opacity-70 p-1"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <code
                          data-testid="issued-temp-password"
                          className="rounded-xl border border-teal-300 bg-white px-4 py-2 font-mono text-base font-black tracking-wider text-ink select-all"
                        >
                          {issuedTempPass.tempPassword}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyHelper(issuedTempPass.tempPassword, () => {
                              setCopiedTempPass(true);
                              window.setTimeout(() => setCopiedTempPass(false), 2000);
                            })
                          }
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-xs font-bold text-white hover:bg-teal-800"
                        >
                          {copiedTempPass ? (
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{copiedTempPass ? 'Copied!' : 'Copy Temp Password'}</span>
                        </button>
                      </div>
                      <p className="text-[11px] text-teal-900/90">
                        Shown once only (stored locally as a salted SHA-256 hash). Share this temporary password directly with the user.
                      </p>
                    </div>
                  )}

                  {pendingResetRequests.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center text-sm text-slate-500">
                      No pending password reset requests{isMasterAdmin ? '.' : ' for your group.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {pendingResetRequests.map((req) => {
                        const defaultTargetId =
                          selectedProfileByReq[req.id] ??
                          (req.profileId && scopedProfileIds.has(req.profileId)
                            ? req.profileId
                            : undefined) ??
                          scopedProfiles.find((p) => !p.isGuest)?.id ??
                          scopedProfiles[0]?.id ??
                          '';
                        return (
                          <div
                            key={req.id}
                            className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="text-sm font-extrabold text-ink">{req.email}</p>
                                <p className="text-xs text-slate-600">
                                  {isHindi ? 'अनुरोध:' : 'Requested'} {formatRelativeDate(req.requestedAt, locale)}
                                  {req.profileName &&
                                  (isMasterAdmin ||
                                    (req.profileId && scopedProfileIds.has(req.profileId)))
                                    ? ` · Auto-matched: ${req.profileName}`
                                    : ''}
                                </p>
                                {req.note && (
                                  <p className="mt-1 rounded-lg bg-white/80 border border-amber-200/70 px-2.5 py-1 text-xs text-slate-700">
                                    Note: &ldquo;{req.note}&rdquo;
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                              <div className="sm:w-64">
                                <CustomDropdown
                                  ariaLabel={`Select user profile for ${req.email}`}
                                  value={defaultTargetId}
                                  options={scopedProfiles.map((p) => ({
                                    value: p.id,
                                    label: `${p.name} (${p.roleTag})`,
                                  }))}
                                  onChange={(nextId) =>
                                    setSelectedProfileByReq((prev) => ({
                                      ...prev,
                                      [req.id]: nextId,
                                    }))
                                  }
                                  accent="indigo"
                                />
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleResolveRequestClick(req)}
                                  className="btn-primary min-h-[48px] px-4 text-xs"
                                >
                                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                                  <span>Set Temporary Password</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    audioService.play('click');
                                    const res = onDismissResetRequest(req.id);
                                    if (res.ok) {
                                      setStatusBanner({
                                        ok: true,
                                        text: `Dismissed reset request from "${req.email}".`,
                                      });
                                    }
                                  }}
                                  className="btn-secondary min-h-[48px] px-4 text-xs"
                                >
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* 2. Change Password + Recovery Key (Master Only) + Contact Email */}
                <div className="grid gap-5 lg:grid-cols-2">
                  {/* Change Admin Password */}
                  <section className="bg-card p-5 sm:p-6 space-y-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
                        <Lock className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <h2 className="text-lg font-bold text-ink">
                          Change {isMasterAdmin ? 'Master Admin' : 'Sub-Admin'} Password
                        </h2>
                        <p className="text-xs text-slate-500">
                          Hashed locally with Web Crypto SHA-256 + unique salt.
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleChangeAdminPassSubmit} className="space-y-3">
                      <div className="space-y-1">
                        <label htmlFor="adm-curr-pass" className="text-xs font-bold text-slate-600">
                          Current Password
                        </label>
                        <input
                          id="adm-curr-pass"
                          type="password"
                          required
                          value={currAdminPass}
                          onChange={(e) => setCurrAdminPass(e.target.value)}
                          autoComplete="current-password"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="adm-new-pass" className="text-xs font-bold text-slate-600">
                          New Password (min 6 chars)
                        </label>
                        <input
                          id="adm-new-pass"
                          type="password"
                          required
                          minLength={6}
                          value={newAdminPass}
                          onChange={(e) => setNewAdminPass(e.target.value)}
                          autoComplete="new-password"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label htmlFor="adm-confirm-pass" className="text-xs font-bold text-slate-600">
                          Confirm New Password
                        </label>
                        <input
                          id="adm-confirm-pass"
                          type="password"
                          required
                          minLength={6}
                          value={confirmAdminPass}
                          onChange={(e) => setConfirmAdminPass(e.target.value)}
                          autoComplete="new-password"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3.5 text-sm"
                        />
                      </div>
                      <button type="submit" className="btn-indigo w-full">
                        Update Password
                      </button>
                    </form>
                  </section>

                  <div className="space-y-5">
                    {/* Master Admin Recovery Key OR Sub-Admin Governance Info */}
                    {isMasterAdmin ? (
                      <section className="bg-card p-5 sm:p-6 space-y-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                            <KeyRound className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div>
                            <h2 className="text-lg font-bold text-ink">Master Admin Recovery Key</h2>
                            <p className="text-xs text-slate-500">
                              {adminAccount.recoveryKeyHash
                                ? 'Active SHA-256 Recovery Key stored on this device.'
                                : 'No Recovery Key stored yet — generate one now.'}
                            </p>
                          </div>
                        </div>

                        {regeneratedKey && (
                          <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-3.5 space-y-2.5">
                            <p className="font-mono text-center text-base font-black tracking-wider text-ink bg-white rounded-xl border border-amber-200 py-2 select-all">
                              {regeneratedKey}
                            </p>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyHelper(regeneratedKey, () => {
                                    setCopiedRegenKey(true);
                                    window.setTimeout(() => setCopiedRegenKey(false), 2000);
                                  })
                                }
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950"
                              >
                                {copiedRegenKey ? (
                                  <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                                <span>{copiedRegenKey ? 'Copied!' : 'Copy Key'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadTextFile(
                                    'brain-gym-admin-recovery-key.txt',
                                    `Brain Gym — Master Admin Recovery Key\nAdmin: ${adminAccount.username}\nKey: ${regeneratedKey}\nGenerated: ${new Date().toLocaleString()}\n\nA product of SUM & SAN LAB • A Suman & Sandeep creation`
                                  )
                                }
                                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950"
                              >
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Download (.txt)</span>
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleRegenerateRecoveryKeyClick()}
                          className="btn-secondary w-full"
                        >
                          <RefreshCw className="h-4 w-4 text-amber-700" aria-hidden="true" />
                          <span>Generate / Download Recovery Key (.txt)</span>
                        </button>
                      </section>
                    ) : (
                      <section className="bg-card p-5 sm:p-6 space-y-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                            <Shield className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-ink">Sub-Admin Governance</h2>
                            <p className="text-xs text-slate-500">
                              Approved by {adminAccount.approvedBy ?? 'SUM&SUN'}
                            </p>
                          </div>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          Your workspace is strictly isolated to <strong>{adminAccount.orgName}</strong>.
                          If you ever forget your Sub-Admin password, contact Master Admin (
                          <strong>SUM&amp;SUN</strong>) to reset it.
                        </p>
                      </section>
                    )}

                    {/* Optional Admin Contact Email */}
                    <section className="bg-card p-5 sm:p-6 space-y-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                          <Mail className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div>
                          <h2 className="text-base font-bold text-ink">Contact Email</h2>
                          <p className="text-xs text-slate-500">
                            Optional — saved for future cloud email alerts
                          </p>
                        </div>
                      </div>
                      <form onSubmit={handleSaveAdminEmailSubmit} className="flex flex-wrap gap-2">
                        <input
                          type="email"
                          value={adminEmailInput}
                          onChange={(e) => setAdminEmailInput(e.target.value)}
                          placeholder="admin@organization.org"
                          aria-label="Contact email"
                          maxLength={80}
                          className="min-h-[48px] flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                        />
                        <button type="submit" className="btn-primary min-h-[48px] px-4 text-xs">
                          Save Email
                        </button>
                      </form>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {tab === 'system' && (
              <div className="grid gap-5 md:grid-cols-2">
                {/* Bulk / Group Export & Restore */}
                <section className="bg-card p-6 space-y-4">
                  <h2 className="text-lg font-bold text-ink">
                    {isMasterAdmin
                      ? t.admin.bulkExportTitle
                      : isHindi
                        ? `${adminAccount.orgName} डेटा एक्सपोर्ट करें`
                        : `Export ${adminAccount.orgName} Data`}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isMasterAdmin
                      ? t.admin.bulkExportDesc
                      : isHindi
                        ? `केवल ${adminAccount.orgName} से जुड़े ${scopedProfiles.length} उपयोगकर्ताओं और उनके अभ्यास रिकॉर्ड की JSON फ़ाइल डाउनलोड करें।`
                        : `Download a scoped JSON snapshot containing ONLY the ${scopedProfiles.length} user profiles and session telemetry assigned to ${adminAccount.orgName}.`}
                  </p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        onExportBulkJson();
                      }}
                      className="btn-primary"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      {isMasterAdmin
                        ? t.admin.bulkExportBtn
                        : isHindi
                          ? 'समूह JSON डाउनलोड करें'
                          : 'Export Group JSON'}
                    </button>
                    {isMasterAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="btn-secondary"
                        >
                          <Upload className="h-4 w-4" aria-hidden="true" />
                          {t.admin.restoreBtn}
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="application/json,.json"
                          onChange={handleFileImport}
                          className="hidden"
                        />
                      </>
                    )}
                  </div>
                </section>

                {/* User Guide & Disclaimer Controls */}
                <section className="bg-card p-6 space-y-4">
                  <h2 className="text-lg font-bold text-ink">{t.admin.guideCardTitle}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {t.admin.guideCardDesc}
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        onOpenGuide();
                      }}
                      className="btn-secondary"
                    >
                      <BookOpen className="h-4 w-4 text-primary-600" aria-hidden="true" />
                      {t.settings.viewGuideBtn}
                    </button>
                  </div>
                  <WellnessDisclaimer variant="card" />
                </section>
              </div>
            )}

            <div className="no-print space-y-1">
              <WellnessDisclaimer variant="footer" />
              <div className="flex justify-center">
                <StudioCreditBadge />
              </div>
            </div>
          </>
        )}
        </div>
      </main>

      {/* CREATE USER MODAL */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-create-user-title"
          onClick={() => setShowCreateModal(false)}
        >
          <div
            className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 id="admin-create-user-title" className="text-lg font-bold text-ink">
                {isMasterAdmin
                  ? 'Create Local User Profile'
                  : `Add ${orgMeta.defaultUserTag} to ${adminAccount.orgName}`}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-border text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="adm-new-name" className="text-xs font-bold text-slate-600">
                  Full Name
                </label>
                <input
                  id="adm-new-name"
                  type="text"
                  required
                  maxLength={40}
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder={isMasterAdmin ? 'e.g., Alex Rivera' : 'e.g., Leo Kim'}
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="adm-new-email" className="text-xs font-bold text-slate-600">
                  Email (optional — used for Forgot Password matching)
                </label>
                <input
                  id="adm-new-email"
                  type="email"
                  maxLength={80}
                  value={createEmail}
                  onChange={(e) => setCreateEmail(e.target.value)}
                  placeholder="learner@school.edu"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="adm-new-tag" className="text-xs font-bold text-slate-600">
                    Role Tag
                  </label>
                  <input
                    id="adm-new-tag"
                    type="text"
                    maxLength={24}
                    value={createTag}
                    onChange={(e) => setCreateTag(e.target.value)}
                    placeholder="Student, Patient, Member..."
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="adm-new-age" className="text-xs font-bold text-slate-600">
                    Age Band
                  </label>
                  <CustomDropdown<IqAgeBand>
                    id="adm-new-age"
                    ariaLabel="New user age band"
                    value={createAgeBand}
                    options={getAgeBandOptions(locale).map((o) => ({
                      value: o.value,
                      label: o.label,
                      description: o.description,
                    }))}
                    onChange={(next) => setCreateAgeBand(next)}
                    accent="indigo"
                  />
                </div>
              </div>

              {isMasterAdmin && ownerAssignOptions.length > 1 && (
                <div className="space-y-1">
                  <label htmlFor="adm-new-owner" className="text-xs font-bold text-slate-600">
                    Assign to Group / Organization
                  </label>
                  <CustomDropdown<string>
                    id="adm-new-owner"
                    ariaLabel="Assign user to group"
                    value={createOwnerId}
                    options={ownerAssignOptions}
                    onChange={(next) => setCreateOwnerId(next)}
                    accent="teal"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="adm-new-pin" className="text-xs font-bold text-slate-600">
                  Optional PIN / Password (min 4 chars)
                </label>
                <input
                  id="adm-new-pin"
                  type="password"
                  value={createPin}
                  onChange={(e) => setCreatePin(e.target.value)}
                  placeholder="Leave blank for no PIN"
                  className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="btn-secondary min-h-[48px]"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary min-h-[48px]">
                  Create Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESET USER PIN MODAL */}
      {pinTarget && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-reset-pin-title"
          onClick={() => setPinTarget(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="admin-reset-pin-title" className="text-lg font-bold text-ink">
              Reset PIN for {pinTarget.name}
            </h2>
            <p className="text-xs text-slate-600">
              Set a new local PIN (at least 4 characters) or remove PIN protection completely.
            </p>
            <input
              type="password"
              value={newPinValue}
              onChange={(e) => setNewPinValue(e.target.value)}
              placeholder="New PIN (4+ chars)"
              aria-label="New PIN"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleResetPinSubmit(true)}
                className="min-h-[48px] rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                Remove PIN
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinTarget(null)}
                  className="btn-secondary min-h-[48px] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={newPinValue.trim().length < 4}
                  onClick={() => handleResetPinSubmit(false)}
                  className="btn-primary min-h-[48px] px-4 py-2 text-xs"
                >
                  Save PIN
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-delete-title"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="admin-delete-title" className="text-lg font-bold text-rose-800">
              Delete Profile &ldquo;{deleteTarget.name}&rdquo;?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This permanently removes this profile along with{' '}
              <strong>{scopedSessions.filter((s) => s.profileId === deleteTarget.id).length}</strong>{' '}
              Cognitive Lab and{' '}
              <strong>{scopedIqSessions.filter((s) => s.profileId === deleteTarget.id).length}</strong>{' '}
              IQ Lab sessions from local storage.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="btn-secondary min-h-[48px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MASTER ADMIN: RESET SUB-ADMIN PASSWORD MODAL */}
      {subAdminResetTarget && isMasterAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subadmin-reset-pass-title"
          onClick={() => setSubAdminResetTarget(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="subadmin-reset-pass-title" className="text-lg font-bold text-ink">
              Reset Password for {subAdminResetTarget.displayName}
            </h2>
            <p className="text-xs text-slate-600">
              Set a new SHA-256 hashed password (min 6 characters) for @{subAdminResetTarget.username}.
            </p>
            <form onSubmit={handleSubAdminResetSubmit} className="space-y-3">
              <input
                type="password"
                required
                minLength={6}
                value={subAdminResetPass}
                onChange={(e) => setSubAdminResetPass(e.target.value)}
                placeholder="New password (6+ chars)"
                aria-label="New Sub-Admin password"
                className="w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubAdminResetTarget(null)}
                  className="btn-secondary min-h-[48px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={subAdminResetPass.trim().length < 6}
                  className="btn-indigo min-h-[48px]"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MASTER ADMIN: DELETE / REJECT SUB-ADMIN MODAL */}
      {subAdminDeleteTarget && isMasterAdmin && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="subadmin-delete-title"
          onClick={() => setSubAdminDeleteTarget(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="subadmin-delete-title" className="text-lg font-bold text-rose-800">
              {subAdminDeleteTarget.status === 'pending'
                ? `Reject Application from "${subAdminDeleteTarget.displayName}"?`
                : `Delete Sub-Admin "${subAdminDeleteTarget.displayName}"?`}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This removes the Sub-Admin account (@{subAdminDeleteTarget.username}). Any learners
              previously managed under <strong>{subAdminDeleteTarget.orgName}</strong> will be
              safely reassigned to <strong>SUM&amp;SUN</strong> so no progress is lost.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSubAdminDeleteTarget(null)}
                className="btn-secondary min-h-[48px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteSubAdmin}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {subAdminDeleteTarget.status === 'pending' ? 'Reject & Remove' : 'Delete Sub-Admin'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* REGENERATE JOIN CODE CONFIRMATION MODAL */}
      {regenCodeTarget && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs overflow-y-auto overflow-x-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="regen-joincode-title"
          onClick={() => setRegenCodeTarget(null)}
        >
          <div
            className="my-auto w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="regen-joincode-title" className="text-lg font-bold text-ink">
              Regenerate Join Code for {regenCodeTarget.orgName}?
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              This will immediately invalidate the current code{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold text-ink">
                {regenCodeTarget.joinCode}
              </code>{' '}
              for new sign-ups and create a fresh unique code. All already-joined users will remain
              safely linked to <strong>{regenCodeTarget.orgName}</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRegenCodeTarget(null)}
                className="btn-secondary min-h-[48px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = onRegenerateSubAdminJoinCode(regenCodeTarget.id);
                  if (res.ok && res.newJoinCode) {
                    audioService.play('correct');
                    setStatusBanner({
                      ok: true,
                      text: `Generated new Join Code "${res.newJoinCode}" for ${regenCodeTarget.orgName}. Previous code is now inactive.`,
                    });
                  } else {
                    audioService.play('wrong');
                    setStatusBanner({
                      ok: false,
                      text: res.error ?? 'Unable to regenerate Join Code.',
                    });
                  }
                  setRegenCodeTarget(null);
                }}
                className="btn-primary min-h-[48px]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Regenerate Code
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
