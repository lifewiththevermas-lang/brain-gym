import React from 'react';
import {
  Home,
  Brain,
  Sparkles,
  LineChart,
  Settings,
  Volume2,
  VolumeX,
  ShieldCheck,
  HelpCircle,
  LogOut,
} from 'lucide-react';
import type { NavTab, Profile } from '../types/cognitive';
import { useLanguage } from '../context/LanguageContext';
import { audioService } from '../services/audioService';
import { BrainGymLogo } from './BrainGymLogo';
import { WellnessDisclaimer } from './WellnessDisclaimer';
import { LanguageToggle } from './LanguageToggle';

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  activeProfile: Profile;
  onLogout: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenGuide: () => void;
  onOpenAdmin: () => void;
  hideFooterDisclaimer?: boolean;
  storageWarning: string | null;
  children: React.ReactNode;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'BG';
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  activeProfile,
  onLogout,
  soundEnabled,
  onToggleSound,
  onOpenGuide,
  onOpenAdmin,
  hideFooterDisclaimer = false,
  storageWarning,
  children,
}) => {
  const { t, isHindi } = useLanguage();
  const initials = getInitials(activeProfile.name);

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
    <div className="min-h-screen bg-canvas text-ink flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-68 lg:shrink-0 lg:flex-col lg:justify-between border-r border-border bg-white px-4 py-6 sticky top-0 h-screen">
        <div className="space-y-5">
          {/* Brand Header + ? Guide Button */}
          <div className="flex items-center justify-between gap-2 px-1">
            <BrainGymLogo
              size="sm"
              showText
              subtitle={isHindi ? 'ऑफ़लाइन अभ्यास ऐप' : 'Unified Wellness PWA'}
            />
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onOpenGuide();
              }}
              aria-label={t.onboarding.helpButtonLabel}
              title={t.onboarding.helpButtonLabel}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-slate-50 text-slate-600 hover:bg-primary-50 hover:text-primary-700 hover:border-primary-200 transition-colors"
            >
              <HelpCircle className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Language Toggle in Desktop Sidebar */}
          <div className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-1.5">
            <span className="text-[11px] font-bold text-slate-600">
              {isHindi ? 'भाषा' : 'Language'}
            </span>
            <LanguageToggle compact />
          </div>

          {/* Logged-in User Card */}
          <div className="rounded-2xl border border-border bg-slate-50 p-3 space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-xs font-extrabold text-white"
              >
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-ink truncate">{activeProfile.name}</p>
                <p className="text-[11px] font-semibold text-slate-500 truncate">
                  {activeProfile.isGuest
                    ? isHindi
                      ? 'मेहमान सत्र'
                      : 'Guest Session'
                    : activeProfile.roleTag}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                audioService.play('click');
                onLogout();
              }}
              className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 hover:text-ink transition-colors"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>{t.startPage.logoutBtn}</span>
            </button>
          </div>

          {/* 5-Item Nav Links */}
          <nav aria-label="Primary Navigation" className="space-y-1">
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
                  className={`flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                    isActive
                      ? isIq
                        ? 'bg-secondary-50 text-secondary-800 border border-secondary-200'
                        : 'bg-primary-50 text-primary-800 border border-primary-200'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-ink border border-transparent'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 ${
                      isActive
                        ? isIq
                          ? 'text-secondary-600'
                          : 'text-primary-700'
                        : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer Controls */}
        <div className="space-y-3 border-t border-border pt-4">
          <button
            type="button"
            onClick={() => onToggleSound()}
            className="flex w-full min-h-[44px] items-center justify-between rounded-xl border border-border bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <span className="flex items-center gap-2">
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-primary-600" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" aria-hidden="true" />
              )}
              <span>{isHindi ? 'आवाज़' : 'Audio Cues'}</span>
            </span>
            <span className="font-mono text-[11px] uppercase">
              {soundEnabled ? (isHindi ? 'चालू' : 'On') : isHindi ? 'बंद' : 'Muted'}
            </span>
          </button>

          <div className="rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500 leading-relaxed space-y-1">
            <p className="flex items-center gap-1.5 font-semibold text-teal-800">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t.app.offlineBadge}
            </p>
            <p>{isHindi ? 'सारा डेटा फ़ोन में सुरक्षित' : 'Private on-device local storage'}</p>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-1.5 border-b border-slate-200/80 bg-white/95 backdrop-blur-md pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] lg:hidden">
        <div className="flex items-center gap-2 min-w-0">
          <BrainGymLogo size="sm" showText={false} />
          <div className="min-w-0">
            <p className="text-sm font-extrabold leading-tight text-ink truncate">
              {t.app.name}
            </p>
            <p className="text-[11px] font-semibold text-primary-700 leading-tight truncate">
              {activeProfile.name}
              {activeProfile.isGuest ? (isHindi ? ' · मेहमान' : ' · Guest') : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <LanguageToggle compact />
          <button
            type="button"
            onClick={() => {
              audioService.play('click');
              onOpenGuide();
            }}
            aria-label={t.onboarding.helpButtonLabel}
            title={t.onboarding.helpButtonLabel}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-slate-50 text-slate-700 hover:text-primary-700"
          >
            <HelpCircle className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound cues' : 'Enable sound cues'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-slate-50 text-slate-700"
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
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main Scrollable Content (pb-24 clearance above bottom nav) */}
      <main className="flex-1 pb-24 lg:pb-10">
        {storageWarning && (
          <div role="status" className="no-print mx-auto max-w-6xl px-4 pt-4 sm:px-6">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
              {storageWarning}
            </div>
          </div>
        )}
        <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 lg:px-8 lg:py-8">
          <div key={activeTab} className="animate-page-enter">
            {children}
          </div>
          {!hideFooterDisclaimer && (
            <WellnessDisclaimer
              variant="footer"
              className="no-print"
              onOpenAdmin={onOpenAdmin}
            />
          )}
        </div>
      </main>

      {/* Frosted Opaque 5-Tab Bottom Navigation Bar with Active Indicator Pill & Safe-Area Insets */}
      <nav
        aria-label="Mobile Navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-50 grid grid-cols-5 border-t border-slate-200/90 bg-white/95 backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.05)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] lg:hidden"
      >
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
              className={`relative flex min-h-[64px] flex-col items-center justify-center gap-1 px-1 text-[10px] font-bold transition-all active:scale-[0.96] ${
                isActive
                  ? isIq
                    ? 'text-secondary-700'
                    : 'text-primary-700'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-all duration-200 ${
                  isActive
                    ? isIq
                      ? 'bg-secondary-100/90 text-secondary-700'
                      : 'bg-primary-100/90 text-primary-700'
                    : 'bg-transparent text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="truncate max-w-full leading-snug pb-0.5">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
