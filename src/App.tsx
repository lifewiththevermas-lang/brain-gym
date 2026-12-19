import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AccessibilitySettings,
  ActiveMixState,
  AppStorageData,
  GameId,
  GameRunResult,
  NavTab,
  Pillar,
} from './types/cognitive';
import type { IqPillar, IqSessionRecord } from './types/iq';
import { MASTER_ADMIN_ID, storageService } from './services/storageService';
import { resetRequestService } from './services/resetRequestService';
import { audioService } from './services/audioService';
import { GAME_MAP } from './services/gameRegistry';
import { selectDailyMixGames } from './services/adaptiveEngine';
import {
  downloadMasteryCertificatePdf,
  downloadUnifiedPdfReport,
} from './services/pdfReportService';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageProvider } from './context/LanguageContext';
import { Layout } from './components/Layout';
import { GameShell } from './components/GameShell';
import { OnboardingGuideModal } from './components/OnboardingGuideModal';
import { CelebrationFireworks } from './components/CelebrationFireworks';
import { SwUpdateToast } from './components/SwUpdateToast';
import { renderCognitiveGame } from './games/GameRenderer';
import { StartPage } from './views/StartPage';
import { AdminDashboard } from './views/AdminDashboard';
import { HomeView } from './views/HomeView';
import { GamesHubView } from './views/GamesHubView';
import { IqLabView } from './views/IqLabView';
import { AnalyticsView } from './views/AnalyticsView';
import { PrintReportView } from './views/PrintReportView';
import { SettingsView } from './views/SettingsView';

function isAdminRouteRequested(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.hash.toLowerCase() === '#admin') return true;
  const portal = new URLSearchParams(window.location.search).get('portal');
  return portal?.toLowerCase() === 'admin';
}

