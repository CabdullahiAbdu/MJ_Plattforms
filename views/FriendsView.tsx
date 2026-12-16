import React, { useState, useEffect, useMemo } from 'react';
import {
  AppView,
  MatchDeckItem,
  MatchSession,
  MediaItem,
  PublicProfile,
} from '../types';
import { TmdbService } from '../services/tmdb';
import { useConfig } from '../context/ConfigContext';
import { useSocial } from '../context/SocialContext';
import {
  createMatchSession,
  joinMatchSession,
  searchPublicProfiles,
  subscribeToMatchSession,
  submitMatchVote,
} from '../services/socialService';
import { SafeImage } from '../components/SafeImage';
import {
  Users,
  Search,
  UserPlus,
  UserCheck,
  UserX,
  Check,
  X,
  Heart,
  Copy,
  ArrowRight,
  Bookmark,
  Inbox,
  Shuffle,
  Send,
} from '../components/Icons';
import { haptics } from '../services/haptics';

interface FriendsViewProps {
  tmdb: TmdbService;
  navigate: (view: AppView, params?: any) => void;
  watchlist: MediaItem[];
  onToggleWatchlist: (item: MediaItem) => void;
  onNotify: (msg: string, type?: 'success' | 'info') => void;
  initialMatchCode?: string | null;
  onConsumeMatchCode?: () => void;
}

type FriendsSubTab = 'inbox' | 'feed' | 'match' | 'friends';

const MATCH_MOODS = [
  { id: 'trending', labelDe: 'Aktuelle Highlights', labelEn: 'Trending Now', genreId: null },
  { id: 'thriller', labelDe: 'Spannend', labelEn: 'Thriller & Crime', genreId: 53 },
  { id: 'comedy', labelDe: 'Leicht & Unterhaltsam', labelEn: 'Comedy', genreId: 35 },
  { id: 'scifi', labelDe: 'Sci-Fi & Welten', labelEn: 'Sci-Fi', genreId: 878 },
  { id: 'series', labelDe: 'Serien-Abend', labelEn: 'Series Night', genreId: -1 },
] as const;

