import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  FlatList,
  TextInput,
  Alert,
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

export default function ClassroomViewer() {
  const { id: roomName } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const router = useRouter();

  const [joined, setJoined] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const engineRef = useRef<RtcEngine | null>(null);

  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [viewerCount, setViewerCount] = useState<number>(0);

  useEffect(() => {
    const joinStream = async () => {
      if (!roomName) {
        setError('No room name provided');
        setLoading(false);
        return;
      }

      try {
        const { data: userData } = await supabase.auth.getUser();
        const { data: sessionData } = await supabase.auth.getSession();
        const accessToken = sessionData?.session?.access_token;

        if (!userData?.user || !accessToken) throw new Error('User not authenticated');

        // Check room is active
        const { data: room, error: roomError } = await supabase
          .from('live_rooms')
          .select('viewer_count, is_active')
          .eq('room_name', roomName)
          .single();

        if (roomError || !room?.is_active) {
          throw new Error('Stream is not currently active.');
        }

        setViewerCount(room.viewer_count || 0);

        // Increment viewer count
        await supabase.rpc('increment_viewer_count', { room_name_input: roomName });

        // Request token
        const tokenRes = await fetch(SUPABASE_EDGE_FUNCTIONS.agoraTokenFunction, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            channelName: roomName,
            uid: 0,
            role: 'audience',
          }),
        });

        const { token } = await tokenRes.json();
        if (!token) throw new Error('Token not received');

        const engine = await RtcEngine.create(APP_ID);
        engineRef.current = engine;

        await engine.setChannelProfile(ChannelProfile.LiveBroadcasting);
        await engine.setClientRole(ClientRole.Audience);

        engine.addListener('JoinChannelSuccess', () => {
          setJoined(true);
          setLoading(false);
        });

        await engine.joinChannel(token, roomName, null, 0);

        // Load initial chat messages
        const { data: initialMessages } = await supabase
          .from('live_chat_messages')
          .select('*')
          .eq('room_name', roomName)
          .order('created_at', { ascending: true });

        setMessages(initialMessages || []);

        // Listen to new messages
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
        console.error(err);
        setError(err.message || 'Failed to join stream');
        setLoading(false);
      }
    };

    joinStream();

    return () => {
      if (engineRef.current) {
        engineRef.current.leaveChannel();
        engineRef.current.destroy();
      }

      if (roomName) {
        supabase.rpc('decrement_viewer_count', { room_name_input: roomName });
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
        <Text style={[styles.text, { color: colors.text }]}>Joining stream...</Text>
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
        <Text style={[styles.backText, { color: colors.text }]}>Leave</Text>
      </TouchableOpacity>

      <RtcSurfaceView
        style={styles.fullVideo}
        canvas={{ uid: 0, renderMode: VideoRenderMode.Hidden }}
      />

      <Text style={{ textAlign: 'center', color: colors.text, marginTop: 8 }}>
        👥 {viewerCount} watching
      </Text>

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
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    fontSize: 16,
    marginTop: 12,
    textAlign: 'center',
  },
  fullVideo: {
    height: 300,
    backgroundColor: '#000',
  },
  backButton: {
    padding: 16,
    paddingTop: 10,
    zIndex: 10,
  },
  backText: {
    fontSize: 16,
    fontWeight: '600',
  },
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
