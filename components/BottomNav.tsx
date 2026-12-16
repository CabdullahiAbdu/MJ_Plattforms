import React from 'react';
import { Home, Search, Users, Bookmark, Settings } from './Icons';
import { AppView } from '../types';
import { haptics } from '../services/haptics';

interface BottomNavProps {
  currentView: AppView;
  navigate: (view: AppView) => void;
  language?: string;
  unreadSocialCount?: number;
}

interface TabItem {
  view: AppView;
  labelDe: string;
  labelEn: string;
  renderIcon: (active: boolean) => React.ReactNode;
}

const TABS: TabItem[] = [
  {
    view: AppView.HOME,
    labelDe: 'Entdecken',
    labelEn: 'Discover',
    renderIcon: (active) => <Home size={21} strokeWidth={active ? 2.25 : 1.75} />,
  },
  {
    view: AppView.SEARCH,
    labelDe: 'Suche',
    labelEn: 'Search',
    renderIcon: (active) => <Search size={21} strokeWidth={active ? 2.25 : 1.75} />,
  },
  {
    view: AppView.FRIENDS,
    labelDe: 'Freunde',
    labelEn: 'Friends',
    renderIcon: (active) => <Users size={21} strokeWidth={active ? 2.25 : 1.75} />,
  },
  {
    view: AppView.WATCHLIST,
    labelDe: 'Bibliothek',
    labelEn: 'Library',
    renderIcon: (active) => <Bookmark size={21} strokeWidth={active ? 2.25 : 1.75} />,
  },
  {
    view: AppView.SETTINGS,
    labelDe: 'Profil',
    labelEn: 'Profile',
    renderIcon: (active) => <Settings size={21} strokeWidth={active ? 2.25 : 1.75} />,
  },
];

/**
 * Clean native iOS-style flat bottom tab bar (md:hidden).
 * Crisp icon + localized micro-label, zero glowing capsules, full safe-area integration.
 */
export const BottomNav: React.FC<BottomNavProps> = ({
  currentView,
  navigate,
  language = 'de-DE',
  unreadSocialCount = 0,
}) => {
  const isDe = language.toLowerCase().startsWith('de');

  // Treat Calendar as belonging under Library on mobile so the tab highlight never falsely jumps to Discover
  const effectiveView = currentView === AppView.CALENDAR ? AppView.WATCHLIST : currentView;

  const handleTabPress = (targetView: AppView) => {
    if (targetView === currentView) {
      haptics.light();
      const mainScroll = document.querySelector<HTMLElement>('main');
      mainScroll?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    haptics.selection();
    navigate(targetView);
  };

  return (
    <nav
      aria-label={isDe ? 'Hauptnavigation' : 'Primary Navigation'}
      style={{
        paddingBottom: 'env(safe-area-inset-bottom, 0px)',
      }}
      className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-black/88 backdrop-blur-2xl border-t border-white/[0.08] select-none"
    >
      <div className="grid grid-cols-5 h-[56px] max-w-lg mx-auto">
        {TABS.map((tab) => {
          const isActive = effectiveView === tab.view;
          const label = isDe ? tab.labelDe : tab.labelEn;
          const showUnread = tab.view === AppView.FRIENDS && unreadSocialCount > 0;

          return (
            <button
              key={tab.view}
              type="button"
              onClick={() => handleTabPress(tab.view)}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
              className={`focusable relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] transition-colors duration-150 cursor-pointer active:opacity-75 ${
                isActive ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-[2px] rounded-full bg-accent"
                />
              )}
              <span className="relative flex items-center justify-center">
                {tab.renderIcon(isActive)}
                {showUnread && (
                  <span
                    aria-label={`${unreadSocialCount} ${isDe ? 'neu' : 'new'}`}
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-accent text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none border border-black"
                  >
                    {unreadSocialCount > 9 ? '9+' : unreadSocialCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] leading-tight tracking-tight truncate max-w-[92%] ${
                  isActive ? 'font-semibold text-white' : 'font-medium text-zinc-500'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