function formatRelativeTime(tsMs: number, isDe: boolean): string {
  const diffSec = Math.max(1, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return isDe ? 'gerade eben' : 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return isDe ? `vor ${min} Min.` : `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return isDe ? `vor ${hrs} Std.` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return isDe ? `vor ${days} T.` : `${days}d ago`;
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  tmdb,
  navigate,
  watchlist,
  onToggleWatchlist,
  onNotify,
  initialMatchCode = null,
  onConsumeMatchCode,
}) => {
  const { language, region, userProviders, currentUser, openAuthModal } = useConfig();
  const isDe = language.toLowerCase().startsWith('de');

  const {
    myProfile,
    friends,
    incomingRequests,
    outgoingRequests,
    recommendations,
    activities,
    updateMyHandle,
    requestFriend,
    acceptRequest,
    declineRequest,
    unfriend,
    markRecommendation,
  } = useSocial();

  const [activeSubTab, setActiveSubTab] = useState<FriendsSubTab>(
    initialMatchCode ? 'match' : 'inbox'
  );

  // Handle Editing
  const [editingHandle, setEditingHandle] = useState(false);
  const [handleInput, setHandleInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [handleBusy, setHandleBusy] = useState(false);
  const [handleError, setHandleError] = useState<string | null>(null);

  // Friend Search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PublicProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Match Night (Firestore Realtime)
  const [selectedMood, setSelectedMood] = useState<string>('trending');
  const [useMyProvidersOnly, setUseMyProvidersOnly] = useState<boolean>(true);
  const [joinCodeInput, setJoinCodeInput] = useState<string>(initialMatchCode || '');
  const [activeMatchCode, setActiveMatchCode] = useState<string | null>(null);
  const [matchSession, setMatchSession] = useState<MatchSession | null>(null);
  const [matchBusy, setMatchBusy] = useState(false);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [matchDeckIndex, setMatchDeckIndex] = useState(0);

  useEffect(() => {
    if (myProfile && !editingHandle) {
      setHandleInput(myProfile.handle);
      setNameInput(myProfile.displayName);
    }
  }, [myProfile, editingHandle]);

  // Auto-join match session if opened via ?match=XXXXXX link
  useEffect(() => {
    if (!initialMatchCode || !myProfile) return;
    setActiveSubTab('match');
    setJoinCodeInput(initialMatchCode);
    joinMatchSession(initialMatchCode, myProfile)
      .then((session) => {
        setActiveMatchCode(session.sessionCode);
        setMatchSession(session);
        setMatchDeckIndex(0);
        onConsumeMatchCode?.();
      })
      .catch((err: any) => {
        setMatchError(err?.message || null);
        onConsumeMatchCode?.();
      });
  }, [initialMatchCode, myProfile?.uid]);

  // Subscribe to active Match Night Firestore room
  useEffect(() => {
    if (!activeMatchCode) return;
    const unsub = subscribeToMatchSession(activeMatchCode, (session) => {
      setMatchSession(session);
    });
    return () => unsub();
  }, [activeMatchCode]);

  // Debounced @handle search
  useEffect(() => {
    if (!currentUser || searchQuery.trim().replace(/^@+/, '').length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await searchPublicProfiles(searchQuery, currentUser.uid);
        if (active) setSearchResults(res);
      } finally {
        if (active) setSearching(false);
      }
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery, currentUser?.uid]);

  const friendUidSet = useMemo(() => new Set(friends.map((f) => f.uid)), [friends]);
  const outgoingUidSet = useMemo(
    () => new Set(outgoingRequests.map((r) => r.toUid)),
    [outgoingRequests]
  );

  const unreadRecCount = useMemo(
    () => recommendations.filter((r) => r.status === 'unread').length,
    [recommendations]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setHandleBusy(true);
    setHandleError(null);
    try {
      const updated = await updateMyHandle(handleInput, nameInput);
      setEditingHandle(false);
      onNotify(
        isDe ? `Profil aktualisiert (@${updated.handle})` : `Profile updated (@${updated.handle})`,
        'success'
      );
    } catch (err: any) {
      setHandleError(err?.message || (isDe ? 'Fehler beim Speichern' : 'Could not save handle'));
    } finally {
      setHandleBusy(false);
    }
  };

  const copyMyHandleInvite = () => {
    if (!myProfile) return;
    const shareText = `@${myProfile.handle}`;
    navigator.clipboard?.writeText(shareText);
    haptics.light();
    onNotify(
      isDe ? `@${myProfile.handle} kopiert` : `Copied @${myProfile.handle}`,
      'success'
    );
  };

  const handleStartMatchNight = async () => {
    if (!myProfile) return;
    setMatchBusy(true);
    setMatchError(null);
    try {
      const moodObj = MATCH_MOODS.find((m) => m.id === selectedMood) || MATCH_MOODS[0];
      const providerParam =
        useMyProvidersOnly && userProviders.length > 0 ? userProviders.join('|') : undefined;

      let candidates: MediaItem[] = [];
      if (moodObj.id === 'series') {
        const res = await tmdb.discover('tv', {
          sort_by: 'popularity.desc',
          ...(providerParam ? { with_watch_providers: providerParam, watch_region: region } : {}),
        });
        candidates = (res.results || []).map((r) => ({ ...r, media_type: 'tv' as const }));
      } else if (moodObj.genreId && moodObj.genreId > 0) {
        const res = await tmdb.discover('movie', {
          sort_by: 'popularity.desc',
          with_genres: String(moodObj.genreId),
          ...(providerParam ? { with_watch_providers: providerParam, watch_region: region } : {}),
        });
        candidates = (res.results || []).map((r) => ({ ...r, media_type: 'movie' as const }));
      } else {
        const res = await tmdb.getTrending('all', 'week');
        candidates = (res.results || []).filter(
          (r) => r.media_type === 'movie' || r.media_type === 'tv'
        );
      }

      // Fallback if provider filter was too narrow
      if (candidates.length < 5) {
        const fallback = await tmdb.getTrending('all', 'week');
        candidates = (fallback.results || []).filter(
          (r) => r.media_type === 'movie' || r.media_type === 'tv'
        );
      }

      // Mix in a few un-watched items from user's watchlist for higher relevance
      const merged = [...watchlist.slice(0, 4), ...candidates];
      const seen = new Set<string>();
      const deck: MatchDeckItem[] = [];
      for (const item of merged) {
        const type = item.media_type === 'tv' || item.first_air_date ? 'tv' : 'movie';
        const key = `${type}:${item.id}`;
        if (seen.has(key) || !item.poster_path) continue;
        seen.add(key);
        deck.push({
          id: item.id,
          mediaType: type,
          title: item.title || item.name || 'Titel',
          posterPath: item.poster_path || '',
          backdropPath: item.backdrop_path || '',
          voteAverage: Number(item.vote_average || 0),
          releaseDate: item.release_date || item.first_air_date || '',
          overview: item.overview || '',
          providerNames: [],
        });
        if (deck.length >= 18) break;
      }

      const session = await createMatchSession(
        myProfile,
        region,
        moodObj.id,
        useMyProvidersOnly ? userProviders : [],
        deck
      );
      setActiveMatchCode(session.sessionCode);
      setMatchSession(session);
      setMatchDeckIndex(0);
      haptics.medium();
      onNotify(
        isDe
          ? `Match-Raum ${session.sessionCode} gestartet`
          : `Match room ${session.sessionCode} created`,
        'success'
      );
    } catch (err: any) {
      setMatchError(
        err?.message || (isDe ? 'Match-Raum konnte nicht erstellt werden.' : 'Failed to create room.')
      );
    } finally {
      setMatchBusy(false);
    }
  };

  const handleJoinMatchNight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myProfile) return;
    setMatchBusy(true);
    setMatchError(null);
    try {
      const session = await joinMatchSession(joinCodeInput, myProfile);
      setActiveMatchCode(session.sessionCode);
      setMatchSession(session);
      setMatchDeckIndex(0);
      haptics.medium();
    } catch (err: any) {
      setMatchError(
        err?.message || (isDe ? 'Raum konnte nicht betreten werden.' : 'Could not join room.')
      );
    } finally {
      setMatchBusy(false);
    }
  };

  const handleMatchVote = async (vote: 'yes' | 'no') => {
    if (!matchSession || !currentUser) return;
    const currentCard = matchSession.deckItems[matchDeckIndex];
    if (!currentCard) return;
    const mediaKey = `${currentCard.mediaType}:${currentCard.id}`;
    haptics.selection();
    setMatchDeckIndex((prev) => prev + 1);
    try {
      await submitMatchVote(matchSession, currentUser.uid, mediaKey, vote);
    } catch {
      onNotify(isDe ? 'Stimme konnte nicht gespeichert werden' : 'Could not save vote', 'info');
    }
  };

  const copyMatchInviteLink = () => {
    if (!matchSession) return;
    const url = `${window.location.origin}/?match=${matchSession.sessionCode}`;
    navigator.clipboard?.writeText(url);
    haptics.light();
    onNotify(
      isDe
        ? `Einladungslink (${matchSession.sessionCode}) kopiert`
        : `Invite link (${matchSession.sessionCode}) copied`,
      'success'
    );
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen px-[var(--fluid-page-px)] pt-10 md:pt-24 pb-28 max-w-3xl mx-auto flex flex-col items-center justify-center text-center gap-4">
        <Users size={28} className="text-zinc-500" />
        <h1 className="font-display text-2xl font-bold text-white">
          {isDe ? 'Freunde & Empfehlungen' : 'Friends & Recommendations'}
        </h1>
        <p className="text-sm text-zinc-400 max-w-md leading-relaxed">
          {isDe
            ? 'Melde dich an, um dein persönliches @handle einzurichten, Filmempfehlungen an Freunde zu schicken und gemeinsame Match-Abende zu starten.'
            : 'Sign in to set up your personal @handle, recommend titles directly to friends, and start Match Nights.'}
        </p>
        <button
          type="button"
          onClick={openAuthModal}
          className="px-6 py-3 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors cursor-pointer"
        >
          {isDe ? 'Anmelden' : 'Sign In'}
        </button>
      </div>
    );
  }

  const matchedItems = matchSession
    ? matchSession.deckItems.filter((item) =>
        (matchSession.matchedMediaKeys || []).includes(`${item.mediaType}:${item.id}`)
      )
    : [];

  const currentDeckCard = matchSession?.deckItems[matchDeckIndex] || null;

  return (
    <div className="min-h-screen px-[var(--fluid-page-px)] pt-6 md:pt-10 pb-28 max-w-5xl mx-auto space-y-8 animate-fade-in">
      {/* Editorial Header & Handle Bar */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-[length:var(--fluid-h1)] font-bold tracking-tight text-white [text-wrap:balance]">
            {isDe ? 'Freunde' : 'Friends'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-400">
            <span className="font-mono text-zinc-200">
              @{myProfile?.handle || '...'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {friends.length} {friends.length === 1 ? (isDe ? 'Freund' : 'Friend') : (isDe ? 'Freunde' : 'Friends')}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={copyMyHandleInvite}
              className="text-zinc-300 hover:text-white underline underline-offset-4 cursor-pointer transition-colors"
            >
              {isDe ? 'Handle kopieren' : 'Copy handle'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setEditingHandle((prev) => !prev)}
              className="text-zinc-300 hover:text-white underline underline-offset-4 cursor-pointer transition-colors"
            >
              {editingHandle
                ? isDe
                  ? 'Abbrechen'
                  : 'Cancel'
                : isDe
                ? 'Profil bearbeiten'
                : 'Edit handle'}
            </button>
          </div>
        </div>

        {/* Clean Segmented Control */}
        <div
          role="tablist"
          aria-label="Freunde-Bereiche"
          className="inline-flex items-center p-1 rounded-xl bg-white/[0.05] border border-white/[0.08] self-start sm:self-auto overflow-x-auto max-w-full no-scrollbar"
        >
          {(
            [
              {
                id: 'inbox',
                label: isDe ? 'Empfehlungen' : 'Inbox',
                count: unreadRecCount,
              },
              {
                id: 'feed',
                label: isDe ? 'Aktivität' : 'Activity',
                count: 0,
              },
              {
                id: 'match',
                label: isDe ? 'Match-Abend' : 'Match Night',
                count: 0,
              },
              {
                id: 'friends',
                label: isDe ? 'Kontakte' : 'Contacts',
                count: incomingRequests.length,
              },
            ] as const
          ).map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  haptics.selection();
                  setActiveSubTab(tab.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-black font-semibold'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      active ? 'text-black/70' : 'text-accent'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* Inline Handle Editor */}
      {editingHandle && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl bg-[#111114] border border-white/10 p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end animate-fade-in"
        >
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400 font-medium">
              {isDe ? 'Öffentliches @handle' : 'Public @handle'}
            </label>
            <input
              type="text"
              value={handleInput}
              onChange={(e) => {
                setHandleInput(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 24));
                setHandleError(null);
              }}
              placeholder="max_kino"
              className="w-full min-h-[44px] rounded-xl bg-black border border-white/15 focus:border-white/40 px-3.5 text-sm font-mono text-white outline-none select-text"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs text-zinc-400 font-medium">
              {isDe ? 'Anzeigename' : 'Display name'}
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value.slice(0, 80))}
              placeholder="Max"
              className="w-full min-h-[44px] rounded-xl bg-black border border-white/15 focus:border-white/40 px-3.5 text-sm text-white outline-none select-text"
            />
          </div>
          <button
            type="submit"
            disabled={handleBusy}
            className="min-h-[44px] px-5 rounded-xl bg-white text-black font-semibold text-sm hover:bg-zinc-200 transition-colors disabled:opacity-45 cursor-pointer"
          >
            {handleBusy ? (isDe ? 'Speichert...' : 'Saving...') : isDe ? 'Speichern' : 'Save'}
          </button>
          {handleError && (
            <p className="sm:col-span-3 text-xs text-red-400 font-medium">{handleError}</p>
          )}
        </form>
      )}

      {/* TAB 1: DIRECT RECOMMENDATIONS INBOX */}
      {activeSubTab === 'inbox' && (
        <section className="space-y-4">
          {recommendations.length === 0 ? (
            <div className="rounded-2xl bg-[#0E0E11] border border-white/[0.08] p-10 text-center space-y-3">
              <Inbox size={26} className="text-zinc-500 mx-auto" />
              <h2 className="font-display text-base font-semibold text-white">
                {isDe ? 'Noch keine Empfehlungen im Postfach' : 'No recommendations yet'}
              </h2>
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                {isDe
                  ? 'Sobald dir Freunde über die Detailseite eines Films oder einer Serie einen Tipp schicken, landet er hier inklusive persönlicher Notiz.'
                  : 'When friends recommend a movie or series from any detail page, it arrives here with their personal note.'}
              </p>
              <button
                type="button"
                onClick={() => setActiveSubTab('friends')}
                className="mt-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                {isDe ? 'Freunde suchen & hinzufügen' : 'Find & add friends'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {recommendations.map((rec) => {
                const posterUrl = rec.posterPath
                  ? tmdb.getImageUrl(rec.posterPath, 'w300')
                  : null;
                const mediaItem: MediaItem = {
                  id: rec.mediaId,
                  media_type: rec.mediaType,
                  title: rec.mediaType === 'movie' ? rec.title : undefined,
                  name: rec.mediaType === 'tv' ? rec.title : undefined,
                  poster_path: rec.posterPath || null,
                  vote_average: rec.voteAverage,
                };
                return (
                  <article
                    key={rec.id}
                    className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-4 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          navigate(AppView.DETAILS, {
                            id: rec.mediaId,
                            type: rec.mediaType,
                            seedItem: mediaItem,
                          })
                        }
                        className="w-16 h-24 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
                      >
                        {posterUrl && (
                          <SafeImage
                            src={posterUrl}
                            alt={rec.title}
                            fallbackTitle={rec.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </button>

                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-zinc-400">
                          <span className="font-medium text-zinc-200">{rec.fromName}</span>
                          <span className="font-mono text-zinc-500">@{rec.fromHandle}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatRelativeTime(rec.createdAtMs, isDe)}</span>
                          {rec.status === 'unread' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-accent font-medium">
                                {isDe ? 'Neu' : 'New'}
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            navigate(AppView.DETAILS, {
                              id: rec.mediaId,
                              type: rec.mediaType,
                              seedItem: mediaItem,
                            })
                          }
                          className="font-display text-base font-bold text-white hover:underline text-left block truncate max-w-full cursor-pointer"
                        >
                          {rec.title}
                        </button>

                        <div className="text-xs text-zinc-500 font-mono tabular-nums">
                          {rec.mediaType === 'tv' ? (isDe ? 'Serie' : 'Series') : (isDe ? 'Film' : 'Movie')}
                          {rec.voteAverage > 0 ? ` · ★ ${rec.voteAverage.toFixed(1)}` : ''}
                        </div>

                        {rec.note && (
                          <p className="text-sm text-zinc-300 leading-relaxed max-w-xl pt-1">
                            „{rec.note}“
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          haptics.medium();
                          onToggleWatchlist(mediaItem);
                          await markRecommendation(rec.id, 'saved');
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Bookmark size={14} />
                        <span>
                          {rec.status === 'saved'
                            ? isDe
                              ? 'Gespeichert'
                              : 'Saved'
                            : isDe
                            ? 'Auf Merkliste'
                            : 'Save'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => markRecommendation(rec.id, 'dismissed')}
                        aria-label={isDe ? 'Ausblenden' : 'Dismiss'}
                        className="min-w-[42px] min-h-[42px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: FRIEND ACTIVITY JOURNAL */}
      {activeSubTab === 'feed' && (
        <section className="space-y-4">
          {activities.length === 0 ? (
            <div className="rounded-2xl bg-[#0E0E11] border border-white/[0.08] p-10 text-center space-y-2.5">
              <h2 className="font-display text-base font-semibold text-white">
                {isDe ? 'Dein Freunde-Journal ist noch leer' : 'Your friends journal is quiet'}
              </h2>
              <p className="text-xs text-zinc-400 max-w-md mx-auto leading-relaxed">
                {isDe
                  ? 'Sobald du oder deine Freunde Filme als gesehen markieren oder auf die Merkliste setzen, erscheinen die neuesten Einträge chronologisch hier.'
                  : 'As you and your friends watch movies or update watchlists, recent activity appears here.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
              {activities.map((act) => {
                const posterUrl = act.posterPath
                  ? tmdb.getImageUrl(act.posterPath, 'w300')
                  : null;
                const actionLabel =
                  act.actionType === 'watched_movie'
                    ? isDe
                      ? 'hat gesehen'
                      : 'watched'
                    : act.actionType === 'completed_season'
                    ? isDe
                      ? 'hat Serie abgeschlossen'
                      : 'finished series'
                    : act.actionType === 'rated'
                    ? isDe
                      ? 'hat bewertet'
                      : 'rated'
                    : isDe
                    ? 'hat gemerkt'
                    : 'saved to watchlist';

                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() =>
                      navigate(AppView.DETAILS, {
                        id: act.mediaId,
                        type: act.mediaType,
                      })
                    }
                    className="w-full py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-16 rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                        {posterUrl && (
                          <SafeImage
                            src={posterUrl}
                            alt={act.title}
                            fallbackTitle={act.title}
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs text-zinc-400 truncate">
                          <span className="font-semibold text-white">{act.displayName}</span>{' '}
                          <span>{actionLabel}</span>
                        </div>
                        <div className="font-display text-sm font-bold text-white truncate">
                          {act.title}
                        </div>
                        <div className="text-xs text-zinc-500 font-mono tabular-nums">
                          @{act.handle} · {formatRelativeTime(act.createdAtMs, isDe)}
                          {act.rating > 0 ? ` · ★ ${act.rating.toFixed(1)}` : ''}
                        </div>
                      </div>
                    </div>
                    <ArrowRight size={15} className="text-zinc-600 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: MATCH NIGHT (FIRESTORE REALTIME ROOM) */}
      {activeSubTab === 'match' && (
        <section className="space-y-6">
          {!matchSession ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Create Room */}
              <div className="rounded-2xl bg-[#111114] border border-white/10 p-6 space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-lg font-bold text-white">
                    {isDe ? 'Gemeinsamen Abend starten' : 'Start a Match Night'}
                  </h2>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {isDe
                      ? 'Erstelle einen Live-Raum über Firestore. Beide wischen durch dieselben Filme – sobald ihr euch einig seid, erscheint euer Match.'
                      : 'Create a live Firestore room. Everyone swipes the same curated deck until a unanimous match appears.'}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-zinc-400">
                    {isDe ? 'Stimmung wählen' : 'Select mood'}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {MATCH_MOODS.map((m) => {
                      const active = selectedMood === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMood(m.id)}
                          className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                            active
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:bg-white/[0.08]'
                          }`}
                        >
                          {isDe ? m.labelDe : m.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {userProviders.length > 0 && (
                  <label className="flex items-center justify-between gap-3 py-2 cursor-pointer">
                    <span className="text-xs text-zinc-300">
                      {isDe
                        ? `Nur auf meinen ${userProviders.length} aktiven Streaming-Diensten (${region})`
                        : `Limit to my ${userProviders.length} active providers (${region})`}
                    </span>
                    <input
                      type="checkbox"
                      checked={useMyProvidersOnly}
                      onChange={(e) => setUseMyProvidersOnly(e.target.checked)}
                      className="w-4 h-4 accent-white rounded"
                    />
                  </label>
                )}

                <button
                  type="button"
                  disabled={matchBusy}
                  onClick={handleStartMatchNight}
                  className="w-full min-h-[46px] rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-45 cursor-pointer"
                >
                  <Shuffle size={15} />
                  <span>
                    {matchBusy
                      ? isDe
                        ? 'Erstelle Raum...'
                        : 'Creating room...'
                      : isDe
                      ? 'Neuen Match-Raum erstellen'
                      : 'Create Match Room'}
                  </span>
                </button>
              </div>

              {/* Join Existing Room */}
              <form
                onSubmit={handleJoinMatchNight}
                className="rounded-2xl bg-[#111114] border border-white/10 p-6 flex flex-col justify-between gap-5"
              >
                <div className="space-y-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-lg font-bold text-white">
                      {isDe ? 'Per Raum-Code beitreten' : 'Join with Room Code'}
                    </h2>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {isDe
                        ? 'Gib den 6-stelligen Code deiner Freunde ein, um sofort gemeinsam abzustimmen.'
                        : 'Enter the 6-character code from your friend to start voting together.'}
                    </p>
                  </div>

                  <input
                    type="text"
                    maxLength={6}
                    value={joinCodeInput}
                    onChange={(e) => {
                      setJoinCodeInput(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
                      );
                      setMatchError(null);
                    }}
                    placeholder="K7M9P2"
                    className="w-full min-h-[52px] rounded-xl bg-black border border-white/15 focus:border-white/40 px-4 text-center font-mono text-xl font-bold tracking-[0.28em] text-white placeholder-zinc-700 outline-none select-text"
                  />

                  {matchError && (
                    <p className="text-xs text-red-400 font-medium">{matchError}</p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={matchBusy || joinCodeInput.length !== 6}
                  className="w-full min-h-[46px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-white font-semibold text-sm transition-colors disabled:opacity-40 cursor-pointer"
                >
                  {isDe ? 'Raum beitreten' : 'Join Room'}
                </button>
              </form>
            </div>
          ) : (
            /* ACTIVE REALTIME MATCH ROOM */
            <div className="space-y-6">
              {/* Room Status Bar */}
              <div className="rounded-2xl bg-[#111114] border border-white/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs text-zinc-400">
                      {isDe ? 'Raum-Code' : 'Room Code'}
                    </span>
                    <span className="font-mono text-base font-bold tracking-[0.18em] text-white">
                      {matchSession.sessionCode}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-400">
                    {isDe ? 'Teilnehmer' : 'Participants'}:{' '}
                    <span className="text-zinc-200">
                      {Object.values(matchSession.participants || {})
                        .map((p) => p.name)
                        .join(' · ')}
                    </span>
                    {matchSession.participantIds.length < 2 && (
                      <span className="text-zinc-500">
                        {' '}
                        — {isDe ? 'Warte auf weitere Person' : 'Waiting for partner'}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={copyMatchInviteLink}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Copy size={13} />
                    <span>{isDe ? 'Link teilen' : 'Copy Invite'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveMatchCode(null);
                      setMatchSession(null);
                      setMatchDeckIndex(0);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-300 transition-colors cursor-pointer"
                  >
                    {isDe ? 'Verlassen' : 'Leave'}
                  </button>
                </div>
              </div>

              {/* Unanimous Matches Banner */}
              {matchedItems.length > 0 && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold text-emerald-300">
                      {isDe
                        ? `Gemeinsames Match (${matchedItems.length})`
                        : `Unanimous Match (${matchedItems.length})`}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {matchedItems.map((m) => (
                      <button
                        key={`${m.mediaType}:${m.id}`}
                        type="button"
                        onClick={() =>
                          navigate(AppView.DETAILS, {
                            id: m.id,
                            type: m.mediaType,
                          })
                        }
                        className="flex items-center gap-3 p-2.5 rounded-xl bg-black/50 border border-emerald-500/20 hover:border-emerald-400/50 text-left transition-colors cursor-pointer"
                      >
                        <div className="w-11 h-16 rounded-lg overflow-hidden bg-zinc-900 shrink-0">
                          {m.posterPath && (
                            <SafeImage
                              src={tmdb.getImageUrl(m.posterPath, 'w300') || ''}
                              alt={m.title}
                              fallbackTitle={m.title}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{m.title}</div>
                          <div className="text-xs text-emerald-300/80 font-mono tabular-nums">
                            {m.releaseDate.slice(0, 4)} · ★ {m.voteAverage.toFixed(1)} ·{' '}
                            {isDe ? 'Jetzt öffnen' : 'Open details'}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Current Swipe Card */}
              {currentDeckCard ? (
                <div className="max-w-md mx-auto rounded-2xl overflow-hidden bg-[#111114] border border-white/10">
                  <div className="relative aspect-[16/10] bg-zinc-900">
                    {(currentDeckCard.backdropPath || currentDeckCard.posterPath) && (
                      <SafeImage
                        src={
                          tmdb.getImageUrl(
                            currentDeckCard.backdropPath || currentDeckCard.posterPath,
                            'w780'
                          ) || ''
                        }
                        alt={currentDeckCard.title}
                        fallbackTitle={currentDeckCard.title}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#111114] via-black/30 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4">
                      <div className="text-xs text-zinc-300 font-mono tabular-nums">
                        {matchDeckIndex + 1}/{matchSession.deckItems.length} ·{' '}
                        {currentDeckCard.mediaType === 'tv'
                          ? isDe
                            ? 'Serie'
                            : 'Series'
                          : isDe
                          ? 'Film'
                          : 'Movie'}
                        {currentDeckCard.releaseDate
                          ? ` · ${currentDeckCard.releaseDate.slice(0, 4)}`
                          : ''}
                        {currentDeckCard.voteAverage > 0
                          ? ` · ★ ${currentDeckCard.voteAverage.toFixed(1)}`
                          : ''}
                      </div>
                      <h3 className="font-display text-xl font-bold text-white mt-0.5 leading-tight">
                        {currentDeckCard.title}
                      </h3>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed line-clamp-3">
                      {currentDeckCard.overview ||
                        (isDe
                          ? 'Keine Beschreibung verfügbar.'
                          : 'No synopsis available.')}
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => handleMatchVote('no')}
                        className="min-h-[50px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <X size={17} />
                        <span>{isDe ? 'Weiter' : 'Pass'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMatchVote('yes')}
                        className="min-h-[50px] rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <Heart size={17} />
                        <span>{isDe ? 'Will ich sehen' : 'Watch this'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl bg-[#111114] border border-white/10 p-8 text-center space-y-3">
                  <h3 className="font-display text-base font-bold text-white">
                    {isDe ? 'Alle Vorschläge abgestimmt' : 'All cards voted'}
                  </h3>
                  <p className="text-xs text-zinc-400">
                    {matchedItems.length > 0
                      ? isDe
                        ? 'Oben seht ihr eure gemeinsamen Treffer für heute Abend.'
                        : 'Check your unanimous matches above.'
                      : isDe
                      ? 'Sobald deine Freunde fertig abgestimmt haben, erscheinen eure Matches automatisch oben.'
                      : 'Matches appear automatically above as your friends finish voting.'}
                  </p>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 4: FRIENDS LIST, SEARCH & REQUESTS */}
      {activeSubTab === 'friends' && (
        <section className="space-y-8">
          {/* Search by @handle */}
          <div className="space-y-3">
            <label
              htmlFor="friend-handle-search"
              className="block text-xs font-medium text-zinc-400"
            >
              {isDe ? 'Freunde über @handle finden' : 'Find friends by @handle'}
            </label>
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500"
              />
              <input
                id="friend-handle-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isDe ? '@handle eingeben...' : 'Type @handle...'}
                className="w-full min-h-[46px] pl-10 pr-4 rounded-xl bg-[#111114] border border-white/12 focus:border-white/35 text-sm text-white placeholder-zinc-600 outline-none select-text"
              />
            </div>

            {searching && (
              <p className="text-xs text-zinc-500">{isDe ? 'Suche...' : 'Searching...'}</p>
            )}

            {searchResults.length > 0 && (
              <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                {searchResults.map((profile) => {
                  const alreadyFriend = friendUidSet.has(profile.uid);
                  const pendingOut = outgoingUidSet.has(profile.uid);
                  return (
                    <div
                      key={profile.uid}
                      className="py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {profile.displayName}
                        </div>
                        <div className="text-xs font-mono text-zinc-500">@{profile.handle}</div>
                      </div>
                      {alreadyFriend ? (
                        <span className="text-xs text-emerald-400 font-medium flex items-center gap-1">
                          <UserCheck size={14} />
                          {isDe ? 'Verbunden' : 'Connected'}
                        </span>
                      ) : pendingOut ? (
                        <span className="text-xs text-zinc-500 font-medium">
                          {isDe ? 'Angefragt' : 'Requested'}
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyActionId === profile.uid}
                          onClick={async () => {
                            setBusyActionId(profile.uid);
                            try {
                              await requestFriend(profile);
                              onNotify(
                                isDe
                                  ? `Anfrage an @${profile.handle} gesendet`
                                  : `Request sent to @${profile.handle}`,
                                'success'
                              );
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <UserPlus size={14} />
                          <span>{isDe ? 'Hinzufügen' : 'Add'}</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Incoming Friend Requests */}
          {incomingRequests.length > 0 && (
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {isDe
                  ? `Offene Anfragen (${incomingRequests.length})`
                  : `Incoming Requests (${incomingRequests.length})`}
              </h2>
              <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                {incomingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {req.fromName}
                      </div>
                      <div className="text-xs font-mono text-zinc-500">@{req.fromHandle}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await acceptRequest(req);
                          onNotify(
                            isDe
                              ? `Jetzt befreundet mit @${req.fromHandle}`
                              : `Now friends with @${req.fromHandle}`,
                            'success'
                          );
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white text-black hover:bg-zinc-200 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Check size={14} />
                        <span>{isDe ? 'Annehmen' : 'Accept'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => declineRequest(req.id)}
                        aria-label={isDe ? 'Ablehnen' : 'Decline'}
                        className="min-w-[38px] min-h-[38px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mutual Friends List */}
          <div className="space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {isDe
                ? `Deine Freunde (${friends.length})`
                : `Your Friends (${friends.length})`}
            </h2>

            {friends.length === 0 ? (
              <div className="rounded-2xl bg-[#0E0E11] border border-white/[0.08] p-8 text-center space-y-2">
                <p className="text-sm font-medium text-white">
                  {isDe ? 'Noch keine Freunde hinzugefügt' : 'No friends added yet'}
                </p>
                <p className="text-xs text-zinc-500">
                  {isDe
                    ? `Teile dein Handle @${myProfile?.handle || ''} oder suche oben nach Freunden.`
                    : `Share your handle @${myProfile?.handle || ''} or search above.`}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.08] border-y border-white/[0.08]">
                {friends.map((friend) => (
                  <div
                    key={friend.pairId}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {friend.displayName}
                      </div>
                      <div className="text-xs font-mono text-zinc-500">@{friend.handle}</div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('match')}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send size={12} />
                        <span>{isDe ? 'Match' : 'Match'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await unfriend(friend.pairId);
                          onNotify(
                            isDe
                              ? `@${friend.handle} entfernt`
                              : `Removed @${friend.handle}`,
                            'info'
                          );
                        }}
                        aria-label={isDe ? 'Freund entfernen' : 'Remove friend'}
                        className="min-w-[36px] min-h-[36px] rounded-lg bg-white/[0.04] hover:bg-red-500/15 text-zinc-500 hover:text-red-300 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <UserX size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
