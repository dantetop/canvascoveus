// app/calls/outgoing.tsx
import React, { useCallback, useRef, useState } from 'react';
import {
  View,
  Text,
  SafeAreaView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  Alert,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from 'lib/supabase';
import { useCallOverlay } from '@components/CallOverlay';
import { Audio } from 'expo-av';
import {
  createAgoraRtcEngine,
  RtcSurfaceView,
  IRtcEngine,
  ClientRoleType,
  ChannelProfileType,
  RenderModeType,
  VideoSourceType,
} from 'react-native-agora';

const APP_ID = '8959e9790b304d52a6b1e743c4bc697b';

export default function OutgoingCall() {
  const router = useRouter();
  const params = useLocalSearchParams<{ receiverId?: string | string[]; attempt?: string | string[] }>();
  const receiverId = Array.isArray(params.receiverId) ? params.receiverId[0] : params.receiverId;

  const engineRef = useRef<IRtcEngine | null>(null);
  const handlerRef = useRef<any>(null);
  const callChannelRef = useRef<any>(null);

  const startingRef = useRef(false);
  const endedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [joined, setJoined] = useState(false);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);

  const [callId, setCallId] = useState<string | null>(null);
  const callIdRef = useRef<string | null>(null);

  const [channelName, setChannelName] = useState<string | null>(null);

  const [micMuted, setMicMuted] = useState(false);

  const handedOffRef = useRef(false);
  const { handoffFromScreen } = useCallOverlay();

  // --- Ring timeout + visible countdown (30s)
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ringIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringUntilRef = useRef<number | null>(null);
  const [ringLeft, setRingLeft] = useState(30);

  const callAnsweredRef = useRef(false); // set true when remote joins

  const connectedSoundRef = useRef<Audio.Sound | null>(null);
const connectedPlayedRef = useRef(false);

const playConnectedTone = async () => {
  try {
    if (connectedPlayedRef.current) return; // ✅ only once per call
    connectedPlayedRef.current = true;

    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const { sound } = await Audio.Sound.createAsync(
      require('../../assets/sounds/connected.mp3'),
      { shouldPlay: true, isLooping: false, volume: 1.0 }
    );

    connectedSoundRef.current = sound;

    sound.setOnPlaybackStatusUpdate((status: any) => {
      if (status?.didJustFinish) {
        sound.unloadAsync().catch(() => {});
        connectedSoundRef.current = null;
      }
    });
  } catch (e) {
    console.log('playConnectedTone error', e);
  }
};

const stopConnectedTone = async () => {
  try {
    const s = connectedSoundRef.current;
    connectedSoundRef.current = null;
    if (s) {
      await s.stopAsync();
      await s.unloadAsync();
    }
  } catch {}
};

  // New UID every time the screen is focused (prevents reuse issues)
  const myUidRef = useRef<number>(Math.floor(Math.random() * 100000) + 1);
  useKeepAwake();

  const resetAll = () => {
    setLoading(true);
    setJoined(false);
    setRemoteUid(null);
    
    setCallId(null);
    callIdRef.current = null;
    connectedPlayedRef.current = false;
    setChannelName(null);

    setMicMuted(false);

    // reset timer state
    setRingLeft(30);
    ringUntilRef.current = null;

    myUidRef.current = Math.floor(Math.random() * 100000) + 1;
    startingRef.current = false;
    endedRef.current = false;

    callAnsweredRef.current = false;
  };

  const cleanupAgora = async () => {
    try {
      const engine = engineRef.current;
      if (engine && handlerRef.current) {
        try {
          engine.unregisterEventHandler?.(handlerRef.current);
        } catch {}
      }
      engineRef.current?.leaveChannel();
      engineRef.current?.release();
    } catch {}
    handlerRef.current = null;
    engineRef.current = null;
    setJoined(false);
    setRemoteUid(null);
  };

  const requestPermissions = async () => {
    if (Platform.OS !== 'android') return true;
    const perms = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.CAMERA,
    ]);
    return !Object.values(perms).some((p) => p !== PermissionsAndroid.RESULTS.GRANTED);
  };

  const clearRingTimers = () => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    ringUntilRef.current = null;
  };

  const endAndExit = async (status: 'ended' | 'canceled' | 'missed') => {
    if (endedRef.current) return;
    endedRef.current = true;

    // always stop timers
    clearRingTimers();

    // try to update the DB row (but never block exiting the UI)
    try {
      const id = callIdRef.current;
      if (id) {
        const { error } = await supabase.from('calls').update({ status }).eq('id', id);

        // If your calls.status constraint doesn't allow 'missed', fallback to 'canceled'
        if (error && status === 'missed') {
          console.log('[OUTGOING] missed update failed, falling back to canceled:', error);
          await supabase.from('calls').update({ status: 'canceled' }).eq('id', id);
        } else if (error) {
          console.log('[OUTGOING] end update error:', error);
        }
      }
    } catch {}

    if (callChannelRef.current) {
      try {
        supabase.removeChannel(callChannelRef.current);
      } catch {}
      callChannelRef.current = null;
    }

    await cleanupAgora();
    router.replace('/');
  };

  const startRingCountdown = () => {
    clearRingTimers();

    setRingLeft(30);
    ringUntilRef.current = Date.now() + 30_000;

    // visible countdown (like livestream)
    ringIntervalRef.current = setInterval(() => {
      if (!ringUntilRef.current) return;
      const left = Math.max(0, Math.ceil((ringUntilRef.current - Date.now()) / 1000));
      setRingLeft(left);
    }, 250);

    // hard auto-end at 30s if unanswered
    ringTimeoutRef.current = setTimeout(() => {
      if (endedRef.current) return;
      if (!callAnsweredRef.current) {
        endAndExit('missed');
      }
    }, 30_000);
  };

  const flipCamera = async () => {
    try {
      await engineRef.current?.switchCamera();
    } catch (e) {
      console.log('switchCamera error', e);
    }
  };

  const toggleMute = async () => {
    const next = !micMuted;
    setMicMuted(next);

    try {
      // true = stop publishing local audio (mute)
      // false = resume publishing local audio (unmute)
      await engineRef.current?.muteLocalAudioStream(next);
    } catch (e) {
      console.log('muteLocalAudioStream error', e);
    }
  };

  const end = async () => {
    // If they never joined (still ringing), treat it as canceled.
    // If remote joined (in call), treat it as ended.
    await stopConnectedTone();
    await endAndExit(remoteUid ? 'ended' : 'canceled');
  };

  const bailIfEnded = () => endedRef.current;

  const startCall = async () => {
    if (!receiverId) {
      Alert.alert('Error', 'Missing receiverId');
      router.replace('/');
      return;
    }
    if (startingRef.current) return;
    startingRef.current = true;

    try {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth?.user;
      if (!user) throw new Error('Not authenticated');

      // 1) Create DB call row (THIS is what triggers receiver incoming call)
      const channel = 'call_' + Math.random().toString(36).substring(2, 10);

      const { data: call, error } = await supabase
        .from('calls')
        .insert({
          channel,
          caller_id: user.id,
          receiver_id: receiverId,
          status: 'ringing',
          caller_uid: myUidRef.current,
        })
        .select()
        .single();

      if (error || !call) throw new Error(error?.message || 'Failed to create call');

      setCallId(call.id);
      callIdRef.current = call.id;

      setChannelName(channel);

      callAnsweredRef.current = false;
      startRingCountdown(); // ✅ start 30s countdown immediately after insert

      // 2) Subscribe to call status so if receiver declines/ends we exit cleanly
      callChannelRef.current = supabase
        .channel(`call-status-${call.id}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${call.id}` },
          async (payload) => {
            const next = payload.new as any;
            const s = next?.status as string;
            if (!s) return;

            // if remote ends/declines, we just exit UI (keep your existing behavior)
            if (['declined', 'ended', 'canceled', 'missed'].includes(s)) {
              await endAndExit('ended');
            }
          }
        )
        .subscribe();

      if (bailIfEnded()) return;

      // 3) Permissions
      const ok = await requestPermissions();
      if (!ok) throw new Error('Permissions denied');

      if (bailIfEnded()) return;

      // 4) Token
      const res = await fetch('https://tokens.canvascove.us/api/agora-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelName: channel,
          uid: myUidRef.current,
          role: 'publisher',
          expireTime: 86400,
        }),
      });

      const json = await res.json();
      const token = json?.token;
      if (!token) throw new Error('Failed to fetch token');

      if (bailIfEnded()) return;

      // 5) Agora init (COMMUNICATION for 1:1)
      const engine = createAgoraRtcEngine();
      engineRef.current = engine;

      await engine.initialize({
        appId: APP_ID,
        channelProfile: ChannelProfileType.ChannelProfileCommunication,
      });

      await engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);
      await engine.enableAudio();
      await engine.enableVideo();
      await engine.startPreview();

      const handler = {
        onJoinChannelSuccess: () => setJoined(true),

        // ✅ correct signature: (connection, uid)
        onUserJoined: (_connection: any, uid: number) => {
          // Defensive: ignore any accidental echo of our own uid
          if (uid === myUidRef.current) return;

          setRemoteUid(uid);

          callAnsweredRef.current = true;
          clearRingTimers(); // ✅ stop countdown once answered
          playConnectedTone();
        },

        onUserOffline: (_connection: any, uid: number) =>
          setRemoteUid((prev) => (prev === uid ? null : prev)),

        onError: (err: any) => console.error('Agora error:', err),
      };

      handlerRef.current = handler;
      engine.registerEventHandler(handler);

      await engine.joinChannel(token, channel, myUidRef.current, {
        // Be explicit: publish + subscribe video/audio on BOTH devices
        publishMicrophoneTrack: true,
        publishCameraTrack: true,
        autoSubscribeAudio: true,
        autoSubscribeVideo: true,
      } as any);

      setLoading(false);
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', err.message || 'Failed to start call');
      await endAndExit('canceled');
    }
  };

  // ✅ This is the key fix: every time you return to this screen, it resets + starts fresh.
  useFocusEffect(
    useCallback(() => {
      handedOffRef.current = false;
      resetAll();
      startCall();

      return () => {
        if (handedOffRef.current) return; // <-- critical: skip cleanup if minimized

        clearRingTimers();

        // hard cleanup when leaving normally
        if (callChannelRef.current) {
          try {
            supabase.removeChannel(callChannelRef.current);
          } catch {}
          callChannelRef.current = null;
        }

        cleanupAgora();
      };
      // attempt param lets you force a new run if you want: /calls/outgoing?attempt=Date.now()
    }, [receiverId, Array.isArray(params.attempt) ? params.attempt[0] : params.attempt])
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ color: '#fff', marginTop: 10 }}>Calling…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
      <TouchableOpacity
        onPress={() => {
          if (!engineRef.current) return;
          handedOffRef.current = true;

          handoffFromScreen(
            { engine: engineRef.current, callId: callId ?? null, remoteUid, micMuted },
            { startMinimized: true }
          );

          router.replace('/'); // leave the screen but keep call alive
        }}
      >
        <Text style={{ color: '#fff', fontSize: 18 }}>▁</Text>
      </TouchableOpacity>

      {/* Remote BIG */}
      {remoteUid ? (
        <RtcSurfaceView
          style={styles.remoteVideo}
          canvas={{
            uid: remoteUid,
            renderMode: RenderModeType.RenderModeHidden,
          }}
        />
      ) : (
        <View style={styles.center}>
          <Text style={{ color: '#fff', fontWeight: '900', fontSize: 18 }}>Ringing…</Text>

          {/* ✅ Visible countdown (like livestream) */}
          <Text style={{ color: '#bbb', marginTop: 8 }}>
            Waiting for them to answer • {ringLeft}s
          </Text>
        </View>
      )}

      {/* Local PIP */}
      {joined && (
        <View style={styles.pip}>
          <RtcSurfaceView
            style={{ width: '100%', height: '100%' }}
            // Android SurfaceView layering fix: keep PIP above the remote SurfaceView
            zOrderMediaOverlay={true}
            canvas={{
              uid: 0,
              renderMode: RenderModeType.RenderModeHidden,
              sourceType: VideoSourceType.VideoSourceCamera,
            }}
          />
        </View>
      )}

      {/* Controls */}
      <View style={styles.controls}>
        <TouchableOpacity style={styles.ctrlBtn} onPress={flipCamera}>
          <Text style={styles.ctrlText}>Flip</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.ctrlBtn, micMuted && styles.ctrlBtnActive]}
          onPress={toggleMute}
        >
          <Text style={styles.ctrlText}>{micMuted ? 'Unmute' : 'Mute'}</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.ctrlBtn, { backgroundColor: '#ff3b30' }]} onPress={end}>
          <Text style={styles.ctrlText}>End</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  remoteVideo: { flex: 1 },

  pip: {
    position: 'absolute',
    right: 16,
    top: 16,
    width: 120,
    height: 170,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    zIndex: 999, // iOS layering
    elevation: 20, // Android layering
  },

  controls: {
    position: 'absolute',
    bottom: 30,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  ctrlBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 999,
    justifyContent: 'space-around',
  },
  ctrlText: { color: '#fff', fontWeight: '900' },
  ctrlBtnActive: { backgroundColor: 'rgba(255,59,48,0.35)' },
});
