import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  User,
  Edit3,
  Check,
  X,
  Download,
  Upload,
  RotateCcw,
  Volume2,
  Eye,
  Type,
  Sparkles,
  BookOpen,
  KeyRound,
  LogOut,
  Building2,
  CheckCircle2,
  AlertCircle,
  Languages,
} from 'lucide-react';
import type { AccessibilitySettings, AdminAccount, FontScale, Profile } from '../types/cognitive';
import type { IqAgeBand } from '../types/iq';
import { useLanguage } from '../context/LanguageContext';
import {
  CURRENT_SCHEMA_VERSION,
  findActiveAdminByJoinCode,
  MASTER_ADMIN_ID,
  validateAndMigrateData,
} from '../services/storageService';
import { audioService } from '../services/audioService';
import { WellnessDisclaimer } from '../components/WellnessDisclaimer';
import { LanguageToggle } from '../components/LanguageToggle';
import {
  StudioBrandIcon,
  StudioCreditBadge,
  STUDIO_MISSION,
  STUDIO_NAME,
  STUDIO_SUBTITLE,
} from '../components/StudioCreditBadge';
import { CustomDropdown } from '../components/ui/CustomDropdown';
import { getAgeBandOptions, getOrgTypeMeta, isKidsAgeBand } from '../utils/formatters';

