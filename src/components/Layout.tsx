import React from 'react';
import {
  Home,
  Brain,
  Sparkles,
  LineChart,
  Settings,
  Volume2,
  VolumeX,
  HelpCircle,
  LogOut,
} from 'lucide-react';
import type { NavTab, Profile } from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { audioService } from '../services/audioService';
import { BrainGymLogo } from './BrainGymLogo';
import { LanguageToggle } from './LanguageToggle';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeProfile: Profile;
  onLogout: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  storageWarning: string | null;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  activeProfile,
  onLogout,
  soundEnabled,
  onToggleSound,
  onOpenGuide,
  storageWarning,
  children,
}) => {
  const { t, isHindi } = useLanguage();

  const navItems: Array<{
    id: NavTab;
    label: string;
    shortLabel: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'home', label: t.nav.home, shortLabel: t.nav.home, icon: Home },
    {
      id: 'cognitive',
      label: t.nav.cognitive,
      shortLabel: isHindi ? 'दिमागी' : 'Cognitive',
      icon: Brain,
    },
    { id: 'iq', label: t.nav.iq, shortLabel: t.nav.iq, icon: Sparkles },
    { id: 'analytics', label: t.nav.analytics, shortLabel: t.nav.analytics, icon: LineChart },
    { id: 'settings', label: t.nav.settings, shortLabel: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden flex flex-col bg-canvas text-ink">
      {/* Pinned Top Header (48px / h-12 + top safe-area) */}
      <header className="no-print shrink-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-[env(safe-area-inset-top)] pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))]">
        <div className="mx-auto flex h-12 w-full max-w-6xl items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BrainGymLogo size="sm" showText={false} />
            <div className="min-w-0 flex items-baseline gap-2">
              <p className="text-sm font-extrabold leading-tight text-ink truncate">
                {t.app.name}
              </p>
              <span className="hidden sm:inline-block rounded-full bg-slate-100 border border-slate-200/80 px-2 py-0.5 text-[11px] font-semibold text-slate-600 truncate max-w-[160px]">
                {activeProfile.name}
                {activeProfile.isGuest ? (isHindi ? ' · मेहमान' : ' · Guest') : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <LanguageToggle compact />
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onOpenGuide();
              }}
              aria-label={t.onboarding.helpButtonLabel}
              title={t.onboarding.helpButtonLabel}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-primary-50 hover:text-primary-700 hover:border-primary-200 transition-colors"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute sound cues' : 'Enable sound cues'}
              title={soundEnabled ? (isHindi ? 'आवाज़ बंद करें' : 'Mute sound') : isHindi ? 'आवाज़ चालू करें' : 'Enable sound'}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors"
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-primary-600" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onLogout();
              }}
              aria-label={t.startPage.logoutBtn}
              title={t.startPage.logoutBtn}
              className="flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">{isHindi ? 'लॉग आउट' : 'Log Out'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Stage (Exact remaining height; child views control zero-scroll vs internal scroll) */}
      <main className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {storageWarning && (
          <div role="status" className="no-print shrink-0 mx-auto w-full max-w-6xl px-3 pt-2">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
              {storageWarning}
            </div>
          </div>
        )}
        <div
          key={activeTab}
          className="flex-1 min-h-0 flex flex-col overflow-hidden mx-auto w-full max-w-6xl animate-page-enter"
        >
          {children}
        </div>
      </main>

      {/* Pinned Flex Bottom Navigation Bar (56px / h-14 + bottom safe-area, NEVER fixed bottom-0) */}
      <nav
        aria-label="Primary Navigation"
        className="no-print shrink-0 z-50 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shadow-[0_-2px_10px_rgba(15,23,42,0.04)]"
      >
        <div className="mx-auto grid h-14 w-full max-w-2xl grid-cols-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const isIq = item.id === 'iq';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  audioService.play('click');
                  onSelectTab(item.id);
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`relative flex h-14 flex-col items-center justify-center gap-0.5 px-1 text-[10px] sm:text-xs font-bold transition-colors active:scale-95 ${
                  isActive
                    ? isIq
                      ? 'text-secondary-700'
                      : 'text-primary-700'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-0 h-0.5 w-8 rounded-b-full ${
                      isIq ? 'bg-secondary-600' : 'bg-primary-600'
                    }`}
                  />
                )}
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-xl transition-colors ${
                    isActive
                      ? isIq
                        ? 'bg-secondary-50 text-secondary-700'
                        : 'bg-primary-50 text-primary-700'
                      : 'bg-transparent'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                </span>
                <span className="truncate max-w-full leading-tight">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
