import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import {
  FriendActivity,
  FriendRequest,
  Friendship,
  MediaItem,
  MediaRecommendation,
  PublicProfile,
} from '../types';
import { useConfig } from './ConfigContext';
import {
  acceptFriendRequest,
  declineOrCancelFriendRequest,
  ensurePublicProfile,
  publishFriendActivity,
  removeFriendship,
  sendFriendRequest,
  sendRecommendationToFriend,
  subscribeToFriendActivities,
  subscribeToFriendships,
  subscribeToIncomingRecommendations,
  subscribeToIncomingRequests,
  subscribeToMyProfile,
  subscribeToOutgoingRequests,
  updatePublicProfileHandle,
  updateRecommendationStatus,
} from '../services/socialService';

export interface FriendContact {
  uid: string;
  pairId: string;
  handle: string;
  displayName: string;
  sinceMs: number;
}

interface SocialContextValue {
  myProfile: PublicProfile | null;
  friends: FriendContact[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  recommendations: MediaRecommendation[];
  activities: FriendActivity[];
  unreadSocialCount: number;
  isSocialReady: boolean;
  updateMyHandle: (handle: string, displayName: string) => Promise<PublicProfile>;
  requestFriend: (target: PublicProfile) => Promise<void>;
  acceptRequest: (req: FriendRequest) => Promise<void>;
  declineRequest: (requestId: string) => Promise<void>;
  unfriend: (pairId: string) => Promise<void>;
  recommendToFriend: (friendUid: string, item: MediaItem, note: string) => Promise<void>;
  markRecommendation: (recId: string, status: 'saved' | 'dismissed') => Promise<void>;
  recordActivity: (
    actionType: FriendActivity['actionType'],
    item: MediaItem,
    rating?: number
  ) => Promise<void>;
}

const SocialContext = createContext<SocialContextValue | null>(null);

export const SocialProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser, isAuthReady, userGenres } = useConfig();

  const [myProfile, setMyProfile] = useState<PublicProfile | null>(null);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequest[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequest[]>([]);
  const [recommendations, setRecommendations] = useState<MediaRecommendation[]>([]);
  const [activities, setActivities] = useState<FriendActivity[]>([]);
  const [isSocialReady, setIsSocialReady] = useState(false);

  useEffect(() => {
    if (!isAuthReady || !currentUser || currentUser.isAnonymous) {
      setMyProfile(null);
      setFriendships([]);
      setIncomingRequests([]);
      setOutgoingRequests([]);
      setRecommendations([]);
      setActivities([]);
      setIsSocialReady(false);
      return;
    }

    let mounted = true;
    const uid = currentUser.uid;

    ensurePublicProfile(currentUser, userGenres)
      .then((profile) => {
        if (mounted) {
          setMyProfile(profile);
          setIsSocialReady(true);
        }
      })
      .catch(() => {
        if (mounted) setIsSocialReady(true);
      });

    const unsubs = [
      subscribeToMyProfile(uid, (p) => mounted && setMyProfile(p)),
      subscribeToFriendships(uid, (f) => mounted && setFriendships(f)),
      subscribeToIncomingRequests(uid, (r) => mounted && setIncomingRequests(r)),
      subscribeToOutgoingRequests(uid, (r) => mounted && setOutgoingRequests(r)),
      subscribeToIncomingRecommendations(uid, (recs) => mounted && setRecommendations(recs)),
      subscribeToFriendActivities(uid, (acts) => mounted && setActivities(acts)),
    ];

    return () => {
      mounted = false;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {
          // ignore
        }
      });
    };
  }, [isAuthReady, currentUser?.uid, currentUser?.isAnonymous]);

  const friends = useMemo<FriendContact[]>(() => {
    if (!currentUser) return [];
    const uid = currentUser.uid;
    return friendships
      .map((f) => {
        const otherUid = f.users.find((u) => u !== uid);
        if (!otherUid) return null;
        return {
          uid: otherUid,
          pairId: f.id,
          handle: f.userHandles?.[otherUid] || 'freund',
          displayName: f.userNames?.[otherUid] || f.userHandles?.[otherUid] || 'Freund',
          sinceMs: f.createdAtMs,
        };
      })
      .filter((x): x is FriendContact => Boolean(x));
  }, [friendships, currentUser?.uid]);

  const unreadSocialCount = useMemo(() => {
    const unreadRecs = recommendations.filter((r) => r.status === 'unread').length;
    return unreadRecs + incomingRequests.length;
  }, [recommendations, incomingRequests]);

  const updateMyHandle = useCallback(
    async (handle: string, displayName: string) => {
      if (!currentUser) throw new Error('Bitte melde dich zuerst an.');
      const updated = await updatePublicProfileHandle(currentUser, handle, displayName, userGenres);
      setMyProfile(updated);
      return updated;
    },
    [currentUser, userGenres]
  );

  const requestFriend = useCallback(
    async (target: PublicProfile) => {
      if (!myProfile) throw new Error('Profil wird noch geladen.');
      await sendFriendRequest(myProfile, target);
    },
    [myProfile]
  );

  const acceptRequest = useCallback(
    async (req: FriendRequest) => {
      if (!myProfile) throw new Error('Profil wird noch geladen.');
      await acceptFriendRequest(req, myProfile);
    },
    [myProfile]
  );

  const declineRequest = useCallback(async (requestId: string) => {
    await declineOrCancelFriendRequest(requestId);
  }, []);

  const unfriend = useCallback(async (pairId: string) => {
    await removeFriendship(pairId);
  }, []);

  const recommendToFriend = useCallback(
    async (friendUid: string, item: MediaItem, note: string) => {
      if (!myProfile) throw new Error('Profil wird noch geladen.');
      await sendRecommendationToFriend(myProfile, friendUid, item, note);
    },
    [myProfile]
  );

  const markRecommendation = useCallback(
    async (recId: string, status: 'saved' | 'dismissed') => {
      await updateRecommendationStatus(recId, status);
    },
    []
  );

  const recordActivity = useCallback(
    async (actionType: FriendActivity['actionType'], item: MediaItem, rating?: number) => {
      if (!myProfile || friends.length === 0) return;
      const friendUids = friends.map((f) => f.uid);
      await publishFriendActivity(myProfile, friendUids, actionType, item, rating);
    },
    [myProfile, friends]
  );

  const value = useMemo<SocialContextValue>(
    () => ({
      myProfile,
      friends,
      incomingRequests,
      outgoingRequests,
      recommendations,
      activities,
      unreadSocialCount,
      isSocialReady,
      updateMyHandle,
      requestFriend,
      acceptRequest,
      declineRequest,
      unfriend,
      recommendToFriend,
      markRecommendation,
      recordActivity,
    }),
    [
      myProfile,
      friends,
      incomingRequests,
      outgoingRequests,
      recommendations,
      activities,
      unreadSocialCount,
      isSocialReady,
      updateMyHandle,
      requestFriend,
      acceptRequest,
      declineRequest,
      unfriend,
      recommendToFriend,
      markRecommendation,
      recordActivity,
    ]
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
};

export function useSocial(): SocialContextValue {
  const ctx = useContext(SocialContext);
  if (!ctx) {
    throw new Error('useSocial must be used within a SocialProvider');
  }
  return ctx;
}