interface SettingsViewProps {
  activeProfile: Profile;
  adminAccounts: AdminAccount[];
  sessionCount: number;
  settings: AccessibilitySettings;
  onRenameProfile: (id: string, name: string, roleTag: string) => void;
  onUpdateAgeBand: (id: string, ageBand: IqAgeBand) => void;
  onUpdatePin: (id: string, newPin: string | null) => Promise<{ ok: boolean; error?: string }>;
  onJoinGroupByCode: (
    profileId: string,
    joinCode: string
  ) => { ok: boolean; orgName?: string; displayName?: string; error?: string };
  onLeaveGroup: (profileId: string) => { ok: boolean; error?: string };
  onLogout: () => void;
  onUpdateSettings: (partial: Partial<AccessibilitySettings>) => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => { ok: boolean; error?: string };
  onResetCurrentProfile: () => void;
  onOpenGuide: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  activeProfile,
  adminAccounts,
  sessionCount,
  settings,
  onRenameProfile,
  onUpdateAgeBand,
  onUpdatePin,
  onJoinGroupByCode,
  onLeaveGroup,
  onLogout,
  onUpdateSettings,
  onExportJson,
  onImportJson,
  onResetCurrentProfile,
  onOpenGuide,
}) => {
  const { t, locale, isHindi } = useLanguage();
  const [editingProfile, setEditingProfile] = useState(false);
  const [editName, setEditName] = useState(activeProfile.name);
  const [editRole, setEditRole] = useState(activeProfile.roleTag);

  const [editingPin, setEditingPin] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinBanner, setPinBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Join / Leave Class or Clinic Group state
  const [groupCodeInput, setGroupCodeInput] = useState('');
  const [groupBanner, setGroupBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const currentGroupAdmin = useMemo(() => {
    const ownerId = activeProfile.ownerAdminId ?? MASTER_ADMIN_ID;
    if (ownerId === MASTER_ADMIN_ID) return null;
    return adminAccounts.find((a) => a.id === ownerId && a.role === 'sub_admin') ?? null;
  }, [activeProfile.ownerAdminId, adminAccounts]);

  const trimmedGroupCode = groupCodeInput.trim();
  const matchedGroupPreview = useMemo(
    () => (trimmedGroupCode ? findActiveAdminByJoinCode(adminAccounts, trimmedGroupCode) : null),
    [adminAccounts, trimmedGroupCode]
  );
  const groupCodeInvalid = trimmedGroupCode.length > 0 && !matchedGroupPreview;

  const [importBanner, setImportBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [restorePreview, setRestorePreview] = useState<{
    rawText: string;
    fileName: string;
    profileCount: number;
    cogSessionCount: number;
    iqSessionCount: number;
    profileNames: string[];
  } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [resetInput, setResetInput] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = () => {
    if (!editName.trim()) return;
    audioService.play('click');
    onRenameProfile(activeProfile.id, editName.trim(), editRole.trim() || activeProfile.roleTag);
    setEditingProfile(false);
  };

  const handleSavePin = async (clear: boolean) => {
    const res = await onUpdatePin(activeProfile.id, clear ? null : pinInput.trim());
    if (res.ok) {
      audioService.play('correct');
      setPinBanner({
        ok: true,
        text: clear ? 'Profile PIN removed.' : 'Profile PIN updated successfully.',
      });
      setEditingPin(false);
      setPinInput('');
    } else {
      audioService.play('wrong');
      setPinBanner({ ok: false, text: res.error ?? 'Could not update PIN.' });
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      try {
        const parsed: unknown = JSON.parse(content);
        const validated = validateAndMigrateData(parsed);
        if (!validated.ok || !validated.data) {
          audioService.play('wrong');
          setImportBanner({
            ok: false,
            text: `${t.settings.importErrorPrefix} ${validated.error ?? (isHindi ? 'अमान्य बैकअप फ़ाइल।' : 'Invalid backup file.')}`,
          });
          return;
        }
        audioService.play('click');
        setImportBanner(null);
        setRestorePreview({
          rawText: content,
          fileName: file.name,
          profileCount: validated.data.profiles.length,
          cogSessionCount: validated.data.sessions.length,
          iqSessionCount: validated.data.iqSessions.length,
          profileNames: validated.data.profiles.slice(0, 4).map((p) => p.name),
        });
      } catch {
        audioService.play('wrong');
        setImportBanner({
          ok: false,
          text: `${t.settings.importErrorPrefix} ${
            isHindi
              ? 'यह फ़ाइल सही JSON बैकअप नहीं है। आपका मौजूदा डेटा पूरी तरह सुरक्षित है।'
              : 'File is not valid JSON. Your existing data remains completely untouched.'
          }`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!restorePreview) return;
    const res = onImportJson(restorePreview.rawText);
    setRestorePreview(null);
    if (res.ok) {
      audioService.play('correct');
      setImportBanner({ ok: true, text: t.settings.importSuccess });
    } else {
      audioService.play('wrong');
      setImportBanner({
        ok: false,
        text: `${t.settings.importErrorPrefix} ${res.error ?? (isHindi ? 'अमान्य बैकअप फ़ाइल।' : 'Invalid backup file.')}`,
      });
    }
  };

  const confirmReset = () => {
    if (resetInput.trim().toUpperCase() !== 'RESET') return;
    audioService.play('click');
    onResetCurrentProfile();
    setConfirmingReset(false);
    setResetInput('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Pinned Settings Header (shrink-0) */}
      <div className="shrink-0 border-b border-slate-200/70 bg-canvas/95 px-3 sm:px-4 py-2.5">
        <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-ink">
          {t.settings.title}
        </h1>
        <p className="text-xs text-slate-600 truncate">{t.settings.subtitle}</p>
      </div>

      {/* Internal Scrollable Settings Content */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-4 pt-3 pb-3 space-y-5">

      {/* 0. Language / भाषा Switcher Card */}
      <section className="bg-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 border border-teal-100">
            <Languages className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-ink">
              {isHindi ? 'भाषा / Language' : 'Language / भाषा'}
            </h2>
            <p className="text-xs text-slate-600">
              {isHindi
                ? 'पूरे Brain Gym ऐप, सभी 10 खेलों, IQ लैब और रिपोर्ट की भाषा तुरंत बदलें।'
                : 'Instantly switch Brain Gym, all 10 games, IQ Lab, and reports between English and Hindi.'}
            </p>
          </div>
        </div>
        <LanguageToggle />
      </section>

      {/* 1. My Account Card (Scoped cleanly to the logged-in user) */}
      <section className="bg-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700 border border-primary-100">
              <User className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">
                {isHindi ? 'मेरी प्रोफ़ाइल' : 'My Profile'}
              </h2>
              <p className="text-xs text-slate-600">
                {isHindi
                  ? 'अपना नाम, उम्र का समूह या पिन यहाँ से बदलें।'
                  : 'Manage your display name, optional PIN, or switch accounts from the Start Page.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onLogout();
            }}
            className="btn-secondary min-h-[42px] px-4 py-2 text-xs sm:text-sm"
          >
            <LogOut className="h-4 w-4 text-slate-600" aria-hidden="true" />
            {t.startPage.logoutBtn}
          </button>
        </div>

        <div className="rounded-2xl border border-primary-200 bg-primary-50/40 p-4 space-y-3">
          {editingProfile ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={40}
                aria-label="Edit display name"
                className="min-h-[44px] flex-1 min-w-[160px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
              />
              <input
                type="text"
                value={editRole}
                onChange={(e) => setEditRole(e.target.value)}
                maxLength={24}
                aria-label="Edit profile tag"
                className="min-h-[44px] w-36 rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
              <button
                type="button"
                onClick={handleSaveProfile}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-primary-600 text-white"
                aria-label={t.settings.saveBtn}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600"
                aria-label={t.settings.cancelBtn}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-extrabold text-ink">{activeProfile.name}</p>
                  <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {activeProfile.isGuest
                      ? isHindi
                        ? 'मेहमान सत्र'
                        : 'Guest Session'
                      : activeProfile.roleTag}
                  </span>
                  {activeProfile.pinHash && (
                    <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-bold text-indigo-800">
                      {isHindi ? 'पिन सुरक्षित' : 'PIN Protected'}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isHindi
                    ? `${sessionCount} सत्र दर्ज · ${
                        activeProfile.baselineLockedAt ? 'बेसलाइन तय' : 'बेसलाइन तैयार हो रहा है'
                      }`
                    : `${sessionCount} ${sessionCount === 1 ? 'session' : 'sessions'} logged · ${
                        activeProfile.baselineLockedAt ? 'Baseline locked' : 'Calibrating baseline'
                      }`}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {!activeProfile.isGuest && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setEditName(activeProfile.name);
                        setEditRole(activeProfile.roleTag);
                        setEditingProfile(true);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.settings.renameBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPin((prev) => !prev);
                        setPinInput('');
                        setPinBanner(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                      {activeProfile.pinHash
                        ? isHindi
                          ? 'पिन बदलें'
                          : 'Change PIN'
                        : isHindi
                          ? 'पिन सेट करें'
                          : 'Set Optional PIN'}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          {editingPin && !activeProfile.isGuest && (
            <div className="flex flex-wrap items-center gap-2 border-t border-primary-200/70 pt-3">
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter new PIN (4+ chars)"
                aria-label="New profile PIN"
                className="min-h-[42px] flex-1 min-w-[180px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
              />
              <button
                type="button"
                disabled={pinInput.trim().length < 4}
                onClick={() => handleSavePin(false)}
                className="min-h-[42px] rounded-xl bg-primary-600 px-4 text-xs font-bold text-white disabled:opacity-40"
              >
                Save PIN
              </button>
              {activeProfile.pinHash && (
                <button
                  type="button"
                  onClick={() => handleSavePin(true)}
                  className="min-h-[42px] rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900"
                >
                  Remove PIN
                </button>
              )}
            </div>
          )}

          {pinBanner && (
            <p
              role="status"
              className={`text-xs font-semibold ${pinBanner.ok ? 'text-teal-800' : 'text-rose-700'}`}
            >
              {pinBanner.text}
            </p>
          )}

          {/* Age Group & Kids-Friendly Mode Selector */}
          <div className="border-t border-primary-200/70 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-ink">
                  {isHindi ? 'उम्र का समूह और मोड' : 'Age Group & Calibration Mode'}
                </p>
                {isKidsAgeBand(activeProfile.ageBand) && (
                  <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900">
                    {isHindi ? 'बच्चों का मोड चालू' : 'Kids Mode Active'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {isHindi ? (
                  <>
                    <strong>बच्चे (8–15 वर्ष)</strong> चुनने पर स्टार बैज, आसान शब्द पहेलियाँ और बिना टाइमर वाला अभ्यास मिलता है।
                  </>
                ) : (
                  <>
                    Choosing <strong>Kids (8–15 yrs)</strong> enables star tiers, encouraging visual cues, simpler verbal puzzles, and gentle untimed defaults.
                  </>
                )}
              </p>
            </div>
            <CustomDropdown<IqAgeBand>
              ariaLabel="Profile age group"
              value={activeProfile.ageBand ?? '18-50'}
              options={getAgeBandOptions(locale).map((opt) => ({
                value: opt.value,
                label: opt.label,
                description: opt.description,
              }))}
              onChange={(nextBand) => onUpdateAgeBand(activeProfile.id, nextBand)}
              className="w-full sm:w-56 shrink-0"
              accent="indigo"
            />
          </div>
        </div>
      </section>

      {/* 1B. Join a Class / Clinic Group Card */}
      {!activeProfile.isGuest && (
        <section className="bg-card p-5 sm:p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">
                {isHindi ? 'कक्षा या क्लिनिक समूह से जुड़ें' : 'Join a Class / Clinic Group'}
              </h2>
              <p className="text-xs text-slate-600">
                {isHindi
                  ? 'अपने शिक्षक, डॉक्टर या कोच का जॉइन कोड डालकर समूह से जुड़ें — आपकी सारी प्रगति सुरक्षित रहेगी।'
                  : 'Link your account to a Teacher, Doctor, Coach, or Organization using their shareable Join Code — your progress stays intact.'}
              </p>
            </div>
          </div>

          {currentGroupAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    {getOrgTypeMeta(currentGroupAdmin.orgType, locale).badge}
                  </span>
                  <p className="text-sm font-extrabold text-ink truncate">
                    {currentGroupAdmin.orgName}
                  </p>
                </div>
                <p className="text-xs text-slate-600">
                  {isHindi ? 'संचालक:' : 'Managed by'}{' '}
                  <strong>{currentGroupAdmin.displayName}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const res = onLeaveGroup(activeProfile.id);
                  if (res.ok) {
                    audioService.play('click');
                    setGroupBanner({
                      ok: true,
                      text: isHindi
                        ? `"${currentGroupAdmin.orgName}" समूह छोड़ दिया गया। अब यह व्यक्तिगत खाता है।`
                        : `Left "${currentGroupAdmin.orgName}". Your profile is now a personal independent account.`,
                    });
                  } else {
                    audioService.play('wrong');
                    setGroupBanner({
                      ok: false,
                      text: res.error ?? (isHindi ? 'समूह छोड़ने में त्रुटि।' : 'Unable to leave group.'),
                    });
                  }
                }}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
              >
                {isHindi ? 'समूह छोड़ें' : 'Leave Group'}
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!trimmedGroupCode || groupCodeInvalid) return;
              const res = onJoinGroupByCode(activeProfile.id, trimmedGroupCode);
              if (res.ok) {
                audioService.play('correct');
                setGroupCodeInput('');
                setGroupBanner({
                  ok: true,
                  text: isHindi
                    ? `"${res.orgName}" (${res.displayName}) से जुड़ गए!`
                    : `Joined "${res.orgName}" (${res.displayName})!`,
                });
              } else {
                audioService.play('wrong');
                setGroupBanner({
                  ok: false,
                  text:
                    res.error ??
                    (isHindi
                      ? 'कोड नहीं मिला या बंद है। अपने शिक्षक/एडमिन से जांचें।'
                      : 'Code not found or inactive.'),
                });
              }
            }}
            className="space-y-2.5"
          >
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={groupCodeInput}
                onChange={(e) => {
                  setGroupCodeInput(e.target.value.toUpperCase());
                  setGroupBanner(null);
                }}
                placeholder={
                  isHindi
                    ? 'कक्षा / क्लिनिक कोड लिखें (जैसे: TCH-7K4M)'
                    : currentGroupAdmin
                      ? 'Enter a new code to switch groups (e.g., TCH-7K4M)'
                      : 'Enter Class / Clinic Code (e.g., TCH-7K4M)'
                }
                aria-label="Class or Clinic Join Code"
                maxLength={16}
                autoCapitalize="characters"
                spellCheck={false}
                className={`min-h-[48px] flex-1 min-w-[200px] rounded-xl border bg-white px-3.5 font-mono text-sm font-bold tracking-wider uppercase ${
                  groupCodeInvalid
                    ? 'border-rose-400'
                    : matchedGroupPreview
                    ? 'border-teal-400'
                    : 'border-slate-300'
                }`}
              />
              <button
                type="submit"
                disabled={!matchedGroupPreview}
                className="btn-primary min-h-[48px] px-5 text-xs disabled:opacity-50"
              >
                {currentGroupAdmin
                  ? isHindi
                    ? 'समूह बदलें'
                    : 'Switch Group'
                  : isHindi
                    ? 'समूह से जुड़ें'
                    : 'Join Group'}
              </button>
            </div>

            {matchedGroupPreview && (
              <div
                role="status"
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700" aria-hidden="true" />
                <span>
                  {isHindi
                    ? `✓ जुड़ेंगे: ${matchedGroupPreview.orgName} (${matchedGroupPreview.displayName})`
                    : `✓ Will join: ${matchedGroupPreview.orgName} (${matchedGroupPreview.displayName})`}
                </span>
              </div>
            )}

            {groupCodeInvalid && (
              <p role="alert" className="flex items-start gap-1.5 text-xs font-semibold text-rose-700">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isHindi
                    ? 'कोड नहीं मिला या बंद है। अपने शिक्षक/एडमिन से जांचें।'
                    : 'Code not found or inactive. Double-check with your admin.'}
                </span>
              </p>
            )}

            {groupBanner && (
              <p
                role="status"
                className={`text-xs font-semibold ${
                  groupBanner.ok ? 'text-teal-800' : 'text-rose-700'
                }`}
              >
                {groupBanner.text}
              </p>
            )}
          </form>
        </section>
      )}

      {/* 2. Accessibility & Sensory Controls */}
      <section className="bg-card p-5 sm:p-6 space-y-5">
        <h2 className="text-lg font-bold text-ink">{t.settings.accessibilityTitle}</h2>

        <div className="divide-y divide-slate-100">
          {/* Audio Cues */}
          <div className="flex items-center justify-between gap-4 py-3.5 first:pt-0">
            <div className="flex items-start gap-3">
              <Volume2 className="mt-0.5 h-5 w-5 text-primary-600 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink">{t.settings.soundLabel}</p>
                <p className="text-xs text-slate-600">{t.settings.soundDesc}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.settings.soundLabel}
              aria-checked={settings.soundEnabled}
              onClick={() => onUpdateSettings({ soundEnabled: !settings.soundEnabled })}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                settings.soundEnabled ? 'bg-primary-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.soundEnabled ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Reduced Motion */}
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex items-start gap-3">
              <Sparkles className="mt-0.5 h-5 w-5 text-secondary-600 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink">{t.settings.reducedMotionLabel}</p>
                <p className="text-xs text-slate-600">{t.settings.reducedMotionDesc}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.settings.reducedMotionLabel}
              aria-checked={settings.reducedMotion}
              onClick={() => onUpdateSettings({ reducedMotion: !settings.reducedMotion })}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                settings.reducedMotion ? 'bg-primary-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.reducedMotion ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Color-Blind Safe Mode */}
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div className="flex items-start gap-3">
              <Eye className="mt-0.5 h-5 w-5 text-amber-600 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink">{t.settings.colorBlindLabel}</p>
                <p className="text-xs text-slate-600">{t.settings.colorBlindDesc}</p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-label={t.settings.colorBlindLabel}
              aria-checked={settings.colorBlindMode}
              onClick={() => onUpdateSettings({ colorBlindMode: !settings.colorBlindMode })}
              className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors ${
                settings.colorBlindMode ? 'bg-primary-600' : 'bg-slate-300'
              }`}
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-xs transition-transform ${
                  settings.colorBlindMode ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Font Scale */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4">
            <div className="flex items-start gap-3">
              <Type className="mt-0.5 h-5 w-5 text-slate-700 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-ink">{t.settings.fontScaleLabel}</p>
                <p className="text-xs text-slate-600">
                  {isHindi
                    ? 'पढ़ने की आसानी के लिए अक्षरों का आकार बढ़ाएं या सामान्य रखें।'
                    : 'Scales interface typography smoothly for readability.'}
                </p>
              </div>
            </div>
            <div className="inline-flex rounded-xl border border-border bg-slate-50 p-1">
              {(
                [
                  { id: 'normal', label: t.settings.fontNormal },
                  { id: 'large', label: t.settings.fontLarge },
                  { id: 'xl', label: t.settings.fontXl },
                ] as Array<{ id: FontScale; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={settings.fontScale === opt.id}
                  onClick={() => onUpdateSettings({ fontScale: opt.id })}
                  className={`min-h-[44px] rounded-lg px-4 text-xs font-bold transition-all ${
                    settings.fontScale === opt.id
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 3. Friendly Save & Move Your Progress (Backup / Restore with Preview Modal) */}
      <section className="bg-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-ink">
            {isHindi ? 'अपनी प्रगति सेव करें और ट्रांसफर करें' : 'Save & Move Your Progress'}
          </h2>
          <p className="text-xs text-slate-600">
            {isHindi
              ? 'आपके सभी लेवल और अभ्यास रिकॉर्ड केवल आपके डिवाइस में सेव रहते हैं। कभी भी बैकअप फ़ाइल सेव करें या दूसरे डिवाइस से वापस लाएं।'
              : 'All adaptive levels and sessions stay private on your device. Save a backup copy anytime or restore from a saved file with a preview before anything changes.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onExportJson();
            }}
            className="btn-primary"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {t.settings.exportBtn}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            {t.settings.importBtn}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        {importBanner && (
          <div
            role="status"
            className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
              importBanner.ok
                ? 'border-teal-200 bg-teal-50 text-teal-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {importBanner.text}
          </div>
        )}
      </section>

      {/* Restore Preview Modal (Portaled to document.body so scroll never clips) */}
      {restorePreview &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[95] flex items-start sm:items-center justify-center bg-slate-900/55 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] px-4 backdrop-blur-xs overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="restore-preview-title"
            onClick={() => setRestorePreview(null)}
          >
            <div
              className="my-auto w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-elevated space-y-4 animate-pop-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="restore-preview-title" className="text-lg font-extrabold text-ink">
                    {isHindi ? 'बैकअप पूर्वावलोकन (Restore Preview)' : 'Backup Restore Preview'}
                  </h2>
                  <p className="text-xs text-slate-500 truncate max-w-[260px]">
                    {restorePreview.fileName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRestorePreview(null)}
                  aria-label={t.settings.cancelBtn}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="font-mono text-xl font-black text-ink tabular-nums">
                    {restorePreview.profileCount}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {isHindi ? 'प्रोफ़ाइल' : 'Profiles'}
                  </p>
                </div>
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3">
                  <p className="font-mono text-xl font-black text-primary-700 tabular-nums">
                    {restorePreview.cogSessionCount}
                  </p>
                  <p className="text-[11px] font-semibold text-primary-800">
                    {isHindi ? 'दिमागी सत्र' : 'Cog. Runs'}
                  </p>
                </div>
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
                  <p className="font-mono text-xl font-black text-secondary-700 tabular-nums">
                    {restorePreview.iqSessionCount}
                  </p>
                  <p className="text-[11px] font-semibold text-secondary-800">
                    {isHindi ? 'IQ सत्र' : 'IQ Runs'}
                  </p>
                </div>
              </div>

              {restorePreview.profileNames.length > 0 && (
                <p className="text-xs text-slate-600">
                  <strong className="text-ink">{isHindi ? 'शामिल खाते:' : 'Included profiles:'}</strong>{' '}
                  {restorePreview.profileNames.join(', ')}
                  {restorePreview.profileCount > 4 ? ` +${restorePreview.profileCount - 4}` : ''}
                </p>
              )}

              <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
                {isHindi
                  ? 'पुष्टि करने पर यह बैकअप आपके वर्तमान स्थानीय रिकॉर्ड को बदल देगा।'
                  : 'Confirming will replace current local records with this validated backup archive.'}
              </p>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setRestorePreview(null)}
                  className="btn-secondary min-h-[44px] px-4 text-xs"
                >
                  {t.settings.cancelBtn}
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRestore}
                  className="btn-primary min-h-[44px] px-5 text-xs"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {isHindi ? 'पुष्टि करें और वापस लाएं' : 'Confirm & Restore'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. Guarded Start Fresh / Reset Current Profile (With Save Copy First) */}
      <section className="bg-card p-5 sm:p-6 space-y-4 border-rose-200">
        <div className="space-y-1">
          <h2 className="text-lg font-bold text-rose-800">
            {isHindi ? 'नई शुरुआत करें (डेटा रीसेट)' : 'Start Fresh (Reset Progress)'}
          </h2>
          <p className="text-xs text-slate-600">{t.settings.resetDesc}</p>
        </div>

        {!confirmingReset ? (
          <div>
            <button
              type="button"
              onClick={() => {
                setConfirmingReset(true);
                setResetInput('');
              }}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 text-sm font-bold text-rose-800 hover:bg-rose-100"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {t.settings.resetProfileBtn} ({activeProfile.name})
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-rose-300 bg-rose-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-rose-900">
                {isHindi
                  ? `"${activeProfile.name}" के सभी अभ्यास और लेवल रीसेट करने की पुष्टि करें`
                  : `Confirm resetting all sessions & levels for “${activeProfile.name}”`}
              </p>
              <button
                type="button"
                onClick={() => {
                  audioService.play('click');
                  onExportJson();
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-teal-300 bg-white px-3 text-xs font-bold text-teal-800 hover:bg-teal-50"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isHindi ? 'पहले कॉपी सेव करें और रीसेट' : 'Save Copy First & Reset'}</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="reset-confirm-input" className="text-xs font-semibold text-rose-800">
                {t.settings.confirmResetPrompt}
              </label>
              <input
                id="reset-confirm-input"
                type="text"
                value={resetInput}
                onChange={(e) => setResetInput(e.target.value)}
                placeholder="RESET"
                className="min-h-[42px] w-36 rounded-xl border border-rose-300 bg-white px-3 font-mono text-sm font-bold uppercase"
              />
              <button
                type="button"
                disabled={resetInput.trim().toUpperCase() !== 'RESET'}
                onClick={confirmReset}
                className="min-h-[42px] rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-40"
              >
                {t.settings.confirmResetBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingReset(false);
                  setResetInput('');
                }}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-700"
              >
                {t.settings.cancelBtn}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. About, Studio Credit, User Guide & Dignified Medical Disclaimer */}
      <section className="bg-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-ink">{t.settings.aboutTitle}</h2>
          <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-600">
            v1.0.0 · {t.settings.schemaLabel}: v{CURRENT_SCHEMA_VERSION} · Locale: {locale}
          </span>
        </div>
        <p className="text-sm text-slate-600 leading-relaxed">{t.settings.aboutBody}</p>

        {/* Compact SUM & SAN LAB Creator Card */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 shadow-xs">
                <StudioBrandIcon className="w-9 h-9" />
              </div>
              <div>
                <p className="text-sm font-extrabold tracking-wide text-ink">{STUDIO_NAME}</p>
                <p className="text-xs font-semibold text-primary-700">{STUDIO_SUBTITLE}</p>
              </div>
            </div>
            <StudioCreditBadge compact />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {isHindi
              ? 'हम मुफ़्त, गोपनीयता-प्रथम और ऑफ़लाइन चलने वाले टूल बनाते हैं ताकि हर व्यक्ति का दिमाग तेज, जिज्ञासु और सक्रिय रहे — बिना किसी विज्ञापन या शुल्क के।'
              : STUDIO_MISSION}
          </p>
        </div>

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
            <span>{t.settings.viewGuideBtn}</span>
          </button>
        </div>
        <WellnessDisclaimer variant="card" />
      </section>
      </div>
    </div>
  );
};
