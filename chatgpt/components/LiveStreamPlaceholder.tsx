import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '@/lib/supabase';
import { Room, Track, RemoteParticipant } from 'livekit-client';
import { ParticipantView } from '@livekit/react-native';

interface Props {
  sessionId: string;
}

export default function LiveStreamPlaceholder({ sessionId }: Props) {
  const [room, setRoom] = useState<Room | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<RemoteParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);
  const [isHost, setIsHost] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const { data: session } = await supabase
          .from('classroom_sessions')
          .select('instructor_id, is_paid, price')
          .eq('id', sessionId)
          .single();

        const { data: { user } } = await supabase.auth.getUser();
        if (!user || !session) {
          Alert.alert('Error', 'User or session not found');
          return;
        }

        const owner = user.id === session.instructor_id;
        setIsHost(owner);

        if (!session.is_paid || owner) {
          setHasAccess(true);
        } else {
          const { data: payment } = await supabase
            .from('classroom_payments')
            .select('id')
            .eq('user_id', user.id)
            .eq('session_id', sessionId)
            .maybeSingle();

          if (payment) {
            setHasAccess(true);
          } else {
            Alert.alert('Payment Required', `This class costs $${session.price}.`, [
              {
                text: 'Pay Now',
                onPress: async () => {
                  await supabase.from('classroom_payments').insert({
                    user_id: user.id,
                    session_id: sessionId,
                    amount: session.price,
                  });
                  setHasAccess(true);
                },
              },
              { text: 'Cancel', style: 'cancel' },
            ]);
          }
        }
      } catch (error) {
        console.error('Init error:', error);
        Alert.alert('Error', 'Failed to load session');
      } finally {
        setLoading(false);
      }
    };

    init();
  }, [sessionId]);

  useEffect(() => {
    if (hasAccess && !loading) connectToRoom();

    return () => {
      if (room) {
        if (isHost) {
          supabase.from('classroom_sessions').update({ is_live: false }).eq('id', sessionId);
        }
        room.disconnect();
      }
    };
  }, [hasAccess, loading]);

  const connectToRoom = async () => {
    const tokenRes = await fetch(`https://canvas-cove.supabase.co/functions/v1/get-token?room=${sessionId}&identity=canvas_user`);
    const { token } = await tokenRes.json();

    const room = new Room();
    await room.connect('wss://canvas-cove-gp9yfxen.livekit.cloud', token);
    setRoom(room);

    if (isHost) {
      await room.localParticipant.setCameraEnabled(true);
      await supabase.from('classroom_sessions').update({ is_live: true }).eq('id', sessionId);
    } else {
      await supabase.rpc('increment_viewer_count', { session_id_input: sessionId });

      const updateRemoteParticipants = () => {
        const remotes = Array.from(room.remoteParticipants.values());
        setRemoteParticipants(remotes);
      };

      updateRemoteParticipants(); // initial
      room.on(Room.events.participantConnected, updateRemoteParticipants);
      room.on(Room.events.participantDisconnected, updateRemoteParticipants);
    }
  };

  if (loading || !hasAccess) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#fff" />
        <Text style={styles.text}>Loading session...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {isHost ? (
        <ParticipantView
          participant={room?.localParticipant}
          style={styles.video}
        />
      ) : remoteParticipants.length > 0 ? (
        remoteParticipants.map((p, idx) => (
          <ParticipantView
            key={idx}
            participant={p}
            style={styles.video}
          />
        ))
      ) : (
        <View style={styles.centered}>
          <Ionicons name="videocam" size={64} color="#666" />
          <Text style={styles.text}>Waiting for host...</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: '#fff',
    fontSize: 16,
    marginTop: 10,
  },
});
