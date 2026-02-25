import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
  PermissionsAndroid,
  Animated,
  Alert,
  Image,
  Share,
  Pressable,
  Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import FloatingHearts from '@components/FloatingHearts';
import { useKeepAwake } from 'expo-keep-awake';
import type { DimensionValue } from 'react-native';
import GiftBoxModal, { type GiftType } from '@components/GiftBoxModal';

import {
  createAgoraRtcEngine,
  RtcSurfaceView,
  ChannelProfileType,
  RtcTextureView,
  ClientRoleType,
  IRtcEngine,
  RenderModeType,
} from 'react-native-agora';

const APP_ID = '8959e9790b304d52a6b1e743c4bc697b';

const MAX_TILES = 9;
const MAX_STAGE_GUESTS = MAX_TILES - 1;
const TILE_GAP = 2;
const TILE_RADIUS = 12;

type GuestRow = { uid: number; username: string };

// ✅ for peek UI (like host side)
type UserLite = { username: string; avatar_url?: string | null; bio?: string | null; is_private?: boolean | null };
type UserStats = { followers: number; following: number };
type FollowState = 'none' | 'pending' | 'following';

async function ensurePermissions() {
  if (Platform.OS !== 'android') return true;
  const perms = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO, PermissionsAndroid.PERMISSIONS.CAMERA];
  const res = await PermissionsAndroid.requestMultiple(perms);
  return perms.every((p) => res[p] === PermissionsAndroid.RESULTS.GRANTED);
}

async function fetchAgoraToken(args: {
  channelName: string;
  uid: number;
  role: 'subscriber' | 'publisher';
  expireTime?: number;
}) {
  const res = await fetch('https://tokens.canvascove.us/api/agora-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      channelName: args.channelName,
      uid: args.uid,
      role: args.role,
      expireTime: args.expireTime ?? 86400,
    }),
  });

  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error || `Token server error (${res.status})`);
  if (!json?.token) throw new Error('No token returned from token server');
  return json.token as string;
}

// Example profanity list only (add your own locally)
const BAD_WORDS = ['fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy', 'cunt'];

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const censorText = (input: string) => {
  if (!input) return input;
  let out = input;
  for (const w of BAD_WORDS) {
    if (!w) continue;
    const re = new RegExp(`\\b${escapeRegExp(w)}\\b`, 'gi');
    out = out.replace(re, (m) => '*'.repeat(m.length));
  }
  return out;
};