export const App: React.FC = () => {
  const [initialLoad] = useState(() => storageService.load());
  const [storageWarning, setStorageWarning] = useState<string | null>(
    !initialLoad.ok && initialLoad.error ? initialLoad.error : null
  );
  const [data, setData] = useState<AppStorageData>(() => initialLoad.data!);

  const handlePersistLocale = useCallback((nextLocale: 'en' | 'hi') => {
    setData((prev) => {
      if (prev.settings.locale === nextLocale) return prev;
      const next: AppStorageData = {
        ...prev,
        settings: { ...prev.settings, locale: nextLocale },
      };
      storageService.save(next);
      return next;
    });
  }, []);

  const [adminRouteActive, setAdminRouteActive] = useState<boolean>(() => isAdminRouteRequested());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [hubFilter, setHubFilter] = useState<Pillar | 'all'>('all');
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);
  const [mixState, setMixState] = useState<ActiveMixState | null>(null);
  const [showPrintReport, setShowPrintReport] = useState(false);
  const [manualGuideOpen, setManualGuideOpen] = useState(false);
  const [celebrationState, setCelebrationState] = useState<{
    open: boolean;
    pillarOrGameName: string;
    domain: 'iq' | 'cognitive';
    onReplay: () => void;
  } | null>(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('celebration') === 'demo'
    ) {
      return {
        open: true,
        pillarOrGameName: 'Fluid Reasoning',
        domain: 'iq',
        onReplay: () => {},
      };
    }
    return null;
  });

  // Sync audio & root HTML accessibility attributes
  useEffect(() => {
    audioService.setEnabled(data.settings.soundEnabled);
    document.documentElement.dataset.fontScale = data.settings.fontScale;
    document.documentElement.dataset.reducedMotion = String(data.settings.reducedMotion);
    document.documentElement.dataset.colorBlind = String(data.settings.colorBlindMode);
  }, [data.settings]);

  // Seed default SHA-256 hashed Admin account (`SUM&SUN`) once without touching user profiles/sessions
  useEffect(() => {
    let cancelled = false;
    void storageService.ensureDefaultAdminAsync(data).then(({ changed, nextData }) => {
      if (!cancelled && changed) {
        setData(nextData);
      }
    });
    return () => {
      cancelled = true;
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for hidden #admin hash & ?portal=admin history navigation (including Browser Back)
  useEffect(() => {
    const syncAdminRoute = () => {
      setAdminRouteActive(isAdminRouteRequested());
    };
    window.addEventListener('hashchange', syncAdminRoute);
    window.addEventListener('popstate', syncAdminRoute);
    return () => {
      window.removeEventListener('hashchange', syncAdminRoute);
      window.removeEventListener('popstate', syncAdminRoute);
    };
  }, []);

  const openAdminRoute = useCallback(() => {
    if (window.location.hash !== '#admin') {
      window.location.hash = '#admin';
    }
    setAdminRouteActive(true);
    setActiveGameId(null);
    setShowPrintReport(false);
  }, []);

  const clearAdminHash = useCallback(() => {
    const url = new URL(window.location.href);
    url.hash = '';
    if (url.searchParams.get('portal')?.toLowerCase() === 'admin') {
      url.searchParams.delete('portal');
    }
    const cleanPath = `${url.pathname}${url.search}`;
    window.history.replaceState(null, '', cleanPath);
    setAdminRouteActive(false);
  }, []);

  const activeProfile = useMemo(() => {
    const sessionProfileId =
      data.activeSession?.role === 'user' ? data.activeSession.profileId : data.activeProfileId;
    return data.profiles.find((p) => p.id === sessionProfileId) ?? data.profiles[0]!;
  }, [data.activeProfileId, data.activeSession, data.profiles]);

  const profileSessions = useMemo(
    () => data.sessions.filter((s) => s.profileId === activeProfile.id),
    [data.sessions, activeProfile.id]
  );

  const profileIqSessions = useMemo(
    () => data.iqSessions.filter((s) => s.profileId === activeProfile.id),
    [data.iqSessions, activeProfile.id]
  );

  const handlePersist = useCallback((next: AppStorageData) => {
    setData(next);
    const res = storageService.save(next);
    setStorageWarning(res.ok ? null : res.error ?? null);
  }, []);

  const handleUpdateSettings = useCallback(
    (partial: Partial<AccessibilitySettings>) => {
      handlePersist({
        ...data,
        settings: {
          ...data.settings,
          ...partial,
        },
      });
    },
    [data, handlePersist]
  );

  const handleSignOut = useCallback(() => {
    setActiveGameId(null);
    setMixState(null);
    setShowPrintReport(false);
    setManualGuideOpen(false);
    setActiveTab('home');
    clearAdminHash();
    const { nextData, saveResult } = storageService.signOut(data);
    setData(nextData);
    setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
  }, [clearAdminHash, data]);

  const handleStartDailyMix = useCallback((queue: GameId[]) => {
    if (queue.length === 0) return;
    setShowPrintReport(false);
    setMixState({ queue, currentIndex: 0, completedSessionIds: [] });
    setActiveGameId(queue[0]!);
  }, []);

  const handleLaunchGame = useCallback((gameId: GameId) => {
    setShowPrintReport(false);
    setMixState(null);
    setActiveGameId(gameId);
  }, []);

  const handleExitGame = useCallback(() => {
    setActiveGameId(null);
    setMixState(null);
  }, []);

  const handleSessionComplete = useCallback(
    (result: GameRunResult, levelPlayed: number) => {
      const targetGameId = activeGameId!;
      const { nextData, session, justLockedBaseline, earnedGrandmaster, saveResult } =
        storageService.recordSession(data, {
          gameId: targetGameId,
          score: result.score,
          accuracy: result.accuracy,
          avgReactionMs: result.avgReactionMs,
          rtVariabilityMs: result.rtVariabilityMs,
          omissionErrors: result.omissionErrors,
          commissionErrors: result.commissionErrors,
          switchCostMs: result.switchCostMs,
          trialsCompleted: result.trialsCompleted,
          levelPlayed,
          meta: result.meta,
        });
      setData(nextData);
      setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
      setMixState((prev) =>
        prev
          ? {
              ...prev,
              completedSessionIds: [...prev.completedSessionIds, session.id],
            }
          : null
      );
      if (earnedGrandmaster) {
        setCelebrationState({
          open: true,
          pillarOrGameName: GAME_MAP[targetGameId].name,
          domain: 'cognitive',
          onReplay: () => {
            setCelebrationState(null);
            handleLaunchGame(targetGameId);
          },
        });
      }
      return { session, justLockedBaseline };
    },
    [activeGameId, data, handleLaunchGame]
  );

  const handleSaveIqSession = useCallback(
    (params: {
      session: Omit<IqSessionRecord, 'id' | 'profileId' | 'timestamp' | 'isoTimestamp'>;
      updatedIqLevels: Partial<Record<IqPillar, number>>;
      masteredPillar?: IqPillar;
      masteredPillarLabel?: string;
    }): { iqSession: IqSessionRecord; earnedGrandmaster: boolean } => {
      const { nextData, iqSession, earnedGrandmaster, saveResult } =
        storageService.recordIqSession(data, params);
      setData(nextData);
      setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
      return { iqSession, earnedGrandmaster };
    },
    [data]
  );

  const handleNextMixGame = useCallback(() => {
    if (!mixState) return;
    const nextIdx = mixState.currentIndex + 1;
    const nextGame = mixState.queue[nextIdx];
    if (!nextGame) {
      handleExitGame();
      return;
    }
    setMixState({ ...mixState, currentIndex: nextIdx });
    setActiveGameId(nextGame);
  }, [handleExitGame, mixState]);

  const handleExportJson = useCallback(() => {
    const json = storageService.exportJson(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brain-gym-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [data]);

  const handleImportJson = useCallback((raw: string) => {
    const res = storageService.importJson(raw);
    if (res.ok && res.data) {
      setData(res.data);
      setStorageWarning(null);
      return { ok: true };
    }
    return { ok: false, error: res.error };
  }, []);

  const handleDownloadDirectPdf = useCallback(() => {
    downloadUnifiedPdfReport({
      profile: activeProfile,
      sessions: profileSessions,
      iqSessions: profileIqSessions,
    });
  }, [activeProfile, profileIqSessions, profileSessions]);

  const handleCloseGuide = useCallback(() => {
    setManualGuideOpen(false);
    if (data.activeSession?.role === 'user' && !activeProfile.hasSeenOnboarding) {
      const { nextData, saveResult } = storageService.markOnboardingSeen(data, activeProfile.id);
      setData(nextData);
      setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
    }
  }, [activeProfile.hasSeenOnboarding, activeProfile.id, data]);

  const handleStartFirstSession = useCallback(() => {
    setManualGuideOpen(false);
    if (data.activeSession?.role !== 'user') return;
    if (!activeProfile.hasSeenOnboarding) {
      const { nextData, saveResult } = storageService.markOnboardingSeen(data, activeProfile.id);
      setData(nextData);
      setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
    }
    const queue = selectDailyMixGames(activeProfile, profileSessions);
    handleStartDailyMix(queue);
  }, [activeProfile, data, handleStartDailyMix, profileSessions]);

  // Resolve active approved Admin (Master Admin or approved Sub-Admin)
  const activeAdmin = useMemo(() => {
    if (data.activeSession?.role !== 'admin') return null;
    const matched =
      (data.activeSession.adminId
        ? data.adminAccounts.find((a) => a.id === data.activeSession?.adminId)
        : undefined) ??
      data.adminAccounts.find((a) => a.role === 'master_admin') ??
      data.adminAccount;
    if (!matched || matched.status !== 'approved') return null;
    return matched;
  }, [data.activeSession, data.adminAccount, data.adminAccounts]);

  // 1. ADMIN SESSION -> Dedicated Master Admin / Isolated Sub-Admin Console
  if (data.activeSession?.role === 'admin' && activeAdmin) {
    const isMaster = activeAdmin.role === 'master_admin';
    return (
      <LanguageProvider
        initialLocale={data.settings.locale}
        onPersistLocale={handlePersistLocale}
      >
        <ErrorBoundary scope="app" onExit={handleSignOut}>
        <AdminDashboard
          adminAccount={activeAdmin}
          adminAccounts={data.adminAccounts}
          profiles={data.profiles}
          sessions={data.sessions}
          iqSessions={data.iqSessions}
          passwordResetRequests={data.passwordResetRequests ?? []}
          onCreateProfile={async (params) => {
            const enforcedOwnerId = isMaster ? params.ownerAdminId : activeAdmin.id;
            const { nextData, saveResult } = await storageService.addProfileAsync(data, {
              ...params,
              ownerAdminId: enforcedOwnerId,
            });
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onResetUserPin={async (profileId, newPin) => {
            const target = data.profiles.find((p) => p.id === profileId);
            if (
              !target ||
              (!isMaster && (target.ownerAdminId ?? MASTER_ADMIN_ID) !== activeAdmin.id)
            ) {
              return { ok: false, error: 'Access denied: profile is outside your group.' };
            }
            const { nextData, saveResult } = await storageService.resetUserPinAsync(
              data,
              profileId,
              newPin
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onDeleteProfile={(profileId) => {
            const { nextData, saveResult } = storageService.deleteProfile(
              data,
              profileId,
              activeAdmin
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onApproveSubAdmin={(subAdminId) => {
            if (!isMaster) return { ok: false, error: 'Only Master Admin can approve Sub-Admins.' };
            const { nextData, joinCode, saveResult } = storageService.approveSubAdmin(
              data,
              subAdminId,
              activeAdmin.username
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true, joinCode };
            }
            return { ok: false, error: saveResult.error };
          }}
          onRegenerateSubAdminJoinCode={(subAdminId) => {
            if (!isMaster && subAdminId !== activeAdmin.id) {
              return { ok: false, error: 'Access denied: cannot regenerate another admin’s code.' };
            }
            const { nextData, newJoinCode, saveResult } =
              storageService.regenerateSubAdminJoinCode(data, subAdminId);
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true, newJoinCode };
            }
            return { ok: false, error: saveResult.error };
          }}
          onToggleSuspendSubAdmin={(subAdminId) => {
            if (!isMaster) return { ok: false, error: 'Only Master Admin can suspend Sub-Admins.' };
            const { nextData, saveResult } = storageService.toggleSuspendSubAdmin(
              data,
              subAdminId
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onDeleteSubAdmin={(subAdminId) => {
            if (!isMaster) return { ok: false, error: 'Only Master Admin can remove Sub-Admins.' };
            const { nextData, saveResult } = storageService.deleteSubAdmin(data, subAdminId);
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onResetSubAdminPassword={async (subAdminId, newPasscode) => {
            if (!isMaster) {
              return { ok: false, error: 'Only Master Admin can reset Sub-Admin passwords.' };
            }
            const { nextData, saveResult } = await storageService.resetSubAdminPasswordAsync(
              data,
              subAdminId,
              newPasscode
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onResolveResetRequest={async (requestId, targetProfileId) => {
            const target = data.profiles.find((p) => p.id === targetProfileId);
            if (
              !target ||
              (!isMaster && (target.ownerAdminId ?? MASTER_ADMIN_ID) !== activeAdmin.id)
            ) {
              return { ok: false, error: 'Access denied: profile is outside your group.' };
            }
            const res = await resetRequestService.resolveWithTemporaryPassword(
              data,
              requestId,
              targetProfileId
            );
            if (res.ok && res.nextData) {
              setData(res.nextData);
              return {
                ok: true,
                tempPassword: res.tempPassword,
                profileName: res.profileName,
              };
            }
            return { ok: false, error: res.error };
          }}
          onDismissResetRequest={(requestId) => {
            const { nextData, saveResult } = resetRequestService.dismissRequest(data, requestId);
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onChangeAdminPassword={async (params) => {
            const res = await storageService.changeAdminPasswordAsync(data, {
              ...params,
              adminId: activeAdmin.id,
            });
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onRegenerateRecoveryKey={async (newRecoveryKey) => {
            if (!isMaster) {
              return { ok: false, error: 'Only Master Admin can rotate the Recovery Key.' };
            }
            const res = await storageService.regenerateAdminRecoveryKeyAsync(data, newRecoveryKey);
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onUpdateAdminEmail={(email) => {
            const { nextData, saveResult } = storageService.updateAdminContactEmail(
              data,
              email,
              activeAdmin.id
            );
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
          onExportBulkJson={() => {
            const json = storageService.exportScopedJson(data, activeAdmin);
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const slug = isMaster
              ? 'all-groups'
              : activeAdmin.orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28);
            a.href = url;
            a.download = `brain-gym-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
          }}
          onImportJson={(raw) => {
            if (!isMaster) {
              return { ok: false, error: 'Only Master Admin can restore full device backups.' };
            }
            const res = storageService.importJson(raw, {
              adminAccount: data.adminAccount!,
              activeSession: data.activeSession!,
            });
            if (res.ok && res.data) {
              setData(res.data);
              setStorageWarning(null);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onOpenGuide={() => setManualGuideOpen(true)}
          onSignOut={handleSignOut}
        />
        <OnboardingGuideModal
          open={manualGuideOpen}
          onClose={() => setManualGuideOpen(false)}
          onStartFirstSession={() => setManualGuideOpen(false)}
        />
      </ErrorBoundary>
      </LanguageProvider>
    );
  }

  // 2. NO ACTIVE SESSION OR HIDDEN #admin GATE -> StartPage (User Auth or Admin Sign In/Apply)
  if (!data.activeSession || adminRouteActive || (data.activeSession.role === 'admin' && !activeAdmin)) {
    return (
      <LanguageProvider
        initialLocale={data.settings.locale}
        onPersistLocale={handlePersistLocale}
      >
      <ErrorBoundary scope="app">
        <StartPage
          profiles={data.profiles}
          adminAccount={data.adminAccount}
          adminAccounts={data.adminAccounts}
          initialAdminMode={adminRouteActive}
          onExitAdminHash={clearAdminHash}
          onOpenAdminHash={openAdminRoute}
          onUserSignIn={async (profileId, pin) => {
            const res = await storageService.authenticateUserAsync(data, profileId, pin);
            if (res.ok && res.data) {
              clearAdminHash();
              setData(res.data);
              setActiveTab('home');
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onUserRegister={async (name, roleTag, pin, email, joinCode) => {
            const res = await storageService.registerUserAndSignInAsync(
              data,
              name,
              roleTag,
              pin,
              email,
              joinCode
            );
            if (res.ok && res.data) {
              clearAdminHash();
              setData(res.data);
              setActiveTab('home');
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onContinueAsGuest={() => {
            const res = storageService.enterGuestSession(data);
            if (res.ok && res.data) {
              clearAdminHash();
              setData(res.data);
              setActiveTab('home');
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onSubmitUserResetRequest={async (params) => {
            const res = await resetRequestService.submitResetRequest(data, params);
            if (res.ok && res.nextData) {
              setData(res.nextData);
              return { ok: true, confirmationMessage: res.confirmationMessage };
            }
            return { ok: false, error: res.error };
          }}
          onAdminSetup={async (params) => {
            const res = await storageService.registerAdminAsync(data, params);
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onAdminSignIn={async (username, passcode) => {
            const res = await storageService.authenticateAdminAsync(data, username, passcode);
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onApplySubAdmin={async (params) => {
            const res = await storageService.applySubAdminAsync(data, params);
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onAdminRecoverWithKey={async (params) => {
            const res = await storageService.recoverAdminWithKeyAsync(data, params);
            if (res.ok && res.data) {
              setData(res.data);
              return { ok: true };
            }
            return { ok: false, error: res.error };
          }}
          onDownloadBackupFirst={handleExportJson}
          onAdminEmergencyWipe={() => {
            const { nextData, saveResult } = storageService.emergencyWipeWorkspace();
            if (saveResult.ok) {
              setData(nextData);
              return { ok: true };
            }
            return { ok: false, error: saveResult.error };
          }}
        />
        <SwUpdateToast />
      </ErrorBoundary>
      </LanguageProvider>
    );
  }

  // 3. USER SESSION — ACTIVE COGNITIVE LAB GAME (Distraction-free GameShell)
  if (activeGameId) {
    const gameDef = GAME_MAP[activeGameId];
    return (
      <LanguageProvider
        initialLocale={data.settings.locale}
        onPersistLocale={handlePersistLocale}
      >
      <ErrorBoundary scope="app" onExit={handleExitGame}>
        <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden flex flex-col bg-canvas text-ink">
          <GameShell
            game={gameDef}
            level={activeProfile.levels[activeGameId]}
            colorBlindMode={data.settings.colorBlindMode}
            reducedMotion={data.settings.reducedMotion}
            mixState={mixState}
            onSessionComplete={handleSessionComplete}
            onExit={handleExitGame}
            onNextMixGame={handleNextMixGame}
            renderGame={(props) => renderCognitiveGame(activeGameId, props)}
          />
        </div>
        <CelebrationFireworks
          open={Boolean(celebrationState?.open)}
          pillarOrGameName={celebrationState?.pillarOrGameName ?? gameDef.name}
          domain={celebrationState?.domain ?? 'cognitive'}
          reducedMotion={data.settings.reducedMotion}
          onDownloadCertificate={() =>
            downloadMasteryCertificatePdf({
              profileName: activeProfile.name,
              pillarOrGameName: celebrationState?.pillarOrGameName ?? gameDef.name,
              domain: celebrationState?.domain ?? 'cognitive',
            })
          }
          onReplayLevel10={() => {
            const replayFn = celebrationState?.onReplay;
            setCelebrationState(null);
            replayFn?.();
          }}
          onClose={() => setCelebrationState(null)}
        />
        <SwUpdateToast />
      </ErrorBoundary>
      </LanguageProvider>
    );
  }

  // 4. USER SESSION — UNIFIED 5-TAB WORKSPACE (Home | Cognitive Lab | IQ Lab | Analytics | Settings)
  const isGuideOpen =
    manualGuideOpen || (!activeProfile.hasSeenOnboarding && !showPrintReport);

  return (
    <LanguageProvider
      initialLocale={data.settings.locale}
      onPersistLocale={handlePersistLocale}
    >
    <ErrorBoundary scope="app">
      <Layout
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setShowPrintReport(false);
          if (tab === 'cognitive') setHubFilter('all');
          setActiveTab(tab);
        }}
        activeProfile={activeProfile}
        onLogout={handleSignOut}
        soundEnabled={data.settings.soundEnabled}
        onToggleSound={() =>
          handleUpdateSettings({ soundEnabled: !data.settings.soundEnabled })
        }
        onOpenGuide={() => setManualGuideOpen(true)}
        storageWarning={storageWarning}
      >
        {showPrintReport ? (
          <PrintReportView
            profile={activeProfile}
            sessions={profileSessions}
            iqSessions={profileIqSessions}
            onClose={() => setShowPrintReport(false)}
          />
        ) : activeTab === 'home' ? (
          <HomeView
            profile={activeProfile}
            sessions={profileSessions}
            iqSessions={profileIqSessions}
            allProfiles={data.profiles}
            allSessions={data.sessions}
            allIqSessions={data.iqSessions}
            reducedMotion={data.settings.reducedMotion}
            onEnterCognitiveLab={() => {
              setHubFilter('all');
              setActiveTab('cognitive');
            }}
            onStartDailyMix={handleStartDailyMix}
            onEnterIqLab={() => setActiveTab('iq')}
            onOpenAnalytics={() => setActiveTab('analytics')}
            onOpenAdmin={openAdminRoute}
          />
        ) : activeTab === 'cognitive' ? (
          <GamesHubView
            profile={activeProfile}
            sessions={profileSessions}
            initialPillarFilter={hubFilter}
            onLaunchGame={handleLaunchGame}
            onStartDailyMix={handleStartDailyMix}
          />
        ) : activeTab === 'iq' ? (
          <IqLabView
            profile={activeProfile}
            sessions={profileSessions}
            iqSessions={profileIqSessions}
            reducedMotion={data.settings.reducedMotion}
            onUpdateAgeBand={(ageBand) => {
              const { nextData, saveResult } = storageService.updateProfileAgeBand(
                data,
                activeProfile.id,
                ageBand
              );
              setData(nextData);
              setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
            }}
            onSaveIqSession={handleSaveIqSession}
            onGrandmasterTriggered={(info) =>
              setCelebrationState({
                open: true,
                pillarOrGameName: info.pillarOrGameName,
                domain: info.domain,
                onReplay: () => {
                  setCelebrationState(null);
                  info.onReplay();
                },
              })
            }
            onLaunchCognitiveGame={handleLaunchGame}
            onDownloadPdf={handleDownloadDirectPdf}
          />
        ) : activeTab === 'analytics' ? (
          <AnalyticsView
            profile={activeProfile}
            sessions={profileSessions}
            iqSessions={profileIqSessions}
            onLaunchGame={handleLaunchGame}
            onOpenIqLab={() => setActiveTab('iq')}
            onOpenPrintReport={() => setShowPrintReport(true)}
            onDownloadPdf={handleDownloadDirectPdf}
          />
        ) : (
          <SettingsView
            activeProfile={activeProfile}
            adminAccounts={data.adminAccounts}
            sessionCount={profileSessions.length}
            settings={data.settings}
            onRenameProfile={(id, name, role) => {
              const { nextData, saveResult } = storageService.renameProfile(data, id, name, role);
              setData(nextData);
              setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
            }}
            onUpdateAgeBand={(id, ageBand) => {
              const { nextData, saveResult } = storageService.updateProfileAgeBand(
                data,
                id,
                ageBand
              );
              setData(nextData);
              setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
            }}
            onUpdatePin={async (id, newPin) => {
              const { nextData, saveResult } = await storageService.resetUserPinAsync(
                data,
                id,
                newPin
              );
              if (saveResult.ok) {
                setData(nextData);
                return { ok: true };
              }
              return { ok: false, error: saveResult.error };
            }}
            onJoinGroupByCode={(profileId, joinCode) => {
              const { nextData, matchedAdmin, saveResult } = storageService.joinGroupByCode(
                data,
                profileId,
                joinCode
              );
              if (saveResult.ok) {
                setData(nextData);
                return {
                  ok: true,
                  orgName: matchedAdmin?.orgName,
                  displayName: matchedAdmin?.displayName,
                };
              }
              return { ok: false, error: saveResult.error };
            }}
            onLeaveGroup={(profileId) => {
              const { nextData, saveResult } = storageService.leaveGroupToIndependent(
                data,
                profileId
              );
              if (saveResult.ok) {
                setData(nextData);
                return { ok: true };
              }
              return { ok: false, error: saveResult.error };
            }}
            onLogout={handleSignOut}
            onUpdateSettings={handleUpdateSettings}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onResetCurrentProfile={() => {
              const { nextData, saveResult } = storageService.resetProfile(data, activeProfile.id);
              setData(nextData);
              setStorageWarning(saveResult.ok ? null : saveResult.error ?? null);
            }}
            onOpenGuide={() => setManualGuideOpen(true)}
          />
        )}
      </Layout>

      <OnboardingGuideModal
        open={isGuideOpen}
        onClose={handleCloseGuide}
        onStartFirstSession={handleStartFirstSession}
      />

      <CelebrationFireworks
        open={Boolean(celebrationState?.open)}
        pillarOrGameName={celebrationState?.pillarOrGameName ?? 'Fluid Reasoning'}
        domain={celebrationState?.domain ?? 'iq'}
        reducedMotion={data.settings.reducedMotion}
        onDownloadCertificate={() =>
          downloadMasteryCertificatePdf({
            profileName: activeProfile.name,
            pillarOrGameName: celebrationState?.pillarOrGameName ?? 'Fluid Reasoning',
            domain: celebrationState?.domain ?? 'iq',
          })
        }
        onReplayLevel10={() => {
          const replayFn = celebrationState?.onReplay;
          setCelebrationState(null);
          replayFn?.();
        }}
        onClose={() => setCelebrationState(null)}
      />
      <SwUpdateToast />
    </ErrorBoundary>
    </LanguageProvider>
  );
};

export default App;
