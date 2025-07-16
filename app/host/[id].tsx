import React, { useEffect, useState, useRef } from 'react';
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
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@components/ThemeSettings';
import { supabase } from 'lib/supabase';
import RtcEngine, {
  RtcSurfaceView,
  VideoRenderMode,
  ChannelProfile,
  ClientRole,
} from 'react-native-agora';
import { SUPABASE_EDGE_FUNCTIONS } from 'supabase/functions/constants';

const APP_ID = '8959e9790b304d52a6b1e743c4bc697b';

export default function HostStream() {
  const { id: roomName } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();

  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const engineRef = useRef<RtcEngine | null>(null);

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');

  useEffect(() => {
    const startBroadcast = async () => {
      if (!roomName) {
        setError('No room name provided');
        setLoading(false);
        return;
      }

      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (userError || !user) throw new Error('User not authenticated');

        // 1. Set stream active
        await supabase
          .from('live_rooms')
          .update({ is_active: true })
          .eq('room_name', roomName);

        // 2. Request token
        const { data: sessionData } = await supabase.auth.getSession();
const accessToken = sessionData?.session?.access_token;

const tokenRes = await fetch(SUPABASE_EDGE_FUNCTIONS.agoraTokenFunction, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    channelName: roomName,
    uid: user.id,
    role: 'host',
  }),
});

        const { token } = await tokenRes.json();
        if (!token) throw new Error('Token not received');

        if (Platform.OS === 'android') {
          await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ]);
        }

        const engine = await RtcEngine.create(APP_ID);
        engineRef.current = engine;

        await engine.setChannelProfile(ChannelProfile.LiveBroadcasting);
        await engine.setClientRole(ClientRole.Broadcaster);
        await engine.enableVideo();

        engine.addListener('JoinChannelSuccess', () => {
          setJoined(true);
          setLoading(false);
        });

        await engine.joinChannel(token, roomName, null, user.id);

        // 3. Load chat messages
        const { data: initialMessages } = await supabase
          .from('live_chat_messages')
          .select('*')
          .eq('room_name', roomName)
          .order('created_at', { ascending: true });

        setMessages(initialMessages || []);

        // 4. Subscribe to new chat messages
        supabase
          .channel('chat-' + roomName)
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'live_chat_messages', filter: `room_name=eq.${roomName}` },
            payload => {
              setMessages(prev => [...prev, payload.new]);
            }
          )
          .subscribe();
      } catch (err: any) {
        setError(err.message || 'Failed to start stream');
        setLoading(false);
      }
    };

    startBroadcast();

    return () => {
      if (engineRef.current) {
        engineRef.current.leaveChannel();
        engineRef.current.destroy();
      }

      // Mark stream as inactive
      if (roomName) {
        supabase.from('live_rooms').update({ is_active: false }).eq('room_name', roomName);
      }
    };
  }, [roomName]);

  const sendMessage = async () => {
    if (!newMessage.trim()) return;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    await supabase.from('live_chat_messages').insert({
      room_name: roomName,
      user_id: user.id,
      message: newMessage.trim(),
    });

    setNewMessage('');
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.text, { color: colors.text }]}>Starting stream...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={[styles.text, { color: 'red' }]}>{error}</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <TouchableOpacity onPress={router.back} style={styles.backButton}>
        <Text style={[styles.backText, { color: colors.text }]}>← End Stream</Text>
      </TouchableOpacity>

      <RtcSurfaceView
        style={styles.fullVideo}
        canvas={{ uid: 0, renderMode: VideoRenderMode.Hidden }}
      />

      <FlatList
        data={messages}
        keyExtractor={(item, index) => `${item.id}-${index}`}
        renderItem={({ item }) => (
          <Text style={{ color: colors.text, padding: 6 }}>{item.message}</Text>
        )}
        contentContainerStyle={{ padding: 10 }}
        style={{ flex: 1 }}
      />

      <View style={styles.inputContainer}>
        <TextInput
          value={newMessage}
          onChangeText={setNewMessage}
          placeholder="Say something..."
          placeholderTextColor={colors.textSecondary}
          style={[styles.input, { color: colors.text, borderColor: colors.border }]}
        />
        <TouchableOpacity onPress={sendMessage} style={styles.sendBtn}>
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>Send</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  text: { fontSize: 16, marginTop: 12, textAlign: 'center' },
  fullVideo: { height: 300, backgroundColor: '#000' },
  backButton: { padding: 16, paddingTop: 10, zIndex: 10 },
  backText: { fontSize: 16, fontWeight: '600' },
  inputContainer: {
    flexDirection: 'row',
    padding: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    padding: 10,
    marginRight: 10,
    borderRadius: 8,
  },
  sendBtn: {
    backgroundColor: '#4caf50',
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 8,
  },
});
