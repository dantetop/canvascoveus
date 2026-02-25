// components/CallOverlay.tsx
// Fixes:
// 1) Minimized overlay buttons/taps not working (SurfaceView was on top) -> set remote mini zOrder* false
// 2) Add local tiny PIP in minimized mode
// 3) Ensure maximize + X + mute are always visible/clickable (not nested, high zIndex)
// 4) Persist micMuted in Provider so it carries from screen -> overlay and survives minimize/maximize

import React, { createContext, useContext, useMemo, useRef, useState, useEffect } from 'react';
import {
  Animated,
  Dimensions,
  Modal,
  PanResponder,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Platform,
} from 'react-native';
import { supabase } from 'lib/supabase';
import { IRtcEngine, RtcSurfaceView, RenderModeType, VideoSourceType } from 'react-native-agora';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Session = {
  engine: IRtcEngine;
  callId?: string | null;
  remoteUid?: number | null;
  micMuted?: boolean; // pass from screen so overlay matches immediately
};

type Ctx = {
  visible: boolean;
  minimized: boolean;
  session: Session | null;

  micMuted: boolean;
  setMicMuted: (v: boolean) => void;

  showCall: (session: Session, opts?: { startMinimized?: boolean }) => void;
  hideCall: () => void;
  setMinimized: (v: boolean) => void;
  handoffFromScreen: (session: Session, opts?: { startMinimized?: boolean }) => void;
};

const CallOverlayContext = createContext<Ctx | null>(null);

export function CallOverlayProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const insets = useSafeAreaInsets();


  // Persisted UI state across screen -> overlay and minimize/maximize
  const [micMuted, setMicMuted] = useState(false);

  const showCall = (s: Session, opts?: { startMinimized?: boolean }) => {
    setSession(s);
    setVisible(true);
    setMinimized(!!opts?.startMinimized);

    if (typeof s.micMuted === 'boolean') setMicMuted(s.micMuted);
  };

  const hideCall = () => {
    setVisible(false);
    setMinimized(false);
    setSession(null);
  };

  const handoffFromScreen = (s: Session, opts?: { startMinimized?: boolean }) => {
    showCall(s, opts);
  };

  const value = useMemo(
    () => ({
      visible,
      minimized,
      session,
      micMuted,
      setMicMuted,
      showCall,
      hideCall,
      setMinimized,
      handoffFromScreen,
    }),
    [visible, minimized, session, micMuted]
  );

  return <CallOverlayContext.Provider value={value}>{children}</CallOverlayContext.Provider>;
}

export function useCallOverlay() {
  const ctx = useContext(CallOverlayContext);
  if (!ctx) throw new Error('useCallOverlay must be used inside <CallOverlayProvider />');
  return ctx;
}

