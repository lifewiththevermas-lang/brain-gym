import React, { useEffect, useMemo, useState } from 'react';
import {
  User,
  Shield,
  ArrowRight,
  ArrowLeft,
  UserPlus,
  LogIn,
  Sparkles,
  Lock,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  Download,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  Send,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { AdminAccount, AdminOrgType, Profile } from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { getOrgTypeOptions } from '../utils/formatters';
import { BrainGymLogo } from '../components/BrainGymLogo';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { StudioCreditBadge } from '../components/StudioCreditBadge';
import { LanguageToggle } from '../components/LanguageToggle';
import { CustomDropdown } from '../components/ui/CustomDropdown';
import { findActiveAdminByJoinCode, storageService } from '../services/storageService';
import {
  downloadTextFile,
  generateAdminRecoveryKey,
} from '../services/cryptoService';
import { audioService } from '../services/audioService';

type UserAuthTab = 'signin' | 'register' | 'guest';
type AdminSubView = 'auth' | 'apply' | 'recovery' | 'rotated-key';

interface StartPageProps {
  profiles: Profile[];
  adminAccount: AdminAccount | null;
  adminAccounts: AdminAccount[];
  initialAdminMode: boolean;
  onExitAdminHash: () => void;
  onOpenAdminHash: () => void;
  onUserSignIn: (profileId: string, pin: string) => Promise<{ ok: boolean; error?: string }>;
  onUserRegister: (
    name: string,
    roleTag: string,
    pin: string,
    email?: string,
    joinCode?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  onContinueAsGuest: () => { ok: boolean; error?: string };
  onSubmitUserResetRequest: (params: {
    email: string;
    profileId?: string;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string; confirmationMessage?: string }>;
  onAdminSetup: (params: {
    username: string;
    displayName: string;
    email?: string;
    passcode: string;
    recoveryKey: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onApplySubAdmin: (params: {
    displayName: string;
    username: string;
    orgType: AdminOrgType;
    orgName: string;
    email?: string;
    passcode: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onAdminSignIn: (username: string, passcode: string) => Promise<{ ok: boolean; error?: string }>;
  onAdminRecoverWithKey: (params: {
    recoveryKey: string;
    newPasscode: string;
    rotatedRecoveryKey: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onDownloadBackupFirst: () => void;
  onAdminEmergencyWipe: () => { ok: boolean; error?: string };
}

export const StartPage: React.FC<StartPageProps> = ({
  profiles,
  adminAccount,
  adminAccounts,
  initialAdminMode,
  onExitAdminHash,
  onOpenAdminHash,
  onUserSignIn,
  onUserRegister,
  onContinueAsGuest,
  onSubmitUserResetRequest,
  onAdminSetup,
  onApplySubAdmin,
  onAdminSignIn,
  onAdminRecoverWithKey,
  onDownloadBackupFirst,
  onAdminEmergencyWipe,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const [adminMode, setAdminMode] = useState<boolean>(initialAdminMode);
  const [adminSubView, setAdminSubView] = useState<AdminSubView>('auth');
  const [userTab, setUserTab] = useState<UserAuthTab>('signin');
  const [showUserForgot, setShowUserForgot] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setAdminMode(initialAdminMode);
    setAdminSubView('auth');
    setErrorMsg(null);
    setInfoBanner(null);
  }, [initialAdminMode]);

  const nonGuestProfiles = useMemo(
    () => profiles.filter((p) => !p.isGuest),
    [profiles]
  );
  const selectableProfiles = nonGuestProfiles.length > 0 ? nonGuestProfiles : profiles;

  const [selectedProfileId, setSelectedProfileId] = useState<string>(
    () => selectableProfiles[0]?.id ?? ''
  );
  const [signInPin, setSignInPin] = useState('');

  // User Register state
  const [regName, setRegName] = useState('');
  const [regTag, setRegTag] = useState('Personal');
  const [regEmail, setRegEmail] = useState('');
  const [regPin, setRegPin] = useState('');
  const [regJoinCode, setRegJoinCode] = useState('');

  const trimmedRegJoinCode = regJoinCode.trim();
  const matchedJoinAdmin = useMemo(
    () => (trimmedRegJoinCode ? findActiveAdminByJoinCode(adminAccounts, trimmedRegJoinCode) : null),
    [adminAccounts, trimmedRegJoinCode]
  );
  const joinCodeInvalid = trimmedRegJoinCode.length > 0 && !matchedJoinAdmin;

  // User Forgot Password / Reset Request state
  const [resetEmail, setResetEmail] = useState('');
  const [resetNote, setResetNote] = useState('');
  const [resetConfirmation, setResetConfirmation] = useState<string | null>(null);

  // Admin First-Run Setup & Sign In state
  const [adminUsername, setAdminUsername] = useState(adminAccount?.username ?? '');
  const [adminDisplayName, setAdminDisplayName] = useState('Clinic Admin');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminConfirm, setAdminConfirm] = useState('');
  const [setupRecoveryKey, setSetupRecoveryKey] = useState<string>(() =>
    generateAdminRecoveryKey()
  );
  const [savedSetupKeyChecked, setSavedSetupKeyChecked] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // Admin Forgot Password Recovery state
  const [recoveryKeyInput, setRecoveryKeyInput] = useState('');
  const [recoveryNewPass, setRecoveryNewPass] = useState('');
  const [recoveryConfirmPass, setRecoveryConfirmPass] = useState('');
  const [rotatedKey, setRotatedKey] = useState<string>('');
  const [savedRotatedKeyChecked, setSavedRotatedKeyChecked] = useState(false);
  const [copiedRotatedKey, setCopiedRotatedKey] = useState(false);
  const [wipeConfirmInput, setWipeConfirmInput] = useState('');

  // Sub-Admin Application state (Teacher / Doctor / Coach / Family / Other)
  const [subDisplayName, setSubDisplayName] = useState('');
  const [subUsername, setSubUsername] = useState('');
  const [subOrgType, setSubOrgType] = useState<AdminOrgType>('teacher');
  const [subOrgName, setSubOrgName] = useState('');
  const [subEmail, setSubEmail] = useState('');
  const [subPasscode, setSubPasscode] = useState('');
  const [subConfirmPass, setSubConfirmPass] = useState('');
  const [subSubmittedMsg, setSubSubmittedMsg] = useState<string | null>(null);

  const [lockoutSec, setLockoutSec] = useState<number>(() =>
    storageService.getAdminLockoutState().remainingSec
  );

  useEffect(() => {
    if (!adminAccount) {
      setSetupRecoveryKey(generateAdminRecoveryKey());
      setSavedSetupKeyChecked(false);
      setAdminUsername('');
    } else {
      setAdminUsername(adminAccount.username);
    }
  }, [adminAccount]);

  useEffect(() => {
    if (!adminMode) return;
    const syncLockout = () => {
      const state = storageService.getAdminLockoutState();
      setLockoutSec(state.remainingSec);
    };
    syncLockout();
    const timer = window.setInterval(syncLockout, 1000);
    return () => window.clearInterval(timer);
  }, [adminMode]);

  const selectedProfile =
    selectableProfiles.find((p) => p.id === selectedProfileId) ?? selectableProfiles[0];

  const handleCopyText = async (text: string, onSuccess: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for restricted clipboards
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    audioService.play('correct');
    onSuccess();
  };

  const handleDownloadRecoveryTxt = (key: string, usernameLabel: string) => {
    audioService.play('click');
    const content = [
      'Brain Gym — Offline Admin Recovery Key',
      '======================================',
      `Admin Username: ${usernameLabel || '(your admin username)'}`,
      `Recovery Key:   ${key}`,
      `Generated:      ${new Date().toLocaleString()}`,
      '',
      'Store this key in a safe place (e.g., password manager or printed clinic binder).',
      'Because Brain Gym is 100% offline-first with zero cloud servers, this Recovery Key',
      'is the only way to reset your Admin password without wiping local device data.',
      '',
      'A product of SUM & SAN LAB • A Suman & Sandeep creation',
    ].join('\n');
    downloadTextFile('brain-gym-admin-recovery-key.txt', content);
  };

  const handleUserSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!selectedProfile) {
      setErrorMsg('No profile found. Switch to Create Account or Continue as Guest.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onUserSignIn(selectedProfile.id, signInPin);
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Sign in failed.');
      } else {
        audioService.play('correct');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUserRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (joinCodeInvalid) {
      audioService.play('wrong');
      setErrorMsg('Code not found or inactive. Double-check with your admin or leave blank.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onUserRegister(
        regName,
        regTag,
        regPin,
        regEmail,
        trimmedRegJoinCode || undefined
      );
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Registration failed.');
      } else {
        audioService.play('correct');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleUserResetRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setResetConfirmation(null);
    setSubmitting(true);
    try {
      const res = await onSubmitUserResetRequest({
        email: resetEmail,
        profileId: selectedProfile?.id,
        note: resetNote,
      });
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Unable to submit reset request.');
      } else {
        audioService.play('correct');
        setResetConfirmation(
          res.confirmationMessage ??
            'Your reset request has been logged for the device Admin. Contact your clinic/school/family admin to receive a temporary password.'
        );
        setResetNote('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestSubmit = () => {
    setErrorMsg(null);
    const res = onContinueAsGuest();
    if (!res.ok) {
      audioService.play('wrong');
      setErrorMsg(res.error ?? 'Unable to start guest session.');
    } else {
      audioService.play('click');
    }
  };

  const handleAdminSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (adminUsername.trim().length < 3) {
      setErrorMsg('Admin username must be at least 3 characters.');
      return;
    }
    if (adminPasscode.trim().length < 6) {
      setErrorMsg('Admin password must be at least 6 characters.');
      return;
    }
    if (adminPasscode !== adminConfirm) {
      setErrorMsg('Passwords do not match. Please re-enter.');
      return;
    }
    if (!savedSetupKeyChecked) {
      setErrorMsg('Please save your Admin Recovery Key and check the confirmation box first.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onAdminSetup({
        username: adminUsername,
        displayName: adminDisplayName,
        email: adminEmail || undefined,
        passcode: adminPasscode,
        recoveryKey: setupRecoveryKey,
      });
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Admin setup failed.');
      } else {
        setAdminPasscode('');
        setAdminConfirm('');
        audioService.play('correct');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoBanner(null);
    const lock = storageService.getAdminLockoutState();
    if (lock.remainingSec > 0) {
      setLockoutSec(lock.remainingSec);
      audioService.play('wrong');
      setErrorMsg(`Too many failed attempts. Admin sign-in locked for ${lock.remainingSec}s.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await onAdminSignIn(adminUsername, adminPasscode);
      setAdminPasscode('');
      if (!res.ok) {
        audioService.play('wrong');
        const nextLock = storageService.getAdminLockoutState();
        setLockoutSec(nextLock.remainingSec);
        setErrorMsg(res.error ?? 'Invalid administrator credentials.');
      } else {
        setLockoutSec(0);
        audioService.play('correct');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminRecoverySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (recoveryNewPass.trim().length < 6) {
      setErrorMsg('New Admin password must be at least 6 characters.');
      return;
    }
    if (recoveryNewPass !== recoveryConfirmPass) {
      setErrorMsg('New passwords do not match. Please re-enter.');
      return;
    }
    const nextFreshKey = generateAdminRecoveryKey();
    setSubmitting(true);
    try {
      const res = await onAdminRecoverWithKey({
        recoveryKey: recoveryKeyInput,
        newPasscode: recoveryNewPass,
        rotatedRecoveryKey: nextFreshKey,
      });
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Recovery failed.');
      } else {
        audioService.play('correct');
        setRotatedKey(nextFreshKey);
        setSavedRotatedKeyChecked(false);
        setCopiedRotatedKey(false);
        setRecoveryKeyInput('');
        setRecoveryNewPass('');
        setRecoveryConfirmPass('');
        setLockoutSec(0);
        setAdminSubView('rotated-key');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubAdminApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubSubmittedMsg(null);
    if (subPasscode.trim().length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (subPasscode !== subConfirmPass) {
      setErrorMsg('Passwords do not match. Please re-enter.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await onApplySubAdmin({
        displayName: subDisplayName,
        username: subUsername,
        orgType: subOrgType,
        orgName: subOrgName,
        email: subEmail || undefined,
        passcode: subPasscode,
      });
      if (!res.ok) {
        audioService.play('wrong');
        setErrorMsg(res.error ?? 'Could not submit application.');
      } else {
        audioService.play('correct');
        setSubSubmittedMsg(
          isHindi
            ? 'आवेदन जमा हो गया! आपका खाता मास्टर एडमिन (SUM&SUN) की मंज़ूरी की प्रतीक्षा में है।'
            : 'Application submitted! Your account is awaiting Master Admin (SUM&SUN) approval.'
        );
        setSubDisplayName('');
        setSubUsername('');
        setSubOrgName('');
        setSubEmail('');
        setSubPasscode('');
        setSubConfirmPass('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmergencyWipeSubmit = () => {
    if (wipeConfirmInput.trim().toUpperCase() !== 'WIPE') return;
    const res = onAdminEmergencyWipe();
    if (res.ok) {
      audioService.play('click');
      setWipeConfirmInput('');
      setAdminSubView('auth');
      setErrorMsg(null);
      setInfoBanner('Device Admin reset complete. Create a new Admin account below.');
    } else {
      setErrorMsg(res.error ?? 'Unable to wipe workspace.');
    }
  };

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-canvas text-ink flex flex-col justify-between px-3 py-2.5 sm:px-6 sm:py-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      {/* Compact Pinned Top Brand Bar + EN | हिंदी Toggle */}
      <header className="shrink-0 mx-auto w-full max-w-lg space-y-1">
        <div className="flex items-center justify-between gap-2">
          <BrainGymLogo size="sm" showText />
          <LanguageToggle compact />
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
          <p className="truncate font-medium">
            {t.app.tagline}
          </p>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] font-bold text-teal-800">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {isHindi ? '100% मुफ़्त' : '100% Free'}
          </span>
        </div>
      </header>

      {/* Center Auth Stage (Fits zero-scroll on 375x667; long Admin/Register forms scroll cleanly inside) */}
      <div className="flex-1 min-h-0 flex items-center justify-center overflow-y-auto py-2">
        <div className="w-full max-w-lg my-auto">

        {/* HIDDEN #admin / ?portal=admin CONSOLE AUTH & RECOVERY SCREENS */}
        {adminMode ? (
          <main className="space-y-4">
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                setAdminMode(false);
                setAdminSubView('auth');
                setErrorMsg(null);
                setInfoBanner(null);
                onExitAdminHash();
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-2 text-sm font-semibold text-slate-600 hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {isHindi ? 'छात्र / उपयोगकर्ता लॉग इन पर वापस' : 'Back to User Sign In'}
            </button>

            <div className="bg-card p-6 sm:p-8 space-y-5 animate-page-enter">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary-50 border border-secondary-200 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-secondary-800">
                  <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.startPage.adminBadge} ·{' '}
                  {!adminAccount
                    ? isHindi
                      ? 'एडमिन खाता बनाएं'
                      : 'Create Admin Account'
                    : adminSubView === 'apply'
                      ? isHindi
                        ? 'शिक्षक / उप-एडमिन आवेदन'
                        : 'Sub-Admin Application'
                      : adminSubView === 'recovery'
                        ? isHindi
                          ? 'पासवर्ड रिकवरी'
                          : 'Admin Recovery'
                        : adminSubView === 'rotated-key'
                          ? isHindi
                            ? 'नई रिकवरी कुंजी सेव करें'
                            : 'Save New Recovery Key'
                          : t.startPage.tabSignIn}
                </span>
                <h1 className="text-xl font-extrabold text-ink">
                  {!adminAccount
                    ? isHindi
                      ? 'एडमिन खाता बनाएं'
                      : 'Create Admin Account'
                    : adminSubView === 'apply'
                      ? isHindi
                        ? 'शिक्षक / डॉक्टर / संस्थान एडमिन आवेदन'
                        : 'Apply as Teacher / Doctor / Org Admin'
                      : adminSubView === 'recovery'
                        ? isHindi
                          ? 'एडमिन पासवर्ड रीसेट करें'
                          : 'Recover Admin Access'
                        : adminSubView === 'rotated-key'
                          ? isHindi
                            ? 'पासवर्ड बदल गया — नई कुंजी सेव करें'
                            : 'Password Updated — Save New Recovery Key'
                          : t.startPage.adminSignInTitle}
                </h1>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {!adminAccount
                    ? t.startPage.adminSetupDesc
                    : adminSubView === 'apply'
                      ? isHindi
                        ? 'अपनी कक्षा, स्कूल या क्लिनिक के लिए अलग डैशबोर्ड हेतु आवेदन करें। लॉग इन से पहले मास्टर एडमिन (SUM&SUN) की मंज़ूरी ज़रूरी है।'
                        : 'Apply for a dedicated class, clinic, or family Sub-Admin workspace. Master Admin (SUM&SUN) approves access before sign-in.'
                      : adminSubView === 'recovery'
                        ? isHindi
                          ? 'अपनी सेव की हुई रिकवरी कुंजी से ऑफ़लाइन पासवर्ड रीसेट करें।'
                          : 'Reset your Admin password offline using your saved Recovery Key, or perform a guarded emergency reset.'
                        : adminSubView === 'rotated-key'
                          ? isHindi
                            ? 'पुरानी रिकवरी कुंजी बंद हो गई है। लॉग इन से पहले यह नई कुंजी सेव कर लें।'
                            : 'Your previous Recovery Key has been retired. Save this new key before signing in.'
                          : t.startPage.adminSignInDesc}
                </p>
              </div>

              {/* Clean 2-Tab Switcher on #admin: Sign In | Apply as Teacher/Doctor/Org Admin */}
              {adminAccount && (adminSubView === 'auth' || adminSubView === 'apply') && (
                <div
                  role="tablist"
                  aria-label="Admin Portal mode"
                  className="grid grid-cols-2 rounded-xl border border-border bg-slate-100 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSubView === 'auth'}
                    onClick={() => {
                      audioService.play('click');
                      setAdminSubView('auth');
                      setErrorMsg(null);
                    }}
                    className={`min-h-[44px] rounded-lg px-2 text-xs font-bold transition-all ${
                      adminSubView === 'auth'
                        ? 'bg-white text-ink shadow-xs'
                        : 'text-slate-600 hover:text-ink'
                    }`}
                  >
                    {isHindi ? 'एडमिन लॉग इन' : 'Admin Sign In'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={adminSubView === 'apply'}
                    onClick={() => {
                      audioService.play('click');
                      setAdminSubView('apply');
                      setErrorMsg(null);
                      setSubSubmittedMsg(null);
                    }}
                    className={`min-h-[44px] rounded-lg px-2 text-xs font-bold transition-all ${
                      adminSubView === 'apply'
                        ? 'bg-white text-ink shadow-xs'
                        : 'text-slate-600 hover:text-ink'
                    }`}
                  >
                    {isHindi ? 'शिक्षक / संस्थान आवेदन' : 'Apply as Teacher / Org'}
                  </button>
                </div>
              )}

              {infoBanner && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2.5 text-xs font-semibold text-teal-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" aria-hidden="true" />
                  <span>{infoBanner}</span>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* A. FIRST-RUN ADMIN SETUP (No Mystery Default Passwords) */}
              {!adminAccount ? (
                <form onSubmit={handleAdminSetupSubmit} className="space-y-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-setup-display"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {t.startPage.adminDisplayLabel}
                      </label>
                      <input
                        id="admin-setup-display"
                        type="text"
                        value={adminDisplayName}
                        onChange={(e) => setAdminDisplayName(e.target.value)}
                        required
                        maxLength={40}
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-setup-user"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {t.startPage.adminUsernameLabel}
                      </label>
                      <input
                        id="admin-setup-user"
                        type="text"
                        value={adminUsername}
                        onChange={(e) => setAdminUsername(e.target.value)}
                        required
                        minLength={3}
                        maxLength={32}
                        placeholder="e.g., clinic-admin"
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-setup-email"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      Admin Email{' '}
                      <span className="normal-case font-medium text-slate-400">
                        (Optional — for future cloud sync)
                      </span>
                    </label>
                    <input
                      id="admin-setup-email"
                      type="email"
                      value={adminEmail}
                      onChange={(e) => setAdminEmail(e.target.value)}
                      maxLength={80}
                      placeholder="admin@clinic.org (optional)"
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                    />
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-setup-pass"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        Password / PIN (min 6)
                      </label>
                      <input
                        id="admin-setup-pass"
                        type="password"
                        value={adminPasscode}
                        onChange={(e) => setAdminPasscode(e.target.value)}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="At least 6 characters"
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="admin-setup-confirm"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="admin-setup-confirm"
                        type="password"
                        value={adminConfirm}
                        onChange={(e) => setAdminConfirm(e.target.value)}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        placeholder="Re-enter password"
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                      />
                    </div>
                  </div>

                  {/* Generated One-Time Admin Recovery Key Card */}
                  <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/80 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-900">
                        <KeyRound className="h-4 w-4 text-amber-700" aria-hidden="true" />
                        One-Time Admin Recovery Key
                      </span>
                      <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-bold text-amber-950">
                        SHA-256 Hashed
                      </span>
                    </div>
                    <p
                      data-testid="setup-recovery-key"
                      className="rounded-xl border border-amber-300 bg-white px-3.5 py-2.5 text-center font-mono text-base font-black tracking-wider text-ink select-all"
                    >
                      {setupRecoveryKey}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(setupRecoveryKey, () => {
                            setCopiedKey(true);
                            window.setTimeout(() => setCopiedKey(false), 2000);
                          })
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100/70"
                      >
                        {copiedKey ? (
                          <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedKey ? 'Copied!' : 'Copy Recovery Key'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadRecoveryTxt(setupRecoveryKey, adminUsername)
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-bold text-amber-950 hover:bg-amber-100/70"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download (.txt)</span>
                      </button>
                    </div>
                    <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white/80 border border-amber-200 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={savedSetupKeyChecked}
                        onChange={(e) => setSavedSetupKeyChecked(e.target.checked)}
                        className="h-4 w-4 rounded accent-indigo-600 shrink-0"
                      />
                      <span>I have saved my Recovery Key in a safe place</span>
                    </label>
                  </div>

                  <button
                    type="submit"
                    disabled={!savedSetupKeyChecked || submitting}
                    className="btn-indigo w-full"
                  >
                    <Shield className="h-4 w-4" aria-hidden="true" />
                    {submitting ? (isHindi ? 'खाता सुरक्षित हो रहा है…' : 'Securing Account…') : t.startPage.adminCreateBtn}
                  </button>
                </form>
              ) : adminSubView === 'apply' ? (
                /* B0. SUB-ADMIN REGISTRATION APPLICATION FORM */
                <div className="space-y-4">
                  {subSubmittedMsg ? (
                    <div
                      role="status"
                      className="rounded-2xl border border-teal-200 bg-teal-50/80 p-4 space-y-3"
                    >
                      <div className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-5 w-5 shrink-0 text-teal-700"
                          aria-hidden="true"
                        />
                        <p className="text-xs sm:text-sm font-semibold text-teal-900 leading-relaxed">
                          {subSubmittedMsg}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          audioService.play('click');
                          setAdminSubView('auth');
                          setSubSubmittedMsg(null);
                        }}
                        className="btn-indigo w-full text-xs"
                      >
                        Go to Admin Sign In
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleSubAdminApplySubmit} className="space-y-3.5">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-name"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'पूरा नाम' : 'Display Name'}
                          </label>
                          <input
                            id="sub-apply-name"
                            type="text"
                            required
                            maxLength={40}
                            value={subDisplayName}
                            onChange={(e) => setSubDisplayName(e.target.value)}
                            placeholder={isHindi ? 'जैसे: सुनीता शर्मा' : 'e.g., Ms. Rivera'}
                            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-user"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'यूज़रनेम' : 'Username'}
                          </label>
                          <input
                            id="sub-apply-user"
                            type="text"
                            required
                            minLength={3}
                            maxLength={32}
                            value={subUsername}
                            onChange={(e) => setSubUsername(e.target.value)}
                            placeholder="e.g., ms.rivera"
                            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-orgtype"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'भूमिका / प्रकार' : 'Org Type'}
                          </label>
                          <CustomDropdown<AdminOrgType>
                            id="sub-apply-orgtype"
                            ariaLabel="Organization type"
                            value={subOrgType}
                            options={getOrgTypeOptions(locale).map((o) => ({
                              value: o.value,
                              label: o.label,
                            }))}
                            onChange={(next) => setSubOrgType(next)}
                            accent="indigo"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-orgname"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'कक्षा / स्कूल / क्लिनिक का नाम' : 'Org / Class Name'}
                          </label>
                          <input
                            id="sub-apply-orgname"
                            type="text"
                            required
                            maxLength={64}
                            value={subOrgName}
                            onChange={(e) => setSubOrgName(e.target.value)}
                            placeholder={isHindi ? 'जैसे: कक्षा 5 — राजकीय विद्यालय' : 'e.g., Grade 5 — Sunrise School'}
                            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="sub-apply-email"
                          className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                        >
                          {isHindi ? 'ईमेल' : 'Contact Email'}{' '}
                          <span className="normal-case font-normal text-slate-400">
                            ({isHindi ? 'वैकल्पिक' : 'Optional'})
                          </span>
                        </label>
                        <input
                          id="sub-apply-email"
                          type="email"
                          maxLength={80}
                          value={subEmail}
                          onChange={(e) => setSubEmail(e.target.value)}
                          placeholder="rivera@school.edu"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                        />
                      </div>

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-pass"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'पासवर्ड (कम से कम 6 अक्षर)' : 'Password (min 6)'}
                          </label>
                          <input
                            id="sub-apply-pass"
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={subPasscode}
                            onChange={(e) => setSubPasscode(e.target.value)}
                            placeholder={isHindi ? 'कम से कम 6 अक्षर' : 'Min 6 characters'}
                            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                          />
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor="sub-apply-confirm"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {isHindi ? 'पासवर्ड फिर से लिखें' : 'Confirm Password'}
                          </label>
                          <input
                            id="sub-apply-confirm"
                            type="password"
                            required
                            minLength={6}
                            autoComplete="new-password"
                            value={subConfirmPass}
                            onChange={(e) => setSubConfirmPass(e.target.value)}
                            placeholder={isHindi ? 'पासवर्ड दोबारा लिखें' : 'Re-enter password'}
                            className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                          />
                        </div>
                      </div>

                      <button type="submit" disabled={submitting} className="btn-indigo w-full">
                        <UserPlus className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {submitting
                            ? isHindi
                              ? 'जमा हो रहा है…'
                              : 'Submitting…'
                            : isHindi
                              ? 'शिक्षक / उप-एडमिन आवेदन भेजें'
                              : 'Submit Sub-Admin Application'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              ) : adminSubView === 'rotated-key' ? (
                /* B. ROTATED RECOVERY KEY DISPLAY AFTER SUCCESSFUL RECOVERY */
                <div className="space-y-4">
                  <div className="rounded-2xl border-2 border-teal-300 bg-teal-50/70 p-4 space-y-3">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-teal-900">
                      New Rotated Recovery Key
                    </p>
                    <p
                      data-testid="rotated-recovery-key"
                      className="rounded-xl border border-teal-300 bg-white px-3.5 py-2.5 text-center font-mono text-base font-black tracking-wider text-ink select-all"
                    >
                      {rotatedKey}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyText(rotatedKey, () => {
                            setCopiedRotatedKey(true);
                            window.setTimeout(() => setCopiedRotatedKey(false), 2000);
                          })
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 text-xs font-bold text-teal-900 hover:bg-teal-50"
                      >
                        {copiedRotatedKey ? (
                          <Check className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedRotatedKey ? 'Copied!' : 'Copy Recovery Key'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadRecoveryTxt(rotatedKey, adminAccount.username)
                        }
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 text-xs font-bold text-teal-900 hover:bg-teal-50"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Download (.txt)</span>
                      </button>
                    </div>
                    <label className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-white border border-teal-200 px-3 py-2 text-xs font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={savedRotatedKeyChecked}
                        onChange={(e) => setSavedRotatedKeyChecked(e.target.checked)}
                        className="h-4 w-4 rounded accent-teal-600 shrink-0"
                      />
                      <span>I have saved my new Recovery Key</span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={!savedRotatedKeyChecked}
                    onClick={() => {
                      audioService.play('click');
                      setAdminSubView('auth');
                      setInfoBanner(
                        'Admin password updated! Sign in below with your new password.'
                      );
                    }}
                    className="btn-indigo w-full"
                  >
                    <span>Continue to Admin Sign In</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : adminSubView === 'recovery' ? (
                /* C. ADMIN FORGOT PASSWORD — OPTION A (RECOVERY KEY) & OPTION B (EMERGENCY WIPE) */
                <div className="space-y-5">
                  <form onSubmit={handleAdminRecoverySubmit} className="space-y-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                        Option A · Use Admin Recovery Key
                      </h2>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                        Recommended
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      <label htmlFor="admin-recovery-key" className="block text-xs font-bold text-slate-700">
                        Saved Recovery Key
                      </label>
                      <input
                        id="admin-recovery-key"
                        type="text"
                        value={recoveryKeyInput}
                        onChange={(e) => setRecoveryKeyInput(e.target.value)}
                        required
                        placeholder="BG-XXXX-XXXX-XXXX"
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm uppercase"
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label htmlFor="admin-recovery-new" className="block text-xs font-bold text-slate-700">
                          New Password (min 6)
                        </label>
                        <input
                          id="admin-recovery-new"
                          type="password"
                          value={recoveryNewPass}
                          onChange={(e) => setRecoveryNewPass(e.target.value)}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          placeholder="New password"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label htmlFor="admin-recovery-confirm" className="block text-xs font-bold text-slate-700">
                          Confirm Password
                        </label>
                        <input
                          id="admin-recovery-confirm"
                          type="password"
                          value={recoveryConfirmPass}
                          onChange={(e) => setRecoveryConfirmPass(e.target.value)}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          placeholder="Confirm password"
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                        />
                      </div>
                    </div>
                    <button type="submit" disabled={submitting} className="btn-indigo w-full">
                      <KeyRound className="h-4 w-4" aria-hidden="true" />
                      <span>{submitting ? 'Verifying…' : 'Reset Password & Rotate Key'}</span>
                    </button>
                  </form>

                  {/* Option B: Clear Emergency Reset */}
                  <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4 space-y-3">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                      <div>
                        <h2 className="text-xs font-extrabold uppercase tracking-wider text-rose-900">
                          Option B · Emergency Reset (Lost Recovery Key)
                        </h2>
                        <p className="mt-1 text-xs text-rose-800/90 leading-relaxed">
                          Because Brain Gym stores all data strictly locally with zero cloud servers, resetting Admin without your Recovery Key requires wiping local device storage. Download a backup first so user data is never lost.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        audioService.play('click');
                        onDownloadBackupFirst();
                      }}
                      className="btn-secondary w-full text-xs"
                    >
                      <Download className="h-4 w-4 text-primary-600" aria-hidden="true" />
                      <span>Download All Users Backup First (.json)</span>
                    </button>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <input
                        type="text"
                        value={wipeConfirmInput}
                        onChange={(e) => setWipeConfirmInput(e.target.value)}
                        placeholder="Type WIPE to confirm"
                        aria-label="Type WIPE to confirm emergency reset"
                        className="min-h-[44px] flex-1 min-w-[140px] rounded-xl border border-rose-300 bg-white px-3 font-mono text-xs font-bold uppercase"
                      />
                      <button
                        type="button"
                        disabled={wipeConfirmInput.trim().toUpperCase() !== 'WIPE'}
                        onClick={handleEmergencyWipeSubmit}
                        className="min-h-[44px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-40"
                      >
                        Reset Device &amp; Admin
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setAdminSubView('auth');
                      setErrorMsg(null);
                    }}
                    className="w-full text-center text-xs font-bold text-indigo-700 hover:underline py-1"
                  >
                    ← Return to Admin Sign In
                  </button>
                </div>
              ) : (
                /* D. STANDARD ADMIN SIGN IN */
                <form onSubmit={handleAdminLoginSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-login-user"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      {t.startPage.adminUsernameLabel}
                    </label>
                    <input
                      id="admin-login-user"
                      type="text"
                      value={adminUsername}
                      onChange={(e) => setAdminUsername(e.target.value)}
                      placeholder="SUM&SUN"
                      autoComplete="username"
                      className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="admin-login-pass"
                      className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                    >
                      {isHindi ? 'एडमिन पासवर्ड' : 'Admin Password'}
                    </label>
                    <div className="relative">
                      <input
                        id="admin-login-pass"
                        type={showAdminPassword ? 'text' : 'password'}
                        value={adminPasscode}
                        onChange={(e) => setAdminPasscode(e.target.value)}
                        required
                        autoComplete="current-password"
                        placeholder={isHindi ? 'एडमिन पासवर्ड लिखें' : 'Enter administrator password'}
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white pl-3.5 pr-12 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminPassword((v) => !v)}
                        aria-label={showAdminPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-ink"
                      >
                        {showAdminPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                  {lockoutSec > 0 && (
                    <div
                      role="status"
                      className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900"
                    >
                      Cooldown active — please wait <span className="font-mono">{lockoutSec}s</span> before retrying Admin Sign In.
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={lockoutSec > 0 || submitting}
                    className="btn-indigo w-full"
                  >
                    <Lock className="h-4 w-4" aria-hidden="true" />
                    {lockoutSec > 0
                      ? isHindi
                        ? `लॉक (${lockoutSec}s)`
                        : `Locked (${lockoutSec}s)`
                      : submitting
                        ? isHindi
                          ? 'जांच हो रही है…'
                          : 'Verifying…'
                        : t.startPage.adminLoginBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.play('click');
                      setErrorMsg(null);
                      setInfoBanner(null);
                      setAdminSubView('recovery');
                    }}
                    className="btn-secondary w-full text-xs font-bold text-indigo-700"
                  >
                    <KeyRound className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <span>
                      {isHindi ? 'पासवर्ड भूल गए / एडमिन रीसेट' : 'Forgot Password / Reset Admin'}
                    </span>
                  </button>
                </form>
              )}
            </div>
          </main>
        ) : (
          /* CLEAN USER SIGN IN / CREATE ACCOUNT / CONTINUE AS GUEST CARD */
          <main className="bg-card p-3.5 sm:p-5 space-y-2.5 sm:space-y-3 animate-page-enter">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-base sm:text-xl font-extrabold text-ink">
                  {showUserForgot
                    ? isHindi
                      ? 'पासवर्ड रीसेट अनुरोध भेजें'
                      : 'Request Password Reset'
                    : isHindi
                      ? 'Brain Gym में लॉग इन करें'
                      : 'Sign In to Brain Gym'}
                </h1>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold text-primary-800">
                  <User className="h-3 w-3" aria-hidden="true" />
                  {t.startPage.userPortalTitle}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-snug">
                {showUserForgot
                  ? isHindi
                    ? 'कोई ईमेल सर्वर ज़रूरी नहीं — आपका अनुरोध सीधे आपके शिक्षक या एडमिन को दिख जाएगा।'
                    : 'No email server required — log a local reset request for your clinic, school, or family Admin.'
                  : isHindi
                    ? 'दिमागी लैब और IQ लैब शुरू करने के लिए अपनी प्रोफ़ाइल से प्रवेश करें।'
                    : 'Enter your local workspace to access Cognitive Lab and IQ Lab.'}
              </p>
            </div>

            {!showUserForgot && (
              <div
                role="tablist"
                aria-label="User authentication mode"
                className="grid grid-cols-3 rounded-xl border border-border bg-slate-100 p-1"
              >
                {(
                  [
                    { id: 'signin', label: t.startPage.tabSignIn, icon: LogIn },
                    {
                      id: 'register',
                      label: isHindi ? 'नया खाता' : 'Create Account',
                      icon: UserPlus,
                    },
                    { id: 'guest', label: isHindi ? 'मेहमान' : 'Guest', icon: Sparkles },
                  ] as const
                ).map((tabItem) => {
                  const Icon = tabItem.icon;
                  const active = userTab === tabItem.id;
                  return (
                    <button
                      key={tabItem.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        audioService.play('click');
                        setUserTab(tabItem.id);
                        setErrorMsg(null);
                      }}
                      className={`flex min-h-[42px] items-center justify-center gap-1 rounded-lg px-1 sm:px-2 text-[11px] sm:text-xs font-bold transition-all ${
                        active
                          ? 'bg-white text-ink shadow-xs'
                          : 'text-slate-600 hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 hidden xs:inline" aria-hidden="true" />
                      <span className="truncate">{tabItem.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            {showUserForgot ? (
              /* USER FORGOT PASSWORD / REQUEST RESET TO ADMIN */
              <div className="space-y-4">
                {resetConfirmation ? (
                  <div
                    role="status"
                    className="rounded-2xl border border-teal-200 bg-teal-50/80 p-4 space-y-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-teal-700" aria-hidden="true" />
                      <p className="text-xs sm:text-sm font-semibold text-teal-900 leading-relaxed">
                        {resetConfirmation}
                      </p>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleUserResetRequestSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="user-reset-email"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {isHindi ? 'खाते का ईमेल या प्रोफ़ाइल नाम' : 'Account Email or Profile Name'}
                      </label>
                      <input
                        id="user-reset-email"
                        type="text"
                        required
                        maxLength={80}
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder={isHindi ? 'जैसे: priya@school.edu या प्रिया' : 'e.g., priya@school.edu or Priya Nair'}
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="user-reset-note"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {isHindi ? 'छोटा संदेश (वैकल्पिक)' : 'Short Note (Optional)'}
                      </label>
                      <input
                        id="user-reset-note"
                        type="text"
                        maxLength={160}
                        value={resetNote}
                        onChange={(e) => setResetNote(e.target.value)}
                        placeholder={isHindi ? 'जैसे: कक्षा 5 का पिन भूल गए' : 'e.g., Forgot PIN on Room 4 tablet'}
                        className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                      />
                    </div>
                    <button type="submit" disabled={submitting} className="btn-primary w-full">
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submitting
                          ? isHindi
                            ? 'अनुरोध भेजा जा रहा है…'
                            : 'Logging Request…'
                          : isHindi
                            ? 'एडमिन को रीसेट अनुरोध भेजें'
                            : 'Send Reset Request to Admin'}
                      </span>
                    </button>
                  </form>
                )}

                <button
                  type="button"
                  onClick={() => {
                    audioService.play('click');
                    setShowUserForgot(false);
                    setErrorMsg(null);
                    setResetConfirmation(null);
                  }}
                  className="w-full text-center text-xs font-bold text-primary-700 hover:underline py-1"
                >
                  {isHindi ? '← उपयोगकर्ता लॉग इन पर वापस जाएं' : '← Back to User Sign In'}
                </button>
              </div>
            ) : (
              <>
                {userTab === 'signin' && (
                  <form onSubmit={handleUserSignInSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="user-signin-profile"
                        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                      >
                        {t.startPage.selectProfileLabel}
                      </label>
                      <CustomDropdown
                        id="user-signin-profile"
                        ariaLabel={t.startPage.selectProfileLabel}
                        value={selectedProfile?.id ?? ''}
                        options={selectableProfiles.map((p) => ({
                          value: p.id,
                          label: `${p.name} (${p.roleTag})`,
                          badge: p.pinHash ? (isHindi ? 'पिन' : 'PIN') : undefined,
                        }))}
                        onChange={(nextId) => {
                          setSelectedProfileId(nextId);
                          setSignInPin('');
                          setErrorMsg(null);
                        }}
                        accent="teal"
                      />
                    </div>

                    {selectedProfile?.pinHash ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor="user-signin-pin"
                            className="block text-xs font-bold uppercase tracking-wider text-slate-600"
                          >
                            {t.startPage.pinLabel}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              audioService.play('click');
                              setErrorMsg(null);
                              setResetConfirmation(null);
                              setResetEmail(selectedProfile.email || selectedProfile.name);
                              setShowUserForgot(true);
                            }}
                            className="text-xs font-bold text-primary-700 hover:text-primary-900 hover:underline"
                          >
                            {isHindi ? 'पासवर्ड भूल गए?' : 'Forgot Password?'}
                          </button>
                        </div>
                        <input
                          id="user-signin-pin"
                          type="password"
                          value={signInPin}
                          onChange={(e) => setSignInPin(e.target.value)}
                          placeholder={isHindi ? 'अपना पिन या पासवर्ड लिखें' : 'Enter your password or PIN'}
                          autoComplete="current-password"
                          required
                          className="w-full min-h-[48px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm"
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-600">
                        <span>
                          {isHindi
                            ? 'इस प्रोफ़ाइल पर कोई पिन नहीं है। सीधे लॉग इन करें।'
                            : 'No PIN set on this profile. Sign in directly.'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            audioService.play('click');
                            setErrorMsg(null);
                            setResetConfirmation(null);
                            setResetEmail(selectedProfile?.email || selectedProfile?.name || '');
                            setShowUserForgot(true);
                          }}
                          className="shrink-0 font-bold text-primary-700 hover:underline"
                        >
                          {isHindi ? 'पासवर्ड भूल गए?' : 'Forgot Password?'}
                        </button>
                      </div>
                    )}

                    <button type="submit" disabled={submitting} className="btn-primary w-full">
                      <span>
                        {submitting
                          ? isHindi
                            ? 'लॉग इन हो रहा है…'
                            : 'Signing In…'
                          : t.startPage.signInBtn}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                )}

                {userTab === 'register' && (
                  <form onSubmit={handleUserRegisterSubmit} className="space-y-2">
                    <div className="space-y-1">
                      <label
                        htmlFor="user-reg-name"
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-600"
                      >
                        {t.startPage.registerNameLabel}
                      </label>
                      <input
                        id="user-reg-name"
                        type="text"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={isHindi ? 'जैसे: आरव वर्मा' : 'e.g., Alex Rivera'}
                        maxLength={40}
                        required
                        className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="user-reg-tag"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate"
                        >
                          {isHindi ? 'भूमिका / टैग' : 'Profile Tag'}
                        </label>
                        <input
                          id="user-reg-tag"
                          type="text"
                          value={regTag}
                          onChange={(e) => setRegTag(e.target.value)}
                          placeholder={isHindi ? 'छात्र, व्यक्तिगत' : 'Student, Personal'}
                          maxLength={24}
                          className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="user-reg-pin"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate"
                        >
                          {isHindi ? 'पिन (वैकल्पिक)' : 'PIN (Optional)'}
                        </label>
                        <input
                          id="user-reg-pin"
                          type="password"
                          value={regPin}
                          onChange={(e) => setRegPin(e.target.value)}
                          placeholder={isHindi ? 'खाली छोड़ें' : 'Optional'}
                          autoComplete="new-password"
                          className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label
                          htmlFor="user-reg-email"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate"
                        >
                          {isHindi ? 'ईमेल (वैकल्पिक)' : 'Email (Optional)'}
                        </label>
                        <input
                          id="user-reg-email"
                          type="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="name@mail.com"
                          maxLength={80}
                          className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-base sm:text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="user-reg-joincode"
                          className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 truncate"
                        >
                          {isHindi ? 'कक्षा कोड (वैकल्पिक)' : 'Join Code (Optional)'}
                        </label>
                        <input
                          id="user-reg-joincode"
                          type="text"
                          value={regJoinCode}
                          onChange={(e) => {
                            setRegJoinCode(e.target.value.toUpperCase());
                            setErrorMsg(null);
                          }}
                          placeholder="TCH-7K4M"
                          maxLength={16}
                          autoCapitalize="characters"
                          spellCheck={false}
                          className={`w-full h-10 rounded-xl border bg-white px-3 font-mono text-base sm:text-sm font-bold tracking-wider uppercase ${
                            joinCodeInvalid
                              ? 'border-rose-400 focus-visible:ring-rose-500/30'
                              : matchedJoinAdmin
                              ? 'border-teal-400 focus-visible:ring-teal-500/30'
                              : 'border-slate-300'
                          }`}
                        />
                      </div>
                    </div>
                    {trimmedRegJoinCode.length === 0 ? (
                      <p className="text-[11px] text-slate-500 leading-tight">
                        {isHindi
                          ? 'व्यक्तिगत खाते के लिए कक्षा/क्लिनिक कोड खाली छोड़ें।'
                          : 'Leave Join Code blank for a personal account.'}
                      </p>
                    ) : matchedJoinAdmin ? (
                      <div
                        role="status"
                        data-testid="joincode-valid-preview"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-bold text-teal-800"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                        <span>
                          {isHindi
                            ? `✓ जुड़ेंगे: ${matchedJoinAdmin.orgName} (${matchedJoinAdmin.displayName})`
                            : `✓ Will join: ${matchedJoinAdmin.orgName} (${matchedJoinAdmin.displayName})`}
                        </span>
                      </div>
                    ) : (
                      <p
                        role="alert"
                        data-testid="joincode-invalid-error"
                        className="flex items-start gap-1.5 text-xs font-semibold text-rose-700"
                      >
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          {isHindi
                            ? 'कोड नहीं मिला या बंद है। अपने शिक्षक/एडमिन से जांचें या खाली छोड़ें।'
                            : 'Code not found or inactive. Double-check with your admin or leave blank.'}
                        </span>
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting || joinCodeInvalid}
                      className="btn-primary min-h-[44px] py-2 w-full disabled:opacity-50"
                    >
                      <span>
                        {submitting
                          ? isHindi
                            ? 'बन रहा है…'
                            : 'Creating…'
                          : t.startPage.registerBtn}
                      </span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                )}

                {userTab === 'guest' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-4 space-y-1.5">
                      <p className="flex items-center gap-2 text-sm font-bold text-teal-900">
                        <Sparkles className="h-4 w-4 text-primary-700" aria-hidden="true" />
                        {t.startPage.guestTitle}
                      </p>
                      <p className="text-xs text-teal-900/80 leading-relaxed">
                        {t.startPage.guestBody}
                      </p>
                    </div>
                    <button type="button" onClick={handleGuestSubmit} className="btn-primary w-full">
                      <span>{t.startPage.guestBtn}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {userTab !== 'guest' && (
                  <div className="border-t border-slate-100 pt-2 text-center">
                    <button
                      type="button"
                      onClick={handleGuestSubmit}
                      className="text-xs font-bold text-primary-700 hover:underline"
                    >
                      {isHindi
                        ? 'लॉग इन छोड़ें — मेहमान के रूप में जारी रखें →'
                        : 'Skip sign-in — Continue as Guest →'}
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        )}
        </div>
      </div>

      {/* Compact Pinned Footer: SUM & SAN LAB + WellnessDisclaimer + subtle #admin Link */}
      <footer className="shrink-0 mx-auto w-full max-w-4xl flex flex-col items-center gap-0.5 pt-1 text-center">
        <StudioCreditBadge className="py-0" />
        <WellnessDisclaimer
          variant="footer"
          compact
          onOpenAdmin={() => {
            audioService.play('click');
            onOpenAdminHash();
            setAdminMode(true);
          }}
        />
      </footer>
    </div>
  );
};
