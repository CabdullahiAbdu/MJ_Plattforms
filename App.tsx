import React, { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { AppView, MediaItem, resolveMediaType } from './types';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { getTwoFactorStatus } from './services/firebase';

// Modular Context Providers
import { ConfigProvider, useConfig } from './context/ConfigContext';
import { LibraryProvider, useLibrary } from './context/LibraryContext';
import { NavigationProvider, useNavigation } from './context/NavigationContext';
import { AmbientProvider } from './context/AmbientContext';
import { SocialProvider, useSocial } from './context/SocialContext';

// Eager Critical Shell & Default HomeView (Phase 1: <2s First Visible Content)
import { BottomNav } from './components/BottomNav';
import { DesktopTopNav } from './components/DesktopTopNav';
import { GlobalBackground } from './components/GlobalBackground';
import { Transitor } from './components/Transitor';
import { DynamicIslandBar } from './components/DynamicIslandBar';
import { QuickPeekSheet } from './components/QuickPeekSheet';
import { HomeView } from './views/HomeView';

// Phase 1: Dynamic Code-Splitting per Tab & Overlay (reduces initial JS bundle & parse work)
const IntroOpener = lazy(() =>
  import('./components/IntroOpener').then((m) => ({ default: m.IntroOpener }))
);
const SearchView = lazy(() =>
  import('./views/SearchView').then((m) => ({ default: m.SearchView }))
);
const FriendsView = lazy(() =>
  import('./views/FriendsView').then((m) => ({ default: m.FriendsView }))
);
const WatchlistView = lazy(() =>
  import('./views/WatchlistView').then((m) => ({ default: m.WatchlistView }))
);
const CalendarView = lazy(() =>
  import('./views/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const ProviderView = lazy(() =>
  import('./views/ProviderView').then((m) => ({ default: m.ProviderView }))
);
const SettingsView = lazy(() =>
  import('./views/SettingsView').then((m) => ({ default: m.SettingsView }))
);
const DetailView = lazy(() =>
  import('./views/DetailView').then((m) => ({ default: m.DetailView }))
);
const OnboardingView = lazy(() =>
  import('./views/OnboardingView').then((m) => ({ default: m.OnboardingView }))
);
const AuthView = lazy(() =>
  import('./views/AuthView').then((m) => ({ default: m.AuthView }))
);

const ViewSkeletonFallback: React.FC = () => (
  <div className="min-h-screen px-[var(--fluid-page-px)] pt-12 pb-28 space-y-6 animate-fade-in">
    <div className="h-8 w-48 rounded-xl cinema-shimmer" />
    <div className="w-full h-[clamp(220px,35dvh,360px)] rounded-3xl cinema-shimmer" />
    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-3.5">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="aspect-[2/3] rounded-2xl cinema-shimmer" />
      ))}
    </div>
  </div>
);

