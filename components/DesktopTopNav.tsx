import React from 'react';
import { AppView } from '../types';
import { Settings } from './Icons';

interface DesktopTopNavProps {
  currentView: AppView;
  navigate: (view: AppView) => void;
  language: string;
  unreadSocialCount?: number;
  userDisplayName?: string | null;
}

/**
 * Editorial 3-zone desktop navigation bar following Letterboxd / Apple TV Web restraint:
 * [Single-line Wordmark] — [5 single-line text links] — [1 primary settings/account action]
 */
export const DesktopTopNav: React.FC<DesktopTopNavProps> = ({
  currentView,
  navigate,
  language,
  unreadSocialCount = 0,
  userDisplayName,
}) => {
  const isDe = language.toLowerCase().startsWith('de');

  const navItems: Array<{ view: AppView; label: string; count?: number }> = [
    { view: AppView.HOME, label: isDe ? 'Entdecken' : 'Discover' },
    { view: AppView.SEARCH, label: isDe ? 'Suche' : 'Search' },
    {
      view: AppView.FRIENDS,
      label: isDe ? 'Freunde' : 'Friends',
      count: unreadSocialCount > 0 ? unreadSocialCount : undefined,
    },
    { view: AppView.WATCHLIST, label: isDe ? 'Bibliothek' : 'Library' },
    { view: AppView.CALENDAR, label: isDe ? 'Kalender' : 'Calendar' },
  ];

  const initial = (userDisplayName || 'M').trim().charAt(0).toUpperCase();

  return (
    <header className="hidden md:flex fixed top-0 left-0 right-0 z-40 h-14 px-[var(--fluid-page-px)] items-center justify-between gap-8 bg-black/80 backdrop-blur-xl border-b border-white/[0.08]">
      {/* Zone 1: Single-line editorial wordmark */}
      <button
        type="button"
        onClick={() => navigate(AppView.HOME)}
        className="font-display text-[17px] font-bold tracking-[-0.02em] text-white whitespace-nowrap shrink-0 cursor-pointer hover:opacity-85 transition-opacity"
      >
        MovieJournal
      </button>

      {/* Zone 2: 5 concise single-line navigation links */}
      <nav aria-label="Hauptnavigation" className="flex items-center gap-7">
        {navItems.map((item) => {
          const isActive = currentView === item.view;
          return (
            <button
              key={item.view}
              type="button"
              onClick={() => navigate(item.view)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 flex items-center gap-1.5 ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="font-mono text-[11px] tabular-nums text-accent font-semibold">
                  {item.count > 9 ? '9+' : item.count}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -bottom-[17px] left-0 right-0 h-[1.5px] bg-white"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary profile/settings action */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={() => navigate(AppView.SETTINGS)}
          aria-label={isDe ? 'Einstellungen' : 'Settings'}
          aria-current={currentView === AppView.SETTINGS ? 'page' : undefined}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors border ${
            currentView === AppView.SETTINGS
              ? 'bg-white text-black border-white'
              : 'bg-white/[0.05] text-zinc-200 border-white/10 hover:bg-white/[0.1] hover:text-white'
          }`}
        >
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold ${
              currentView === AppView.SETTINGS
                ? 'bg-black/15 text-black'
                : 'bg-white/15 text-white'
            }`}
          >
            {initial}
          </span>
          <span>{isDe ? 'Profil' : 'Profile'}</span>
          <Settings size={13} className="opacity-70" />
        </button>
      </div>
    </header>
  );
};
