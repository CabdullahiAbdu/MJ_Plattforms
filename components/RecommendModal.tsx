import React, { useState, useEffect } from 'react';
import { MediaItem } from '../types';
import { TmdbService } from '../services/tmdb';
import { useSocial } from '../context/SocialContext';
import { SafeImage } from './SafeImage';
import { X, Send, Check, Users } from './Icons';
import { haptics } from '../services/haptics';

interface RecommendModalProps {
  item: MediaItem;
  tmdb: TmdbService;
  language: string;
  onClose: () => void;
  onSent: (message: string) => void;
  onOpenFriendsTab?: () => void;
}

export const RecommendModal: React.FC<RecommendModalProps> = ({
  item,
  tmdb,
  language,
  onClose,
  onSent,
  onOpenFriendsTab,
}) => {
  const isDe = language.toLowerCase().startsWith('de');
  const { friends, recommendToFriend } = useSocial();
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = item.title || item.name || (isDe ? 'Titel' : 'Title');
  const year = (item.release_date || item.first_air_date || '').slice(0, 4);
  const posterUrl = item.poster_path ? tmdb.getImageUrl(item.poster_path, 'w300') : null;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const toggleFriend = (uid: string) => {
    haptics.selection();
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUids.length === 0) {
      setError(isDe ? 'Wähle mindestens einen Freund aus.' : 'Select at least one friend.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      await Promise.all(selectedUids.map((uid) => recommendToFriend(uid, item, note)));
      haptics.medium();
      onSent(
        isDe
          ? `Empfehlung an ${selectedUids.length} ${
              selectedUids.length === 1 ? 'Freund' : 'Freunde'
            } gesendet`
          : `Sent recommendation to ${selectedUids.length} ${
              selectedUids.length === 1 ? 'friend' : 'friends'
            }`
      );
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          (isDe ? 'Empfehlung konnte nicht gesendet werden.' : 'Could not send recommendation.')
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[180] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-[#111114] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-h-[85dvh] flex flex-col gap-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1 rounded-full bg-white/15 mx-auto sm:hidden shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-16 rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
              {posterUrl && (
                <SafeImage
                  src={posterUrl}
                  alt={title}
                  fallbackTitle={title}
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-white truncate">
                {isDe ? 'An Freunde empfehlen' : 'Recommend to Friends'}
              </h3>
              <p className="text-xs text-zinc-400 truncate mt-0.5">
                {title}
                {year ? ` · ${year}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-11 h-11 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-400 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {friends.length === 0 ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-zinc-400 mx-auto">
              <Users size={22} />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">
                {isDe ? 'Noch keine Freunde verbunden' : 'No friends connected yet'}
              </p>
              <p className="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">
                {isDe
                  ? 'Verbinde dich im Freunde-Tab über @handle, um direkte Film- & Serien-Empfehlungen zu senden.'
                  : 'Connect via @handle in the Friends tab to send direct movie & series recommendations.'}
              </p>
            </div>
            {onOpenFriendsTab && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFriendsTab();
                }}
                className="px-5 py-2.5 rounded-xl bg-white text-black font-semibold text-xs hover:bg-zinc-200 transition-colors cursor-pointer"
              >
                {isDe ? 'Zum Freunde-Tab' : 'Go to Friends'}
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4 overflow-hidden">
            {/* Friend Selection List */}
            <div className="space-y-1.5 overflow-y-auto max-h-48 no-scrollbar pr-1">
              <label className="block text-xs font-medium text-zinc-400 mb-1">
                {isDe ? 'Empfänger auswählen' : 'Select recipients'}
              </label>
              {friends.map((friend) => {
                const isSelected = selectedUids.includes(friend.uid);
                return (
                  <button
                    key={friend.uid}
                    type="button"
                    onClick={() => toggleFriend(friend.uid)}
                    className={`w-full min-h-[48px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 transition-colors text-left cursor-pointer ${
                      isSelected
                        ? 'bg-white/[0.09] border-white/30 text-white'
                        : 'bg-white/[0.03] border-white/[0.07] text-zinc-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">
                        {friend.displayName}
                      </div>
                      <div className="text-xs text-zinc-500 font-mono truncate">
                        @{friend.handle}
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors shrink-0 ${
                        isSelected
                          ? 'bg-white border-white text-black'
                          : 'border-white/25 text-transparent'
                      }`}
                    >
                      <Check size={12} />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Personal Note */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <label htmlFor="recommend-note">
                  {isDe ? 'Persönliche Notiz (optional)' : 'Personal note (optional)'}
                </label>
                <span className="font-mono tabular-nums text-zinc-500">
                  {note.length}/240
                </span>
              </div>
              <textarea
                id="recommend-note"
                rows={2}
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={
                  isDe
                    ? 'z. B. „Unbedingt am Wochenende schauen, grandioses Ende“'
                    : 'e.g. "Must watch this weekend, incredible ending"'
                }
                className="w-full rounded-xl bg-black/60 border border-white/15 focus:border-white/40 px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 outline-none resize-none transition-colors select-text"
              />
            </div>

            {error && <p className="text-xs text-red-400 font-medium">{error}</p>}

            <button
              type="submit"
              disabled={sending || selectedUids.length === 0}
              className="w-full min-h-[46px] rounded-xl bg-white text-black hover:bg-zinc-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
            >
              <Send size={15} />
              <span>
                {sending
                  ? isDe
                    ? 'Wird gesendet...'
                    : 'Sending...'
                  : isDe
                  ? 'Empfehlung senden'
                  : 'Send Recommendation'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
