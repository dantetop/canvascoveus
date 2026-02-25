// app/call/[call_id].tsx
import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { Audio } from "expo-av";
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

export default function IncomingCall() {
  const router = useRouter();
  const params = useLocalSearchParams<{ call_id?: string | string[] }>();
  const callId = Array.isArray(params.call_id) ? params.call_id[0] : params.call_id;

  const engineRef = useRef<IRtcEngine | null>(null);
  const handlerRef = useRef<any>(null);
  const statusChannelRef = useRef<any>(null);

  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<'ringing' | 'connecting' | 'in_call'>('ringing');

  const [callData, setCallData] = useState<any>(null);
  const [joined, setJoined] = useState(false);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [micMuted, setMicMuted] = useState(false);

  const handedOffRef = useRef(false);
const { handoffFromScreen } = useCallOverlay();
const ringSoundRef = useRef<Audio.Sound | null>(null);





const startRingtone = async () => {
  try {
    if (ringSoundRef.current) return; // ✅ already playing

    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const { sound } = await Audio.Sound.createAsync(
      require("../../assets/sounds/incoming.mp3"),
      { shouldPlay: true, isLooping: true, volume: 1.0 }
    );

    ringSoundRef.current = sound;
  } catch (e) {
    console.log("startRingtone error", e);
  }
};


const stopRingtone = async () => {
  try {
    const s = ringSoundRef.current;
    ringSoundRef.current = null;
    if (s) {
      await s.stopAsync();
      await s.unloadAsync();
    }
  } catch {}
};



useEffect(() => {
  if (phase === "ringing") {
    startRingtone();
  } else {
    stopRingtone();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [phase]);

useEffect(() => {
  return () => {
    stopRingtone();
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

const connectedSoundRef = useRef<Audio.Sound | null>(null);

const playConnectedTone = async () => {
  try {
    // stop ringtone first so they don't overlap
    await stopRingtone();

    // prevent double-play
    if (connectedSoundRef.current) return;

    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const { sound } = await Audio.Sound.createAsync(
      require("../../assets/sounds/call_answered.mp3"), // ✅ put file here
      { shouldPlay: true, isLooping: false, volume: 1.0 }
    );

    connectedSoundRef.current = sound;

    // unload after it finishes
    sound.setOnPlaybackStatusUpdate((status: any) => {
      if (status?.didJustFinish) {
        sound.unloadAsync().catch(() => {});
        connectedSoundRef.current = null;
      }
    });
  } catch (e) {
    console.log("playConnectedTone error", e);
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

  // Debug helper (safe to remove later)
  const [debugText, setDebugText] = useState<string>('');

  const myUidRef = useRef<number>(Math.floor(Math.random() * 100000) + 1);
  useKeepAwake();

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

  const requestPermissions = async () => {
    if (Platform.OS !== 'android') return true;
    const perms = await PermissionsAndroid.requestMultiple([
      PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      PermissionsAndroid.PERMISSIONS.CAMERA,
    ]);
    return !Object.values(perms).some((p) => p !== PermissionsAndroid.RESULTS.GRANTED);
  };

  const exit = async () => {
    if (statusChannelRef.current) {
      try {
        supabase.removeChannel(statusChannelRef.current);
      } catch {}
      statusChannelRef.current = null;
    }
    await cleanupAgora();
    router.replace('/');
  };

  const flipCamera = async () => {
    try {
      await engineRef.current?.switchCamera();
    } catch (e) {
      console.log('switchCamera error', e);
    }
  };

  

  const loadCall = async () => {
  if (!callId) return;

  try {
    setLoading(true);

    const { data: call, error } = await supabase
      .from('calls')
      .select('*')
      .eq('id', callId)
      .single();

    if (error || !call) throw new Error(error?.message || 'Call not found');

    setCallData(call);

    // IMPORTANT: do NOT set remoteUid from DB on incoming.
    setRemoteUid(null);

    setLoading(false);
    setPhase('ringing');

    // Subscribe to call status updates (so canceled/ended exits immediately)
    statusChannelRef.current = supabase
      .channel(`call-status-${callId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` },
        async (payload) => {
          const next = payload.new as any;
          const s = next?.status as string;
          if (!s) return;

          if (['canceled', 'ended', 'declined', 'missed'].includes(s)) {
            await stopRingtone();
            // await stopConnectedTone(); // if you added it
            await exit();
          }
        }
      )
      .subscribe();
  } catch (err: any) {
    console.error(err);
    Alert.alert('Error', err.message || 'Failed to load call');
    await exit();
  }
};

  const answer = async () => {
    if (!callData?.channel) return;

    try {
      setPhase('connecting');

      // Update DB first so caller can react if you want later
      const { error: upErr } = await supabase.from('calls').update({ status: 'accepted' }).eq('id', callId);
      if (upErr) console.log('[INCOMING] accepted update error:', upErr);

      const ok = await requestPermissions();
      if (!ok) throw new Error('Permissions denied');

      const res = await fetch('https://tokens.canvascove.us/api/agora-token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channelName: callData.channel,
          uid: myUidRef.current,
          role: 'publisher',
          expireTime: 86400,
        }),
      });

      const json = await res.json();
      const token = json?.token;
      if (!token) throw new Error('Failed to fetch token');

      const engine = createAgoraRtcEngine();
      engineRef.current = engine;

      await engine.initialize({
        appId: APP_ID,
        channelProfile: ChannelProfileType.ChannelProfileCommunication,
      });

      // Communication profile doesn't require roles, but leaving this is OK.
      await engine.setClientRole?.(ClientRoleType.ClientRoleBroadcaster as any);

      await engine.enableAudio();
      await engine.enableVideo();
      await engine.startPreview();

      // Reset before joining so we don't render a wrong/old UID
      setRemoteUid(null);

      const handler = {
        onJoinChannelSuccess: () => {
          setJoined(true);
          playConnectedTone();
          setDebugText((p) => `${p}\n[INCOMING] joined as uid=${myUidRef.current}`);
        },

        // Often fires for remotes already in the channel, but not always. Keep it anyway.
        onUserJoined: (_connection: any, uid: number) => {
          if (uid === myUidRef.current) return;
          setRemoteUid(uid);
          setDebugText((p) => `${p}\n[INCOMING] onUserJoined uid=${uid}`);
        },

        // This is the reliable one: it fires when remote video actually starts decoding.
        onRemoteVideoStateChanged: (_connection: any, uid: number, state: any, reason: any) => {
          if (uid === myUidRef.current) return;

          // State values vary, but when it changes at all we can safely latch the uid.
          setRemoteUid((prev) => prev ?? uid);
          setDebugText((p) => `${p}\n[INCOMING] remoteVideoState uid=${uid} state=${String(state)} reason=${String(reason)}`);
        },

        onUserOffline: (_connection: any, uid: number) => {
          setRemoteUid((prev) => (prev === uid ? null : prev));
          setDebugText((p) => `${p}\n[INCOMING] onUserOffline uid=${uid}`);
        },

        onError: (err: any) => {
          console.error('Agora error:', err);
          setDebugText((p) => `${p}\n[INCOMING] ERROR=${String(err)}`);
        },
      };

      handlerRef.current = handler;
      engine.registerEventHandler(handler);

      await engine.joinChannel(token, callData.channel, myUidRef.current, {
        publishMicrophoneTrack: true,
        publishCameraTrack: true,
        autoSubscribeAudio: true,
        autoSubscribeVideo: true,
      } as any);

      setPhase('in_call');
    } catch (err: any) {
      console.error(err);
      Alert.alert('Error', err.message || 'Failed to answer');
      await exit();
    }
  };

  const decline = async () => {
    try {
      await supabase.from('calls').update({ status: 'declined' }).eq('id', callId);
    } catch {}
    await exit();
  };

  const end = async () => {
    try {
      await supabase.from('calls').update({ status: 'ended' }).eq('id', callId);
    } catch {}
    await stopConnectedTone();
    await stopRingtone();
    await exit();
  };

 useFocusEffect(
  useCallback(() => {
    handedOffRef.current = false; // ✅ reset on focus

    myUidRef.current = Math.floor(Math.random() * 100000) + 1;
    setDebugText('');
    loadCall();

 

    return () => {
   
      if (handedOffRef.current) return; // ✅ skip cleanup when overlay takes over
      stopConnectedTone();
      stopRingtone();
      exit();
    };
  }, [callId])
);


  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" />
        <Text style={{ color: '#fff', marginTop: 10 }}>Loading call…</Text>
      </View>
    );
  }

  if (phase === 'ringing') {
    return (
      <SafeAreaView style={styles.ringingWrap}>
        <Text style={styles.title}>Incoming call</Text>

        <View style={styles.btnRow}>
          <TouchableOpacity style={[styles.btn, styles.decline]} onPress={decline}>
            <Text style={styles.btnText}>Decline</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.btn, styles.accept]} onPress={answer}>
            <Text style={styles.btnText}>Answer</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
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
  zOrderOnTop={false}
  zOrderMediaOverlay={false}
  canvas={{ uid: remoteUid, renderMode: RenderModeType.RenderModeHidden }}
/>

      ) : (
        <View style={styles.center}>
          <Text style={{ color: '#fff' }}>
            {phase === 'connecting' ? 'Connecting…' : 'Waiting for the other user…'}
          </Text>

          {/* TEMP debug: shows if we ever detect remote uid */}
          {!!debugText && (
            <Text style={{ color: '#999', fontSize: 11, marginTop: 12, paddingHorizontal: 18 }}>
              {debugText}
            </Text>
          )}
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

  ringingWrap: { flex: 1, backgroundColor: '#000', justifyContent: 'center', padding: 24 },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', textAlign: 'center' },

  btnRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 28, gap: 14 },
  btn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  accept: { backgroundColor: '#2ecc71' },
  decline: { backgroundColor: '#ff3b30' },
  btnText: { color: '#fff', fontWeight: '900' },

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
    zIndex: 999, // iOS
    elevation: 20, // Android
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
    justifyContent: 'space-around'
  },
  ctrlText: { color: '#fff', fontWeight: '900' },
  ctrlBtnActive: { backgroundColor: 'rgba(255,59,48,0.35)' },

});
