import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FriendActivity,
  FriendRequest,
  Friendship,
  MatchDeckItem,
  MatchSession,
  MediaItem,
  MediaRecommendation,
  PublicProfile,
  resolveMediaType,
} from '../types';

export function makeFriendshipId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function sanitizeHandle(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20);
  if (cleaned.length >= 3) return cleaned;
  return `cine_${Math.random().toString(36).slice(2, 7)}`;
}

export function isValidHandleFormat(raw: string): boolean {
  return /^[a-zA-Z0-9_]{3,24}$/.test(raw.trim().replace(/^@+/, ''));
}

function generateDefaultHandle(user: User): string {
  const base =
    user.displayName?.split(/\s+/)[0] ||
    user.email?.split('@')[0] ||
    'cinephile';
  const clean = base
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  const suffix = user.uid.slice(0, 4).toLowerCase();
  return sanitizeHandle(`${clean || 'film'}_${suffix}`);
}

/**
 * Ensures the signed-in user has a zero-PII public profile in /publicProfiles/{uid}.
 */
export async function ensurePublicProfile(
  user: User,
  favoriteGenres: number[] = []
): Promise<PublicProfile> {
  const path = `publicProfiles/${user.uid}`;
  try {
    const ref = doc(db, 'publicProfiles', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as PublicProfile;
    }

    const handle = generateDefaultHandle(user);
    const profile: PublicProfile = {
      uid: user.uid,
      handle,
      handleLower: handle.toLowerCase(),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Cinephile').slice(0, 80),
      photoURL: (user.photoURL || '').slice(0, 500),
      favoriteGenres: favoriteGenres.slice(0, 10),
      updatedAtMs: Date.now(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function updatePublicProfileHandle(
  user: User,
  rawHandle: string,
  displayName: string,
  favoriteGenres: number[] = []
): Promise<PublicProfile> {
  const cleanHandle = rawHandle.trim().replace(/^@+/, '');
  if (!isValidHandleFormat(cleanHandle)) {
    throw new Error('Handle muss 3–24 Zeichen lang sein (Buchstaben, Zahlen, _).');
  }
  const lower = cleanHandle.toLowerCase();
  const path = `publicProfiles/${user.uid}`;

  try {
    // Check handle availability
    const q = query(
      collection(db, 'publicProfiles'),
      where('handleLower', '==', lower),
      limit(3)
    );
    const existingSnap = await getDocs(q);
    const conflict = existingSnap.docs.find((d) => d.id !== user.uid);
    if (conflict) {
      throw new Error(`@${cleanHandle} ist bereits vergeben.`);
    }

    const profile: PublicProfile = {
      uid: user.uid,
      handle: cleanHandle,
      handleLower: lower,
      displayName: (displayName.trim() || user.displayName || cleanHandle).slice(0, 80),
      photoURL: (user.photoURL || '').slice(0, 500),
      favoriteGenres: favoriteGenres.slice(0, 10),
      updatedAtMs: Date.now(),
    };
    await setDoc(doc(db, 'publicProfiles', user.uid), profile);
    return profile;
  } catch (error: any) {
    if (error?.message?.includes('vergeben') || error?.message?.includes('Zeichen')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function searchPublicProfiles(searchText: string, myUid: string): Promise<PublicProfile[]> {
  const clean = searchText.trim().replace(/^@+/, '').toLowerCase();
  if (clean.length < 2) return [];
  const path = 'publicProfiles';
  try {
    const q = query(
      collection(db, 'publicProfiles'),
      where('handleLower', '>=', clean),
      where('handleLower', '<=', `${clean}\uf8ff`),
      limit(8)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as PublicProfile)
      .filter((p) => p.uid !== myUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

export async function sendFriendRequest(
  myProfile: PublicProfile,
  targetProfile: PublicProfile
): Promise<void> {
  if (myProfile.uid === targetProfile.uid) {
    throw new Error('Du kannst dir selbst keine Freundschaftsanfrage senden.');
  }
  const requestId = `${myProfile.uid}_${targetProfile.uid}`;
  const path = `friendRequests/${requestId}`;
  try {
    const now = Date.now();
    await setDoc(doc(db, 'friendRequests', requestId), {
      fromUid: myProfile.uid,
      fromHandle: myProfile.handle,
      fromName: myProfile.displayName,
      toUid: targetProfile.uid,
      toHandle: targetProfile.handle,
      status: 'pending',
      createdAtMs: now,
      updatedAtMs: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function acceptFriendRequest(
  request: FriendRequest,
  myProfile: PublicProfile
): Promise<void> {
  const pairId = makeFriendshipId(request.fromUid, request.toUid);
  const path = `friendships/${pairId}`;
  try {
    const batch = writeBatch(db);
    const now = Date.now();

    batch.update(doc(db, 'friendRequests', request.id), {
      status: 'accepted',
      updatedAtMs: now,
    });

    batch.set(doc(db, 'friendships', pairId), {
      users: [request.fromUid, request.toUid].sort(),
      userHandles: {
        [request.fromUid]: request.fromHandle,
        [request.toUid]: myProfile.handle,
      },
      userNames: {
        [request.fromUid]: request.fromName,
        [request.toUid]: myProfile.displayName,
      },
      createdAtMs: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    throw error;
  }
}

export async function declineOrCancelFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function removeFriendship(pairId: string): Promise<void> {
  const path = `friendships/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friendships', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    throw error;
  }
}

export async function sendRecommendationToFriend(
  myProfile: PublicProfile,
  friendUid: string,
  item: MediaItem,
  note: string
): Promise<void> {
  const pairId = makeFriendshipId(myProfile.uid, friendUid);
  const mediaType = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
  const recId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `recommendations/${recId}`;

  try {
    await setDoc(doc(db, 'recommendations', recId), {
      fromUid: myProfile.uid,
      fromHandle: myProfile.handle,
      fromName: myProfile.displayName,
      toUid: friendUid,
      pairId,
      mediaId: Number(item.id),
      mediaType,
      title: String(item.title || item.name || 'Titel').slice(0, 220),
      posterPath: String(item.poster_path || '').slice(0, 300),
      voteAverage: Math.min(10, Math.max(0, Number(item.vote_average || 0))),
      note: String(note || '').trim().slice(0, 240),
      status: 'unread',
      createdAtMs: Date.now(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function updateRecommendationStatus(
  recId: string,
  status: 'saved' | 'dismissed'
): Promise<void> {
  const path = `recommendations/${recId}`;
  try {
    await updateDoc(doc(db, 'recommendations', recId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function publishFriendActivity(
  myProfile: PublicProfile,
  friendUids: string[],
  actionType: FriendActivity['actionType'],
  item: MediaItem,
  rating = 0
): Promise<void> {
  const mediaType = resolveMediaType(item) === 'tv' ? 'tv' : 'movie';
  const activityId = `act_${myProfile.uid.slice(0, 8)}_${Date.now()}`;
  const path = `friendActivities/${activityId}`;
  const visibleToUids = Array.from(new Set([myProfile.uid, ...friendUids])).slice(0, 100);

  try {
    await setDoc(doc(db, 'friendActivities', activityId), {
      uid: myProfile.uid,
      handle: myProfile.handle,
      displayName: myProfile.displayName,
      visibleToUids,
      actionType,
      mediaId: Number(item.id),
      mediaType,
      title: String(item.title || item.name || 'Titel').slice(0, 220),
      posterPath: String(item.poster_path || '').slice(0, 300),
      rating: Math.min(10, Math.max(0, Number(rating || item.vote_average || 0))),
      createdAtMs: Date.now(),
    });
  } catch {
    // Non-blocking social feed broadcast
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function createMatchSession(
  myProfile: PublicProfile,
  region: string,
  mood: string,
  providerIds: number[],
  deckItems: MatchDeckItem[]
): Promise<MatchSession> {
  const sessionCode = generateRoomCode();
  const path = `matchSessions/${sessionCode}`;
  const now = Date.now();
  const boundedDeck = deckItems.slice(0, 20).map((it) => ({
    id: Number(it.id),
    mediaType: it.mediaType === 'tv' ? ('tv' as const) : ('movie' as const),
    title: String(it.title || '').slice(0, 140),
    posterPath: String(it.posterPath || '').slice(0, 200),
    backdropPath: String(it.backdropPath || '').slice(0, 200),
    voteAverage: Math.min(10, Math.max(0, Number(it.voteAverage || 0))),
    releaseDate: String(it.releaseDate || '').slice(0, 16),
    overview: String(it.overview || '').slice(0, 280),
    providerNames: Array.isArray(it.providerNames) ? it.providerNames.slice(0, 4) : [],
  }));

  if (boundedDeck.length === 0) {
    throw new Error('Keine passenden Titel für diese Filter gefunden.');
  }

  const session: MatchSession = {
    sessionCode,
    hostUid: myProfile.uid,
    hostName: myProfile.displayName,
    region: region.slice(0, 5),
    mood: mood.slice(0, 32),
    providerIds: providerIds.slice(0, 20),
    deckItems: boundedDeck,
    participants: {
      [myProfile.uid]: {
        name: myProfile.displayName,
        handle: myProfile.handle,
        joinedAtMs: now,
      },
    },
    participantIds: [myProfile.uid],
    votes: {
      [myProfile.uid]: {},
    },
    matchedMediaKeys: [],
    status: 'active',
    expiresAtMs: now + 24 * 60 * 60 * 1000,
    createdAtMs: now,
    updatedAtMs: now,
  };

  try {
    await setDoc(doc(db, 'matchSessions', sessionCode), session);
    return session;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export async function joinMatchSession(
  rawCode: string,
  myProfile: PublicProfile
): Promise<MatchSession> {
  const sessionCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  if (sessionCode.length !== 6) {
    throw new Error('Bitte gib einen gültigen 6-stelligen Raum-Code ein.');
  }
  const path = `matchSessions/${sessionCode}`;
  try {
    const ref = doc(db, 'matchSessions', sessionCode);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      throw new Error('Match-Raum wurde nicht gefunden oder ist abgelaufen.');
    }
    const existing = snap.data() as MatchSession;
    if (existing.status !== 'active' || existing.expiresAtMs < Date.now()) {
      throw new Error('Dieser Match-Raum ist bereits beendet.');
    }
    if (!existing.participantIds.includes(myProfile.uid)) {
      if (existing.participantIds.length >= 6) {
        throw new Error('Dieser Raum ist bereits voll (max. 6 Personen).');
      }
      const nextParticipantIds = [...existing.participantIds, myProfile.uid];
      const nextParticipants = {
        ...existing.participants,
        [myProfile.uid]: {
          name: myProfile.displayName,
          handle: myProfile.handle,
          joinedAtMs: Date.now(),
        },
      };
      const nextVotes = {
        ...existing.votes,
        [myProfile.uid]: existing.votes?.[myProfile.uid] || {},
      };
      await updateDoc(ref, {
        participants: nextParticipants,
        participantIds: nextParticipantIds,
        votes: nextVotes,
        updatedAtMs: Date.now(),
      });
      return {
        ...existing,
        participants: nextParticipants,
        participantIds: nextParticipantIds,
        votes: nextVotes,
      };
    }
    return existing;
  } catch (error: any) {
    if (
      error?.message?.includes('Raum') ||
      error?.message?.includes('Code') ||
      error?.message?.includes('voll')
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

export async function submitMatchVote(
  session: MatchSession,
  uid: string,
  mediaKey: string,
  vote: 'yes' | 'no'
): Promise<string[]> {
  const path = `matchSessions/${session.sessionCode}`;
  const nextVotes: Record<string, Record<string, 'yes' | 'no'>> = {
    ...(session.votes || {}),
    [uid]: {
      ...(session.votes?.[uid] || {}),
      [mediaKey]: vote,
    },
  };

  // Unanimous match check across all active participants (requires >= 2 people)
  const activeUids = session.participantIds || [];
  const nextMatches = new Set(session.matchedMediaKeys || []);
  if (vote === 'yes' && activeUids.length >= 2) {
    const everyoneLiked = activeUids.every((pUid) => nextVotes[pUid]?.[mediaKey] === 'yes');
    if (everyoneLiked) {
      nextMatches.add(mediaKey);
    }
  }
  const matchedMediaKeys = Array.from(nextMatches).slice(0, 25);

  try {
    await updateDoc(doc(db, 'matchSessions', session.sessionCode), {
      votes: nextVotes,
      matchedMediaKeys,
      updatedAtMs: Date.now(),
    });
    return matchedMediaKeys;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
    throw error;
  }
}

// --- Realtime Subscriptions ---

export function subscribeToMyProfile(
  uid: string,
  onData: (profile: PublicProfile | null) => void
): () => void {
  const path = `publicProfiles/${uid}`;
  return onSnapshot(
    doc(db, 'publicProfiles', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PublicProfile) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeToFriendships(
  uid: string,
  onData: (friendships: Friendship[]) => void
): () => void {
  const path = 'friendships';
  const q = query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, 'id'>) }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToIncomingRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void
): () => void {
  const path = 'friendRequests';
  const q = query(collection(db, 'friendRequests'), where('toUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToOutgoingRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void
): () => void {
  const path = 'friendRequests';
  const q = query(collection(db, 'friendRequests'), where('fromUid', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }))
        .filter((r) => r.status === 'pending')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToIncomingRecommendations(
  uid: string,
  onData: (recs: MediaRecommendation[]) => void
): () => void {
  const path = 'recommendations';
  const q = query(collection(db, 'recommendations'), where('toUid', '==', uid), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MediaRecommendation, 'id'>) }))
        .filter((r) => r.status !== 'dismissed')
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToFriendActivities(
  uid: string,
  onData: (activities: FriendActivity[]) => void
): () => void {
  const path = 'friendActivities';
  const q = query(
    collection(db, 'friendActivities'),
    where('visibleToUids', 'array-contains', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FriendActivity, 'id'>) }))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeToMatchSession(
  sessionCode: string,
  onData: (session: MatchSession | null) => void
): () => void {
  const cleanCode = sessionCode.trim().toUpperCase();
  const path = `matchSessions/${cleanCode}`;
  return onSnapshot(
    doc(db, 'matchSessions', cleanCode),
    (snap) => {
      onData(snap.exists() ? (snap.data() as MatchSession) : null);
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}
