// hooks/useAgoraCall.ts
import { useEffect, useRef, useState } from 'react';
import { Platform, PermissionsAndroid, Alert } from 'react-native';
import { createAgoraRtcEngine, IRtcEngine, RtcSurfaceView, ChannelProfileType, ClientRoleType, VideoSourceType, RenderModeType } from 'react-native-agora';

const APP_ID = '8959e9790b304d52a6b1e743c4bc697b';

interface UseAgoraCallProps {
  channelName: string;
  uid?: number; // optional, generated if not provided
  role: 'caller' | 'callee';
  onCallEnd?: () => void;
}

export const useAgoraCall = ({ channelName, uid, role, onCallEnd }: UseAgoraCallProps) => {
  const engineRef = useRef<IRtcEngine | null>(null);
  const [joined, setJoined] = useState(false);
  const [remoteUid, setRemoteUid] = useState<number | null>(null);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const localUid = uid ?? Math.floor(Math.random() * 100000) + 1;

  useEffect(() => {
    let isMounted = true;

    const initCall = async () => {
      try {
        // --- Android permissions ---
        if (Platform.OS === 'android') {
          const perms = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ]);
          if (!Object.values(perms).every(p => p === PermissionsAndroid.RESULTS.GRANTED)) {
            throw new Error('Camera or audio permission denied');
          }
        }

        // --- Fetch token ---
        const res = await fetch('https://tokens.canvascove.us/api/agora-token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channelName,
            uid: localUid,
            role: role === 'caller' ? 'publisher' : 'audience',
            expireTime: 86400,
          }),
        });

        const { token } = await res.json();
        if (!token) throw new Error('Failed to fetch Agora token');

        // --- Initialize engine ---
        const engine = createAgoraRtcEngine();
        engineRef.current = engine;

        await engine.initialize({ appId: APP_ID, channelProfile: ChannelProfileType.ChannelProfileLiveBroadcasting });
        await engine.setClientRole(role === 'caller' ? ClientRoleType.ClientRoleBroadcaster : ClientRoleType.ClientRoleAudience);

        if (role === 'caller') await engine.enableVideo();
        await engine.enableAudio();

        if (role === 'caller') await engine.startPreview();

        // --- Event Handlers ---
        engine.registerEventHandler({
          onJoinChannelSuccess: () => {
            if (isMounted) setJoined(true);
          },
          onUserJoined: (uid) => {
            if (isMounted) setRemoteUid(uid);
          },
          onUserOffline: (uid) => {
            if (isMounted && uid === remoteUid) {
              setRemoteUid(null);
              Alert.alert('Call ended', 'The other user left the call.');
              onCallEnd?.();
            }
          },
          onError: (err) => {
            console.error('Agora Call Error:', err);
            setError(err);
          },
        });

        // --- Join channel ---
        await engine.joinChannel(token, channelName, localUid, { clientRoleType: role === 'caller' ? ClientRoleType.ClientRoleBroadcaster : ClientRoleType.ClientRoleAudience });

      } catch (err: any) {
        console.error('Agora call init error:', err);
        if (isMounted) setError(err.message || 'Call initialization failed');
      }
    };

    initCall();

    return () => {
      isMounted = false;
      if (engineRef.current) {
        engineRef.current.leaveChannel();
        engineRef.current.release();
        engineRef.current = null;
      }
    };
  }, [channelName, role]);

  const toggleMute = async () => {
    if (!engineRef.current) return;
    const next = !isAudioMuted;
    setIsAudioMuted(next);
    await engineRef.current.muteLocalAudioStream(next);
  };

  const endCall = () => {
    if (engineRef.current) {
      engineRef.current.leaveChannel();
      engineRef.current.release();
      engineRef.current = null;
    }
    setJoined(false);
    setRemoteUid(null);
    onCallEnd?.();
  };

  return { engine: engineRef.current, localUid, remoteUid, joined, toggleMute, isAudioMuted, endCall, error };
};
