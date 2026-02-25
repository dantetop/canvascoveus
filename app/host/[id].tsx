// app/live/host/[id].tsx (or wherever this host file lives)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  TextInput,
  FlatList,
  Platform,
  PermissionsAndroid,
  Alert,
  Share,
  Pressable,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import { supabase } from 'lib/supabase';
import { useTheme } from '@components/ThemeSettings';
import FloatingHearts from '@components/FloatingHearts';
import type { DimensionValue } from 'react-native';
import { Modal } from 'react-native';
import * as Linking from 'expo-linking';
import ShareModal from '@components/ShareModal';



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
type ViewerRow = {
  user_id: string;
  username: string;
  agora_uid: number | null;
  role: string | null;
  is_moderator?: boolean | null;
};
type InviteRow = { id: number; viewer_id: string; status: string; host_id: string; room_name: string };

// ✅ added is_private for peek follow/request logic
type UserLite = { username: string; avatar_url?: string; bio?: string | null; is_private?: boolean | null };
type UserStats = { followers: number; following: number };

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

const BAD_WORDS = ['fuck'];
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

export default function HostStream() {
  const { id } = useLocalSearchParams();
  const roomName = typeof id === 'string' && id.trim() ? id.trim() : 'default-room';
  const { colors } = useTheme();
  const router = useRouter();
  useKeepAwake();

  const engineRef = useRef<IRtcEngine | null>(null);
  const pollRef = useRef<any>(null);
  const viewersChanRef = useRef<any>(null);
  const invitesChanRef = useRef<any>(null);
  const guestsChanRef = useRef<any>(null);
  const chatChanRef = useRef<any>(null);
  const heartsChanRef = useRef<any>(null);
  const listRef = useRef<FlatList<any>>(null);

  const [hostUid] = useState(() => Math.floor(Math.random() * 900000) + 1000);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [hostProfile, setHostProfile] = useState<{ id: string; username: string; avatar_url?: string } | null>(null);

  const [timer, setTimer] = useState(0);
  const [viewersCount, setViewersCount] = useState(0);
  const [viewers, setViewers] = useState<ViewerRow[]>([]);
  const [pendingInvites, setPendingInvites] = useState<InviteRow[]>([]);
  const [stageGuests, setStageGuests] = useState<GuestRow[]>([]);
  const [messages, setMessages] = useState<any[]>([]);

  const [userMap, setUserMap] = useState<Record<string, UserLite>>({});
  const [userStatsMap, setUserStatsMap] = useState<Record<string, UserStats>>({});

  const [newMessage, setNewMessage] = useState('');
  const [heartTrigger, setHeartTrigger] = useState(0);
  const [heartsCount, setHeartsCount] = useState(0);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatFilterEnabled, setChatFilterEnabled] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  // sheet: guests & viewers
  const [viewGuestsOpen, setViewGuestsOpen] = useState(false);

  // NESTED (inside the sheet): quick profile lookup overlay
  const [peekOpen, setPeekOpen] = useState(false);
  const [peekUserId, setPeekUserId] = useState<string | null>(null);
  const [peekLoading, setPeekLoading] = useState(false);

  // ✅ follow/requested/following state for peek
  type FollowState = 'none' | 'pending' | 'following';
  const [peekFollowState, setPeekFollowState] = useState<FollowState>('none');
  const [peekFollowBusy, setPeekFollowBusy] = useState(false);

  const [videoOffByUid, setVideoOffByUid] = useState<Record<number, boolean>>({});
  const AgoraView = Platform.OS === 'android' ? RtcTextureView : RtcSurfaceView;

  const userIdByAgoraUid = useMemo(() => {
    const m = new Map<number, string>();
    (viewers ?? []).forEach((v: any) => {
      const au = Number(v.agora_uid);
      if (Number.isFinite(au) && v.user_id) m.set(au, v.user_id);
    });
    return m;
  }, [viewers]);

  const pct = (n: number): DimensionValue => `${n}%` as `${number}%`;

  // Existing chat actions sheet (mute/block)
  const [userActionOpen, setUserActionOpen] = useState(false);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const openUserActions = (uid: string) => {
    setSelectedUserId(uid);
    setUserActionOpen(true);
  };

  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [modOpen, setModOpen] = useState(false);
  const [dropOpen, setDropOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);


  const stageUidSet = useMemo(() => new Set(stageGuests.map((g) => Number(g.uid))), [stageGuests]);

  const inviteCandidates = useMemo(() => {
    return (viewers || []).filter((v: any) => {
      const uid = Number(v.agora_uid ?? v.uid);
      if (!uid) return false;
      if (uid === 0) return false;
      return !stageUidSet.has(uid);
    });
  }, [viewers, stageUidSet]);

  const dropCandidates = useMemo(() => stageGuests || [], [stageGuests]);

  const formatTime = useMemo(() => {
    const mm = String(Math.floor(timer / 60)).padStart(2, '0');
    const ss = String(timer % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }, [timer]);

  useEffect(() => {
    const t = setInterval(() => setTimer((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);


  const getGridDims = (count: number) => {
    const c = Math.max(1, count);
    const cols = c <= 1 ? 1 : c <= 4 ? 2 : 3;
    const rows = Math.ceil(c / cols);
    return { cols, rows, tileW: pct(100 / cols), tileH: pct(100 / rows) };
  };

  // ✅ hydrateUsers(userIds, includeBio?)
  const hydrateUsers = async (userIds: string[], includeBio = false) => {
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
          .select('id, username, avatar_url, is_private')
          .in('id', missing as any);

        if (e2) return;

        const patch2: Record<string, UserLite> = {};
        (data2 ?? []).forEach((u: any) => {
          patch2[u.id] = {
            username: u.username ?? 'User',
            avatar_url: u.avatar_url ?? undefined,
            bio: userMap[u.id]?.bio ?? null,
            is_private: (u as any)?.is_private ?? userMap[u.id]?.is_private ?? null,
          };
        });
        if (Object.keys(patch2).length) setUserMap((p) => ({ ...p, ...patch2 }));
        return;
      }

      const patch: Record<string, UserLite> = {};
      (data ?? []).forEach((u: any) => {
        patch[u.id] = {
          username: u.username ?? 'User',
          avatar_url: u.avatar_url ?? undefined,
          bio: includeBio ? (u.bio ?? null) : userMap[u.id]?.bio ?? null,
          is_private: (u as any)?.is_private ?? userMap[u.id]?.is_private ?? null,
        };
      });

      if (Object.keys(patch).length) setUserMap((p) => ({ ...p, ...patch }));
    } catch {}
  };

  // follower/following counts (safe; falls back to 0 on errors)
  const hydrateUserStats = async (userId: string, force = false) => {
    if (!userId) return;
    if (!force && userStatsMap[userId]) return;

    try {
      // NOTE: assumes table "follows" with columns follower_id, followed_id
      const followersQ = (supabase.from('follows') as any)
        .select('id', { count: 'exact', head: true })
        .eq('followed_id', userId);

      const followingQ = (supabase.from('follows') as any)
        .select('id', { count: 'exact', head: true })
        .eq('follower_id', userId);

      const [followersRes, followingRes] = await Promise.all([followersQ, followingQ]);

      const followers = Number(followersRes?.count ?? 0);
      const following = Number(followingRes?.count ?? 0);

      setUserStatsMap((p) => ({ ...p, [userId]: { followers, following } }));
    } catch {
      setUserStatsMap((p) => ({ ...p, [userId]: { followers: 0, following: 0 } }));
    }
  };

  // ✅ Follow/requested/following logic for peek
  const fetchFollowState = async (targetUserId: string) => {
    if (!hostProfile?.id || !targetUserId) return;

    try {
      // Try status-aware schema first
      const res1 = await (supabase.from('follows') as any)
        .select('id, status')
        .eq('follower_id', hostProfile.id)
        .eq('followed_id', targetUserId)
        .maybeSingle();

      if (res1?.error) {
        // Fallback: schema has no status column
        const res2 = await (supabase.from('follows') as any)
          .select('id')
          .eq('follower_id', hostProfile.id)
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
    if (!peekUserId || !hostProfile?.id) return;
    if (peekUserId === hostProfile.id) return;
    if (peekFollowState !== 'none') return;

    setPeekFollowBusy(true);
    try {
      const isPrivate = !!userMap[peekUserId]?.is_private;

      const base: any = {
        follower_id: hostProfile.id,
        followed_id: peekUserId,
      };

      // Try insert with a status column (request system). If it fails, fall back to plain insert.
      let ins = await supabase.from('follows').insert({
        ...base,
        status: isPrivate ? 'pending' : 'accepted',
      } as any);

      if (ins.error) {
        ins = await supabase.from('follows').insert(base as any);
      }

      if (ins.error) {
        // duplicate follow row => re-read state
        if (String((ins.error as any)?.code) === '23505') {
          await fetchFollowState(peekUserId);
          return;
        }
        Alert.alert('Follow failed', ins.error.message);
        return;
      }

      // Requested if private, else Following
      setPeekFollowState(isPrivate ? 'pending' : 'following');
      hydrateUserStats(peekUserId, true).catch(() => {});
    } finally {
      setPeekFollowBusy(false);
    }
  };

  const viewProfileFromPeek = () => {
    if (!peekUserId) return;
    closePeek();
    setViewGuestsOpen(false);

    // 🔁 If your profile route differs, change this path.
    router.push(`/profile/${peekUserId}` as any);
  };

  const openPeek = (uid: string) => {
    if (!uid) return;
    setPeekUserId(uid);
    setPeekOpen(true);
    setPeekLoading(true);

    setPeekFollowState('none');
    setPeekFollowBusy(false);

    Promise.all([hydrateUsers([uid], true), hydrateUserStats(uid), fetchFollowState(uid)])
      .catch(() => {})
      .finally(() => setPeekLoading(false));
  };

  const closePeek = () => {
    setPeekOpen(false);
    setPeekUserId(null);
    setPeekLoading(false);
    setPeekFollowState('none');
    setPeekFollowBusy(false);
  };

  const fetchViewers = async () => {
    const { data, error: e } = await supabase
      .from('live_viewers')
      .select('user_id, username, agora_uid, role, is_moderator')
      .eq('room_name', roomName);

    if (e) {
      console.log('fetchViewers error:', e.message);
      return;
    }

    const list: ViewerRow[] = (data ?? []).map((v: any) => {
      const au = Number(v.agora_uid);
      return {
        user_id: v.user_id,
        username: v.username ?? 'Viewer',
        agora_uid: Number.isFinite(au) ? au : null,
        role: v.role ?? null,
        is_moderator: (v as any)?.is_moderator ?? false,
      };
    });

    setViewers(list);
    setViewersCount(list.length);
  };

  useEffect(() => {
    const ids = (viewers ?? []).map((v: any) => v.user_id).filter(Boolean);
    if (ids.length) hydrateUsers(ids);
  }, [viewers]);

  useEffect(() => {
    const ids = (stageGuests ?? [])
      .map((g: any) => userIdByAgoraUid.get(Number(g.uid)))
      .filter(Boolean) as string[];
    if (ids.length) hydrateUsers(ids);
  }, [stageGuests, userIdByAgoraUid]);

  const fetchPendingInvites = async () => {
    const { data, error: e } = await supabase
      .from('live_stage_invites')
      .select('id, viewer_id, status, host_id, room_name')
      .eq('room_name', roomName)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (e) {
      console.log('fetchPendingInvites error:', e.message);
      return;
    }
    setPendingInvites((data ?? []) as any[]);
  };

  const fetchStageGuests = async () => {
    const { data, error: e } = await supabase
      .from('live_guests')
      .select('uid, username')
      .eq('room_name', roomName)
      .order('joined_at', { ascending: true });

    if (e) return;

    const list: GuestRow[] = (data ?? [])
      .map((g: any) => ({ uid: Number(g.uid), username: g.username ?? 'Guest' }))
      .filter((g) => Number.isFinite(g.uid))
      .slice(0, MAX_STAGE_GUESTS);

    setStageGuests(list);
  };

  const fetchChat = async () => {
    const { data, error: e } = await supabase
      .from('live_chat_messages')
      .select('id, room_name, user_id, message, created_at, host_uid')
      .eq('room_name', roomName)
      .eq('is_hidden', false)
      .order('created_at', { ascending: true })
      .limit(200);

    if (e) return;
    const rows = data ?? [];
    setMessages(rows);
    await hydrateUsers(rows.map((r: any) => r.user_id));
  };


  const fetchHearts = async () => {
    const { data, error: e } = await supabase.from('live_reactions').select('id').eq('room_id', roomName);
    if (e) {
      console.log('fetchHearts error:', e.message);
      return;
    }
    setHeartsCount((data ?? []).length);
  };

  const sendHeart = async () => {
    setHeartTrigger(Date.now());
    setHeartsCount((c) => c + 1);

    const { data: auth } = await supabase.auth.getUser();
    const { error: e } = await supabase
      .from('live_reactions')
      .insert({ room_id: roomName, user_id: auth?.user?.id ?? null } as any);
    if (e) console.log('sendHeart error:', e.message);
  };

  const sendMessage = async () => {
    const text = newMessage.trim();
    const toSend = chatFilterEnabled ? censorText(text) : text;

    if (!text || !hostProfile) return;
    setNewMessage('');

    const { error: e } = await supabase.from('live_chat_messages').insert({
      room_name: roomName,
      user_id: hostProfile.id,
      message: toSend,
      host_uid: hostUid,
    } as any);

    if (e) console.log('sendMessage error:', e.message);
  };

  const approveInvite = async (invite: InviteRow) => {
    const { data: rows, error: e } = await supabase
      .from('live_viewers')
      .select('agora_uid, username')
      .eq('room_name', roomName)
      .eq('user_id', invite.viewer_id);

    if (e) return Alert.alert('Cannot approve', e.message);

    const row = (rows ?? []).find((r: any) => r?.agora_uid) ?? (rows ?? [])[0];
    if (!row) return Alert.alert('Cannot approve', 'Viewer not found in live_viewers. Ask them to rejoin the stream.');

    const agoraUid = row.agora_uid;
    if (!agoraUid) return Alert.alert('Cannot approve yet', 'Guest has not joined stream (agora_uid missing).');

    const viewerUsername = (row as any)?.username ?? (invite as any)?.viewer_username ?? 'Guest';

    const { error: e1 } = await supabase.from('live_stage_invites').update({ status: 'accepted' } as any).eq('id', invite.id);
    if (e1) return Alert.alert('Accept failed', e1.message);

    const { error: e2 } = await supabase.from('live_guests').insert({
      room_name: roomName,
      uid: Number(agoraUid),
      username: viewerUsername,
    } as any);
    if (e2) return Alert.alert('Guest insert failed', e2.message);

    await fetchStageGuests();
    await fetchPendingInvites();
  };

  const denyInvite = async (invite: InviteRow) => {
    const { error: e } = await supabase.from('live_stage_invites').update({ status: 'denied' } as any).eq('id', invite.id);
    if (e) Alert.alert('Deny failed', e.message);
    await fetchPendingInvites();
  };

  const toggleMute = () => {
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    try {
      engineRef.current?.muteLocalAudioStream(next);
    } catch {}
  };

  const switchCamera = () => {
    try {
      engineRef.current?.switchCamera();
    } catch {}
  };

  const hideAllMessagesFromUser = async (targetUserId: string) => {
    await supabase
      .from('live_chat_messages')
      .update({ is_hidden: true, hidden_by: hostProfile?.id } as any)
      .eq('room_name', roomName)
      .eq('user_id', targetUserId);
  };

  const blockUser = async (targetUserId: string) => {
    if (!hostProfile?.id) return;

    await supabase.from('live_moderation').insert({
      room_name: roomName,
      target_user_id: targetUserId,
      action: 'block',
      created_by: hostProfile.id,
    } as any);

    await hideAllMessagesFromUser(targetUserId);
  };

  const muteUser = async (targetUserId: string, minutes = 10) => {
    if (!hostProfile?.id) return;

    const mutedUntil = new Date(Date.now() + minutes * 60_000).toISOString();

    await supabase.from('live_moderation').insert({
      room_name: roomName,
      target_user_id: targetUserId,
      action: 'mute',
      muted_until: mutedUntil,
      created_by: hostProfile.id,
    } as any);
  };

  const dropGuest = async (guest: GuestRow) => {
    const uid = Number((guest as any)?.uid);
    if (!Number.isFinite(uid)) {
      setDropOpen(false);
      return;
    }

    try {
      setStageGuests((prev) => prev.filter((g) => Number(g.uid) !== uid));

      const { error: delErr } = await supabase.from('live_guests').delete().eq('room_name', roomName).eq('uid', uid);
      if (delErr) console.log('[HOST] live_guests delete error:', delErr.message);

      const vr = (viewers || []).find((v) => Number(v.agora_uid) === uid);

      if (vr?.user_id) {
        const { error: updErr } = await supabase
          .from('live_viewers')
          .update({ role: 'viewer' } as any)
          .eq('room_name', roomName)
          .eq('user_id', vr.user_id);

        if (updErr) console.log('[HOST] live_viewers demote error:', updErr.message);

        await supabase.from('live_stage_invites').delete().eq('room_name', roomName).eq('viewer_id', vr.user_id);
      } else {
        const { error: updErr2 } = await supabase
          .from('live_viewers')
          .update({ role: 'viewer' } as any)
          .eq('room_name', roomName)
          .eq('agora_uid', uid);

        if (updErr2) console.log('[HOST] live_viewers demote fallback error:', updErr2.message);
      }

      await fetchStageGuests();
      await fetchViewers();
    } catch (e: any) {
      console.log('[HOST] dropGuest error', e?.message ?? e);
    } finally {
      setDropOpen(false);
    }
  };

  const inviteGuest = async (viewer: any) => {
    try {
      const { data: auth } = await supabase.auth.getUser();
      const hostId = auth?.user?.id;
      if (!hostId) return;

      const viewerId = viewer?.user_id ?? viewer?.id;
      if (!viewerId) return;

      const { error: delErr } = await supabase
        .from('live_stage_invites')
        .delete()
        .eq('room_name', roomName)
        .eq('viewer_id', viewerId);
      if (delErr) console.log('[HOST] inviteGuest delete error:', delErr.message);

      const { error: insErr } = await supabase.from('live_stage_invites').insert({
        room_name: roomName,
        viewer_id: viewerId,
        host_id: hostId,
        status: 'host_invited',
      } as any);

      if (insErr) {
        console.log('[HOST] inviteGuest insert error:', insErr.message);
        Alert.alert('Invite failed', insErr.message);
        return;
      }

      setInviteOpen(false);
    } catch (e: any) {
      console.log('[HOST] inviteGuest error', e?.message ?? e);
    }
  };

  const promoteAsMod = async (v: ViewerRow) => {
    try {
      if (!v?.user_id) return;

      const next = !Boolean((v as any)?.is_moderator);

      const { error: rpcErr } = await supabase.rpc('live_set_moderator', {
        p_room_name: roomName,
        p_target_user_id: v.user_id,
        p_is_mod: next,
      });

      if (rpcErr) {
        const { error } = await supabase
          .from('live_viewers')
          .update({ is_moderator: next } as any)
          .eq('room_name', roomName)
          .eq('user_id', v.user_id);

        if (error) console.log('[HOST] promoteAsMod error:', error.message);
      }

      await fetchViewers();
    } catch (e) {
      console.log('[HOST] promoteAsMod error', e);
    } finally {
      setModOpen(false);
    }
  };

  const viewersList = useMemo(() => {
    const out: Array<{ key: string; user_id: string | null; username: string; avatar_url?: string; kind: string }> = [];

    if (hostProfile?.id) {
      const prof = userMap[hostProfile.id];
      out.push({
        key: `host-${hostProfile.id}`,
        user_id: hostProfile.id,
        username: prof?.username ?? hostProfile.username ?? 'Host',
        avatar_url: prof?.avatar_url ?? hostProfile.avatar_url,
        kind: 'Host',
      });
    }

    (stageGuests ?? []).forEach((g) => {
      const mappedUserId = userIdByAgoraUid.get(Number(g.uid)) ?? null;
      const prof = mappedUserId ? userMap[mappedUserId] : undefined;

      out.push({
        key: `guest-${mappedUserId ?? g.uid}`,
        user_id: mappedUserId,
        username: prof?.username ?? g.username ?? 'Guest',
        avatar_url: prof?.avatar_url,
        kind: 'Guest',
      });
    });

    (viewers ?? []).forEach((v) => {
      const prof = userMap[v.user_id];
      out.push({
        key: `viewer-${v.user_id}`,
        user_id: v.user_id,
        username: prof?.username ?? v.username ?? 'Viewer',
        avatar_url: prof?.avatar_url,
        kind: 'Viewer',
      });
    });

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
  }, [hostProfile, stageGuests, viewers, userIdByAgoraUid, userMap]);


  const confirmEndStream = () => {
  Alert.alert(
    'End Now?',
    'Ending now will disconnect everyone in your live.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'End Live', style: 'destructive', onPress: endStream },
    ],
    { cancelable: true }
  );
};


  const upsertLiveRoomSafe = async (hostId: string, username: string) => {
    const existing = await supabase.from('live_rooms').select('id, chat_filter_enabled').eq('room_name', roomName).maybeSingle();
    setChatFilterEnabled(!!(existing.data as any)?.chat_filter_enabled);

    if (existing.data?.id) {
      await supabase
        .from('live_rooms')
        .update({
          host_id: hostId,
          host_uid: hostUid,
          is_active: true,
          started_at: new Date().toISOString(),
          ended_at: null,
          title: 'Live',
          name: roomName,
          username,
        } as any)
        .eq('id', existing.data.id);
    } else {
      await supabase.from('live_rooms').insert({
        room_name: roomName,
        host_id: hostId,
        host_uid: hostUid,
        is_active: true,
        started_at: new Date().toISOString(),
        title: 'Live',
        name: roomName,
        username,
      } as any);
    }
  };

  const endStream = async () => {
    try {
      await supabase.from('live_rooms').update({ is_active: false, ended_at: new Date().toISOString() } as any).eq('room_name', roomName);

      await supabase.from('live_viewers').delete().eq('room_name', roomName);
      await supabase.from('live_guests').delete().eq('room_name', roomName);
      await supabase.from('live_stage_invites').delete().eq('room_name', roomName);
      await supabase.from('live_reactions').delete().eq('room_id', roomName);

      try {
        engineRef.current?.leaveChannel();
      } catch {}
      try {
        engineRef.current?.release();
      } catch {}
      engineRef.current = null;

      router.back();
    } catch (e: any) {
      Alert.alert('End stream failed', e?.message ?? 'Unknown error');
    }
  };

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      try {
        setLoading(true);
        setError(null);

        const ok = await ensurePermissions();
        if (!ok) throw new Error('Camera/Mic permissions denied');

        const { data: auth } = await supabase.auth.getUser();
        const user = auth?.user;
        if (!user) throw new Error('Not authenticated');

        await supabase
          .from('live_rooms')
          .update({ is_active: false, ended_at: new Date().toISOString() } as any)
          .eq('host_id', user.id)
          .eq('is_active', true)
          .neq('room_name', roomName);

        const { data: profile } = await supabase.from('users').select('id, username, avatar_url').eq('id', user.id).single();
        const username = profile?.username ?? 'Host';

        setHostProfile({ id: user.id, username, avatar_url: profile?.avatar_url ?? undefined });
        hydrateUsers([user.id], true).catch(() => {});
        hydrateUserStats(user.id).catch(() => {});

        const isUuid = (v: string) =>
          /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);

        if (!isUuid(roomName)) {
          const title = roomName;
          const { data: existing, error: findErr } = await supabase.from('live_rooms').select('id').eq('room_name', roomName).maybeSingle();
          if (findErr) throw new Error(findErr.message);

          if (existing?.id) {
            const { error: updErr } = await supabase
              .from('live_rooms')
              .update({
                title,
                name: title,
                username,
                host_id: user.id,
                host_uid: hostUid,
                is_active: true,
                started_at: new Date().toISOString(),
                ended_at: null,
              } as any)
              .eq('id', existing.id);

            if (updErr) throw new Error(updErr.message);
          } else {
            const { error: insErr } = await supabase.from('live_rooms').insert({
              room_name: roomName,
              title,
              name: title,
              username,
              host_id: user.id,
              host_uid: hostUid,
              is_active: true,
              started_at: new Date().toISOString(),
              ended_at: null,
            } as any);

            if (insErr) throw new Error(insErr.message);
          }
        }

        await upsertLiveRoomSafe(user.id, username);

        const token = await fetchAgoraToken({ channelName: roomName, uid: hostUid, role: 'publisher' });

        const engine = createAgoraRtcEngine();
        engine.initialize({ appId: APP_ID, channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting });

        engine.enableVideo();
        engine.enableAudio();
        engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);

        engine.registerEventHandler({
          onJoinChannelSuccess: () => console.log('[HOST] joined channel'),

          onUserOffline: async (_c: any, uid: number) => {
            setVideoOffByUid((m) => {
              const next = { ...m };
              delete next[uid];
              return next;
            });

            try {
              await supabase.from('live_viewers').update({ role: 'viewer', agora_uid: null } as any).eq('room_name', roomName).eq('agora_uid', uid);
            } catch {}

            setStageGuests((prev) => prev.filter((g) => Number(g.uid) !== Number(uid)));

            try {
              await supabase.from('live_guests').delete().eq('room_name', roomName).eq('uid', uid);
            } catch {}
          },

          onUserMuteVideo: (_c: any, uid: number, muted: boolean) => {
            setVideoOffByUid((m) => ({ ...m, [uid]: !!muted }));
          },

          onRemoteVideoStateChanged: (_c: any, uid: number, state: any) => {
            const isOff = Number(state) !== 2;
            setVideoOffByUid((m) => ({ ...m, [uid]: isOff }));
          },

          onError: (err: any) => console.log('[HOST] Agora error:', err),
        });

        engineRef.current = engine;

        engine.joinChannel(token, roomName, hostUid, { clientRoleType: ClientRoleType.ClientRoleBroadcaster } as any);
        engine.startPreview();

        await fetchViewers();
        await fetchStageGuests();
        await fetchPendingInvites();
        await fetchChat();
        await fetchHearts();

        viewersChanRef.current = supabase
          .channel(`lv:${roomName}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'live_viewers', filter: `room_name=eq.${roomName}` }, fetchViewers)
          .subscribe();

        invitesChanRef.current = supabase
          .channel(`inv:${roomName}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'live_stage_invites', filter: `room_name=eq.${roomName}` }, fetchPendingInvites)
          .subscribe();

        guestsChanRef.current = supabase
          .channel(`guests:${roomName}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'live_guests', filter: `room_name=eq.${roomName}` }, fetchStageGuests)
          .subscribe();

        chatChanRef.current = supabase
          .channel(`chat:${roomName}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `room_name=eq.${roomName}` }, async (payload: any) => {
            const row = payload?.new;
            if (!row) return;
            setMessages((prev) => [...prev, row]);
            await hydrateUsers([row.user_id]);
            requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
          })
          .subscribe();

        heartsChanRef.current = supabase
          .channel(`hearts:${roomName}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_reactions', filter: `room_id=eq.${roomName}` }, () => {
            setHeartTrigger(Date.now());
            setHeartsCount((c) => c + 1);
          })
          .subscribe();

        pollRef.current = setInterval(() => {
          fetchViewers();
          fetchPendingInvites();
          fetchHearts();
        }, 1500);

        if (!mounted) return;
        setLoading(false);
      } catch (e: any) {
        console.log(e);
        setError(e?.message ?? 'Failed to start host stream');
        setLoading(false);
      }
    };

    init();

    return () => {
      mounted = false;

      try {
        pollRef.current && clearInterval(pollRef.current);
      } catch {}
      pollRef.current = null;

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
        guestsChanRef.current && supabase.removeChannel(guestsChanRef.current);
      } catch {}
      try {
        chatChanRef.current && supabase.removeChannel(chatChanRef.current);
      } catch {}
      try {
        heartsChanRef.current && supabase.removeChannel(heartsChanRef.current);
      } catch {}
    };
  }, [roomName]);

  if (loading) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator />
        <Text style={{ color: colors.text, marginTop: 10 }}>Starting stream…</Text>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background, padding: 16 }]}>
        <Text style={{ color: colors.text, fontSize: 16, fontWeight: '900' }}>Stream Error</Text>
        <Text style={{ color: colors.text, marginTop: 8 }}>{error}</Text>
        <TouchableOpacity onPress={() => router.back()} style={[styles.btn, { marginTop: 16 }]}>
          <Text style={styles.btnText}>Go Back</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  const grid = [{ uid: 0, label: hostProfile?.username ?? 'Host' }, ...stageGuests.map((g) => ({ uid: g.uid, label: g.username }))].slice(
    0,
    MAX_TILES
  );

  const dims = getGridDims(grid.length);
  const tileW: DimensionValue = dims.tileW;
  const tileH: DimensionValue = dims.tileH;

  const shownGuests = (stageGuests ?? []).slice(0, 6);
  const extraCount = Math.max(0, (stageGuests?.length ?? 0) - shownGuests.length);

  const peekUser = peekUserId ? userMap[peekUserId] : undefined;
  const peekStats = peekUserId ? userStatsMap[peekUserId] : undefined;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <FloatingHearts trigger={heartTrigger} />

      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {hostProfile?.avatar_url ? (
            <Image source={{ uri: hostProfile.avatar_url }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, { backgroundColor: '#333' }]} />
          )}
          <View>
            <Text style={{ color: '#fff', fontWeight: '900' }}>{hostProfile?.username ?? 'Host'}</Text>
            <Text style={{ color: '#bbb', fontSize: 12 }}>
              {viewersCount} viewers • {heartsCount} ♥ • {formatTime}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setViewGuestsOpen(true)}
            style={styles.circlesHitbox}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <View style={styles.guestCircles}>
              {shownGuests.map((g: any, idx: number) => {
                const mappedUserId = userIdByAgoraUid.get(Number(g.uid));
                const prof = mappedUserId ? userMap[mappedUserId] : undefined;
                const avatarUrl = prof?.avatar_url ?? null;

                return (
                  <Image
                    key={`${g.uid}:${idx}`}
                    source={avatarUrl ? { uri: avatarUrl } : require('assets/images/avatarplaceholder.png')}
                    style={[styles.guestCircle, { marginLeft: idx === 0 ? 0 : -12 }]}
                  />
                );
              })}

              {extraCount > 0 && (
                <View style={[styles.guestCircle, styles.moreCircle, { marginLeft: -12 }]}>
                  <Text style={styles.moreText}>+{extraCount}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>

          

          <TouchableOpacity onPress={confirmEndStream}>
            <Ionicons name="power-outline" size={18} color="#e90000" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.videoArea}>
        <View style={styles.grid}>
          {grid.map((tile) => {
            const uid = Number(tile.uid);
            const isOff = uid === 0 ? cameraOff : !!videoOffByUid[uid];

            let avatarUrl: string | null = null;
            if (uid === 0) {
              avatarUrl = hostProfile?.avatar_url ?? null;
            } else {
              const mappedUserId = userIdByAgoraUid.get(uid);
              avatarUrl = mappedUserId ? userMap[mappedUserId]?.avatar_url ?? null : null;
            }

            return (
              <View key={String(tile.uid)} style={[styles.tileOuter, { width: tileW, height: tileH }]}>
  <View style={styles.tileInner}>
    <AgoraView
      style={StyleSheet.absoluteFillObject}
      canvas={{ uid: tile.uid, renderMode: RenderModeType.RenderModeHidden }}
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
      <Text style={{ color: '#fff', fontWeight: '800', fontSize: 12 }}>{tile.label}</Text>
    </View>
  </View>
</View>
            );
          })}
        </View>

        {pendingInvites.length > 0 && (
          <View style={styles.requestPanel}>
            <Text style={{ color: '#fff', fontWeight: '900', marginBottom: 8 }}>Join Requests ({pendingInvites.length})</Text>

            {pendingInvites.slice(0, 4).map((inv) => {
              const v = viewers.find((x) => x.user_id === inv.viewer_id);
              return (
                <View key={inv.id} style={styles.requestRow}>
                  <Text style={{ color: '#fff', flex: 1, fontWeight: '800' }}>{v?.username ?? 'Viewer'}</Text>

                  <TouchableOpacity onPress={() => approveInvite(inv)} style={[styles.smallBtn, { backgroundColor: '#2ecc71' }]}>
                    <Text style={{ color: '#fff', fontWeight: '900' }}>Accept</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => denyInvite(inv)} style={[styles.smallBtn, { backgroundColor: '#e74c3c' }]}>
                    <Text style={{ color: '#fff', fontWeight: '900' }}>Deny</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View style={styles.chatWrap}>
        <FlatList
          ref={listRef}
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => {
            const u = userMap[item.user_id] ?? { username: 'User', avatar_url: undefined };

            return (
              <View style={styles.msgRow}>
                <Pressable style={styles.msgHeader} onPress={() => openUserActions(item.user_id)}>
                  <Image
                    source={u.avatar_url ? { uri: u.avatar_url } : require('assets/images/avatarplaceholder.png')}
                    style={styles.msgAvatar}
                  />
                  <Text style={styles.msgName}>{u.username}</Text>
                </Pressable>

                <Text style={styles.msgText}>{chatFilterEnabled ? censorText(String(item.message ?? '')) : String(item.message ?? '')}</Text>
              </View>
            );
          }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        />

        <View style={styles.row1}>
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
            <TouchableOpacity onPress={sendMessage} style={styles.iconBtn}>
              <Ionicons name="send" size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity onPress={sendHeart} style={styles.iconBtn}>
            <FontAwesome name="heart" size={18} color="#ff4d4d" />
          </TouchableOpacity>
        </View>

        <View style={styles.row2}>
          

          <TouchableOpacity onPress={() => setInviteOpen(true)} style={styles.iconBtn}>
            <Ionicons name="person-add-outline" size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setModOpen(true)} style={styles.iconBtn}>
            <Ionicons name="shield-checkmark-outline" size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={toggleMute} style={styles.iconBtn}>
            <Ionicons name={isAudioMuted ? 'mic-off-outline' : 'mic-outline'} size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity onPress={switchCamera} style={styles.iconBtn}>
            <Ionicons name="camera-reverse-outline" size={18} color="#fff" />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setDropOpen(true)}
            disabled={dropCandidates.length === 0}
            style={[styles.iconBtn, dropCandidates.length === 0 && { opacity: 0.4 }]}
          >
            <Ionicons name="person-remove-outline" size={18} color="#fff" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setShareOpen(true)} style={styles.iconBtn}>
  <Ionicons name="arrow-redo-outline" size={18} color="#fff" />
</TouchableOpacity>

{hostProfile?.id ? (
  <ShareModal
    visible={shareOpen}
    onClose={() => setShareOpen(false)}
    roomName={roomName}
    meId={hostProfile.id}
  />
) : null}
        <TouchableOpacity onPress={() => setSettingsOpen(true)} style={styles.iconBtn}>
            <Ionicons name="settings-outline" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
      </View>

      {/* INVITE GUEST PICKER */}
      <Modal visible={inviteOpen} transparent animationType="fade" onRequestClose={() => setInviteOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setInviteOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Invite guest</Text>

          {inviteCandidates.slice(0, 12).map((v: any) => (
            <TouchableOpacity key={String(v.user_id)} style={styles.sheetRow} onPress={() => inviteGuest(v)}>
              <Text style={styles.sheetRowText}>{v.username ?? 'Viewer'}</Text>
              <Text style={styles.sheetRowSub}>Invite</Text>
            </TouchableOpacity>
          ))}

          {inviteCandidates.length === 0 && <Text style={styles.sheetEmpty}>No available viewers to invite.</Text>}
        </View>
      </Modal>

      {/* SETTINGS */}
      <Modal visible={settingsOpen} transparent animationType="fade" onRequestClose={() => setSettingsOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setSettingsOpen(false)} />
        <View style={[styles.sheet, { right: 12, left: undefined, width: 240 }]}>
          <Text style={styles.sheetTitle}>Stream Settings</Text>

          <TouchableOpacity
            style={styles.sheetRow}
            onPress={() => {
              setViewGuestsOpen(true);
              setSettingsOpen(false);
            }}
          >
            <Text style={styles.sheetRowText}>View guests & viewers</Text>
            <Text style={styles.sheetRowSub}>Open</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.sheetRow}
            onPress={async () => {
              const next = !chatFilterEnabled;
              setChatFilterEnabled(next);
              await supabase.from('live_rooms').update({ chat_filter_enabled: next } as any).eq('room_name', roomName);
            }}
          >
            <Text style={styles.sheetRowText}>Filter comments</Text>
            <Text style={styles.sheetRowSub}>{chatFilterEnabled ? 'ON' : 'OFF'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.sheetRow}
            onPress={() => {
              const next = !cameraOff;
              setCameraOff(next);
              try {
                engineRef.current?.muteLocalVideoStream(next);
                engineRef.current?.enableLocalVideo(!next);
              } catch {}
            }}
          >
            <Text style={styles.sheetRowText}>Close camera</Text>
            <Text style={styles.sheetRowSub}>{cameraOff ? 'OFF' : 'ON'}</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* ✅ Guests & viewers sheet + ✅ NESTED quick profile lookup overlay */}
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
                const prof = item.user_id ? userMap[item.user_id] : undefined;
                const avatarUrl = prof?.avatar_url ?? item.avatar_url ?? null;
                const name = prof?.username ?? item.username ?? 'Viewer';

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

        {/* ✅ Nested quick profile lookup (inside SAME Modal) */}
        {peekOpen && (
          <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
            <Pressable style={styles.peekBackdrop} onPress={closePeek} />

            <View style={styles.peekCard}>
              <TouchableOpacity onPress={closePeek} style={styles.peekCloseBtnAbs}>
                <Ionicons name="close" size={18} color="#fff" />
              </TouchableOpacity>

              {/* Avatar */}
              <Image
                source={peekUser?.avatar_url ? { uri: peekUser.avatar_url } : require('assets/images/avatarplaceholder.png')}
                style={styles.peekAvatarBig}
              />

              {/* Name */}
              <Text style={styles.peekNameCenter}>{peekUser?.username ?? 'User'}</Text>

              {peekLoading ? (
                <View style={{ marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator />
                  <Text style={{ color: '#bbb', fontWeight: '700' }}>Loading…</Text>
                </View>
              ) : (
                <>
                  {/* Bio */}
                  <Text style={styles.peekBioCenter} numberOfLines={4}>
                    {peekUser?.bio?.trim() ? peekUser.bio : 'No bio yet.'}
                  </Text>

                  {/* Followers / Following */}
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

                  {/* Buttons row: Follow {user} + View Profile */}
                  <View style={styles.peekButtonsRow}>
                    <Pressable
                      onPress={followFromPeek}
                      disabled={peekFollowBusy || peekFollowState !== 'none'}
                      style={({ pressed }) => [
                        styles.peekBtn,
                        styles.peekBtnPrimary,
                        (peekFollowBusy || peekFollowState !== 'none') && { opacity: 0.6 },
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Text style={styles.peekBtnText}>
                        {peekFollowBusy
                          ? '...'
                          : peekFollowState === 'pending'
                          ? 'Requested'
                          : peekFollowState === 'following'
                          ? 'Following'
                          : `Follow ${peekUser?.username ?? 'User'}`}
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

      {/* PROMOTE MOD PICKER */}
      <Modal visible={modOpen} transparent animationType="fade" onRequestClose={() => setModOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setModOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Promote as moderator</Text>

          {(viewers as ViewerRow[] | undefined || []).slice(0, 12).map((v) => (
            <TouchableOpacity key={String(v.user_id)} style={styles.sheetRow} onPress={() => promoteAsMod(v)}>
              <Text style={styles.sheetRowText}>{v.username ?? 'Viewer'}</Text>
              <Text style={styles.sheetRowSub}>{(v as any)?.is_moderator ? 'Remove' : 'Promote'}</Text>
            </TouchableOpacity>
          ))}

          {(viewers as ViewerRow[] | undefined || []).length === 0 && <Text style={styles.sheetEmpty}>No viewers yet.</Text>}
        </View>
      </Modal>

      {/* CHAT USER ACTIONS (existing) */}
      <Modal visible={userActionOpen} transparent animationType="fade" onRequestClose={() => setUserActionOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setUserActionOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{selectedUserId ? userMap[selectedUserId]?.username ?? 'User' : 'User'}</Text>

          <TouchableOpacity
            style={styles.sheetRow}
            onPress={async () => {
              if (!selectedUserId) return;
              await muteUser(selectedUserId, 10);
              setUserActionOpen(false);
            }}
          >
            <Text style={styles.sheetRowText}>Mute comments from this user.</Text>
            <Text style={styles.sheetRowSub}>Mute</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.sheetRow}
            onPress={async () => {
              if (!selectedUserId) return;
              await blockUser(selectedUserId);
              setUserActionOpen(false);
            }}
          >
            <Text style={styles.sheetRowText}>Block This User</Text>
            <Text style={[styles.sheetRowSub, { color: '#ff4d4d' }]}>Block</Text>
          </TouchableOpacity>
        </View>
      </Modal>

      {/* DROP GUEST PICKER */}
      <Modal visible={dropOpen} transparent animationType="fade" onRequestClose={() => setDropOpen(false)}>
        <Pressable style={styles.sheetBackdrop} onPress={() => setDropOpen(false)} />
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>Drop guest</Text>

          {dropCandidates.map((g) => (
            <TouchableOpacity key={String(g.uid)} style={styles.sheetRow} onPress={() => dropGuest(g)}>
              <Text style={styles.sheetRowText}>{g.username ?? 'Guest'}</Text>
              <Text style={[styles.sheetRowSub, { color: '#ff4d4d' }]}>Drop</Text>
            </TouchableOpacity>
          ))}

          {dropCandidates.length === 0 && <Text style={styles.sheetEmpty}>No guests to drop.</Text>}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#111',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatar: { width: 36, height: 36, borderRadius: 18 },

  circlesHitbox: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },

  videoArea: { flex: 1, backgroundColor: '#000' },
  //grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap' },

  tile: { borderWidth: 1, borderColor: '#111', backgroundColor: '#000' },
  video: { width: '100%', height: '100%' },

  tileLabel: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },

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

  requestPanel: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
    zIndex: 50,
    elevation: 50,
  },
  requestRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  smallBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10 },

  chatWrap: { height: 240, backgroundColor: '#111', padding: 10 },
  msgRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },

  msgHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginRight: 8 },
  msgAvatar: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#333' },
  msgName: { color: '#fff', fontWeight: '900' },
  msgText: { color: '#fff', flex: 1 },

  row1: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  row2: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 10 },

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

  guestCircles: { flexDirection: 'row', alignItems: 'center' },

  guestCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#111',
    backgroundColor: '#333',
  },

  moreCircle: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#222' },
  moreText: { color: '#fff', fontWeight: '900', fontSize: 10 },

  textBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1b1b1b',
    borderRadius: 999,
    paddingLeft: 12,
  },
  input: { flex: 1, paddingVertical: 10, color: '#fff' },

  iconBtn: {
  width: 40,
  height: 40,
  borderRadius: 999, // round
  backgroundColor: '#222',
  alignItems: 'center',
  justifyContent: 'center',
},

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

  sheetTitle: { color: '#fff', fontWeight: '900', fontSize: 14, marginBottom: 10 },

  sheetRow: {
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#1f1f1f',
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  sheetRowText: { color: '#fff', fontWeight: '900' },
  sheetRowSub: { color: '#bbb', fontWeight: '800' },

  sheetEmpty: { color: '#aaa', paddingVertical: 10, textAlign: 'center' },

  btn: { backgroundColor: '#222', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 12 },
  btnText: { color: '#fff', fontWeight: '900' },

  // ✅ NESTED profile lookup overlay
  peekBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },

  // ✅ Centered peek layout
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
grid: {
  flex: 1,
  flexDirection: 'row',
  flexWrap: 'wrap',
  
},

tileOuter: {
  padding: TILE_GAP / 2,   // space between panels
},

tileInner: {
  flex: 1,
  borderRadius: TILE_RADIUS,
  overflow: 'hidden',
  backgroundColor: '#000',
  borderWidth: 1,
  borderColor: '#111',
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

  peekButtonsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
    width: '100%',
  },

  peekBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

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

  peekBtnText: {
    color: '#fff',
    fontWeight: '900',
  },
});