export default function ViewerStream() {
  const { room_name } = useLocalSearchParams<{ room_name: string }>();
  const roomName = typeof room_name === 'string' ? room_name.trim() : '';
  const { colors } = useTheme();
  const router = useRouter();
  const [streamTitle, setStreamTitle] = useState('Live');

  useKeepAwake();

  const engineRef = useRef<IRtcEngine | null>(null);

  const hostAgoraUidRef = useRef<number | null>(null);
  const hostInviteRef = useRef<any | null>(null);

  const demoteLockRef = useRef(false);
  const onStageRef = useRef(false);
  const requestedStageRef = useRef(false);

  const pollRef = useRef<any>(null);

  const viewersChanRef = useRef<any>(null);
  const invitesChanRef = useRef<any>(null);
  const chatChanRef = useRef<any>(null);
  const heartsChanRef = useRef<any>(null);
  const roomChanRef = useRef<any>(null);
  const myViewerChanRef = useRef<any>(null);
  const guestsChanRef = useRef<any>(null);

  const listRef = useRef<FlatList<any>>(null);

  const myUsernameRef = useRef<string>('viewer');

  const [dockH, setDockH] = useState(0);

  const [viewerUid] = useState(() => Math.floor(Math.random() * 900000) + 1000);

  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hostId, setHostId] = useState<string | null>(null);
  const [hostUsername, setHostUsername] = useState<string>('Host');

  const [streamEnded, setStreamEnded] = useState(false);

  const [remoteHostUid, setRemoteHostUid] = useState<number | null>(null);

  const [timer, setTimer] = useState(0);
  const [viewersCount, setViewersCount] = useState(0);

  const [messages, setMessages] = useState<any[]>([]);
  const [usernameMap, setUsernameMap] = useState<Record<string, string>>({});
  const [newMessage, setNewMessage] = useState('');

  const [avatarMap, setAvatarMap] = useState<Record<string, string | null>>({});
  const [viewers, setViewers] = useState<any[]>([]);
  const [hostAvatarUrl, setHostAvatarUrl] = useState<string | null>(null);
  const [videoOffByUid, setVideoOffByUid] = useState<Record<number, boolean>>({});

  const [chatFilterEnabled, setChatFilterEnabled] = useState(false);
  const [chatMinimized, setChatMinimized] = useState(false);

  const [requestedStage, setRequestedStage] = useState(false);
  const [onStage, setOnStage] = useState(false);
  const [isVideoOn, setIsVideoOn] = useState(false);
  const [isMicMuted, setIsMicMuted] = useState(false);

  const [stageGuests, setStageGuests] = useState<GuestRow[]>([]);

  const [hostInvite, setHostInvite] = useState<any | null>(null);

  // Moderator state (viewer-side)
  const [isModerator, setIsModerator] = useState(false);
  const [modPanelOpen, setModPanelOpen] = useState(false);
  const [modMode, setModMode] = useState<'menu' | 'requests' | 'invite' | 'drop' | 'user'>('menu');
  const [modViewers, setModViewers] = useState<any[]>([]);
  const [modRequests, setModRequests] = useState<any[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const [heartTrigger, setHeartTrigger] = useState(0);
  const [heartsCount, setHeartsCount] = useState(0);

  // Gift animation
  const diamondScale = useRef(new Animated.Value(0)).current;
  const diamondRotate = useRef(new Animated.Value(0)).current;
  const diamondOpacity = useRef(new Animated.Value(1)).current;

  const SPARKLE_COUNT = 16;
  const sparklePos = useRef(Array.from({ length: SPARKLE_COUNT }, () => new Animated.Value(0))).current;
  const sparkleAlpha = useRef(Array.from({ length: SPARKLE_COUNT }, () => new Animated.Value(0))).current;

  const giftBtnScale = useRef(new Animated.Value(1)).current;
  const giftBurst = useRef(new Animated.Value(0)).current;
  const [giftBurstEmoji, setGiftBurstEmoji] = useState<string | null>(null);
  const [giftOpen, setGiftOpen] = useState(false);

  // ✅ View guests/viewers + nested peek (match host side behavior)
  const [viewGuestsOpen, setViewGuestsOpen] = useState(false);
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekUserId, setPeekUserId] = useState<string | null>(null);
  const [peekLoading, setPeekLoading] = useState(false);
  const [userMap, setUserMap] = useState<Record<string, UserLite>>({});
  const [userStatsMap, setUserStatsMap] = useState<Record<string, UserStats>>({});
  const [peekFollowState, setPeekFollowState] = useState<FollowState>('none');
  const [peekFollowBusy, setPeekFollowBusy] = useState(false);
  const AgoraView = Platform.OS === 'android' ? RtcTextureView : RtcSurfaceView;

  useEffect(() => {
    onStageRef.current = onStage;
  }, [onStage]);

  useEffect(() => {
    requestedStageRef.current = requestedStage;
  }, [requestedStage]);

  useEffect(() => {
    hostInviteRef.current = hostInvite;
  }, [hostInvite]);

  // auth->userId
  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      setUserId(data?.user?.id ?? null);
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user?.id ?? null);
    });

    return () => {
      mounted = false;
      data?.subscription?.unsubscribe();
    };
  }, []);

  // timer
  useEffect(() => {
    const t = setInterval(() => setTimer((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const formatTime = useMemo(() => {
    const mm = String(Math.floor(timer / 60)).padStart(2, '0');
    const ss = String(timer % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }, [timer]);

  const lastMsgPreview = useMemo(() => {
    const last = messages?.[messages.length - 1];
    if (!last) return 'No messages yet';
    const name = usernameMap[last.user_id] ?? 'User';
    const msg = chatFilterEnabled ? censorText(last.message) : last.message;
    return `${name}: ${msg}`;
  }, [messages, usernameMap, chatFilterEnabled]);

  const userIdByAgoraUid = useMemo(() => {
    const m = new Map<number, string>();
    (viewers ?? []).forEach((v: any) => {
      const au = Number(v.agora_uid);
      if (Number.isFinite(au) && v.user_id) m.set(au, v.user_id);
    });
    return m;
  }, [viewers]);

  const shareStream = async () => {
    try {
      await Share.share({ message: `Watching livestream: https://canvascove.us/live/${roomName}` });
    } catch {}
  };

  const hydrateUsers = async (userIds: string[]) => {
    const missing = userIds.filter((id) => id && (!usernameMap[id] || avatarMap[id] === undefined));
    if (!missing.length) return;

    const { data } = await supabase
      .from('users')
      .select('id, username, avatar_url')
      .in('id', missing as any);

    const namePatch: Record<string, string> = {};
    const avatarPatch: Record<string, string | null> = {};

    (data ?? []).forEach((u: any) => {
      namePatch[u.id] = u.username ?? 'User';
      avatarPatch[u.id] = u.avatar_url ?? null;
    });

    if (Object.keys(namePatch).length) setUsernameMap((p) => ({ ...p, ...namePatch }));
    if (Object.keys(avatarPatch).length) setAvatarMap((p) => ({ ...p, ...avatarPatch }));
  };

  // ✅ extra hydration for peek: bio + is_private
  const hydrateUsersLite = async (userIds: string[], includeBio = false) => {
    const ids = (userIds || []).filter(Boolean);
    if (!ids.length) return;

    const missing = ids.filter((uid) => {
      const cached = userMap[uid];
      if (!cached) return true;
      if (includeBio && cached.bio == null) return true;
      if (cached.is_private == null) return true;
      return false;
    });

    if (!missing.length) return;

    try {
      const { data, error: e } = await supabase
        .from('users')
        .select(includeBio ? 'id, username, avatar_url, bio, is_private' : 'id, username, avatar_url, is_private')
        .in('id', missing as any);

      if (e) {
        const { data: data2, error: e2 } = await supabase
          .from('users')
          .select('id, username, avatar_url')
          .in('id', missing as any);

        if (e2) return;

        const patch2: Record<string, UserLite> = {};
        (data2 ?? []).forEach((u: any) => {
          patch2[u.id] = {
            username: u.username ?? 'User',
            avatar_url: u.avatar_url ?? null,
            bio: userMap[u.id]?.bio ?? null,
            is_private: userMap[u.id]?.is_private ?? null,
          };
        });
        if (Object.keys(patch2).length) setUserMap((p) => ({ ...p, ...patch2 }));
        return;
      }

      const patch: Record<string, UserLite> = {};
      (data ?? []).forEach((u: any) => {
        patch[u.id] = {
          username: u.username ?? 'User',
          avatar_url: u.avatar_url ?? null,
          bio: includeBio ? (u.bio ?? null) : userMap[u.id]?.bio ?? null,
          is_private: (u as any)?.is_private ?? userMap[u.id]?.is_private ?? null,
        };
      });

      if (Object.keys(patch).length) setUserMap((p) => ({ ...p, ...patch }));
    } catch {}
  };

  const hydrateUserStats = async (uid: string, force = false) => {
    if (!uid) return;
    if (!force && userStatsMap[uid]) return;

    try {
      const followersQ = (supabase.from('follows') as any)
        .select('id', { count: 'exact', head: true })
        .eq('followed_id', uid);

      const followingQ = (supabase.from('follows') as any)
        .select('id', { count: 'exact', head: true })
        .eq('follower_id', uid);

      const [followersRes, followingRes] = await Promise.all([followersQ, followingQ]);

      const followers = Number(followersRes?.count ?? 0);
      const following = Number(followingRes?.count ?? 0);

      setUserStatsMap((p) => ({ ...p, [uid]: { followers, following } }));
    } catch {
      setUserStatsMap((p) => ({ ...p, [uid]: { followers: 0, following: 0 } }));
    }
  };

  const fetchFollowState = async (targetUserId: string) => {
    if (!userId || !targetUserId) return;

    try {
      const res1 = await (supabase.from('follows') as any)
        .select('id, status')
        .eq('follower_id', userId)
        .eq('followed_id', targetUserId)
        .maybeSingle();

      if (res1?.error) {
        const res2 = await (supabase.from('follows') as any)
          .select('id')
          .eq('follower_id', userId)
          .eq('followed_id', targetUserId)
          .maybeSingle();

        setPeekFollowState(res2?.data?.id ? 'following' : 'none');
        return;
      }

      if (!res1?.data?.id) {
        setPeekFollowState('none');
        return;
      }

      const st = String((res1.data as any)?.status ?? '').toLowerCase();
      if (['pending', 'requested', 'request', 'follow_request'].includes(st)) setPeekFollowState('pending');
      else setPeekFollowState('following');
    } catch {
      setPeekFollowState('none');
    }
  };

  const followFromPeek = async () => {
    if (!peekUserId || !userId) return;
    if (peekUserId === userId) return;
    if (peekFollowState !== 'none') return;

    setPeekFollowBusy(true);
    try {
      const isPrivate = !!userMap[peekUserId]?.is_private;

      const base: any = {
        follower_id: userId,
        followed_id: peekUserId,
      };

      let ins = await supabase.from('follows').insert({
        ...base,
        status: isPrivate ? 'pending' : 'accepted',
      } as any);

      if (ins.error) {
        ins = await supabase.from('follows').insert(base as any);
      }

      if (ins.error) {
        if (String((ins.error as any)?.code) === '23505') {
          await fetchFollowState(peekUserId);
          return;
        }
        Alert.alert('Follow failed', ins.error.message);
        return;
      }

      setPeekFollowState(isPrivate ? 'pending' : 'following');
      hydrateUserStats(peekUserId, true).catch(() => {});
    } finally {
      setPeekFollowBusy(false);
    }
  };

  const closePeek = () => {
    setPeekOpen(false);
    setPeekUserId(null);
    setPeekLoading(false);
    setPeekFollowState('none');
    setPeekFollowBusy(false);
  };

  const viewProfileFromPeek = () => {
    if (!peekUserId) return;
    closePeek();
    setViewGuestsOpen(false);
    router.push(`/profile/${peekUserId}` as any);
  };

  const openPeek = (uid: string) => {
    if (!uid) return;
    setPeekUserId(uid);
    setPeekOpen(true);
    setPeekLoading(true);

    setPeekFollowState('none');
    setPeekFollowBusy(false);

    Promise.all([
      hydrateUsers([uid]),
      hydrateUsersLite([uid], true),
      hydrateUserStats(uid),
      fetchFollowState(uid),
    ])
      .catch(() => {})
      .finally(() => setPeekLoading(false));
  };

  const fetchHostUsername = async (hid: string | null) => {
    if (!hid) return;
    const { data } = await supabase.from('users').select('username, avatar_url').eq('id', hid).maybeSingle();

    if (data?.username) setHostUsername(data.username);
    setHostAvatarUrl(data?.avatar_url ?? null);

    await hydrateUsers([hid]);
    await hydrateUsersLite([hid], true);
    await hydrateUserStats(hid).catch(() => {});
  };

  const fetchRoom = async (): Promise<string | null> => {
    const { data, error: e } = await supabase
      .from('live_rooms')
      .select('title, host_id, host_uid, is_active, ended_at, chat_filter_enabled')
      .eq('room_name', roomName)
      .maybeSingle();

    if (data?.title) setStreamTitle(data.title);

    if (e) return null;

    if (!data) {
      setStreamEnded(true);
      return null;
    }

    setHostId(data.host_id ?? null);
    setChatFilterEnabled(!!(data as any).chat_filter_enabled);

    const hostUid =
      typeof (data as any).host_uid === 'number' ? (data as any).host_uid : Number((data as any).host_uid);

    hostAgoraUidRef.current = Number.isFinite(hostUid) ? hostUid : null;

    const ended = data.is_active === false || !!data.ended_at;
    setStreamEnded(ended);

    return data.host_id ?? null;
  };

  const fetchStageGuests = async () => {
    const { data, error: e } = await supabase
      .from('live_guests')
      .select('uid, username')
      .eq('room_name', roomName)
      .order('joined_at', { ascending: true }); // if your table uses created_at, change this

    if (e) return;

    const list: GuestRow[] = (data ?? [])
      .map((g: any) => ({ uid: Number(g.uid), username: g.username ?? 'Guest' }))
      .filter((g) => Number.isFinite(g.uid))
      .slice(0, MAX_STAGE_GUESTS);

    setStageGuests(list);

    // hydrate mapped users (names/avatars still driven by existing maps)
    const ids = list.map((g) => userIdByAgoraUid.get(Number(g.uid))).filter(Boolean) as string[];
    if (ids.length) {
      hydrateUsers(ids).catch(() => {});
      hydrateUsersLite(ids, true).catch(() => {});
      ids.forEach((id) => hydrateUserStats(id).catch(() => {}));
    }
  };

  const fetchViewersCount = async () => {
    const { data, error: e } = await supabase
      .from('live_viewers')
      .select('user_id, username, agora_uid, role, is_moderator')
      .eq('room_name', roomName);

    if (e) return;

    setViewersCount((data ?? []).length);
    setViewers(data ?? []);

    const ids = (data ?? []).map((r: any) => r.user_id).filter(Boolean);
    if (ids.length) {
      hydrateUsers(ids).catch(() => {});
      hydrateUsersLite(ids, true).catch(() => {});
    }
  };

  const fetchChat = async () => {
    const { data, error: e } = await supabase
      .from('live_chat_messages')
      .select('id, room_name, user_id, message, created_at')
      .eq('room_name', roomName)
      .order('created_at', { ascending: true })
      .limit(200);

    if (e) return;
    setMessages(data ?? []);
    await hydrateUsers((data ?? []).map((r: any) => r.user_id));
    await hydrateUsersLite((data ?? []).map((r: any) => r.user_id), true);
  };

  const fetchHearts = async () => {
    const { data, error: e } = await supabase.from('live_reactions').select('id').eq('room_id', roomName);
    if (e) return;
    setHeartsCount((data ?? []).length);
  };

  const upsertViewerPresence = async (uid: string, viewerUsername: string) => {
  myUsernameRef.current = viewerUsername;

  const { data: existing } = await supabase
    .from('live_viewers')
    .select('id, role, is_moderator')
    .eq('room_name', roomName)
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (existing?.id) {
    // Preserve moderator flag by not touching is_moderator.
    // Only update presence fields.
    await supabase
      .from('live_viewers')
      .update({
        username: viewerUsername,
        agora_uid: viewerUid,
        // keep role if already guest, otherwise viewer
        role: existing.role === 'guest' ? 'guest' : 'viewer',
      } as any)
      .eq('id', existing.id);
  } else {
    await supabase.from('live_viewers').insert({
      room_name: roomName,
      user_id: uid,
      username: viewerUsername,
      agora_uid: viewerUid,
      role: 'viewer',
      // no is_moderator here
    } as any);
  }
};

  const resetStageState = async () => {
    setRequestedStage(false);
    setOnStage(false);
    setIsVideoOn(false);
    setIsMicMuted(false);

    const engine = engineRef.current;
    if (!engine) return;

    try {
      engine.stopPreview?.();
    } catch {}
    try {
      engine.enableLocalVideo(false);
    } catch {}
    try {
      engine.enableLocalAudio(false);
    } catch {}
    try {
      await engine.setClientRole(ClientRoleType.ClientRoleAudience);
    } catch {}
  };

  const safeDropToViewer = async () => {
    if (demoteLockRef.current) return;
    demoteLockRef.current = true;
    try {
      await dropToViewer();
    } finally {
      demoteLockRef.current = false;
    }
  };

  const dropToViewer = async () => {
    setRequestedStage(false);
    setOnStage(false);
    setIsVideoOn(false);
    setIsMicMuted(false);

    // remove your remote tile entry if it exists
    setStageGuests((prev) => prev.filter((g) => Number(g.uid) !== Number(viewerUid)));

    const engine = engineRef.current;
    if (engine) {
      try {
        engine.stopPreview?.();
      } catch {}
      try {
        engine.enableLocalVideo(false);
      } catch {}
      try {
        engine.enableLocalAudio(false);
      } catch {}
      try {
        engine.muteLocalAudioStream(true);
      } catch {}
      try {
        engine.muteLocalVideoStream(true);
      } catch {}

      try {
        await engine.setClientRole(ClientRoleType.ClientRoleAudience);
      } catch {}

      try {
        const subToken = await fetchAgoraToken({ channelName: roomName, uid: viewerUid, role: 'subscriber' });
        // @ts-ignore
        await engine.renewToken?.(subToken);
      } catch (e: any) {
        console.log('[dropToViewer] renewToken failed:', e?.message ?? e);
      }
    }

    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) return;

      await supabase.from('live_guests').delete().eq('room_name', roomName).eq('uid', viewerUid);

      // clear any invite rows (lets you request again cleanly)
      await supabase.from('live_stage_invites').delete().eq('room_name', roomName).eq('viewer_id', user.id);

      await upsertViewerPresence(user.id, myUsernameRef.current);
      await fetchStageGuests();
    } catch (e: any) {
      console.log('[dropToViewer] db cleanup failed', e?.message ?? e);
    }
  };

  const leaveStream = async () => {
    try {
      await resetStageState().catch(() => {});
      setRemoteHostUid(null);

      try {
        engineRef.current?.stopPreview?.();
      } catch {}
      try {
        engineRef.current?.leaveChannel();
      } catch {}
      try {
        engineRef.current?.release();
      } catch {}

      engineRef.current = null;

      // remove channels
      try {
        myViewerChanRef.current && supabase.removeChannel(myViewerChanRef.current);
      } catch {}
      try {
        guestsChanRef.current && supabase.removeChannel(guestsChanRef.current);
      } catch {}
      try {
        viewersChanRef.current && supabase.removeChannel(viewersChanRef.current);
      } catch {}
      try {
        invitesChanRef.current && supabase.removeChannel(invitesChanRef.current);
      } catch {}
      try {
        chatChanRef.current && supabase.removeChannel(chatChanRef.current);
      } catch {}
      try {
        heartsChanRef.current && supabase.removeChannel(heartsChanRef.current);
      } catch {}
      try {
        roomChanRef.current && supabase.removeChannel(roomChanRef.current);
      } catch {}
      try {
        myViewerChanRef.current && supabase.removeChannel(myViewerChanRef.current);
      } catch {}
      try {
        guestsChanRef.current && supabase.removeChannel(guestsChanRef.current);
      } catch {}

      // delete presence
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (user) {
        await supabase
  .from('live_viewers')
  .update({ agora_uid: null, role: 'viewer' } as any)
  .eq('room_name', roomName)
  .eq('user_id', user.id);
        await supabase.from('live_guests').delete().eq('room_name', roomName).eq('uid', viewerUid);
      }
    } catch (e: any) {
      console.log('[leaveStream] error', e?.message ?? e);
    }
  };

  const sendMessage = async () => {
    const text = newMessage.trim();
    if (!text) return;

    const toSend = chatFilterEnabled ? censorText(text) : text;

    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return;

    setNewMessage('');

    const { error: e } = await supabase.from('live_chat_messages').insert({
      room_name: roomName,
      user_id: user.id,
      message: toSend,
    } as any);

    if (e) console.log('sendMessage error:', e.message);
  };

  const sendHeart = async () => {
    setHeartTrigger(Date.now());
    setHeartsCount((c) => c + 1);

    const { data: auth } = await supabase.auth.getUser();
    const { error: e } = await supabase.from('live_reactions').insert({
      room_id: roomName,
      user_id: auth?.user?.id ?? null,
    } as any);

    if (e) console.log('sendHeart error:', e.message);
  };

  const requestToJoinStage = async () => {
    if (!hostId) return;

    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return;

    const username = user.user_metadata?.username || user.email?.split('@')[0] || 'viewer';

    await upsertViewerPresence(user.id, username);
    await fetchStageGuests();

    const { error: e } = await supabase.from('live_stage_invites').insert({
      room_name: roomName,
      viewer_id: user.id,
      host_id: hostId,
      status: 'pending',
    } as any);

    if (e) return Alert.alert('Request failed', e.message);

    setRequestedStage(true);
  };

  const acceptHostInvite = async () => {
    if (!hostInvite) return;

    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return;

    try {
      await supabase.from('live_stage_invites').update({ status: 'accepted' } as any).eq('id', hostInvite.id);

      setHostInvite(null);

      await promoteToStage();

      const username = myUsernameRef.current || user.user_metadata?.username || user.email?.split('@')[0] || 'Guest';

      // prevent dup tiles
      await supabase.from('live_guests').delete().eq('room_name', roomName).eq('uid', viewerUid);
      await supabase.from('live_guests').insert({ room_name: roomName, uid: viewerUid, username } as any);
      await fetchStageGuests();
    } catch (e: any) {
      console.log('[acceptHostInvite] error', e?.message ?? e);
      Alert.alert('Invite failed', e?.message ?? 'Failed to accept invite.');
    }
  };

  const denyHostInvite = async () => {
    if (!hostInvite) return;

    try {
      await supabase.from('live_stage_invites').update({ status: 'denied' } as any).eq('id', hostInvite.id);
    } catch (e: any) {
      console.log('[denyHostInvite] error', e?.message ?? e);
    } finally {
      setHostInvite(null);
    }
  };

  const checkInviteStatus = async () => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (!user) return;

    const { data, error: e } = await supabase
      .from('live_stage_invites')
      .select('id, status, room_name')
      .eq('room_name', roomName)
      .eq('viewer_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (e || !data) return;

    if (data.status === 'accepted') {
      setRequestedStage(false);
      promoteToStage().catch((err) => Alert.alert('Stage join failed', err?.message ?? 'Unknown error'));
    }

    if (data.status === 'denied') {
      setRequestedStage(false);
      Alert.alert('Request denied', 'Host denied your request.');
    }
  };

  const promoteToStage = async () => {
    if (onStage) return;

    const ok = await ensurePermissions();
    if (!ok) {
      Alert.alert('Permissions required', 'Camera/Mic permissions are required to join the stage.');
      return;
    }

    const engine = engineRef.current;
    if (!engine) return;

    const pubToken = await fetchAgoraToken({ channelName: roomName, uid: viewerUid, role: 'publisher' });

    try {
      // @ts-ignore
      await engine.renewToken?.(pubToken);
    } catch {
      try {
        await engine.leaveChannel();
      } catch {}
      try {
        engine.joinChannel(pubToken, roomName, viewerUid, {
          clientRoleType: ClientRoleType.ClientRoleBroadcaster,
        } as any);
      } catch {}
    }

    await engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);
    await engine.enableAudio();
    await engine.enableVideo();
    await engine.enableLocalAudio(true);
    await engine.enableLocalVideo(true);

    try {
      // @ts-ignore
      engine.muteAllRemoteVideoStreams(false);
      // @ts-ignore
      engine.muteAllRemoteAudioStreams(false);
    } catch {}

    await engine.startPreview();

    setOnStage(true);
    setRequestedStage(false);
    setIsVideoOn(true);
    setIsMicMuted(false);

    // persist role + uid
    const { data: auth } = await supabase.auth.getUser();
    if (auth?.user) {
      await supabase
        .from('live_viewers')
        .update({ role: 'guest', agora_uid: viewerUid } as any)
        .eq('room_name', roomName)
        .eq('user_id', auth.user.id);
    }
  };

  const flipCamera = async () => {
    if (!onStage || !isVideoOn) return;
    try {
      // @ts-ignore
      engineRef.current?.switchCamera?.();
    } catch (e: any) {
      console.log('[flipCamera] error:', e?.message ?? e);
    }
  };

  const toggleVideo = () => {
    const next = !isVideoOn;
    setIsVideoOn(next);
    try {
      engineRef.current?.muteLocalVideoStream(!next);
      engineRef.current?.enableLocalVideo(next);
    } catch {}
  };

  const toggleMic = () => {
    const next = !isMicMuted;
    setIsMicMuted(next);
    try {
      engineRef.current?.muteLocalAudioStream(next);
    } catch {}
  };

  // ---------------------------
  // MODERATOR helpers (viewer-side)
  // ---------------------------
  const fetchModViewers = async () => {
    const { data, error: e } = await supabase
      .from('live_viewers')
      .select('user_id, username, agora_uid, role, is_moderator')
      .eq('room_name', roomName);

    if (e) return console.log('[MOD] fetch viewers error:', e.message);
    setModViewers(data ?? []);
  };

  const fetchModRequests = async () => {
    const { data, error: e } = await supabase
      .from('live_stage_invites')
      .select('id, viewer_id, status, host_id, room_name, created_at')
      .eq('room_name', roomName)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (e) return console.log('[MOD] fetch requests error:', e.message);
    setModRequests(data ?? []);
  };

  const openModPanel = async () => {
    const next = !modPanelOpen;
    setModPanelOpen(next);
    setModMode('menu');
    setSelectedUserId(null);

    if (next) {
      await fetchModViewers();
      await fetchModRequests();
    }
  };

  const modInviteGuest = async (viewerId: string) => {
    const { error } = await supabase.rpc('live_invite_guest', {
      p_room_name: roomName,
      p_viewer_id: viewerId,
    });
    if (error) Alert.alert('Invite failed', error.message);
  };

  const modDecideRequest = async (inviteId: any, decision: 'accepted' | 'denied') => {
    const { error } = await supabase.rpc('live_decide_invite', {
      p_room_name: roomName,
      p_invite_id: inviteId,
      p_decision: decision,
    });
    if (error) Alert.alert('Action failed', error.message);
    await fetchModRequests();
    await fetchStageGuests();
  };

  const modDropGuest = async (uid: number) => {
    const { error } = await supabase.rpc('live_drop_guest', {
      p_room_name: roomName,
      p_uid: uid,
    });
    if (error) Alert.alert('Drop failed', error.message);
    await fetchStageGuests();
    await fetchModViewers();
  };

  const modBlockUser = async (targetUserId: string) => {
    const { error } = await supabase.rpc('live_block_user', {
      p_room_name: roomName,
      p_target_user_id: targetUserId,
    });
    if (error) Alert.alert('Block failed', error.message);
  };

  const modMuteUser = async (targetUserId: string, minutes = 10) => {
    const { error } = await supabase.rpc('live_mute_user', {
      p_room_name: roomName,
      p_target_user_id: targetUserId,
      p_minutes: minutes,
    });
    if (error) Alert.alert('Mute failed', error.message);
  };

  // ---------------------------
  // Gift UI
  // ---------------------------
  const giftTypes: GiftType[] = useMemo(
    () => [
      { id: 'heart', emoji: '❤️', label: 'Be Mine', coin_cost: 1 },
      { id: 'boom', emoji: '💥', label: 'Boom', coin_cost: 2 },
      { id: 'apple', emoji: '🍎', label: 'Apple', coin_cost: 5 },
      { id: 'icecream', emoji: '🍦', label: 'Ice Cream', coin_cost: 5 },
      { id: 'cupcake', emoji: '🧁', label: 'Cupcake', coin_cost: 2 },
      { id: 'fortune', emoji: '🥠', label: 'Fortune', coin_cost: 30 },
      { id: 'castle', emoji: '🏰', label: 'Castle', coin_cost: 100 },
      { id: 'empire', emoji: '🏛️', label: 'Empire', coin_cost: 500 },
      { id: 'masterpiece', emoji: '🖼️', label: 'Masterpiece', coin_cost: 1500 },
      { id: 'crown', emoji: '👑', label: 'Crown', coin_cost: 3000 },
      { id: 'diamond', emoji: '💎', label: 'Diamond', coin_cost: 5000 },
      { id: 'lightning', emoji: '⚡️', label: 'Lightning', coin_cost: 100 },
      { id: 'cyclone', emoji: '🌀', label: 'Cyclone', coin_cost: 50 },
      { id: 'snow', emoji: '❄️', label: 'Snowflake', coin_cost: 10 },
      { id: 'comet', emoji: '☄️', label: 'Comet', coin_cost: 20 },
      { id: 'fire', emoji: '🔥', label: 'Fire', coin_cost: 10 },
      { id: 'monkey', emoji: '🐒', label: 'Monkey!', coin_cost: 40 },
      { id: 'fox', emoji: '🦊', label: 'Foxy', coin_cost: 20 },
      { id: 'wolf', emoji: '🐺', label: 'Wolf', coin_cost: 30 },
      { id: 'cat', emoji: '🐱', label: 'Baby Meow', coin_cost: 20 },
    ],
    []
  );

  const openGiftBox = () => {
    Animated.sequence([
      Animated.timing(giftBtnScale, { toValue: 1.35, duration: 400, useNativeDriver: true }),
      Animated.timing(giftBtnScale, { toValue: 1.0, duration: 400, useNativeDriver: true }),
    ]).start();
    setGiftOpen(true);
  };

  const playGiftBurst = (emoji: string) => {
    setGiftBurstEmoji(emoji);
    giftBurst.setValue(0);

    Animated.sequence([
      Animated.timing(giftBurst, { toValue: 1, duration: 1000, useNativeDriver: true }),
      Animated.timing(giftBurst, { toValue: 0, duration: 1000, delay: 2000, useNativeDriver: true }),
    ]).start(() => setGiftBurstEmoji(null));
  };

  const playDiamondBurst = () => {
    setGiftBurstEmoji('💎');

    const POP_IN_MS = 320;
    const SPIN_MS = 1600;
    const HOLD_MS = 1800;
    const TWINKLE_MS = 380;
    const TWINKLE_REPS = 4;
    const FINAL_BURST_MS = 650;
    const EXIT_MS = 1100;

    diamondScale.setValue(0);
    diamondRotate.setValue(0);
    diamondOpacity.setValue(1);

    sparklePos.forEach((a) => a.setValue(0));
    sparkleAlpha.forEach((a) => a.setValue(0));

    const intro = Animated.parallel([
      Animated.sequence([
        Animated.timing(diamondScale, { toValue: 1.25, duration: POP_IN_MS, useNativeDriver: true }),
        Animated.spring(diamondScale, { toValue: 1.0, friction: 5, tension: 55, useNativeDriver: true }),
      ]),
      Animated.timing(diamondRotate, { toValue: 1, duration: SPIN_MS, useNativeDriver: true }),
    ]);

    const wave1 = Animated.stagger(
      60,
      sparklePos.map((p, i) =>
        Animated.parallel([
          Animated.timing(p, { toValue: 1, duration: 520, useNativeDriver: true }),
          Animated.timing(sparkleAlpha[i], { toValue: 1, duration: 420, useNativeDriver: true }),
        ])
      )
    );

    const twinkles = Animated.sequence(
      Array.from({ length: TWINKLE_REPS }, () =>
        Animated.stagger(
          40,
          sparkleAlpha.map((a) =>
            Animated.sequence([
              Animated.timing(a, { toValue: 0.25, duration: TWINKLE_MS, useNativeDriver: true }),
              Animated.timing(a, { toValue: 1.0, duration: TWINKLE_MS, useNativeDriver: true }),
            ])
          )
        )
      )
    );

    const finalBurst = Animated.parallel([
      Animated.stagger(30, sparklePos.map((p) => Animated.timing(p, { toValue: 1.65, duration: FINAL_BURST_MS, useNativeDriver: true }))),
      Animated.sequence([
        Animated.delay(220),
        Animated.stagger(18, sparkleAlpha.map((a) => Animated.timing(a, { toValue: 0, duration: 520, useNativeDriver: true }))),
      ]),
    ]);

    const exit = Animated.parallel([
      Animated.timing(diamondScale, { toValue: 0.35, duration: EXIT_MS, useNativeDriver: true }),
      Animated.timing(diamondOpacity, { toValue: 0, duration: EXIT_MS, useNativeDriver: true }),
    ]);

    Animated.sequence([intro, wave1, Animated.delay(HOLD_MS), twinkles, finalBurst, exit]).start(() => setGiftBurstEmoji(null));
  };

  // Poll room (keeps ended state + host uid fresh even if realtime drops)
  useEffect(() => {
    if (!roomName) return;
    const t = setInterval(() => {
      fetchRoom().catch(() => {});
    }, 6000);
    return () => clearInterval(t);
  }, [roomName]);

  // Poll invite status while requested
  useEffect(() => {
    if (!requestedStage || onStage) return;
    const t = setInterval(() => {
      checkInviteStatus().catch(() => {});
    }, 1200);
    return () => clearInterval(t);
  }, [requestedStage, onStage, roomName]);

  // INIT
  useEffect(() => {
    let cancelled = false;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);

        if (!roomName) throw new Error('Missing room name');

        // wait for host uid to exist (helps remote host detect)
        for (let i = 0; i < 6 && !hostAgoraUidRef.current; i++) {
          await new Promise((r) => setTimeout(r, 250));
          await fetchRoom();
        }

        const { data: auth } = await supabase.auth.getUser();
        const user = auth?.user;
        if (!user) throw new Error('Not authenticated');

        const username = user.user_metadata?.username || user.email?.split('@')[0] || 'viewer';
        myUsernameRef.current = username;

        await upsertViewerPresence(user.id, username);

        const hid = await fetchRoom();
        await fetchHostUsername(hid);
        await hydrateUsers([user.id, ...(hid ? [hid] : [])]);
        await hydrateUsersLite([user.id, ...(hid ? [hid] : [])], true).catch(() => {});
        if (hid) hydrateUserStats(hid).catch(() => {});
        hydrateUserStats(user.id).catch(() => {});

        // pending host invite
        const { data: pendingInvite } = await supabase
          .from('live_stage_invites')
          .select('id, status, host_id, room_name')
          .eq('room_name', roomName)
          .eq('viewer_id', user.id)
          .eq('status', 'host_invited')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (pendingInvite) setHostInvite(pendingInvite);

        // Agora init
        const engine = createAgoraRtcEngine();
        engine.initialize({
          appId: APP_ID,
          channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting,
        });

        engine.enableVideo();
        engine.enableAudio();
        engine.setClientRole(ClientRoleType.ClientRoleAudience);

        engine.registerEventHandler({
          onJoinChannelSuccess: () => console.log('[VIEWER] joined channel'),

          onUserJoined: (_c: any, uid: number) => {
            const hostUid = hostAgoraUidRef.current;
            if (hostUid != null && uid === hostUid) setRemoteHostUid(uid);
          },

          onUserOffline: (_c: any, uid: number) => {
            const hostUid = hostAgoraUidRef.current;
            if (hostUid != null && uid === hostUid) setRemoteHostUid(null);

            // ✅ clear video-off state for that uid
            setVideoOffByUid((m) => {
              const next = { ...m };
              delete next[uid];
              return next;
            });
          },

          onUserMuteVideo: (_c: any, uid: number, muted: boolean) => {
            setVideoOffByUid((m) => ({ ...m, [uid]: !!muted }));
          },

          onRemoteVideoStateChanged: (_c: any, uid: number, state: any) => {
            // safer than `state === 0` across versions:
            const isOff = Number(state) !== 2; // treat non-decoding as off (matches your host logic)
            setVideoOffByUid((m) => ({ ...m, [uid]: isOff }));
          },

          onError: (err: any) => console.log('[VIEWER] Agora error:', err),
        });

        engineRef.current = engine;

        const subToken = await fetchAgoraToken({ channelName: roomName, uid: viewerUid, role: 'subscriber' });
        engine.joinChannel(subToken, roomName, viewerUid, { clientRoleType: ClientRoleType.ClientRoleAudience } as any);

        // initial data
        await fetchViewersCount();
        await fetchChat();
        await fetchHearts();
        await fetchStageGuests();

        // moderator flag initial
        try {
          const { data: myRow } = await supabase
            .from('live_viewers')
            .select('is_moderator')
            .eq('room_name', roomName)
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle();
          setIsModerator(!!(myRow as any)?.is_moderator);
        } catch {}

        // realtime: viewers count
        viewersChanRef.current = supabase
          .channel(`lv:${roomName}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'live_viewers', filter: `room_name=eq.${roomName}` }, fetchViewersCount)
          .subscribe();

        // realtime: my viewer row (mod flag + demote)
        myViewerChanRef.current = supabase
          .channel(`myviewer:${roomName}:${user.id}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'live_viewers', filter: `room_name=eq.${roomName}` },
            async (payload: any) => {
              const row = payload?.new ?? payload?.old;
              if (!row || row.user_id !== user.id) return;

              if (payload.eventType === 'DELETE') {
                setIsModerator(false);
              } else {
                setIsModerator(!!row.is_moderator);
              }

              const shouldDemote =
                payload.eventType === 'DELETE' ||
                ((onStageRef.current || requestedStageRef.current) && (row.role === 'viewer' || row.role == null));

              if (shouldDemote) await safeDropToViewer();
            }
          )
          .subscribe();

        // realtime: invites (requests + host invites)
        invitesChanRef.current = supabase
          .channel(`inv:${roomName}:${user.id}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'live_stage_invites', filter: `viewer_id=eq.${user.id}` },
            (payload: any) => {
              const row = payload?.new ?? payload?.old;
              if (!row || row.room_name !== roomName) return;

              if (row.status === 'host_invited') {
                setHostInvite(row);
                return;
              }

              if (row.status === 'accepted') {
                setHostInvite(null);
                setRequestedStage(false);
                if (!onStageRef.current) {
                  promoteToStage().catch((e) => Alert.alert('Stage join failed', e?.message ?? 'Unknown error'));
                }
              }

              if (row.status === 'denied') {
                if (hostInviteRef.current?.id === row.id) {
                  setHostInvite(null);
                  return;
                }
                setRequestedStage(false);
                Alert.alert('Request denied', 'Host denied your request.');
              }
            }
          )
          .subscribe();

        // realtime: chat
        chatChanRef.current = supabase
          .channel(`chat:${roomName}`)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `room_name=eq.${roomName}` },
            async (payload: any) => {
              const row = payload?.new;
              if (!row) return;
              setMessages((prev) => [...prev, row]);
              await hydrateUsers([row.user_id]);
              await hydrateUsersLite([row.user_id], true).catch(() => {});
              requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
            }
          )
          .subscribe();

        // realtime: hearts
        heartsChanRef.current = supabase
          .channel(`hearts:${roomName}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_reactions', filter: `room_id=eq.${roomName}` }, () => {
            setHeartTrigger(Date.now());
            setHeartsCount((c) => c + 1);
          })
          .subscribe();

        // realtime: room state (ended + chat filter)
        roomChanRef.current = supabase
          .channel(`room:${roomName}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'live_rooms', filter: `room_name=eq.${roomName}` }, (payload: any) => {
            if (payload.eventType === 'DELETE') {
              setStreamEnded(true);
              return;
            }
            const row = payload?.new;
            if (row) setChatFilterEnabled(!!(row as any).chat_filter_enabled);
            if (row?.is_active === false || !!row?.ended_at) setStreamEnded(true);
          })
          .subscribe();

        // realtime: guests (stage tiles)
        guestsChanRef.current = supabase
          .channel(`guests:${roomName}`)
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'live_guests', filter: `room_name=eq.${roomName}` },
            async (payload: any) => {
              const oldUid = Number(payload?.old?.uid);
              if (payload.eventType === 'DELETE' && Number.isFinite(oldUid) && oldUid === Number(viewerUid)) {
                await safeDropToViewer();
              }
              await fetchStageGuests();
            }
          )
          .subscribe();

        // failsafe polling
        pollRef.current = setInterval(() => {
          fetchViewersCount();
          fetchHearts();
        }, 2000);

        if (cancelled) return;
        setLoading(false);
      } catch (e: any) {
        console.log(e);
        setError(e?.message ?? 'Failed to join stream');
        setLoading(false);
      }
    };

    init();

    return () => {
      cancelled = true;
      try {
        pollRef.current && clearInterval(pollRef.current);
      } catch {}

      (async () => {
  try {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth?.user;
    if (user) {
      await supabase
        .from('live_viewers')
        .update({ agora_uid: null, role: 'viewer' } as any)
        .eq('room_name', roomName)
        .eq('user_id', user.id);
    }
  } catch {}
})();

      try {
        engineRef.current?.leaveChannel();
      } catch {}
      try {
        engineRef.current?.release();
      } catch {}
      engineRef.current = null;

      try {
        viewersChanRef.current && supabase.removeChannel(viewersChanRef.current);
      } catch {}
      try {
        invitesChanRef.current && supabase.removeChannel(invitesChanRef.current);
      } catch {}
      try {
        chatChanRef.current && supabase.removeChannel(chatChanRef.current);
      } catch {}
      try {
        heartsChanRef.current && supabase.removeChannel(heartsChanRef.current);
      } catch {}
      try {
        roomChanRef.current && supabase.removeChannel(roomChanRef.current);
      } catch {}
      try {
        myViewerChanRef.current && supabase.removeChannel(myViewerChanRef.current);
      } catch {}
      try {
        guestsChanRef.current && supabase.removeChannel(guestsChanRef.current);
      } catch {}
    };
  }, [roomName]);

  // ✅ build “Guests & viewers” list (host + guests + viewers) like host side
  const viewersList = useMemo(() => {
    const out: Array<{ key: string; user_id: string | null; username: string; avatar_url?: string | null; kind: string }> = [];

    if (hostId) {
      out.push({
        key: `host-${hostId}`,
        user_id: hostId,
        username: usernameMap[hostId] ?? hostUsername ?? 'Host',
        avatar_url: hostAvatarUrl ?? (avatarMap[hostId] ?? null),
        kind: 'Host',
      });
    }

    (stageGuests ?? []).forEach((g) => {
      const mappedUserId = userIdByAgoraUid.get(Number(g.uid)) ?? null;
      out.push({
        key: `guest-${mappedUserId ?? g.uid}`,
        user_id: mappedUserId,
        username: mappedUserId ? (usernameMap[mappedUserId] ?? g.username ?? 'Guest') : (g.username ?? 'Guest'),
        avatar_url: mappedUserId ? (avatarMap[mappedUserId] ?? null) : null,
        kind: 'Guest',
      });
    });

    (viewers ?? []).forEach((v: any) => {
      out.push({
        key: `viewer-${v.user_id}`,
        user_id: v.user_id ?? null,
        username: usernameMap[v.user_id] ?? v.username ?? 'Viewer',
        avatar_url: avatarMap[v.user_id] ?? null,
        kind: 'Viewer',
      });
    });

    // dedupe by user_id when possible
    const seen = new Set<string>();
    const final: typeof out = [];
    for (const item of out) {
      if (!item.user_id) {
        final.push(item);
        continue;
      }
      if (seen.has(item.user_id)) continue;
      seen.add(item.user_id);
      final.push(item);
    }
    return final;
  }, [hostId, hostUsername, hostAvatarUrl, stageGuests, viewers, usernameMap, avatarMap, userIdByAgoraUid]);

  const peekUser = peekUserId ? userMap[peekUserId] : undefined;
  const peekStats = peekUserId ? userStatsMap[peekUserId] : undefined;

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" />
        <Text style={{ color: colors.text, marginTop: 10 }}>Joining stream…</Text>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background, padding: 16 }]}>
        <Text style={{ color: 'red', fontWeight: '900' }}>{error}</Text>
        <TouchableOpacity onPress={() => router.back()} style={[styles.btn, { marginTop: 16 }]}>
          <Text style={styles.btnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  // ----- UI -----
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <View>
          <Text style={{ color: '#fff', fontWeight: '900' }}>{streamTitle}</Text>
          <Text style={{ color: '#bbb', fontSize: 12 }}>
            {viewersCount} viewers • {heartsCount} ♥ • {formatTime}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          {isModerator && (
            <TouchableOpacity onPress={openModPanel}>
              <Ionicons name="shield" size={22} color="#fff" />
            </TouchableOpacity>
          )}

          {/* ✅ Top avatar circles: clickable to open Guests & viewers sheet */}
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setViewGuestsOpen(true)}
            style={styles.circlesHitbox}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.topAvatars}>
              {(() => {
                const hostUrl = hostAvatarUrl ?? (hostId ? avatarMap[hostId] ?? null : null);

                // show up to 5 guests (excluding yourself if you're on stage)
                const guestList = (stageGuests ?? [])
                  .filter((g) => Number(g.uid) !== Number(viewerUid))
                  .slice(0, 5);

                return (
                  <>
                    {/* Host circle */}
                    <Image
                      source={hostUrl ? { uri: hostUrl } : require('assets/images/avatarplaceholder.png')}
                      style={styles.topAvatar}
                    />

                    {/* Guest circles */}
                    {guestList.map((g, idx) => {
                      const mappedUserId = userIdByAgoraUid.get(Number(g.uid));
                      const url = mappedUserId ? avatarMap[mappedUserId] ?? null : null;

                      return (
                        <Image
                          key={`${g.uid}:${idx}`}
                          source={url ? { uri: url } : require('assets/images/avatarplaceholder.png')}
                          style={[styles.topAvatar, styles.topAvatarOverlap]}
                        />
                      );
                    })}
                  </>
                );
              })()}
            </View>
          </TouchableOpacity>

          <TouchableOpacity onPress={shareStream}>
            <Ionicons name="share-social" size={22} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={async () => {
              if (onStage || requestedStage) {
                await dropToViewer();
                return;
              }
              await leaveStream();
              router.back();
            }}
          >
            <Ionicons name="close" size={24} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Moderator panel (absolute) */}
      {isModerator && modPanelOpen && !streamEnded && (
        <View style={styles.modPanel} pointerEvents="auto">
          {/* MENU */}
          {modMode === 'menu' && (
            <>
              <Text style={styles.modTitle}>Moderator</Text>

              <TouchableOpacity
                style={styles.modRow}
                onPress={async () => {
                  setModMode('requests');
                  await fetchModViewers();
                  await fetchModRequests();
                }}
              >
                <Text style={styles.modRowText}>Review requests</Text>
                <Text style={styles.modRowSub}>{(modRequests ?? []).length}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modRow}
                onPress={async () => {
                  setModMode('invite');
                  await fetchModViewers();
                }}
              >
                <Text style={styles.modRowText}>Invite viewer</Text>
                <Text style={styles.modRowSub}>Stage</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modRow}
                onPress={async () => {
                  setModMode('drop');
                  await fetchStageGuests();
                }}
              >
                <Text style={styles.modRowText}>Drop guest</Text>
                <Text style={styles.modRowSub}>{(stageGuests ?? []).length}</Text>
              </TouchableOpacity>

              <View style={styles.modDivider} />

              <TouchableOpacity
                style={styles.modRow}
                onPress={() => {
                  setSelectedUserId(null);
                  setModPanelOpen(false);
                  setModMode('menu');
                }}
              >
                <Text style={styles.modRowText}>Close</Text>
                <Text style={styles.modRowSub}>×</Text>
              </TouchableOpacity>
            </>
          )}

          {/* BACK */}
          {modMode !== 'menu' && (
            <TouchableOpacity
              onPress={() => {
                setModMode('menu');
                setSelectedUserId(null);
              }}
              style={{ paddingVertical: 8 }}
            >
              <Text style={{ color: '#fff', fontWeight: '900' }}>‹ Back</Text>
            </TouchableOpacity>
          )}

          {/* REQUESTS */}
          {modMode === 'requests' && (
            <View style={{ maxHeight: 320 }}>
              {(modRequests ?? []).length === 0 ? (
                <Text style={styles.modEmpty}>No pending requests.</Text>
              ) : (
                (modRequests as any[]).slice(0, 12).map((inv: any) => {
                  const name =
                    (modViewers as any[])?.find((v: any) => v.user_id === inv.viewer_id)?.username ??
                    usernameMap[inv.viewer_id] ??
                    'Viewer';

                  return (
                    <View key={String(inv.id)} style={styles.modReqRow}>
                      <Text style={{ color: '#fff', flex: 1, fontWeight: '800' }} numberOfLines={1}>
                        {name}
                      </Text>

                      <TouchableOpacity
                        onPress={() => modDecideRequest(inv.id, 'accepted')}
                        style={[styles.modSmallBtn, { backgroundColor: '#2ecc71' }]}
                      >
                        <Text style={{ color: '#fff', fontWeight: '900' }}>Accept</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => modDecideRequest(inv.id, 'denied')}
                        style={[styles.modSmallBtn, { backgroundColor: '#e74c3c' }]}
                      >
                        <Text style={{ color: '#fff', fontWeight: '900' }}>Deny</Text>
                      </TouchableOpacity>
                    </View>
                  );
                })
              )}
            </View>
          )}

          {/* INVITE */}
          {modMode === 'invite' && (
            <View style={{ maxHeight: 320 }}>
              {(() => {
                const stageUidSet = new Set((stageGuests ?? []).map((g) => Number(g.uid)));
                const candidates = (modViewers as any[]).filter((v: any) => {
                  const au = Number(v.agora_uid);
                  return v.user_id && (v.role ?? 'viewer') === 'viewer' && (!Number.isFinite(au) || !stageUidSet.has(au));
                });

                if (!candidates.length) return <Text style={styles.modEmpty}>No viewers available.</Text>;

                return candidates.slice(0, 12).map((v: any) => (
                  <View key={String(v.user_id)} style={styles.modReqRow}>
                    <Text style={{ color: '#fff', flex: 1, fontWeight: '800' }} numberOfLines={1}>
                      {v.username ?? usernameMap[v.user_id] ?? 'Viewer'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => modInviteGuest(String(v.user_id))}
                      style={[styles.modSmallBtn, { backgroundColor: 'rgba(255,255,255,0.18)' }]}
                    >
                      <Text style={{ color: '#fff', fontWeight: '900' }}>Invite</Text>
                    </TouchableOpacity>
                  </View>
                ));
              })()}
            </View>
          )}

          {/* DROP */}
          {modMode === 'drop' && (
            <View style={{ maxHeight: 320 }}>
              {(stageGuests ?? []).length === 0 ? (
                <Text style={styles.modEmpty}>No guests on stage.</Text>
              ) : (
                (stageGuests as any[]).map((g: any) => (
                  <View key={String(g.uid)} style={styles.modReqRow}>
                    <Text style={{ color: '#fff', flex: 1, fontWeight: '800' }} numberOfLines={1}>
                      {g.username ?? 'Guest'}
                    </Text>
                    <TouchableOpacity onPress={() => modDropGuest(Number(g.uid))} style={[styles.modSmallBtn, { backgroundColor: '#e74c3c' }]}>
                      <Text style={{ color: '#fff', fontWeight: '900' }}>Drop</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </View>
          )}

          {/* USER ACTIONS */}
          {modMode === 'user' && !!selectedUserId && (
            <>
              <Text style={styles.modTitle}>{usernameMap[selectedUserId] ?? 'User'}</Text>

              <TouchableOpacity style={styles.modRow} onPress={() => modMuteUser(selectedUserId, 10)}>
                <Text style={styles.modRowText}>Mute chat (10 min)</Text>
                <Text style={styles.modRowSub}>Mute</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.modRow} onPress={() => modBlockUser(selectedUserId)}>
                <Text style={styles.modRowText}>Block user</Text>
                <Text style={[styles.modRowSub, { color: '#ff4d4d' }]}>Block</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {/* VIDEO */}
      <View style={[styles.videoWrap, { marginBottom: dockH }]}>
        {!!hostInvite && !streamEnded && !onStage && (
          <View style={styles.hostInviteOverlay} pointerEvents="auto">
            <Text style={styles.hostInviteTitle}>{hostUsername || 'Host'} invited you to join as a guest.</Text>

            <View style={styles.hostInviteBtns}>
              <TouchableOpacity onPress={acceptHostInvite} style={[styles.hostInviteBtn, { backgroundColor: '#2ecc71' }]}>
                <Text style={styles.hostInviteBtnText}>Accept</Text>
              </TouchableOpacity>

              <TouchableOpacity onPress={denyHostInvite} style={[styles.hostInviteBtn, { backgroundColor: '#e74c3c' }]}>
                <Text style={styles.hostInviteBtnText}>Deny</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {streamEnded ? (
          <View style={styles.centerInner}>
            <Text style={{ color: '#fff', fontWeight: '900', fontSize: 16 }}>Live ended</Text>
            <TouchableOpacity onPress={() => router.back()} style={[styles.btn, { marginTop: 14 }]}>
              <Text style={styles.btnText}>Exit</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.grid}>
            {(() => {
              const hostUid = remoteHostUid ?? hostAgoraUidRef.current;

              let tiles: { uid: number; label: string }[] = [];
              if (hostUid != null) tiles.push({ uid: Number(hostUid), label: 'Host' });

              tiles = tiles.concat(
                stageGuests
                  .filter((g) => Number(g.uid) !== Number(viewerUid)) // no self-remote tile
                  .map((g) => ({ uid: g.uid, label: g.username }))
              );

              if (onStage) tiles.push({ uid: 0, label: 'You' }); // local tile

              tiles = tiles.slice(0, MAX_TILES);

              const n = tiles.length;
              const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3;
              const rows = Math.ceil(n / cols);
              const tileW: DimensionValue = `${100 / cols}%`;
              const tileH: DimensionValue = `${100 / rows}%`;

              if (!tiles.length) {
                return (
                  <View style={styles.centerInner}>
                    <Text style={{ color: '#fff' }}>Waiting for host video…</Text>
                  </View>
                );
              }

              return tiles.map((t) => {
                const uid = Number(t.uid);
                const hostUidNum = hostUid != null ? Number(hostUid) : null;

                const isOff = uid === 0 ? !isVideoOn : !!videoOffByUid[uid];

                let avatarUrl: string | null = null;

                if (uid === 0) {
                  avatarUrl = userId ? (avatarMap[userId] ?? null) : null;
                } else if (hostUidNum != null && uid === hostUidNum) {
                  avatarUrl = hostAvatarUrl ?? (hostId ? (avatarMap[hostId] ?? null) : null);
                } else {
                  const mappedUserId = userIdByAgoraUid.get(uid);
                  avatarUrl = mappedUserId ? (avatarMap[mappedUserId] ?? null) : null;
                }

                return (
  <View key={String(t.uid) + t.label} style={[styles.tileOuter, { width: tileW, height: tileH }]}>
    <View style={styles.tileInner}>
      <AgoraView
        style={StyleSheet.absoluteFillObject}
        canvas={{ uid: t.uid, renderMode: RenderModeType.RenderModeHidden }}
      />

      {isOff && (
        <View style={styles.videoOffOverlay} pointerEvents="none">
          <Image
            source={avatarUrl ? { uri: avatarUrl } : require('assets/images/avatarplaceholder.png')}
            style={styles.videoOffAvatar}
          />
        </View>
      )}

      <View style={styles.tileLabel}>
        <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{t.label}</Text>
      </View>
    </View>
  </View>
);
              });
            })()}
          </View>
        )}
      </View>

      {/* Chat overlay */}
      {!streamEnded && (
        <View style={[styles.chatOverlay, { bottom: dockH + 10, maxHeight: chatMinimized ? 52 : 200 }]} pointerEvents="box-none">
          <View style={styles.chatOverlayBg} pointerEvents="auto">
            <View style={styles.chatHeader}>
              <Text style={styles.chatHeaderTitle}>Chat {chatMinimized ? '' : `(${messages.length})`}</Text>

              <TouchableOpacity
                onPress={() => setChatMinimized((v) => !v)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.chatToggleBtn}
              >
                <Ionicons name={chatMinimized ? 'chevron-up' : 'chevron-down'} size={18} color="#fff" />
              </TouchableOpacity>
            </View>

            {chatMinimized ? (
              <Text style={styles.chatPreview} numberOfLines={1}>
                {lastMsgPreview}
              </Text>
            ) : (
              <FlatList
                ref={listRef}
                data={messages}
                keyExtractor={(item) => String(item.id)}
                renderItem={({ item }) => (
                  <View style={styles.msgRow}>
                    <TouchableOpacity
                      disabled={!isModerator}
                      onPress={() => {
                        if (!isModerator) return;
                        setSelectedUserId(item.user_id);
                        setModPanelOpen(true);
                        setModMode('user');
                      }}
                    >
                      <Text style={{ color: '#fff', fontWeight: '900' }}>{(usernameMap[item.user_id] ?? 'User') + ': '}</Text>
                    </TouchableOpacity>

                    <Text style={{ color: '#fff' }}>{chatFilterEnabled ? censorText(item.message) : item.message}</Text>
                  </View>
                )}
                onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
                contentContainerStyle={{ paddingBottom: 6 }}
              />
            )}
          </View>
        </View>
      )}

      {/* Bottom dock */}
      <View style={styles.bottomDock} onLayout={(e) => setDockH(e.nativeEvent.layout.height)}>
        <View style={styles.bottomRow}>
          <View style={styles.textBox}>
            <TextInput
              style={styles.input}
              placeholder="Message…"
              placeholderTextColor="#aaa"
              value={newMessage}
              onChangeText={setNewMessage}
              onSubmitEditing={sendMessage}
              returnKeyType="send"
            />
            <TouchableOpacity onPress={sendMessage} style={styles.sendBtn}>
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={sendHeart} style={styles.iconBtn}>
            <FontAwesome name="heart" size={18} color="#ff4d4d" />
          </TouchableOpacity>
        </View>

        <View style={styles.bottomRowCentered}>
          <TouchableOpacity
            onPress={requestToJoinStage}
            disabled={requestedStage || onStage || streamEnded}
            style={[styles.iconBtn, (requestedStage || onStage || streamEnded) && { opacity: 0.5 }]}
          >
            <Ionicons   name={onStage ? 'people-outline' : requestedStage ? 'time-outline' : 'person-add-outline'}
 size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={toggleVideo} disabled={!onStage} style={[styles.iconBtn, !onStage && { opacity: 0.5 }]}>
            <Ionicons name={isVideoOn ? 'videocam-outline' : 'videocam-off-outline'} size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={flipCamera} disabled={!onStage || !isVideoOn} style={[styles.iconBtn, (!onStage || !isVideoOn) && { opacity: 0.5 }]}>
            <Ionicons name="camera-reverse-outline" size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={toggleMic} disabled={!onStage} style={[styles.iconBtn, !onStage && { opacity: 0.5 }]}>
            <Ionicons name={isMicMuted ? 'mic-off-outline' : 'mic-outline'} size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={async () => {
              await sendHeart();
              for (let i = 1; i <= 6; i++) setTimeout(() => setHeartTrigger(Date.now() + i), i * 60);
            }}
            style={styles.iconBtn}
          >
            <Ionicons
              name="flame"
              size={20}
              color="#ff5a1f"
              style={{ textShadowColor: '#ffb000', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 8 }}
            />
          </TouchableOpacity>

          <TouchableOpacity onPress={openGiftBox} activeOpacity={0.65} style={styles.iconBtn}>
            <Animated.View style={{ transform: [{ scale: giftBtnScale }] }}>
             <Ionicons name="gift-outline" size={18} color="#fff" />
            </Animated.View>
          </TouchableOpacity>
        </View>

        <View style={styles.bottomDivider} />
      </View>

      {/* ✅ Guests & viewers sheet + ✅ nested peek UI (match host side) */}
      <Modal
        visible={viewGuestsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setViewGuestsOpen(false);
          closePeek();
        }}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => {
            setViewGuestsOpen(false);
            closePeek();
          }}
        />

        <View style={[styles.sheet, { maxHeight: 520 }]}>
          <Text style={styles.sheetTitle}>Guests & viewers</Text>

          <View style={{ maxHeight: 440 }}>
            <FlatList
              data={viewersList}
              keyExtractor={(item) => item.key}
              renderItem={({ item }) => {
                const canOpen = !!item.user_id;
                const avatarUrl = item.user_id ? (avatarMap[item.user_id] ?? item.avatar_url ?? null) : (item.avatar_url ?? null);
                const name = item.user_id ? (usernameMap[item.user_id] ?? item.username ?? 'Viewer') : (item.username ?? 'Viewer');

                return (
                  <Pressable
                    style={[styles.peopleRow, !canOpen && { opacity: 0.65 }]}
                    onPress={() => {
                      if (!item.user_id) return;
                      openPeek(item.user_id);
                    }}
                  >
                    <Image
                      source={avatarUrl ? { uri: avatarUrl } : require('assets/images/avatarplaceholder.png')}
                      style={styles.peopleAvatar}
                    />

                    <View style={{ flex: 1 }}>
                      <Text style={styles.peopleName}>{name}</Text>
                      <Text style={styles.peopleSub}>{item.kind}</Text>
                    </View>

                    <Ionicons name="chevron-forward" size={16} color="#bbb" />
                  </Pressable>
                );
              }}
              ListEmptyComponent={<Text style={styles.sheetEmpty}>No one here yet.</Text>}
            />
          </View>
        </View>

        {peekOpen && (
          <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
            <Pressable style={styles.peekBackdrop} onPress={closePeek} />

            <View style={styles.peekCard}>
              <TouchableOpacity onPress={closePeek} style={styles.peekCloseBtnAbs}>
                <Ionicons name="close" size={18} color="#fff" />
              </TouchableOpacity>

              <Image
                source={
                  (peekUser?.avatar_url ?? (peekUserId ? avatarMap[peekUserId] ?? null : null))
                    ? { uri: (peekUser?.avatar_url ?? (peekUserId ? avatarMap[peekUserId] ?? null : null)) as string }
                    : require('assets/images/avatarplaceholder.png')
                }
                style={styles.peekAvatarBig}
              />

              <Text style={styles.peekNameCenter}>
                {peekUser?.username ?? (peekUserId ? usernameMap[peekUserId] ?? 'User' : 'User')}
              </Text>

              {peekLoading ? (
                <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator />
                  <Text style={{ color: '#bbb', fontWeight: '700' }}>Loading…</Text>
                </View>
              ) : (
                <>
                  <Text style={styles.peekBioCenter} numberOfLines={4}>
                    {peekUser?.bio?.trim() ? peekUser.bio : 'No bio yet.'}
                  </Text>

                  <View style={styles.peekCountsRowCenter}>
                    <View style={styles.peekCountBlock}>
                      <Text style={styles.peekCountNum}>{peekStats?.followers ?? 0}</Text>
                      <Text style={styles.peekCountLbl}>Followers</Text>
                    </View>

                    <View style={styles.peekCountBlock}>
                      <Text style={styles.peekCountNum}>{peekStats?.following ?? 0}</Text>
                      <Text style={styles.peekCountLbl}>Following</Text>
                    </View>
                  </View>

                  <View style={styles.peekButtonsRow}>
                    <Pressable
                      onPress={followFromPeek}
                      disabled={peekFollowBusy || peekFollowState !== 'none' || !peekUserId || peekUserId === userId}
                      style={({ pressed }) => [
                        styles.peekBtn,
                        styles.peekBtnPrimary,
                        (peekFollowBusy || peekFollowState !== 'none' || !peekUserId || peekUserId === userId) && { opacity: 0.6 },
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Text style={styles.peekBtnText}>
                        {peekUserId === userId
                          ? 'You'
                          : peekFollowBusy
                          ? '...'
                          : peekFollowState === 'pending'
                          ? 'Requested'
                          : peekFollowState === 'following'
                          ? 'Following'
                          : `Follow ${peekUser?.username ?? (peekUserId ? usernameMap[peekUserId] ?? 'User' : 'User')}`}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={viewProfileFromPeek}
                      style={({ pressed }) => [styles.peekBtn, styles.peekBtnSecondary, pressed && { opacity: 0.85 }]}
                    >
                      <Text style={styles.peekBtnText}>View Profile</Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        )}
      </Modal>

      {/* Hearts overlay */}
      <View pointerEvents="none" style={styles.heartsOverlay}>
        <FloatingHearts trigger={heartTrigger} />
      </View>

      {/* Gift modal */}
      <GiftBoxModal
        visible={giftOpen}
        onClose={() => setGiftOpen(false)}
        gifts={giftTypes}
        onPick={(gift) => {
          setGiftOpen(false);
          if (gift.emoji === '💎') playDiamondBurst();
          else playGiftBurst(gift.emoji);
        }}
      />

      {/* Gift burst overlay */}
      {giftBurstEmoji && (
        <View pointerEvents="none" style={styles.giftBurstOverlay}>
          {giftBurstEmoji === '💎' ? (
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              <Animated.View style={[styles.diamondGlow, { opacity: diamondOpacity, transform: [{ scale: diamondScale }] }]} />

              <Animated.Text
                style={{
                  fontSize: 84,
                  opacity: diamondOpacity,
                  transform: [
                    { scale: diamondScale },
                    {
                      rotate: diamondRotate.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0deg', '18deg'],
                      }),
                    },
                  ],
                }}
              >
                💎
              </Animated.Text>

              {Array.from({ length: SPARKLE_COUNT }).map((_, i) => {
                const angle = (Math.PI * 2 * i) / SPARKLE_COUNT;
                const radius = 60 + (i % 4) * 14;
                const tx = Math.cos(angle) * radius;
                const ty = Math.sin(angle) * radius;

                return (
                  <Animated.Text
                    key={i}
                    style={{
                      position: 'absolute',
                      fontSize: 22,
                      opacity: sparkleAlpha[i],
                      transform: [
                        {
                          translateX: sparklePos[i].interpolate({ inputRange: [0, 1], outputRange: [0, tx] }),
                        },
                        {
                          translateY: sparklePos[i].interpolate({ inputRange: [0, 1], outputRange: [0, ty] }),
                        },
                        {
                          scale: sparkleAlpha[i].interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.2] }),
                        },
                      ],
                    }}
                  >
                    ✨
                  </Animated.Text>
                );
              })}
            </View>
          ) : (
            <Animated.Text
              style={{
                fontSize: 72,
                opacity: giftBurst,
                transform: [
                  {
                    scale: giftBurst.interpolate({ inputRange: [0, 1], outputRange: [0.7, 2.0] }),
                  },
                ],
              }}
            >
              {giftBurstEmoji}
            </Animated.Text>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, position: 'relative' },

  topBar: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#111',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 1000,
    elevation: 1000,
  },

  circlesHitbox: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  videoOffOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },

  videoOffAvatar: {
    width: 72,
    height: 72,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: '#111',
  },

  topAvatars: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 2,
  },

  topAvatar: {
    width: 26,
    height: 26,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#111',
  },

  topAvatarOverlap: {
    marginLeft: -8,
  },

  videoWrap: { flex: 1, backgroundColor: '#000', position: 'relative' },

  tile: { borderWidth: 1, borderColor: '#111', backgroundColor: '#000' },
  tileVideo: { width: '100%', height: '100%' },
  tileLabel: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },

  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  centerInner: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  hostInviteOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    zIndex: 1200,
    elevation: 1200,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#222',
  },
  hostInviteTitle: { color: '#fff', fontWeight: '900' },
  hostInviteBtns: { flexDirection: 'row', gap: 10, marginTop: 10 },
  hostInviteBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  hostInviteBtnText: { color: '#fff', fontWeight: '900' },

  chatOverlay: { position: 'absolute', left: 12, right: 12, zIndex: 180, elevation: 180 },
  chatOverlayBg: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 14,
    paddingVertical: 8,
    paddingHorizontal: 10,
    overflow: 'hidden',
  },
  chatHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  chatHeaderTitle: { color: '#fff', fontWeight: '900', fontSize: 12, opacity: 0.9 },
  chatToggleBtn: { padding: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.10)' },
  chatPreview: { color: '#fff', opacity: 0.9, fontSize: 12, paddingBottom: 2 },
  msgRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },

  bottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#111',
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: Platform.OS === 'ios' ? 22 : 12,
    borderTopWidth: 1,
    borderTopColor: '#222',
    zIndex: 100,
    elevation: 100,
  },
  bottomRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 6 },
  bottomRowCentered: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14, marginBottom: 4, width: '100%' },
  textBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: '#1b1b1b', borderRadius: 999, paddingLeft: 12 },
  input: { flex: 1, paddingVertical: 10, color: '#fff' },
  sendBtn: {
  width: 40,
  height: 40,
  borderRadius: 999,
  alignItems: 'center',
  justifyContent: 'center',
},

  iconBtn: {
  width: 42,
  height: 42,
  borderRadius: 999,   // <-- round
  alignItems: 'center',
  justifyContent: 'center',
  backgroundColor: '#222',
},
  bottomDivider: { height: 1, backgroundColor: '#222', marginTop: 6 },

  heartsOverlay: { ...StyleSheet.absoluteFillObject, zIndex: 999999, elevation: 999999 },

  giftBurstOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2000000,
    elevation: 2000000,
  },
  diamondGlow: {
    position: 'absolute',
    width: 180,
    height: 180,
    borderRadius: 999,
    backgroundColor: 'rgba(120, 200, 255, 0.18)',
    borderWidth: 2,
    borderColor: 'rgba(180, 240, 255, 0.55)',
  },

  modPanel: {
    position: 'absolute',
    top: 74,
    right: 12,
    width: 260,
    backgroundColor: 'rgba(0,0,0,0.82)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 10,
    zIndex: 9999,
    elevation: 9999,
  },
  modTitle: { color: '#fff', fontWeight: '900', marginBottom: 8 },
  modRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  modRowText: { color: '#fff', fontWeight: '800' },
  modRowSub: { color: '#bbb', fontWeight: '800' },
  modDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.10)', marginVertical: 8 },
  modEmpty: { color: '#bbb', fontWeight: '800', paddingVertical: 10 },
  modReqRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  modSmallBtn: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, marginLeft: 8 },

  btn: { backgroundColor: '#222', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12 },
  btnText: { color: '#fff', fontWeight: '900' },

  // ✅ sheet + peek styles (copied conceptually from host side)
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },

  sheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 18,
    backgroundColor: '#151515',
    borderRadius: 16,
    padding: 12,
    marginBottom: 30,
    borderWidth: 1,
    borderColor: '#222',
  },
grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', padding: 0 },
tileOuter: { padding: TILE_GAP / 2 },
tileInner: { flex: 1, borderRadius: TILE_RADIUS, overflow: 'hidden', backgroundColor: '#000', borderWidth: 1, borderColor: '#111' },
  sheetTitle: { color: '#fff', fontWeight: '900', fontSize: 14, marginBottom: 10 },

  sheetEmpty: { color: '#aaa', paddingVertical: 10, textAlign: 'center' },

  peopleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#1f1f1f',
    marginBottom: 10,
  },
  peopleAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#333' },
  peopleName: { color: '#fff', fontWeight: '900' },
  peopleSub: { color: '#aaa', fontWeight: '700', fontSize: 12, marginTop: 2 },

  peekBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.55)' },

  peekCard: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: 120,
    backgroundColor: 'rgba(20,20,20,0.94)',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
  },

  peekCloseBtnAbs: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },

  peekAvatarBig: {
    width: 74,
    height: 74,
    borderRadius: 37,
    backgroundColor: '#333',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    marginTop: 6,
  },

  peekNameCenter: {
    color: '#fff',
    fontWeight: '900',
    fontSize: 16,
    marginTop: 10,
    textAlign: 'center',
  },

  peekBioCenter: {
    color: '#bbb',
    marginTop: 8,
    fontWeight: '700',
    lineHeight: 18,
    fontSize: 12,
    textAlign: 'center',
  },

  peekCountsRowCenter: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
    justifyContent: 'center',
  },

  peekCountBlock: {
    minWidth: 120,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  peekCountNum: { color: '#fff', fontWeight: '900', fontSize: 16 },
  peekCountLbl: { color: '#bbb', fontWeight: '800', fontSize: 11, marginTop: 2 },

  peekButtonsRow: { flexDirection: 'row', gap: 10, marginTop: 14, width: '100%' },

  peekBtn: { flex: 1, paddingVertical: 12, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },

  peekBtnPrimary: {
    backgroundColor: 'rgba(46, 204, 113, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(46, 204, 113, 0.35)',
  },

  peekBtnSecondary: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },

  peekBtnText: { color: '#fff', fontWeight: '900' },
});