const AppShell: React.FC = () => {
  const {
    kinoCheckKey,
    language,
    setLanguage,
    region,
    setRegion,
    theme,
    setTheme,
    includeAdult,
    setIncludeAdult,
    autoplay,
    setAutoplay,
    dataSaver,
    setDataSaver,
    onboardingComplete,
    setOnboardingComplete,
    userGenres,
    setUserGenres,
    userProviders,
    setUserProviders,
    tmdb,
    showIntro,
    completeIntro,
    setAuthPromptSeen,
    isAuthModalOpen,
    openAuthModal,
    closeAuthModal,
    currentUser,
    isAuthReady,
    isCloudSynced,
    loginWithGoogle,
    loginWithApple,
    loginWithEmail,
    registerUserWithEmail,
    sendResetPasswordEmail,
    logoutUser,
  } = useConfig();

  const {
    watchlist,
    watchedEpisodes,
    watchedMovies,
    manuallyWatchedShows,
    watchedCompositeKeys,
    isInWatchlist,
    toggleWatchlist,
    toggleEpisodeWatched,
    toggleMovieWatched,
    toggleShowFullyWatched,
    exportLibraryJson,
    importLibraryJson,
    mergeImportedLibrary,
    resetLibraryData,
  } = useLibrary();

  const {
    activeTab,
    activeOverlay,
    expandingItem,
    notification,
    switchTab,
    navigateToDetail,
    handleExpand,
    closeExpand,
    goBack,
    showNotification,
  } = useNavigation();

  const { unreadSocialCount, recordActivity } = useSocial();

  const isOnline = useOnlineStatus();
  const [requiresTwoFactorChallenge, setRequiresTwoFactorChallenge] = useState(false);
  const [firstPaintDone, setFirstPaintDone] = useState(false);

  // Match Night invite link deep-link (?match=XXXXXX)
  const [pendingMatchCode, setPendingMatchCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('match');
      if (!code) return null;
      const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
      return clean.length === 6 ? clean : null;
    } catch {
      return null;
    }
  });

  const consumePendingMatchCode = useCallback(() => {
    setPendingMatchCode(null);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('match')) {
        url.searchParams.delete('match');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {}
  }, []);

  // Auto-open Friends Match tab when user arrives via ?match=XXXXXX link
  useEffect(() => {
    if (pendingMatchCode && currentUser && !requiresTwoFactorChallenge && onboardingComplete) {
      switchTab(AppView.FRIENDS);
    }
  }, [pendingMatchCode, currentUser, requiresTwoFactorChallenge, onboardingComplete, switchTab]);

  // Phase 1: Defer ambient background rendering until after First Paint
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setFirstPaintDone(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Desktop keyboard Escape shortcut for closing overlays
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (isAuthModalOpen && currentUser && !requiresTwoFactorChallenge) {
        closeAuthModal();
        return;
      }
      if (expandingItem) {
        closeExpand();
        return;
      }
      if (activeOverlay) {
        goBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isAuthModalOpen,
    currentUser,
    requiresTwoFactorChallenge,
    closeAuthModal,
    expandingItem,
    closeExpand,
    activeOverlay,
    goBack,
  ]);

  // Verify 2FA session ticket on boot when a user is signed in
  useEffect(() => {
    let active = true;
    if (!currentUser) {
      setRequiresTwoFactorChallenge(false);
      return;
    }
    getTwoFactorStatus(currentUser)
      .then((status) => {
        if (!active) return;
        setRequiresTwoFactorChallenge(status.twoFactorEnabled && !status.sessionVerified);
      })
      .catch(() => {
        if (active) setRequiresTwoFactorChallenge(false);
      });
    return () => {
      active = false;
    };
  }, [currentUser?.uid]);

  // Wrap watchlist & watched mutations to gently publish friend journal activities
  const handleToggleWatchlistWithActivity = useCallback(
    (item: MediaItem) => {
      const mType = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
      const wasIn = isInWatchlist(item.id, mType);
      toggleWatchlist(item, showNotification);
      if (!wasIn) {
        recordActivity('added_watchlist', item).catch(() => {});
      }
    },
    [isInWatchlist, toggleWatchlist, showNotification, recordActivity]
  );

  const handleToggleMovieWatchedWithActivity = useCallback(
    (movieId: number) => {
      const wasWatched = watchedMovies.includes(movieId);
      toggleMovieWatched(movieId);
      if (!wasWatched) {
        const matched = watchlist.find(
          (w) => w.id === movieId && resolveMediaType(w) !== 'tv'
        );
        if (matched) {
          recordActivity('watched_movie', matched).catch(() => {});
        }
      }
    },
    [watchedMovies, toggleMovieWatched, watchlist, recordActivity]
  );

  const handleToggleShowWatchedWithActivity = useCallback(
    (showId: number) => {
      const wasWatched = manuallyWatchedShows.includes(showId);
      toggleShowFullyWatched(showId);
      if (!wasWatched) {
        const matched = watchlist.find(
          (w) => w.id === showId && resolveMediaType(w) === 'tv'
        );
        if (matched) {
          recordActivity('completed_season', matched).catch(() => {});
        }
      }
    },
    [manuallyWatchedShows, toggleShowFullyWatched, watchlist, recordActivity]
  );

  const handleResetLibrary = () => {
    resetLibraryData();
    showNotification('Library & Watchlist reset', 'info');
  };

  const handleOpenFriendsFromDetail = useCallback(() => {
    if (expandingItem) closeExpand();
    if (activeOverlay) goBack();
    switchTab(AppView.FRIENDS);
  }, [expandingItem, closeExpand, activeOverlay, goBack, switchTab]);

  const requiresInitialAuthGate = isAuthReady && (!currentUser || requiresTwoFactorChallenge);
  const shouldShowStandaloneIntro =
    showIntro && (!isAuthReady || (Boolean(currentUser) && !requiresTwoFactorChallenge));
  const shouldShowAuthStage = requiresInitialAuthGate || isAuthModalOpen;

  const shouldShowOnboarding =
    !showIntro &&
    isAuthReady &&
    Boolean(currentUser) &&
    !shouldShowAuthStage &&
    !onboardingComplete &&
    Boolean(tmdb);

  const showPrimaryChrome =
    !activeOverlay &&
    !expandingItem &&
    !showIntro &&
    !shouldShowAuthStage &&
    !shouldShowOnboarding;

  return (
    <div
      className="fixed inset-0 bg-black text-white font-sans selection:bg-accent-300 overflow-hidden"
      data-theme={theme}
    >
      {/* Dynamic Island / Notch Integration */}
      <DynamicIslandBar
        tmdb={tmdb}
        notification={notification}
        isOnline={isOnline}
        language={language}
      />

      {/* Desktop Top Navigation Bar (Editorial 3-Zone Header, md+ only) */}
      {showPrimaryChrome && (
        <DesktopTopNav
          currentView={activeTab}
          navigate={switchTab}
          language={language}
          unreadSocialCount={unreadSocialCount}
          userDisplayName={currentUser?.displayName || currentUser?.email}
        />
      )}

      {/* 1. Standalone 60fps Cinema Projector Intro (Deferred until after First Paint) */}
      {shouldShowStandaloneIntro && tmdb && (
        <Suspense fallback={null}>
          <IntroOpener tmdb={tmdb} region={region} onComplete={completeIntro} />
        </Suspense>
      )}

      {/* 2. Mandatory Account Login & 2FA Gate Stage */}
      {shouldShowAuthStage && tmdb && (
        <Suspense fallback={<ViewSkeletonFallback />}>
          <AuthView
            tmdb={tmdb}
            language={language}
            region={region}
            isModal={isAuthModalOpen && Boolean(currentUser) && !requiresTwoFactorChallenge}
            startWithIntro={showIntro && !isAuthModalOpen && !requiresTwoFactorChallenge}
            forceTwoFactorChallenge={requiresTwoFactorChallenge}
            currentUserName={
              currentUser
                ? currentUser.displayName || currentUser.email?.split('@')[0] || 'Cinephile'
                : null
            }
            onIntroCompleted={completeIntro}
            onCloseModal={() => {
              if (currentUser && !requiresTwoFactorChallenge) {
                closeAuthModal();
                setAuthPromptSeen(true);
              }
            }}
            onSuccess={(msg) => {
              setRequiresTwoFactorChallenge(false);
              completeIntro();
              setAuthPromptSeen(true);
              closeAuthModal();
              showNotification(msg, 'success');
            }}
            onSignOutDuringChallenge={async () => {
              setRequiresTwoFactorChallenge(false);
              await logoutUser();
            }}
            loginWithGoogle={loginWithGoogle}
            loginWithApple={loginWithApple}
            loginWithEmail={loginWithEmail}
            registerUserWithEmail={registerUserWithEmail}
            sendResetPasswordEmail={sendResetPasswordEmail}
          />
        </Suspense>
      )}

      {/* Ambient Background (Mounted after First Paint so Hero renders first) */}
      {firstPaintDone && (
        <div className="absolute inset-0 z-0">
          <GlobalBackground tmdb={tmdb} />
        </div>
      )}

      {/* Active-Tab-Only Rendering with Per-Tab Code-Splitting & Skeleton Fallbacks */}
      {tmdb && (
        <main className="relative w-full h-full z-10 overflow-y-auto overflow-x-hidden no-scrollbar ios-touch-rail md:pt-14 pb-[calc(env(safe-area-inset-bottom)+4.5rem)] md:pb-12">
          <Suspense fallback={<ViewSkeletonFallback />}>
            {activeTab === AppView.HOME && (
              <HomeView
                tmdb={tmdb}
                navigate={navigateToDetail}
                onExpand={handleExpand}
                watchlist={watchlist}
                watchedCompositeKeys={watchedCompositeKeys}
                watchedEpisodes={watchedEpisodes}
                onToggleWatchlist={handleToggleWatchlistWithActivity}
                userGenres={userGenres}
                userProviders={userProviders}
              />
            )}

            {activeTab === AppView.SEARCH && (
              <SearchView
                tmdb={tmdb}
                navigate={navigateToDetail}
                onExpand={handleExpand}
                userProviders={userProviders}
                watchlist={watchlist}
                watchedCompositeKeys={watchedCompositeKeys}
                userGenres={userGenres}
              />
            )}

            {activeTab === AppView.FRIENDS && (
              <FriendsView
                tmdb={tmdb}
                navigate={navigateToDetail}
                watchlist={watchlist}
                onToggleWatchlist={handleToggleWatchlistWithActivity}
                onNotify={showNotification}
                initialMatchCode={pendingMatchCode}
                onConsumeMatchCode={consumePendingMatchCode}
              />
            )}

            {activeTab === AppView.CALENDAR && (
              <CalendarView
                tmdb={tmdb}
                watchlist={watchlist}
                navigate={navigateToDetail}
                onExpand={handleExpand}
              />
            )}

            {activeTab === AppView.WATCHLIST && (
              <WatchlistView
                watchlist={watchlist}
                tmdb={tmdb}
                navigate={navigateToDetail}
                onExpand={handleExpand}
                watchedEpisodes={watchedEpisodes}
                watchedMovies={watchedMovies}
                manuallyWatchedShows={manuallyWatchedShows}
                onToggleMovieWatched={handleToggleMovieWatchedWithActivity}
                onToggleShowWatched={handleToggleShowWatchedWithActivity}
                userProviders={userProviders}
                region={region}
                onOpenCalendar={() => switchTab(AppView.CALENDAR)}
              />
            )}

            {activeTab === AppView.SETTINGS && (
              <SettingsView
                tmdb={tmdb}
                currentLanguage={language}
                setLanguage={setLanguage}
                currentRegion={region}
                setRegion={setRegion}
                onResetLibrary={handleResetLibrary}
                onExportLibrary={exportLibraryJson}
                onImportLibrary={(rawJson) => {
                  const ok = importLibraryJson(rawJson);
                  return { ok, count: ok ? watchlist.length : 0 };
                }}
                onMergeImportedLibrary={mergeImportedLibrary}
                onOpenFriends={() => switchTab(AppView.FRIENDS)}
                onNotify={showNotification}
                currentTheme={theme}
                setTheme={setTheme}
                userProviders={userProviders}
                setUserProviders={setUserProviders}
                autoplay={autoplay}
                setAutoplay={setAutoplay}
                dataSaver={dataSaver}
                setDataSaver={setDataSaver}
                includeAdult={includeAdult}
                setIncludeAdult={setIncludeAdult}
                currentUser={currentUser}
                isCloudSynced={isCloudSynced}
                openAuthModal={openAuthModal}
                logoutUser={logoutUser}
              />
            )}
          </Suspense>
        </main>
      )}

      {/* Fluid Shared-Element Card Expansion into Fullscreen DetailView */}
      {expandingItem && tmdb && !activeOverlay && (
        <Transitor
          item={expandingItem.item}
          initialRect={expandingItem.rect}
          tmdb={tmdb}
          onClose={closeExpand}
        >
          <Suspense fallback={<ViewSkeletonFallback />}>
            <DetailView
              id={expandingItem.item.id}
              type={resolveMediaType(expandingItem.item)}
              view={
                expandingItem.item.media_type === 'person'
                  ? AppView.PERSON
                  : expandingItem.item.media_type === 'collection'
                  ? AppView.COLLECTION
                  : expandingItem.item.media_type === 'company'
                  ? AppView.COMPANY
                  : AppView.DETAILS
              }
              seedItem={expandingItem.item}
              userProviders={userProviders}
              autoplay={autoplay}
              autoPlayTrailer={
                expandingItem.autoPlayTrailer !== undefined
                  ? expandingItem.autoPlayTrailer && autoplay
                  : false
              }
              tmdb={tmdb}
              kinoCheckKey={kinoCheckKey}
              navigate={navigateToDetail}
              onBack={closeExpand}
              isInWatchlist={isInWatchlist(
                expandingItem.item.id,
                resolveMediaType(expandingItem.item)
              )}
              onToggleWatchlist={handleToggleWatchlistWithActivity}
              watchedEpisodes={watchedEpisodes[expandingItem.item.id] || []}
              onToggleEpisode={(epId) => toggleEpisodeWatched(expandingItem.item.id, epId)}
              onNotify={showNotification}
              onOpenFriendsTab={handleOpenFriendsFromDetail}
              isOverlay={true}
            />
          </Suspense>
        </Transitor>
      )}

      {/* Stacked Detail / Provider Overlays (180ms GPU Slide-Over) */}
      {activeOverlay && tmdb && (
        <div
          data-scroll-container="overlay"
          className="fixed inset-0 z-50 bg-black animate-ios-slide-in overflow-y-auto overflow-x-hidden no-scrollbar ios-touch-rail"
        >
          <Suspense fallback={<ViewSkeletonFallback />}>
            {activeOverlay.view === AppView.PROVIDER ? (
              <ProviderView
                providerId={activeOverlay.params?.id || 8}
                providerName={activeOverlay.params?.name || 'Streaming'}
                logo={activeOverlay.params?.logo || ''}
                tmdb={tmdb}
                navigate={navigateToDetail}
                onBack={goBack}
              />
            ) : (
              <DetailView
                id={activeOverlay.params?.id || 0}
                type={(activeOverlay.params?.type as any) || 'movie'}
                view={activeOverlay.view}
                seedItem={activeOverlay.params?.seedItem}
                userProviders={userProviders}
                autoplay={autoplay}
                autoPlayTrailer={
                  activeOverlay.params?.autoPlayTrailer ? autoplay : false
                }
                tmdb={tmdb}
                kinoCheckKey={kinoCheckKey}
                onBack={goBack}
                navigate={navigateToDetail}
                isInWatchlist={isInWatchlist(
                  activeOverlay.params?.id || 0,
                  activeOverlay.params?.type || 'movie'
                )}
                onToggleWatchlist={handleToggleWatchlistWithActivity}
                watchedEpisodes={watchedEpisodes[activeOverlay.params?.id || 0] || []}
                onToggleEpisode={(epId) =>
                  toggleEpisodeWatched(activeOverlay.params?.id || 0, epId)
                }
                onNotify={showNotification}
                onOpenFriendsTab={handleOpenFriendsFromDetail}
              />
            )}
          </Suspense>
        </div>
      )}

      {/* 3. Onboarding Flow */}
      {shouldShowOnboarding && tmdb && (
        <Suspense fallback={<ViewSkeletonFallback />}>
          <OnboardingView
            tmdb={tmdb}
            onComplete={() => setOnboardingComplete(true)}
            setLanguage={setLanguage}
            setRegion={setRegion}
            setTheme={setTheme}
            setUserGenres={setUserGenres}
            setUserProviders={setUserProviders}
            setIncludeAdult={setIncludeAdult}
            setAutoplay={setAutoplay}
            setDataSaver={setDataSaver}
            currentUser={currentUser}
            openAuthModal={openAuthModal}
          />
        </Suspense>
      )}

      {/* iOS Long-Press Quick Peek Context Sheet */}
      {tmdb && (
        <QuickPeekSheet
          tmdb={tmdb}
          navigate={navigateToDetail}
          isInWatchlist={isInWatchlist}
          onToggleWatchlist={handleToggleWatchlistWithActivity}
          watchedCompositeKeys={watchedCompositeKeys}
          onToggleWatched={(item) => {
            const mediaKind = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
            if (mediaKind === 'tv') {
              handleToggleShowWatchedWithActivity(item.id);
            } else {
              handleToggleMovieWatchedWithActivity(item.id);
            }
          }}
        />
      )}

      {/* Mobile iOS Bottom Tab Bar (hidden on md+ Desktop where DesktopTopNav takes over) */}
      {showPrimaryChrome && (
        <BottomNav
          currentView={activeTab}
          navigate={switchTab}
          language={language}
          unreadSocialCount={unreadSocialCount}
        />
      )}
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ConfigProvider>
      <LibraryProvider>
        <SocialProvider>
          <NavigationProvider>
            <AmbientProvider>
              <AppShell />
            </AmbientProvider>
          </NavigationProvider>
        </SocialProvider>
      </LibraryProvider>
    </ConfigProvider>
  );
};

export default App;