export default function CallOverlay() {
  const { visible, minimized, session, hideCall, setMinimized, micMuted, setMicMuted } = useCallOverlay();

  const [remoteUid, setRemoteUid] = useState<number | null>(null);

  const pos = useRef(new Animated.ValueXY({ x: 12, y: 90 })).current;

  const engineRef = useRef<IRtcEngine | null>(null);
  const callIdRef = useRef<string | null>(null);

  useEffect(() => {
    engineRef.current = session?.engine ?? null;
    callIdRef.current = (session?.callId ?? null) as any;
    setRemoteUid(session?.remoteUid ?? null);
  }, [session]);

  // Call status subscription (close overlay when DB says call ended)
  useEffect(() => {
    if (!visible) return;
    const callId = callIdRef.current;
    if (!callId) return;

    const ch = supabase
      .channel(`call-status-overlay-${callId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'calls', filter: `id=eq.${callId}` },
        async (payload) => {
          const next = payload.new as any;
          const s = next?.status as string;
          if (!s) return;

          if (['canceled', 'ended', 'declined', 'missed'].includes(s)) {
            await safeLeaveAndRelease();
            hideCall();
          }
        }
      )
      .subscribe();

    return () => {
      try {
        supabase.removeChannel(ch);
      } catch {}
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Latch remote uid from Agora events (important after screen unmounts)
  useEffect(() => {
    if (!visible) return;
    const engine = engineRef.current;
    if (!engine) return;

    const handler = {
      onUserJoined: (_c: any, uid: number) => setRemoteUid((prev) => prev ?? uid),
      onRemoteVideoStateChanged: (_c: any, uid: number) => setRemoteUid((prev) => prev ?? uid),
      onUserOffline: (_c: any, uid: number) => setRemoteUid((prev) => (prev === uid ? null : prev)),
    };

    try {
      // @ts-ignore
      engine.registerEventHandler(handler);
    } catch {}

    return () => {
      try {
        // @ts-ignore
        engine.unregisterEventHandler?.(handler);
      } catch {}
    };
  }, [visible]);

  const safeLeaveAndRelease = async () => {
    try {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        engine.leaveChannel();
      } catch {}
      try {
        engine.release();
      } catch {}
    } catch {}
    engineRef.current = null;
  };

  const endCall = async () => {
    const callId = callIdRef.current;
    try {
      if (callId) await supabase.from('calls').update({ status: 'ended' }).eq('id', callId);
    } catch {}
    await safeLeaveAndRelease();
    hideCall();
  };

  const toggleMute = async () => {
    const next = !micMuted;
    setMicMuted(next);
    try {
      await engineRef.current?.muteLocalAudioStream(next);
    } catch {}
  };

  const flipCamera = async () => {
    try {
      await engineRef.current?.switchCamera();
    } catch {}
  };

  const { width: W, height: H } = Dimensions.get('window');
  const MINI_W = 220;
  const MINI_H = 140;
  const SAFE_PAD = 10;

  const panResponder = useMemo(
  () =>
    PanResponder.create({
      // ✅ do NOT steal simple taps
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,

      // ✅ only become responder when the finger actually moves (drag)
      onMoveShouldSetPanResponder: (_evt, g) =>
        minimized && (Math.abs(g.dx) > 4 || Math.abs(g.dy) > 4),

      onPanResponderGrant: () => {
        // @ts-ignore
        pos.setOffset({ x: pos.x._value, y: pos.y._value });
        pos.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_e, gesture) => {
        pos.flattenOffset();
        // ... keep your snap logic exactly as-is ...
      },
    }),
  [minimized, pos, W, H]
);


  if (!visible || !session?.engine) return null;

 if (!visible || !session?.engine) return null;

/**
 * ✅ MINIMIZED MODE (NO MODAL)
 * This is the key to letting the rest of the app remain usable.
 * Only the mini window receives touches; everything else passes through.
 */
if (minimized) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.miniWrap,
          { width: MINI_W, height: MINI_H, transform: pos.getTranslateTransform() },
        ]}
        {...panResponder.panHandlers}
        pointerEvents="auto"
      >
        {/* Remote fills mini */}
        {remoteUid ? (
          <RtcSurfaceView
            style={styles.miniVideo}
            zOrderOnTop={false}
            zOrderMediaOverlay={false}
            canvas={{ uid: remoteUid, renderMode: RenderModeType.RenderModeHidden }}
          />
        ) : (
          <View style={[styles.center, { flex: 1 }]}>
            <Text style={{ color: '#fff', fontSize: 12 }}>Call…</Text>
          </View>
        )}

        {/* Local tiny PIP */}
        <View style={styles.miniLocalPip} pointerEvents="none">
          <RtcSurfaceView
            style={{ width: '100%', height: '100%' }}
            zOrderMediaOverlay={true}
            canvas={{
              uid: 0,
              renderMode: RenderModeType.RenderModeHidden,
              sourceType: VideoSourceType.VideoSourceCamera,
            }}
          />
        </View>

        {/* Tap anywhere to maximize */}
        <TouchableOpacity
          activeOpacity={1}
          style={StyleSheet.absoluteFill}
          onPress={() => setMinimized(false)}
        />

        {/* Maximize button */}
        <TouchableOpacity style={styles.miniMax} onPress={() => setMinimized(false)}>
          <Text style={styles.miniBtnText}>▢</Text>
        </TouchableOpacity>

        {/* Mute */}
        <TouchableOpacity style={[styles.miniMute, micMuted && styles.miniMuteActive]} onPress={toggleMute}>
          <Text style={styles.miniBtnText}>{micMuted ? '🔇' : '🎙️'}</Text>
        </TouchableOpacity>

        {/* Close X */}
        <TouchableOpacity style={styles.miniEnd} onPress={endCall}>
          <Text style={styles.miniBtnText}>×</Text>
        </TouchableOpacity>
      </Animated.View>
    </View>
  );
}

/**
 * ✅ FULL SCREEN MODE (MODAL)
 * Full screen should block the app underneath (normal call screen behavior).
 */
return (
  <Modal
    visible={visible}
    transparent
    animationType="none"
    presentationStyle="overFullScreen"
    statusBarTranslucent
    hardwareAccelerated
  >
    <SafeAreaView style={styles.fullWrap}>
      {/* Remote */}
      {remoteUid ? (
        <RtcSurfaceView
          style={styles.remoteVideo}
          zOrderOnTop={false}
          zOrderMediaOverlay={false}
          canvas={{ uid: remoteUid, renderMode: RenderModeType.RenderModeHidden }}
        />
      ) : (
        <View style={styles.center}>
          <Text style={{ color: '#fff' }}>Connecting…</Text>
        </View>
      )}

      {/* Overlays */}
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
        <View style={styles.pip} pointerEvents="none">
          <RtcSurfaceView
            style={{ width: '100%', height: '100%' }}
            zOrderMediaOverlay={true}
            canvas={{
              uid: 0,
              renderMode: RenderModeType.RenderModeHidden,
              sourceType: VideoSourceType.VideoSourceCamera,
            }}
          />
        </View>
        

        <TouchableOpacity style={styles.minBtn} onPress={() => setMinimized(true)}>
          <Text style={styles.minBtnText}>▁</Text>
        </TouchableOpacity>

        <View style={styles.controls} pointerEvents="box-none">
          <TouchableOpacity style={styles.ctrlBtn} onPress={flipCamera}>
            <Text style={styles.ctrlText}>Flip</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.ctrlBtn, micMuted && styles.ctrlBtnActive]} onPress={toggleMute}>
            <Text style={styles.ctrlText}>{micMuted ? 'Unmute' : 'Mute'}</Text>
          </TouchableOpacity>

          <TouchableOpacity style={[styles.ctrlBtn, { backgroundColor: '#ff3b30' }]} onPress={endCall}>
            <Text style={styles.ctrlText}>End</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  </Modal>
);
}

const styles = StyleSheet.create({
  fullWrap: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#000' },
  remoteVideo: { flex: 1 },

  pip: {
    position: 'absolute',
    right: 16,
    top: 32,
    width: 120,
    height: 170,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    zIndex: 999,
    elevation: 20,
  },

  minBtn: {
  position: 'absolute',
  left: 16,
  top: 32, // <- was 14, increase to move down
  width: 40,
  height: 32,
  borderRadius: 10,
  backgroundColor: 'rgba(255,255,255,0.16)',
  justifyContent: 'center',
  alignItems: 'center',
  zIndex: 9999,
  elevation: 9999,
},
  minBtnText: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: -6 },

  controls: {
    position: 'absolute',
    bottom: 60,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  ctrlBtn: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 999,
    marginHorizontal: 7,
  },
  ctrlText: { color: '#fff', fontWeight: '900' },
  ctrlBtnActive: { backgroundColor: 'rgba(255,59,48,0.35)' },

  miniWrap: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    zIndex: 200000,
    elevation: 200000,
  },
  miniVideo: { width: '100%', height: '100%' },

  miniLocalPip: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 48,
    height: 68,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: '#000',
    zIndex: 60,
    elevation: 60,
  },

  miniBtnText: { color: '#fff', fontWeight: '900', fontSize: 12 },

  miniEnd: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 22,
    height: 22,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 80,
    elevation: 80,
  },

  miniMax: {
    position: 'absolute',
    left: 6,
    top: 6,
    width: 26,
    height: 22,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 80,
    elevation: 80,
  },

  miniMute: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    width: 34,
    height: 22,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 80,
    elevation: 80,
  },
  miniMuteActive: { backgroundColor: 'rgba(255,59,48,0.40)' },
});
